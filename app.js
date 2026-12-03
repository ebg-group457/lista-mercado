import { STORES, PALETTE, COMMON, WORDS, UNITS } from './data.js';
import { FamilySync, normalizeCode } from './sync.js';

/* ================= estado ================= */
const KEY = 'mercar.v1', LKEY = 'mercar.local.v1';
const now = () => Date.now();
const uid = () => Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4);
const norm = s => (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let S = load(KEY, { items:{}, storeCfg:{}, customStores:{}, prefs:{} });
let L = load(LKEY, { view:'todas', theme:'dia', collapsed:{}, lastStore:'cualquiera', filterStore:null, deviceId:uid(), name:'', family:null });
if (L.view === 'tiendas' || L.view === 'junto') { L.view = 'todas'; }
function load(k, d){ try { return Object.assign(d, JSON.parse(localStorage.getItem(k)) || {}); } catch { return d; } }
function saveLocal(){ localStorage.setItem(LKEY, JSON.stringify(L)); }
function commit(){ prune(); localStorage.setItem(KEY, JSON.stringify(S)); sync?.schedule(); }

function prune(){ // borra lápidas viejas (45 días)
  const lim = now() - 45*864e5;
  for (const [id, it] of Object.entries(S.items)) if (it.deleted && it.updatedAt < lim) delete S.items[id];
}

/* ---- fusión: gana el cambio más reciente por ítem ---- */
function mergeInto(target, remote){
  let changed = false;
  for (const col of ['items','storeCfg','customStores','prefs']){
    const src = remote?.[col] || {}; target[col] ||= {};
    for (const [k, v] of Object.entries(src)){
      const cur = target[col][k];
      if (!cur || (v.updatedAt||0) > (cur.updatedAt||0)) { target[col][k] = v; changed = true; }
    }
  }
  return changed;
}

/* ================= tiendas ================= */
const allStores = () => [
  ...STORES,
  ...Object.values(S.customStores).filter(s => !s.deleted).map(s => ({...s, custom:true})),
];
const storeById = id => allStores().find(s => s.id === id) || STORES.at(-1);
const isHidden = id => !!S.storeCfg[id]?.hidden;
const visibleStores = () => allStores().filter(s => !isHidden(s.id));

function stamp(st, cls=''){
  const s = typeof st === 'string' ? storeById(st) : st;
  const style = `--bg:${s.bg};--fg:${s.fg};--bd:${s.bd||'transparent'}`;
  const label = s.custom ? esc(s.short || s.name) : s.short;
  return `<span class="stamp s-${s.custom?'custom':s.id} ${cls}" style="${style}" title="${esc(s.name)}">${label}</span>`;
}


/* ================= unidades ================= */
const UNIT_ALIAS = {};
for (const u of UNITS) if (u.id) for (const a of (u.alias||u.id).split(/\s+/)) UNIT_ALIAS[a] = u.id;
function unitById(id){ return UNITS.find(u => u.id === (id||'')) || UNITS[0]; }
function matchUnit(w){ return w ? (UNIT_ALIAS[norm(w)] || null) : null; }
function isOne(n){ return /^1([.,]0+)?$/.test(String(n).trim()); }
function formatQty(qty, unit){
  const n = String(qty||'').trim(), u = unit || '';
  if (!n && !u) return '';
  if (!u) return n;
  const def = unitById(u);
  const word = (!n || isOne(n) || !def.plural) ? (def.short || u) : def.plural;
  // si la cantidad vieja ya trae la unidad escrita, no la duplicamos
  const already = norm(n).endsWith(norm(def.short||u)) || (def.plural && norm(n).endsWith(norm(def.plural)));
  if (already) return n;
  return n ? `${n} ${word}` : word;
}
function displayQty(it){ return formatQty(it.qty, it.unit); }
function parseQtyUnit(text){
  const t = (text||'').trim(); if (!t) return null;
  const m = t.match(/^(\d+[.,]?\d*)\s*([a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]+)$/);
  if (!m) return null;
  const u = matchUnit(m[2]); if (!u) return null;
  return { qty:m[1], unit:u };
}
function splitQtyUnit(qty, unit){
  // parte un string viejo tipo "2 kg" o "1 libra" para el editor
  if (unit){
    const p = parseQtyUnit(String(qty||'').trim());
    if (p) return p;
    return { qty: String(qty||'').trim(), unit };
  }
  const p = parseQtyUnit(String(qty||'').trim());
  return p || { qty: String(qty||'').trim(), unit:'' };
}

/* ================= preferencias por producto ================= */
const COMMON_MAP = new Map(COMMON.map(([n, st]) => [norm(n), { name:n, store:st }]));
function prefFor(name){
  const k = norm(name); if (!k) return null;
  const p = S.prefs[k]; if (p && !isHidden(p.store)) return { store:p.store, learned:true, count:p.count||1 };
  const singular = k.replace(/(es|s)$/,'');
  for (const [kk, v] of Object.entries(S.prefs)) if (kk.replace(/(es|s)$/,'') === singular && !isHidden(v.store)) return { store:v.store, learned:true, count:v.count||1 };
  const c = COMMON_MAP.get(k); if (c && c.store !== 'cualquiera') return { store:c.store, learned:false };
  return null;
}
function learn(name, store){
  const k = norm(name); if (!k) return;
  const p = S.prefs[k];
  S.prefs[k] = { name, store, count: (p && p.store === store ? (p.count||1)+1 : 1), updatedAt: now() };
}

/* ================= render ================= */
const $ = s => document.querySelector(s);
const listEl = $('#list');
const STRIKE = `<svg class="strike" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M1 9 C 14 6, 26 10, 40 7.5 S 66 6.5, 78 8 S 94 7, 99 6"/></svg>`;
const TICK = `<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><path class="box" d="M5 6.5 C 11 5, 19 5.5, 25 5.2 C 25.6 12, 25.2 19, 24.8 25 C 18 25.6, 11 25.3, 5.4 24.8 C 4.8 18, 5.2 12, 5 6.5 Z"/><path class="chk" d="M8.5 15.5 L 13.5 21 L 27 4"/></svg>`;

const live = () => Object.values(S.items).filter(i => !i.deleted);

function itemHTML(it, fresh){
  const who = L.family && it.by && it.by !== L.name ? `<span class="who">· ${esc(it.by)}</span>` : '';
  return `<li class="item ${it.done?'is-done':''} ${fresh?'pop':''}" data-id="${it.id}">
    <div class="bin">BORRAR</div>
    <div class="row">
      <button class="tick" type="button" aria-label="${it.done?'Desmarcar':'Marcar'} ${esc(it.name)}">${TICK}</button>
      <div class="txt"><span class="nm">${esc(it.name)}${STRIKE}</span>${displayQty(it)?`<span class="qtyb">${esc(displayQty(it))}</span>`:''}${who}</div>
      <button class="stamp-btn" type="button" data-act="edit" aria-label="Cambiar tienda" style="border:0;background:none;padding:4px">${stamp(it.store)}</button>
    </div></li>`;
}

let freshId = null;
function filteredStore(){
  if (L.view !== 'tienda') return null;
  const id = L.filterStore || pick || L.lastStore || 'cualquiera';
  return visibleStores().find(s => s.id === id) || storeById(id);
}
function renderStoreHead(){
  const el = $('#storeHead');
  const st = filteredStore();
  if (!st){ el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.style.setProperty('--bg', st.bg === 'transparent' ? '#8B7355' : st.bg);
  el.style.setProperty('--fg', st.fg);
  const items = live().filter(i => i.store === st.id);
  const pend = items.filter(i => !i.done).length, done = items.filter(i => i.done).length;
  const meta = items.length ? (pend ? `${pend} ${pend===1?'falta':'faltan'}` + (done?` · ${done} en la bolsa`:'') : 'todo comprado') : 'nada anotado todavía';
  const stampTxt = (st.short||st.name).replace(/<[^>]+>/g,'').trim();
  const title = stampTxt.toLowerCase() === st.name.toLowerCase() ? 'Solo esta tienda' : st.name;
  el.innerHTML = `${stamp(st,'lg')}<div class="sh-text"><span class="sh-name">${esc(title)}</span><span class="sh-meta">${meta}</span></div>
    <button type="button" class="sh-all" id="shAll">Toda la lista</button>`;
  el.querySelector('#shAll').onclick = () => goTodas();
}
function goTodas(){
  L.view = 'todas'; L.filterStore = null; saveLocal(); render(); buzz(5);
}
function goTienda(id, {focus=false, auto=false}={}){
  setPick(id, auto);
  L.lastStore = id;
  L.view = 'tienda';
  L.filterStore = id;
  saveLocal(); render(); updateHint(); buzz(6);
  if (focus) nameIn.focus({ preventScroll:true });
}
function render(){
  const before = new Map([...listEl.querySelectorAll('.item')].map(el => [el.dataset.id, el.getBoundingClientRect().top]));
  const all = live();
  const stFilt = filteredStore();
  const items = stFilt ? all.filter(i => i.store === stFilt.id) : all;
  const pending = items.filter(i => !i.done).sort((a,b) => a.createdAt - b.createdAt);
  const done = items.filter(i => i.done).sort((a,b) => (b.doneAt||0) - (a.doneAt||0));
  let h = '';
  if (!items.length){
    h = stFilt
      ? `<div class="empty">Nada anotado para <b>${esc(stFilt.name)}</b>.<br>Escríbalo abajo y queda en esta tienda.</div>`
      : `<div class="empty">La lista está limpia.<br>Escriba abajo lo que <b>hace falta</b>,<br>escoja la tienda y listo.</div>`;
  } else if (L.view === 'tienda'){
    if (pending.length) h += `<section class="sec"><ul class="items">${pending.map(i => itemHTML(i, i.id===freshId)).join('')}</ul></section>`;
  } else {
    const order = allStores();
    for (const st of order){
      const its = pending.filter(i => i.store === st.id);
      if (!its.length) continue;
      const col = L.collapsed[st.id] ? 1 : 0;
      h += `<section class="sec" data-store="${st.id}" data-collapsed="${col}">
        <div class="sec-h"><button class="chev" data-act="collapse" aria-label="Plegar"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg></button>
          <span data-act="filter" style="display:contents">${stamp(st,'lg')}</span>${st.custom && (st.short||'') !== st.name ? `<span class="sec-name" data-act="filter">${esc(st.name)}</span>` : ''}<span class="leader" data-act="filter"></span>
          <span class="count" data-act="filter">${its.length} ${its.length===1?'falta':'faltan'}</span>
          <button class="add-here" data-act="addhere" aria-label="Ver ${esc(st.name)}"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>
        <ul class="items">${its.map(i => itemHTML(i, i.id===freshId)).join('')}</ul></section>`;
    }
  }
  if (items.length && !pending.length) h += `<div class="empty" style="padding-top:0">¡Todo comprado${stFilt?` en ${esc(stFilt.name)}`:''}! <b>Bien mercado.</b></div>`;
  if (done.length){
    const col = L.collapsed.__done ? 1 : 0;
    h += `<section class="sec done-sec" data-store="__done" data-collapsed="${col}">
      <div class="sec-h"><button class="chev" data-act="collapse" aria-label="Plegar"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg></button>
      <span class="sec-name" data-act="collapse">En la bolsa · ${done.length}</span><span class="leader" data-act="collapse" style="border:0"></span>
      <button class="clear-btn" data-act="clear">Limpiar</button></div>
      <ul class="items">${done.map(i => itemHTML(i)).join('')}</ul></section>`;
  }
  listEl.innerHTML = h;
  freshId = null;
  renderStoreHead();
  // FLIP: los ítems se deslizan a su nuevo puesto
  listEl.querySelectorAll('.item').forEach(el => {
    const t0 = before.get(el.dataset.id); if (t0 == null) return;
    const dy = t0 - el.getBoundingClientRect().top; if (!dy) return;
    const row = el.querySelector('.row');
    row.animate([{ transform:`translateY(${dy}px)` }, { transform:'none' }], { duration:340, easing:'cubic-bezier(.2,.8,.2,1)' });
  });
  const allPend = all.filter(i => !i.done).length;
  $('#tally').textContent = stFilt
    ? (items.length ? (pending.length ? `faltan ${pending.length}` : 'listo') : '')
    : (all.length ? (allPend ? `faltan ${allPend}` : 'todo listo') : '');
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.view === L.view)));
}

