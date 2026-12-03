// Lista familiar en línea sin cuentas: relés públicos de Nostr (WebSocket, gratis, sin registro).
// El código de familia se convierte (PBKDF2) en una llave de firma + una llave AES-GCM.
// Cada celular publica su copia completa (cifrada) como evento reemplazable kind 30078
// con d = "mercar:<dispositivo>"; todos leen las copias de todos y las fusionan (gana el cambio más reciente por ítem).
import { finalizeEvent, getPublicKey } from './vendor/nostr-lite.js';
import { RELAYS } from './config.js';

const te = new TextEncoder(), td = new TextDecoder();
const b64 = u8 => { let s=''; for (let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode(...u8.subarray(i,i+0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const normalizeCode = c => (c||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export async function deriveKeys(code){
  const base = await crypto.subtle.importKey('raw', te.encode(normalizeCode(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name:'PBKDF2', salt:te.encode('mercar-familia-v1'), iterations:150000, hash:'SHA-256' }, base, 512));
  const sk = bits.slice(0,32);
  const aes = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt','decrypt']);
  return { sk, pk:getPublicKey(sk), aes };
}

async function seal(aes, obj){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, aes, te.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12+ct.length); out.set(iv); out.set(ct,12); return b64(out);
}
async function open(aes, s){
  const u = unb64(s);
  return JSON.parse(td.decode(await crypto.subtle.decrypt({ name:'AES-GCM', iv:u.slice(0,12) }, aes, u.slice(12))));
}

export class FamilySync {
  constructor({ code, deviceId, deviceName, getState, onRemote, onStatus }){
    Object.assign(this, { code, deviceId, deviceName, getState, onRemote, onStatus });
    this.socks = new Map(); this.seen = new Set(); this.members = {}; this.lastTs = 0;
    this.pending = null; this.timer = null; this.stopped = false; this.lastRemote = 0; this.lastSent = 0; this.lastAck = 0;
  }
  async start(){
    this.keys = await deriveKeys(this.code);
    RELAYS.forEach(u => this.connect(u, 0));
    this._vis = () => { if (document.visibilityState === 'visible') RELAYS.forEach(u => { const s=this.socks.get(u); if (!s || s.readyState > 1) this.connect(u,0); }); };
    document.addEventListener('visibilitychange', this._vis);
    window.addEventListener('online', this._vis);
  }
  stop(){
    this.stopped = true; clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this._vis); window.removeEventListener('online', this._vis);
    this.socks.forEach(ws => { try{ ws.close(); }catch{} }); this.socks.clear(); this.status();
  }
  connected(){ return [...this.socks.values()].filter(w => w.readyState === 1).length; }
  status(){ this.onStatus?.({ relays:this.connected(), total:RELAYS.length, lastRemote:this.lastRemote, lastAck:this.lastAck, members:this.members }); }
  connect(url, tries){
    if (this.stopped) return;
    let ws; try { ws = new WebSocket(url); } catch { return; }
    this.socks.set(url, ws);
    ws.onopen = () => {
      tries = 0;
      ws.send(JSON.stringify(['REQ','m',{ kinds:[30078], authors:[this.keys.pk], limit:100 }]));
      if (this.lastEvent) ws.send(JSON.stringify(['EVENT', this.lastEvent]));
      this.status();
    };
    ws.onmessage = async m => {
      let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d[0] === 'EVENT' && d[2]) this.handle(d[2]);
      else if (d[0] === 'OK' && d[2]) { this.lastAck = Date.now(); this.status(); }
    };
    ws.onclose = () => {
      this.status();
      if (this.stopped || this.socks.get(url) !== ws) return;
      const wait = Math.min(30000, 1500 * 2 ** tries);
      setTimeout(() => { if (!this.stopped && document.visibilityState !== 'hidden') this.connect(url, tries+1); else if (!this.stopped) this.socks.delete(url); }, wait);
    };
    ws.onerror = () => {};
  }
  async handle(ev){
    if (ev.pubkey !== this.keys.pk || this.seen.has(ev.id)) return;
    this.seen.add(ev.id);
    let payload; try { payload = await open(this.keys.aes, ev.content); } catch { return; }
    const dev = payload.device || '?';
    const prev = this.members[dev];
    if (!prev || prev.at <= ev.created_at) this.members[dev] = { name: payload.name || 'Alguien', at: ev.created_at, me: dev === this.deviceId };
    if (dev !== this.deviceId) { this.lastRemote = Date.now(); this.onRemote?.(payload.state, payload.name); }
    this.status();
  }
  schedule(){ clearTimeout(this.timer); this.timer = setTimeout(() => this.publish(), 700); }
  async publish(){
    if (!this.keys) return;
    const now = Math.floor(Date.now()/1000);
    this.lastTs = Math.max(now, this.lastTs + 1);
    const content = await seal(this.keys.aes, { v:1, device:this.deviceId, name:this.deviceName, state:this.getState() });
    const ev = finalizeEvent({ kind:30078, created_at:this.lastTs, tags:[['d','mercar:'+this.deviceId]], content }, this.keys.sk);
    this.lastEvent = ev; this.seen.add(ev.id);
    this.members[this.deviceId] = { name:this.deviceName, at:this.lastTs, me:true };
    this.socks.forEach(ws => { if (ws.readyState === 1) ws.send(JSON.stringify(['EVENT', ev])); });
    this.lastSent = Date.now(); this.status();
  }
}