/* ================= selector de tienda (composer) ================= */
let pick = L.lastStore, pickAuto = false;
function renderPick(){
  const vs = visibleStores();
  if (!vs.find(s => s.id === pick)) pick = 'cualquiera';
  $('#pickRow').innerHTML = vs.map(s => `<button type="button" class="pick" role="radio" aria-checked="${s.id===pick}" data-store="${s.id}">${stamp(s)}</button>`).join('');
}
function setPick(id, auto=false){
  pick = id; pickAuto = auto;
  document.querySelectorAll('#pickRow .pick').forEach(b => b.setAttribute('aria-checked', String(b.dataset.store === id)));
  const b = document.querySelector(`#pickRow .pick[data-store="${id}"]`);
  b?.scrollIntoView({ inline:'center', block:'nearest', behavior:'smooth' });
}
$('#pickRow').addEventListener('click', e => {
  const b = e.target.closest('.pick'); if (!b) return;
  goTienda(b.dataset.store, { focus:true });
});

/* ================= escribir rápido ================= */
const nameIn = $('#name'), qtyIn = $('#qty');
let unitSel = '';
function setUnit(id, {render=true}={}){
  unitSel = id || '';
  const def = unitById(unitSel);
  $('#unitLbl').textContent = unitSel ? def.short : 'medida';
  $('#unitBtn').classList.toggle('has-unit', !!unitSel);
  if (render && !$('#unitPop').hidden) renderUnitPop();
}
function renderUnitPop(){
  $('#unitPop').innerHTML = UNITS.map(u => `<button type="button" class="unit-opt" role="option" data-unit="${u.id}" aria-selected="${(u.id||'')===unitSel}">${esc(u.id?u.short:u.label)}${u.id?`<small>${esc(u.label)}</small>`:''}</button>`).join('');
}
function toggleUnitPop(open){
  const pop = $('#unitPop');
  const show = open==null ? pop.hidden : open;
  pop.hidden = !show;
  $('#unitBtn').setAttribute('aria-expanded', String(!!show));
  if (show) renderUnitPop();
}
$('#unitBtn').addEventListener('click', e => { e.preventDefault(); toggleUnitPop(); });
$('#unitPop').addEventListener('click', e => {
  const b = e.target.closest('.unit-opt'); if (!b) return;
  setUnit(b.dataset.unit); toggleUnitPop(false); buzz(5);
});
document.addEventListener('pointerdown', e => {
  if ($('#unitPop').hidden) return;
  if (!e.target.closest('#unitPop') && !e.target.closest('#unitBtn')) toggleUnitPop(false);
}, true);

function takeQtyFromText(text){
  // "2 kg arroz", "2kg arroz", "2 arroz", "2 kg"
  const m = (text||'').trim().match(/^(\d+[.,]?\d*)(?:\s*([a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]+))?(?:\s+(.+))?$/);
  if (!m) return null;
  const u = m[2] ? matchUnit(m[2]) : '';
  let name;
  if (m[2] && !u) name = [m[2], m[3]].filter(Boolean).join(' '); // "2 arroz"
  else name = (m[3]||'').trim();
  if (!name) return null; // solo "2" o "2 kg" en el campo del producto
  return { qty:m[1], unit:u||'', name };
}
function parseLine(raw, {fill=false}={}){
  let name = raw.trim(), qty = qtyIn.value.trim(), unit = unitSel;
  const fromBox = parseQtyUnit(qty);
  if (fromBox){ qty = fromBox.qty; unit = fromBox.unit; }
  const fromName = takeQtyFromText(name);
  if (fromName){ name = fromName.name; qty = fromName.qty; if (fromName.unit) unit = fromName.unit; }
  const m2 = name.match(/^(.+?)\s*x\s*(\d+[.,]?\d*)\s*([a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]+)?$/i);
  if (m2 && !qtyIn.value.trim()){
    name = m2[1]; qty = m2[2]; if (m2[3] && matchUnit(m2[3])) unit = matchUnit(m2[3]);
  }
  if (fill && fromName){
    const cur = qtyIn.value.trim();
    if (!cur || cur === fromName.qty){
      qtyIn.value = fromName.qty;
      if (fromName.unit) setUnit(fromName.unit);
    }
  }
  return { name, qty, unit };
}
function updateHint(){
  const { name } = parseLine(nameIn.value);
  const hint = $('#hint');
  const p = prefFor(name);
  if (name && p && p.learned && p.store === pick){ hint.hidden = false; hint.innerHTML = `Ustedes siempre compran <b>${esc(name)}</b> en <b>${esc(storeById(p.store).name)}</b>.`; }
  else if (name && p && !p.learned && p.store === pick && pickAuto){ hint.hidden = false; hint.innerHTML = `Sugerido: <b>${esc(storeById(p.store).name)}</b>. Toque otra tienda si prefiere.`; }
  else hint.hidden = true;
}
function suggestions(q){
  const k = norm(q); if (!k) return [];
  const seen = new Set(live().filter(i => !i.done).map(i => norm(i.name)));
  const pool = new Map();
  for (const [kk, p] of Object.entries(S.prefs)) pool.set(kk, { name:p.name, store:p.store, w: 3 + (p.count||1) });
  for (const [kk, c] of COMMON_MAP) if (!pool.has(kk)) pool.set(kk, { name:c.name, store:c.store, w:1 });
  return [...pool.entries()].filter(([kk]) => !seen.has(kk) && kk !== k && (kk.startsWith(k) || kk.includes(' '+k) || (k.length > 2 && kk.includes(k))))
    .sort((a,b) => (b[0].startsWith(k) - a[0].startsWith(k)) || b[1].w - a[1].w || a[0].length - b[0].length).slice(0, 8).map(e => e[1]);
}
function renderSuggest(){
  const { name } = parseLine(nameIn.value);
  const sg = suggestions(name), box = $('#suggest');
  if (!sg.length){ box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = sg.map(s => `<button type="button" class="sg" data-name="${esc(s.name)}">${s.store!=='cualquiera'?stamp(s.store):''}${esc(s.name)}</button>`).join('');
}
nameIn.addEventListener('input', () => {
  const { name } = parseLine(nameIn.value, { fill:true });
  if (L.view !== 'tienda'){
    const p = prefFor(name);
    if (p) setPick(p.store, true); else if (pickAuto) setPick(L.lastStore, false);
  }
  renderSuggest(); updateHint();
});
qtyIn.addEventListener('input', () => {
  const p = parseQtyUnit(qtyIn.value);
  if (p){ qtyIn.value = p.qty; setUnit(p.unit); }
});
qtyIn.addEventListener('blur', () => {
  const p = parseQtyUnit(qtyIn.value);
  if (p){ qtyIn.value = p.qty; setUnit(p.unit); }
});
$('#suggest').addEventListener('pointerdown', e => e.preventDefault()); // no cierre el teclado
$('#suggest').addEventListener('click', e => {
  const b = e.target.closest('.sg'); if (!b) return;
  nameIn.value = b.dataset.name; nameIn.dispatchEvent(new Event('input')); addFromComposer();
});
$('#composer').addEventListener('submit', e => { e.preventDefault(); addFromComposer(); });

function addFromComposer(){
  const { name, qty, unit } = parseLine(nameIn.value, { fill:true });
  if (!name){ nameIn.focus(); return; }
  const dest = (L.view === 'tienda' && (L.filterStore || pick)) || pick;
  const k = norm(name);
  const dup = live().find(i => !i.done && norm(i.name) === k && i.store === dest);
  if (dup){
    if (qty){ dup.qty = qty; dup.unit = unit || ''; }
    dup.updatedAt = now(); freshId = dup.id;
    toast(`«${name}» ya estaba en la lista`);
  } else {
    const it = { id:uid(), name, qty, unit: unit||'', store:dest, done:false, createdAt:now(), updatedAt:now(), by:L.name||'' };
    S.items[it.id] = it; freshId = it.id;
  }
  learn(name, dest);
  const nid = freshId;
  commit(); render();
  nameIn.value = ''; qtyIn.value = ''; setUnit(''); $('#suggest').hidden = true; $('#hint').hidden = true;
  if (L.view !== 'tienda' && pickAuto) setPick(L.lastStore, false);
  buzz(8);
  nameIn.focus({ preventScroll:true });
  requestAnimationFrame(() => listEl.querySelector(`.item[data-id="${nid}"]`)?.scrollIntoView({ block:'nearest', behavior:'smooth' }));
}

/* ================= marcar / deshacer ================= */
let undoStack = [];
function snapshot(ids){ return ids.map(id => JSON.parse(JSON.stringify(S.items[id]))); }
function pushUndo(label, ids){ undoStack.push(snapshot(ids)); if (undoStack.length > 20) undoStack.shift(); toast(label, true); }
function undo(){
  const snap = undoStack.pop(); if (!snap) return;
  for (const it of snap){ S.items[it.id] = { ...it, updatedAt: now() }; }
  commit(); render(); hideToast(); buzz(10);
}

function toggle(id, el){
  const it = S.items[id]; if (!it) return;
  if (!it.done){
    pushUndo(`Tachado: ${it.name}`, [id]);
    el?.classList.add('striking'); buzz(14);
    setTimeout(() => { it.done = true; it.doneAt = now(); it.updatedAt = now(); commit(); render(); }, 520);
  } else {
    pushUndo(`De vuelta a la lista: ${it.name}`, [id]);
    it.done = false; it.doneAt = null; it.updatedAt = now(); freshId = id; commit(); render(); buzz(8);
  }
}
function removeItem(id){
  const it = S.items[id]; if (!it) return;
  pushUndo(`Borrado: ${it.name}`, [id]);
  it.deleted = true; it.updatedAt = now(); commit(); render(); buzz(12);
}
function clearDone(){
  const st = filteredStore();
  const ids = live().filter(i => i.done && (!st || i.store === st.id)).map(i => i.id); if (!ids.length) return;
  pushUndo(`Se limpiaron ${ids.length} comprados`, ids);
  ids.forEach(id => { S.items[id].deleted = true; S.items[id].updatedAt = now(); });
  commit(); render();
}

/* ---- toques y deslizar para borrar ---- */
let drag = null;
listEl.addEventListener('pointerdown', e => {
  const li = e.target.closest('.item'); if (!li || e.target.closest('[data-act]')) return;
  drag = { li, id:li.dataset.id, x:e.clientX, y:e.clientY, dx:0, active:false, pid:e.pointerId, t:now() };
});
listEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active){
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)){ drag = null; return; }
    if (dx < -12 && Math.abs(dx) > Math.abs(dy)){ drag.active = true; drag.li.classList.add('swiping'); try{ drag.li.setPointerCapture(e.pointerId); }catch{} }
    else return;
  }
  drag.dx = Math.min(0, dx);
  drag.li.querySelector('.row').style.transform = `translateX(${drag.dx}px) rotate(${drag.dx/180}deg)`;
});
const endDrag = e => {
  if (!drag) return;
  const d = drag; drag = null;
  const row = d.li.querySelector('.row');
  if (!d.active){
    if (now() - d.t < 600 && e.type === 'pointerup') toggle(d.id, d.li);
    return;
  }
  const w = d.li.offsetWidth;
  if (d.dx < -w * 0.38){
    row.animate([{ transform:row.style.transform }, { transform:`translateX(${-w}px)` }], { duration:160, easing:'ease-in' }).onfinish = () => removeItem(d.id);
  } else {
    row.animate([{ transform:row.style.transform }, { transform:'none' }], { duration:220, easing:'cubic-bezier(.2,1.3,.4,1)' });
    row.style.transform = ''; d.li.classList.remove('swiping');
  }
};
listEl.addEventListener('pointerup', endDrag);
listEl.addEventListener('pointercancel', endDrag);
listEl.addEventListener('contextmenu', e => { const li = e.target.closest('.item'); if (li){ e.preventDefault(); drag = null; editSheet(li.dataset.id); } });

listEl.addEventListener('click', e => {
  if (e.detail === 0 && e.target.closest('.tick')){ const li = e.target.closest('.item'); toggle(li.dataset.id, li); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'edit') editSheet(a.closest('.item').dataset.id);
  else if (act === 'collapse'){ const st = a.closest('.sec').dataset.store; L.collapsed[st] = !L.collapsed[st]; saveLocal(); render(); }
  else if (act === 'filter' || act === 'addhere'){ const st = a.closest('.sec').dataset.store; goTienda(st, { focus: act==='addhere' }); }
  else if (act === 'clear') clearDone();
});

/* ================= toast ================= */
let toastT;
function toast(txt, withUndo=false){
  $('#toastTxt').textContent = txt; $('#toastUndo').hidden = !withUndo; $('#toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(hideToast, 4500);
}
function hideToast(){ $('#toast').hidden = true; }
$('#toastUndo').addEventListener('click', undo);

const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };

/* ================= hojas ================= */
function openSheet(html, onMount){
  $('#sheetInner').innerHTML = `<button class="sheet-x" type="button" aria-label="Cerrar" data-close>×</button>` + html;
  $('#sheetInner').querySelector('[data-close]').onclick = closeSheet; $('#sheet').hidden = false; $('#scrim').hidden = false;
  onMount?.($('#sheetInner'));
}
function closeSheet(){ $('#sheet').hidden = true; $('#scrim').hidden = true; }
$('#scrim').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function editSheet(id){
  const it = S.items[id]; if (!it) return;
  let st = it.store;
  let parsed = splitQtyUnit(it.qty, it.unit);
  let eUnit = parsed.unit || '';
  openSheet(`<h2>Editar</h2>
    <label for="eName">Producto</label><input class="field" id="eName" value="${esc(it.name)}" maxlength="60">
    <label>Cantidad</label><div class="e-qtyrow"><input class="field" id="eQty" value="${esc(parsed.qty)}" placeholder="ej. 2" maxlength="8" inputmode="decimal">
      <select class="field" id="eUnit" aria-label="Unidad">${UNITS.map(u => `<option value="${u.id}" ${u.id===eUnit?'selected':''}>${esc(u.id? (u.label):'Sin unidad')}</option>`).join('')}</select></div>
    <label>Comprar en</label><div class="grid-stamps" id="eStores">${visibleStores().map(s => `<button type="button" class="pick" role="radio" aria-checked="${s.id===st}" data-store="${s.id}">${stamp(s,'lg')}</button>`).join('')}</div>
    <div class="btn-row"><button class="btn danger" id="eDel">Borrar</button><button class="btn primary" id="eSave">Guardar</button></div>`, root => {
    root.querySelector('#eStores').addEventListener('click', e => {
      const b = e.target.closest('.pick'); if (!b) return; st = b.dataset.store;
      root.querySelectorAll('#eStores .pick').forEach(x => x.setAttribute('aria-checked', String(x === b))); buzz(6);
    });
    root.querySelector('#eQty').addEventListener('input', ev => {
      const p = parseQtyUnit(ev.target.value);
      if (p){ ev.target.value = p.qty; root.querySelector('#eUnit').value = p.unit; }
    });
    root.querySelector('#eDel').onclick = () => { closeSheet(); removeItem(id); };
    root.querySelector('#eSave').onclick = () => {
      const name = root.querySelector('#eName').value.trim(); if (!name) return;
      let qty = root.querySelector('#eQty').value.trim();
      let unit = root.querySelector('#eUnit').value;
      const p = parseQtyUnit(qty); if (p){ qty = p.qty; unit = p.unit; }
      pushUndo(`Editado: ${name}`, [id]);
      Object.assign(it, { name, qty, unit, store: st, updatedAt: now() });
      learn(name, st); commit(); closeSheet(); render();
    };
  });
}

function menuSheet(){
  const fam = L.family ? `Familia: ${L.family.label||'conectada'}` : 'Crear o unirse';
  openSheet(`<h2>Mercar</h2><ul class="menu-list">
    <li><button data-m="fam">Lista familiar en línea <small>${esc(fam)}</small></button></li>
    <li><button data-m="stores">Mis tiendas <small>mostrar, ocultar, añadir</small></button></li>
    <li><button data-m="share">Mandar la lista por WhatsApp <small>como texto</small></button></li>
    <li><button data-m="theme">Modo ${L.theme==='noche'?'día':'noche'}</button></li>
    <li><button data-m="clear">Limpiar</button></li>
  </ul><p class="small-note">Las insignias de tiendas son dibujos propios con los colores de cada cadena; no son logos oficiales.</p>`, root => {
    root.querySelector('.menu-list').addEventListener('click', e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
      if (m === 'fam') familySheet();
      else if (m === 'stores') storesSheet();
      else if (m === 'share'){ closeSheet(); shareText(); }
      else if (m === 'theme'){ L.theme = L.theme === 'noche' ? 'dia' : 'noche'; saveLocal(); applyTheme(); closeSheet(); }
      else if (m === 'clear'){ closeSheet(); clearDone(); }
    });
  });
}
$('#menuBtn').addEventListener('click', menuSheet);

function storesSheet(){
  let color = 0;
  const draw = () => openSheet(`<h2>Mis tiendas</h2><p>Oculte las que no usa; las ocultas no salen al anotar.</p>
    <ul class="store-rows">${allStores().map(s => `<li>${stamp(s)}<span class="nmx">${esc(s.name)}</span>
      ${s.custom?`<button class="btn danger" style="height:36px;padding:0 10px;font-size:13px" data-del="${s.id}">Quitar</button>`:''}
      ${s.id==='cualquiera'?'':`<button class="switch" role="switch" aria-checked="${!isHidden(s.id)}" data-tg="${s.id}" aria-label="Mostrar ${esc(s.name)}"></button>`}</li>`).join('')}</ul>
    <label for="nsName">Añadir otra tienda</label><input class="field" id="nsName" placeholder="ej. Surtimax, Justo & Bueno, La 14" maxlength="22">
    <label>Color</label><div class="swatches" id="nsCol">${PALETTE.map((p,i) => `<button type="button" class="swatch" role="radio" aria-checked="${i===color}" data-i="${i}" style="background:${p[0]}"></button>`).join('')}</div>
    <div class="btn-row"><button class="btn primary full" id="nsAdd">Añadir tienda</button></div>`, root => {
      root.querySelector('.store-rows').addEventListener('click', e => {
        const tg = e.target.closest('[data-tg]'), del = e.target.closest('[data-del]');
        if (tg){ const id = tg.dataset.tg; S.storeCfg[id] = { hidden: !isHidden(id), updatedAt: now() }; commit(); renderPick(); draw(); }
        if (del){ const id = del.dataset.del; S.customStores[id] = { ...S.customStores[id], deleted:true, updatedAt:now() };
          live().filter(i => i.store === id).forEach(i => { i.store = 'cualquiera'; i.updatedAt = now(); }); commit(); renderPick(); render(); draw(); }
      });
      root.querySelector('#nsCol').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (!b) return; color = +b.dataset.i; root.querySelectorAll('.swatch').forEach(x => x.setAttribute('aria-checked', String(x===b))); });
      root.querySelector('#nsAdd').onclick = () => {
        const name = root.querySelector('#nsName').value.trim(); if (!name) return;
        const id = 'c-' + uid(); const [bg, fg] = PALETTE[color];
        S.customStores[id] = { id, name, short: name.length > 11 ? name.slice(0, 10) + '.' : name, bg, fg, updatedAt: now() };
        commit(); renderPick(); draw();
      };
    });
  draw();
}

function shareText(){
  const items = live().filter(i => !i.done);
  if (!items.length){ toast('No hay nada pendiente'); return; }
  let t = '*Lista del mercado*\n';
  for (const s of allStores()){
    const its = items.filter(i => i.store === s.id); if (!its.length) continue;
    t += `\n*${s.name}*\n` + its.map(i => `▢ ${i.name}${displayQty(i)?` (${displayQty(i)})`:''}`).join('\n') + '\n';
  }
  if (navigator.share) navigator.share({ text:t }).catch(()=>{});
  else window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
}

/* ================= familia ================= */
let sync = null, famStatus = { relays:0, total:0, members:{} };
function newCode(){
  const r = new Uint32Array(4); crypto.getRandomValues(r);
  const w = i => WORDS[r[i] % WORDS.length];
  return `${w(0)}-${w(1)}-${w(2)}-${String(r[3] % 10000).padStart(4,'0')}`;
}
const famLink = code => location.origin + location.pathname + '#familia=' + code;

async function startFamily(code, label){
  sync?.stop();
  L.family = { code: normalizeCode(code), label: label || L.family?.label || 'Familia' }; saveLocal();
  sync = new FamilySync({
    code: L.family.code, deviceId: L.deviceId, deviceName: L.name || 'Alguien',
    getState: () => S,
    onRemote: remote => { if (mergeInto(S, remote)){ localStorage.setItem(KEY, JSON.stringify(S)); render(); renderPick(); sync.schedule(); } },
    onStatus: st => { famStatus = st; paintPill(); if (!$('#sheet').hidden && $('#famLive')) paintFamLive(); },
  });
  await sync.start();
  sync.schedule();
  paintPill();
}
function leaveFamily(){ sync?.stop(); sync = null; L.family = null; saveLocal(); paintPill(); }

function paintPill(){
  const p = $('#famPill');
  if (!L.family){ p.dataset.st = 'none'; $('#famPillTxt').textContent = 'Solo este celular'; return; }
  const on = famStatus.relays > 0 && navigator.onLine;
  const n = Object.keys(famStatus.members||{}).length;
  p.dataset.st = on ? 'on' : 'off';
  $('#famPillTxt').textContent = on ? `En familia${n>1?` · ${n}`:''}` : 'Familia · sin señal';
}
$('#famPill').addEventListener('click', familySheet);

const ago = t => { if (!t) return '—'; const s = Math.round((Date.now() - t*1000)/1000); return s < 60 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s/60)} min` : s < 86400 ? `hace ${Math.round(s/3600)} h` : `hace ${Math.round(s/86400)} d`; };
function paintFamLive(){
  const el = $('#famLive'); if (!el) return;
  const on = famStatus.relays > 0 && navigator.onLine;
  const mem = Object.entries(famStatus.members||{}).sort((a,b) => b[1].at - a[1].at);
  el.innerHTML = `<div class="status-line" data-st="${on?'on':'off'}"><span class="dot"></span>${on ? `En línea · ${famStatus.relays} de ${famStatus.total} servidores` : 'Sin señal: se guarda en el celular y se manda al volver'}</div>
    <label>Quiénes están usando la lista</label>
    <ul class="members">${mem.length ? mem.map(([d,m]) => `<li>${esc(m.name)}${m.me?' (usted)':''}<span>${ago(m.at)}</span></li>`).join('') : '<li>Buscando…</li>'}</ul>`;
}

function familySheet(){
  if (!L.family){
    openSheet(`<h2>Lista familiar</h2>
      <p>Todos en la casa ven y anotan en la misma lista, en tiempo real. Sin cuentas ni correos: basta un código.</p>
      <label for="fName">¿Cómo le decimos a usted?</label><input class="field" id="fName" value="${esc(L.name)}" placeholder="ej. Angel, Mamá, Sofi" maxlength="16">
      <div class="btn-row"><button class="btn primary full" id="fNew">Crear lista familiar</button></div>
      <label for="fCode" style="margin-top:22px">¿Ya le pasaron un código?</label><input class="field" id="fCode" placeholder="guayaba-tinto-arepa-1234" autocapitalize="off">
      <div class="btn-row"><button class="btn full" id="fJoin">Unirme</button></div>
      <p class="small-note">Lo que ya tenga en esta lista se suma a la de la familia.</p>`, root => {
      const nm = () => { const v = root.querySelector('#fName').value.trim(); if (!v){ root.querySelector('#fName').focus(); toast('Escriba su nombre primero'); return null; } L.name = v; saveLocal(); return v; };
      root.querySelector('#fNew').onclick = async () => { if (!nm()) return; const c = newCode(); await startFamily(c, 'Familia'); familySheet(); };
      root.querySelector('#fJoin').onclick = async () => { if (!nm()) return; const c = normalizeCode(root.querySelector('#fCode').value); if (c.split('-').length < 3){ toast('Ese código no parece completo'); return; } await startFamily(c, 'Familia'); familySheet(); };
    });
  } else {
    openSheet(`<h2>Lista familiar</h2>
      <div class="code-card"><div class="code">${esc(L.family.code)}</div><small>Código de la familia · quien lo tenga puede ver y editar la lista</small></div>
      <div class="btn-row"><button class="btn primary" id="fShare">Invitar por WhatsApp</button><button class="btn" id="fCopy">Copiar</button></div>
      <div id="famLive" style="margin-top:14px"></div>
      <label for="fName2">Su nombre en la lista</label><input class="field" id="fName2" value="${esc(L.name)}" maxlength="16">
      <div class="btn-row"><button class="btn danger full" id="fLeave">Salir de la familia (la lista queda en este celular)</button></div>`, root => {
      paintFamLive();
      const link = famLink(L.family.code);
      const msg = `Únase a nuestra lista del mercado en Mercar: ${link}\n(código: ${L.family.code})`;
      root.querySelector('#fShare').onclick = () => { if (navigator.share) navigator.share({ text: msg }).catch(()=>{}); else window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank'); };
      root.querySelector('#fCopy').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Enlace copiado'); } catch { toast(link); } };
      root.querySelector('#fName2').onchange = e => { L.name = e.target.value.trim() || L.name; saveLocal(); if (sync){ sync.deviceName = L.name; sync.schedule(); } };
      root.querySelector('#fLeave').onclick = () => { leaveFamily(); closeSheet(); toast('Salió de la lista familiar'); };
    });
  }
}

/* ================= arranque ================= */
function applyTheme(){ document.documentElement.dataset.theme = L.theme; document.querySelector('meta[name=theme-color]').content = L.theme === 'noche' ? '#6E2816' : '#B5482F'; }
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  const v = t.dataset.view;
  if (v === 'todas') goTodas();
  else goTienda(L.filterStore || pick || L.lastStore || 'cualquiera');
}));
window.addEventListener('storage', e => { if (e.key === KEY){ S = load(KEY, { items:{}, storeCfg:{}, customStores:{}, prefs:{} }); render(); } });
window.addEventListener('online', paintPill); window.addEventListener('offline', paintPill);

applyTheme(); renderPick(); render(); paintPill(); saveLocal();

// enlace de invitación: #familia=codigo
const hm = location.hash.match(/familia=([a-z0-9-]+)/i);
if (hm){
  history.replaceState(null, '', location.pathname);
  const code = normalizeCode(hm[1]);
  if (!L.family || L.family.code !== code){
    openSheet(`<h2>Lo invitaron a una lista</h2><p>Código <b>${esc(code)}</b>. Al unirse, verá y editará la lista de la familia.</p>
      <label for="jName">¿Cómo le decimos a usted?</label><input class="field" id="jName" value="${esc(L.name)}" placeholder="ej. Mamá" maxlength="16">
      <div class="btn-row"><button class="btn" id="jNo">Ahora no</button><button class="btn primary" id="jYes">Unirme</button></div>`, root => {
      root.querySelector('#jNo').onclick = closeSheet;
      root.querySelector('#jYes').onclick = async () => { const v = root.querySelector('#jName').value.trim(); if (!v){ toast('Escriba su nombre'); return; } L.name = v; saveLocal(); await startFamily(code); familySheet(); };
    });
  }
} else if (L.family) startFamily(L.family.code, L.family.label);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(()=>{});

// para pruebas / capturas
window.__mercar = { get S(){ return S; }, get L(){ return L; }, render, startFamily };
