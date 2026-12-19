import { STORES, PALETTE, COMMON, WORDS, UNITS, SECTIONS, classify } from './data.js';
import { FamilySync, normalizeCode } from './sync.js';

/* ================= estado ================= */
const KEY = 'mercar.v1', LKEY = 'mercar.local.v1';
const now = () => Date.now();
const uid = () => Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4);
const norm = s => (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const AZ = new Intl.Collator('es-CO', { sensitivity:'base', numeric:true });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let S = load(KEY, { items:{}, storeCfg:{}, customStores:{}, customUnits:{}, sectionPrefs:{}, prefs:{}, lists:null, currentId:null });
S.customUnits ||= {}; S.sectionPrefs ||= {};
let L = load(LKEY, { view:'todas', theme:'dia', collapsed:{}, lastStore:'cualquiera', filterStore:null, storeOrder:null, deviceId:uid(), name:'', family:null });
if (L.view === 'tiendas' || L.view === 'junto') { L.view = 'todas'; }
function load(k, d){ try { return Object.assign(d, JSON.parse(localStorage.getItem(k)) || {}); } catch { return d; } }
function saveLocal(){ localStorage.setItem(LKEY, JSON.stringify(L)); }

/* Varias listas con nombre. Cada una puede tener su propio código de familia.
   prefs, tiendas visibles y tiendas propias son comunes a todas. */
/* v11: una sola lista «Ahora» (kind 'now', la del mercado de hoy) y listas base (kind 'base', con nombre). */
const isNow = l => l?.kind === 'now';
function visibleLists(){ return Object.values(S.lists||{}).filter(l => !l.deleted).sort((a,b) => (isNow(b) - isNow(a)) || (a.createdAt||0) - (b.createdAt||0)); }
function nowList(){ return visibleLists().find(isNow); }
function lname(l){ return !l ? 'Ahora' : isNow(l) ? 'Ahora' : (l.name || 'Lista'); }
function ensureNow(){
  const n = nowList(); if (n) return n;
  const id = uid();
  S.lists[id] = { id, name:'Ahora', kind:'now', items:{}, family:null, createdAt: now(), updatedAt: now(), nameAt: now() };
  return S.lists[id];
}
function cur(){ return (S.lists && S.currentId && S.lists[S.currentId] && !S.lists[S.currentId].deleted) ? S.lists[S.currentId] : visibleLists()[0]; }
function attachItems(){ const c = cur(); if (c){ S.items = c.items; S.currentId = c.id; L.family = c.family || null; } }
function persist(){
  prune();
  const bag = { ...S }; delete bag.items; // items vive dentro de lists; el alias no se guarda
  localStorage.setItem(KEY, JSON.stringify(bag));
}
function commit(){ persist(); sync?.schedule(); }

function migrateLists(){
  let changed = false;
  const hadData = !!(S.lists && cur()) || !!(S.items && Object.keys(S.items).length);
  if (!(S.lists && cur())){
    const id = uid();
    const items = (S.items && typeof S.items === 'object') ? S.items : {};
    S.lists = { [id]: { id, name:'Mi lista', items, family: L.family || null, createdAt: now(), updatedAt: now(), nameAt: now() } };
    S.currentId = id;
    delete S.items;
    changed = true;
  }
  /* Listas base y «Ahora». Criterio: la lista «Mi lista» (la de siempre, sin nombre propio) pasa a ser «Ahora»
     con todo lo que tenía, y con su código de familia; las listas con nombre quedan como bases.
     Si no hay «Mi lista», se crea «Ahora» vacía. No se borra ni se esconde nada. */
  if (!nowList()){
    const mine = visibleLists().find(l => !l.kind && norm(l.name) === 'mi lista');
    if (mine) mine.kind = 'now'; else ensureNow();
    if (hadData && !L.v11note) L.v11note = mine ? 'mi-lista' : 'nueva';
    changed = true;
  }
  const first = nowList();
  for (const l of visibleLists()){
    if (l !== first && (isNow(l) || !l.kind)){ l.kind = 'base'; changed = true; }
  }
  attachItems();
  if (changed){ persist(); saveLocal(); }
  return changed;
}

function prune(){ // borra lápidas viejas (45 días)
  const lim = now() - 45*864e5;
  for (const l of Object.values(S.lists || {})){
    for (const [id, it] of Object.entries(l.items || {})) if (it.deleted && it.updatedAt < lim) delete l.items[id];
  }
}

/* ---- fusión: gana el cambio más reciente por ítem ---- */
function mergeInto(target, remote){
  let changed = false;
  for (const col of ['items','storeCfg','customStores','customUnits','sectionPrefs','prefs']){
    const src = remote?.[col] || {}; target[col] ||= {};
    for (const [k, v] of Object.entries(src)){
      const cur = target[col][k];
      if (!cur || (v.updatedAt||0) > (cur.updatedAt||0)) { target[col][k] = v; changed = true; }
    }
  }
  return changed;
}

/* ================= tiendas ================= */
const baseStores = () => [
  ...STORES,
  ...Object.values(S.customStores).filter(s => !s.deleted).map(s => ({...s, custom:true})),
];
/* Orden de tiendas: personal de cada celular (L.storeOrder). Una tienda que el orden guardado no conoce
   (Gran Colombia en una lista vieja, un mercado nuevo) entra justo después de la que la precede de fábrica. */
function allStores(){
  const base = baseStores(), ord = L.storeOrder;
  if (!Array.isArray(ord) || !ord.length) return base;
  const byId = new Map(base.map(s => [s.id, s]));
  const res = []; for (const id of ord) if (byId.has(id) && !res.includes(id)) res.push(id);
  const have = new Set(res);
  base.forEach((s, i) => {
    if (have.has(s.id)) return;
    let j = i - 1; while (j >= 0 && !have.has(base[j].id)) j--;
    res.splice(j >= 0 ? res.indexOf(base[j].id) + 1 : 0, 0, s.id); have.add(s.id);
  });
  return res.map(id => byId.get(id));
}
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
/* Medidas propias (v5): S.customUnits[id] = { id, name, plural, updatedAt, deleted? }.
   Al quitar una queda una lápida (deleted): desaparece del selector y del parser, pero los productos que
   la usan siguen mostrando su texto. Se sincronizan con la familia dentro del mismo estado (clave nueva). */
const customDef = c => ({ id:c.id, short:c.name, plural:c.plural || c.name, label:c.name, alias:[c.name, c.plural].filter(w => /^[a-záéíóúüñ]+$/i.test(w||'')).join(' '), custom:true });
const customUnits = () => Object.values(S.customUnits || {}).filter(c => !c.deleted).sort((a,b) => (a.createdAt||0) - (b.createdAt||0) || a.name.localeCompare(b.name)).map(customDef);
// «Sin unidad» siempre primera; el resto A-Z por lo que se ve en la cuadrícula (propias incluidas)
const allUnits = () => [UNITS[0], ...[...UNITS.slice(1), ...customUnits()].sort((a, b) => AZ.compare(a.short, b.short))];
const unitsByLabel = () => [UNITS[0], ...[...UNITS.slice(1), ...customUnits()].sort((a, b) => AZ.compare(a.label, b.label))]; // para el desplegable de editar
let UNIT_ALIAS = {};
function rebuildUnits(){
  UNIT_ALIAS = {};
  for (const u of allUnits()) if (u.id) for (const a of (u.alias||u.id).split(/\s+/)) UNIT_ALIAS[norm(a)] = u.id;
}
rebuildUnits();
function unitById(id){
  if (!id) return UNITS[0];
  return UNITS.find(u => u.id === id) || (S.customUnits?.[id] ? customDef(S.customUnits[id]) : { id, short:id, label:id });
}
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
const fixSix = t => t.replace(/^(\d+[.,]?\d*\s*)six[\s-]+pack(s?)(?=\s|$)/i, '$1sixpack$2');
function parseQtyUnit(text){
  const t = fixSix((text||'').trim()); if (!t) return null;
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
/* Secciones del supermercado: el ítem guarda su sección (it.section) y viaja con él; si no la trae
   (ítems de versiones viejas) se calcula al mostrar. La elección del usuario se recuerda por nombre (S.sectionPrefs). */
const SEC_BY_ID = Object.fromEntries(SECTIONS.map(x => [x.id, x]));
const SECTIONS_AZ = [...SECTIONS.filter(x => x.id !== 'otros').sort((a, b) => AZ.compare(a.name, b.name)), SEC_BY_ID.otros]; // A-Z, «Otros» al final
function sectionFor(name){ const p = S.sectionPrefs[norm(name)]; return (p && SEC_BY_ID[p.section]) ? p.section : classify(name); }
const sectionOf = it => (it.section && SEC_BY_ID[it.section]) ? it.section : sectionFor(it.name);
function secGroups(items){
  const m = new Map();
  for (const it of items){ const id = sectionOf(it); if (!m.has(id)) m.set(id, []); m.get(id).push(it); }
  return SECTIONS_AZ.filter(x => m.has(x.id)).map(x => ({ sec:x, items:m.get(x.id).sort(byName) }));
}
// Orden alfabético al mostrar (es-CO, sin mayúsculas ni tildes; la ñ cuenta como letra aparte). No toca lo guardado.
const COLLATOR = new Intl.Collator('es-CO', { sensitivity:'base', numeric:true });
const byName = (a, b) => COLLATOR.compare(a.name, b.name) || (a.createdAt||0) - (b.createdAt||0);

const SHARE_ICO = `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const subHTML = sec => `<li class="subsec" data-sec="${sec.id}"><span>${esc(sec.name)}</span></li>`;
const groupsHTML = items => secGroups(items).map(g => subHTML(g.sec) + g.items.map(i => itemHTML(i, i.id===freshId)).join('')).join('');
function itemHTML(it, fresh){
  const who = L.family && it.by && it.by !== L.name ? `<span class="who">· ${esc(it.by)}</span>` : '';
  return `<li class="item ${it.done?'is-done':''} ${fresh?'pop':''}" data-id="${it.id}">
    <div class="bin">BORRAR</div>${isNow(cur()) ? '' : SEND_HTML}
    <div class="row">
      <button class="tick" type="button" aria-label="${it.done?'Desmarcar':'Marcar'} ${esc(it.name)}">${TICK}</button>
      <div class="txt"><span class="nm">${esc(it.name)}${STRIKE}</span>${displayQty(it)?`<span class="qtyb">${esc(displayQty(it))}</span>`:''}${who}</div>
      <button class="stamp-btn" type="button" data-act="edit" aria-label="Cambiar tienda" style="border:0;background:none;padding:4px">${stamp(it.store)}</button>
    </div></li>`;
}

const SEND_HTML = `<div class="send"><span class="send-tag"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h13M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>PASAR A AHORA</span></div>`;
function baseBarHTML(){
  if (isNow(cur())) return '';
  const n = nowList(); const k = n ? Object.values(n.items||{}).filter(i => !i.deleted && !i.done).length : 0;
  return `<div class="base-bar"><span class="bb-tag">Lista base</span><span class="bb-txt">deslice a la derecha para pasar a Ahora</span><button type="button" class="bb-go" data-act="gonow">Ahora${k?` · ${k}`:''}</button></div>`;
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
    <button type="button" class="sh-share" id="shShare" aria-label="Compartir ${esc(st.name)}">${SHARE_ICO}</button>
    <button type="button" class="sh-all" id="shAll">Toda la lista</button>`;
  el.querySelector('#shAll').onclick = () => goTodas();
  el.querySelector('#shShare').onclick = () => shareSheet(st.id);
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
  const pending = items.filter(i => !i.done).sort(byName);
  const done = items.filter(i => i.done).sort(byName);
  let h = '';
  if (!items.length){
    h = stFilt
      ? `<div class="empty">Nada anotado para <b>${esc(stFilt.name)}</b>.<br>Escríbalo abajo y queda en esta tienda.</div>`
      : `<div class="empty">La lista está limpia.<br>Escriba abajo lo que <b>hace falta</b>,<br>escoja la tienda y listo.</div>`;
  } else if (L.view === 'tienda'){
    if (pending.length) h += `<section class="sec"><ul class="items">${groupsHTML(pending)}</ul></section>`;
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
          <button class="share-here" data-act="sharestore" aria-label="Compartir ${esc(st.name)}">${SHARE_ICO}</button>
          <button class="add-here" data-act="addhere" aria-label="Ver ${esc(st.name)}"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>
        <ul class="items">${groupsHTML(its)}</ul></section>`;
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
  listEl.innerHTML = baseBarHTML() + h;
  freshId = null;
  renderStoreHead();
  paintListBtn();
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
const squash = s => norm(s).replace(/[^a-z0-9ñ]/g, '');
function unitHay(u){ return squash([u.id, u.short, u.plural, u.label, u.alias, u.buscar, u.id ? '' : 'sin unidad ninguna'].filter(Boolean).join(' ')); }
function unitMatches(q){
  const k = squash(q); if (!k) return allUnits();
  return allUnits().filter(u => unitHay(u).includes(k)); // ya sale A-Z
}
function renderUnitPop(){
  const list = unitMatches($('#unitQ').value);
  $('#unitList').innerHTML = list.map(u => `<button type="button" class="unit-opt" role="option" data-unit="${esc(u.id)}" aria-selected="${(u.id||'')===unitSel}">${esc(u.id?u.short:u.label)}${u.id?`<small>${u.custom?'Medida propia':esc(u.label)}</small>`:''}</button>`).join('');
  $('#unitNone').hidden = list.length > 0;
  $('#unitNone').dataset.q = list.length ? '' : $('#unitQ').value.trim();
}
function toggleUnitPop(open){
  const pop = $('#unitPop');
  const show = open==null ? pop.hidden : open;
  pop.hidden = !show;
  $('#unitBtn').setAttribute('aria-expanded', String(!!show));
  if (show){
    $('#unitQ').value = ''; renderUnitPop();
    $('#unitList').scrollTop = 0; pop.scrollTop = 0;
    // en computador se escribe de una; en celular no abrimos el teclado sin que lo pidan
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) $('#unitQ').focus({ preventScroll:true });
  }
}
$('#unitBtn').addEventListener('click', e => { e.preventDefault(); toggleUnitPop(); });
$('#unitQ').addEventListener('input', renderUnitPop);
$('#unitQ').addEventListener('keydown', e => {
  if (e.key === 'Enter'){ // Enter no debe anotar el producto: escoge la primera coincidencia
    e.preventDefault();
    const first = $('#unitList .unit-opt'); if (first){ setUnit(first.dataset.unit); toggleUnitPop(false); buzz(5); }
  } else if (e.key === 'Escape'){ e.preventDefault(); toggleUnitPop(false); }
});
$('#unitAdd').addEventListener('click', () => {
  const q = $('#unitNone').dataset.q || ''; // si la búsqueda no encontró nada, el nombre escrito pasa al formulario
  toggleUnitPop(false); unitSheet(null, q);
});
$('#unitList').addEventListener('click', e => {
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
  let name = fixSix(raw.trim()), qty = qtyIn.value.trim(), unit = unitSel;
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
    const it = { id:uid(), name, qty, unit: unit||'', store:dest, section: sectionFor(name), done:false, createdAt:now(), updatedAt:now(), by:L.name||'' };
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
function pushUndo(label, ids, ms){ undoStack.push(snapshot(ids)); if (undoStack.length > 20) undoStack.shift(); toast(label, true, ms||4500); }
function undo(){
  const snap = undoStack.pop(); if (!snap) return;
  if (snap.move){ undoMove(snap.move); return; }
  if (snap.copy){ undoCopy(snap.copy); return; }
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
/* Deslizar a la derecha en una lista base: copia el producto a «Ahora». En la base no se toca. */
function copyToNow(id){
  const src = S.items[id]; if (!src || src.deleted || isNow(cur())) return;
  const n = ensureNow(); const k = norm(src.name);
  const dup = Object.values(n.items).find(i => !i.deleted && !i.done && norm(i.name) === k && i.store === src.store);
  if (dup){
    if (src.qty){ dup.qty = src.qty; dup.unit = src.unit || ''; }
    dup.updatedAt = now();
    toast(`«${src.name}» ya estaba en Ahora`);
  } else {
    const it = { ...JSON.parse(JSON.stringify(src)), id:uid(), done:false, doneAt:null, deleted:false, createdAt:now(), updatedAt:now(), by:L.name||'' };
    n.items[it.id] = it;
    toast(`Se agregó a Ahora: ${src.name}`);
  }
  n.updatedAt = now();
  persist(); ensureNowSync(); publishList(nowList());
  render(); buzz(10);
  listEl.querySelector(`.item[data-id="${id}"]`)?.classList.add('sent');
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
  drag = { li, id:li.dataset.id, x:e.clientX, y:e.clientY, dx:0, dir:'', active:false, moved:false, pid:e.pointerId, t:now() };
});
listEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active){
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)){ drag = null; return; }
    const canSend = !isNow(cur());
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) && (dx < 0 || canSend)){
      drag.active = true; drag.dir = dx < 0 ? 'l' : 'r'; drag.li.dataset.dir = drag.dir; drag.li.classList.add('swiping'); try{ drag.li.setPointerCapture(e.pointerId); }catch{}
    } else { if (Math.abs(dx) > 12) drag.moved = true; return; }
  }
  if (drag.dir === 'l') drag.dx = Math.min(0, dx);
  else { drag.dx = Math.max(0, dx); drag.li.classList.toggle('armed', drag.dx > drag.li.offsetWidth * 0.3); }
  drag.li.querySelector('.row').style.transform = `translateX(${drag.dx}px) rotate(${drag.dx/180}deg)`;
});
const endDrag = e => {
  if (!drag) return;
  const d = drag; drag = null;
  const row = d.li.querySelector('.row');
  if (!d.active){
    if (!d.moved && now() - d.t < 600 && e.type === 'pointerup') toggle(d.id, d.li);
    return;
  }
  const w = d.li.offsetWidth;
  if (d.dir === 'r'){
    const go = d.dx > w * 0.3 && e.type === 'pointerup';
    row.animate([{ transform:row.style.transform }, { transform:'none' }], { duration:260, easing:'cubic-bezier(.2,1.3,.4,1)' }).onfinish = () => {
      d.li.classList.remove('swiping','armed'); delete d.li.dataset.dir;
      if (go) copyToNow(d.id);
    };
    row.style.transform = '';
    return;
  }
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
  if (act === 'gonow'){ const n = ensureNow(); switchTo(n.id); return; }
  if (act === 'edit') editSheet(a.closest('.item').dataset.id);
  else if (act === 'collapse'){ const st = a.closest('.sec').dataset.store; L.collapsed[st] = !L.collapsed[st]; saveLocal(); render(); }
  else if (act === 'filter' || act === 'addhere'){ const st = a.closest('.sec').dataset.store; goTienda(st, { focus: act==='addhere' }); }
  else if (act === 'clear') clearDone();
  else if (act === 'sharestore'){ const st = a.closest('.sec').dataset.store; shareSheet(st); }
});

/* ================= toast ================= */
let toastT;
function toast(txt, withUndo=false, ms=4500){
  $('#toastTxt').textContent = txt; $('#toastUndo').hidden = !withUndo; $('#toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(hideToast, ms);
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

/* ================= v12: mover un producto a otra lista ================= */
function otherLists(){ return visibleLists().filter(l => l.id !== cur().id); }
function moveBlockHTML(it){
  const others = otherLists();
  if (!others.length) return `<label>Llevar a otra lista</label><p class="small-note mv-none">Solo tiene esta lista. Cree otra en «Mis listas» y aquí podrá copiar o mover «${esc(it.name)}».</p>`;
  return `<label>Llevar a otra lista</label>
    <div class="mv-seg" id="eMode" role="radiogroup" aria-label="Copiar o mover">
      <button type="button" role="radio" aria-checked="true" data-mode="copy">Copiar</button>
      <button type="button" role="radio" aria-checked="false" data-mode="move">Mover</button>
    </div>
    <div class="mv-list" id="eMove">${others.map(l => `<button type="button" class="mv-btn${isNow(l)?' is-now':''}" data-to="${l.id}"><span class="mv-name">${esc(lname(l))}</span><span class="mv-meta">${isNow(l)?'la del día':'lista base'}${l.family?' · en familia':''}</span></button>`).join('')}</div>
    <p class="small-note" id="eModeNote">Sigue igual en «${esc(lname(cur()))}» y se agrega una copia a la lista que escoja. Puede deshacerlo.</p>`;
}
function moveItemTo(id, toId, form=null){
  const src = S.items[id]; const from = cur(); const to = S.lists[toId];
  if (!src || src.deleted || !to || to.deleted || to.id === from.id) return;
  const f = form || { name: src.name, qty: src.qty, unit: src.unit, store: src.store, section: src.section };
  const k = norm(f.name);
  const dup = Object.values(to.items).find(i => !i.deleted && !i.done && norm(i.name) === k && i.store === f.store);
  const rec = { fromId: from.id, toId, srcId: id, srcBefore: JSON.parse(JSON.stringify(src)) };
  if (dup){
    rec.dupId = dup.id; rec.dupBefore = JSON.parse(JSON.stringify(dup));
    if (f.qty){ dup.qty = f.qty; dup.unit = f.unit || ''; }
    dup.updatedAt = now();
  } else {
    const nid = uid();
    to.items[nid] = { ...JSON.parse(JSON.stringify(src)), id:nid, name:f.name, qty:f.qty, unit:f.unit||'', store:f.store, section:f.section, deleted:false, createdAt:now(), updatedAt:now(), by:L.name||'' };
    rec.newId = nid;
  }
  src.deleted = true; src.updatedAt = now();
  to.updatedAt = now();
  undoStack.push({ move: rec }); if (undoStack.length > 20) undoStack.shift();
  toast(dup ? `«${f.name}» ya estaba en ${lname(to)}` : `Se movió a ${lname(to)}: ${f.name}`, true, 7000);
  commit();
  refreshListSyncs();
  publishList(to);
  render(); buzz(10);
}
/* v13: copiar un producto a otra lista. El original no se toca, aunque se haya cambiado algo en Editar. */
function copyItemTo(id, toId, form=null){
  const src = S.items[id]; const from = cur(); const to = S.lists[toId];
  if (!src || src.deleted || !to || to.deleted || to.id === from.id) return;
  const f = form || { name: src.name, qty: src.qty, unit: src.unit, store: src.store, section: src.section };
  const k = norm(f.name);
  const dup = Object.values(to.items).find(i => !i.deleted && !i.done && norm(i.name) === k && i.store === f.store);
  const rec = { fromId: from.id, toId };
  if (dup){
    rec.dupId = dup.id; rec.dupBefore = JSON.parse(JSON.stringify(dup));
    if (f.qty){ dup.qty = f.qty; dup.unit = f.unit || ''; dup.updatedAt = now(); }
  } else {
    const nid = uid();
    to.items[nid] = { ...JSON.parse(JSON.stringify(src)), id:nid, name:f.name, qty:f.qty, unit:f.unit||'', store:f.store, section:f.section, done:false, doneAt:null, deleted:false, createdAt:now(), updatedAt:now(), by:L.name||'' };
    rec.newId = nid;
  }
  to.updatedAt = now();
  undoStack.push({ copy: rec }); if (undoStack.length > 20) undoStack.shift();
  toast(dup ? `«${f.name}» ya estaba en ${lname(to)}` : `Se copió a ${lname(to)}: ${f.name}`, true, 7000);
  persist();
  refreshListSyncs();
  publishList(to);
  render(); buzz(10);
}
function undoCopy(rec){
  const to = S.lists[rec.toId];
  if (!to || to.deleted){ toast('Esa lista ya no existe'); return; }
  if (rec.newId && to.items[rec.newId]) to.items[rec.newId] = { ...to.items[rec.newId], deleted:true, updatedAt: now() };
  if (rec.dupId && to.items[rec.dupId]) to.items[rec.dupId] = { ...rec.dupBefore, updatedAt: now() };
  to.updatedAt = now();
  persist();
  refreshListSyncs();
  publishList(to);
  render(); hideToast(); buzz(10);
}

function undoMove(rec){
  const from = S.lists[rec.fromId], to = S.lists[rec.toId];
  if (!from || from.deleted || !to || to.deleted){ toast('Esa lista ya no existe'); return; }
  from.items[rec.srcId] = { ...rec.srcBefore, deleted:false, updatedAt: now() };
  if (rec.newId && to.items[rec.newId]) to.items[rec.newId] = { ...to.items[rec.newId], deleted:true, updatedAt: now() };
  if (rec.dupId && to.items[rec.dupId]) to.items[rec.dupId] = { ...rec.dupBefore, updatedAt: now() };
  from.updatedAt = now(); to.updatedAt = now();
  persist();
  refreshListSyncs();
  publishList(from); publishList(to);
  render(); hideToast(); buzz(10);
}

function editSheet(id){
  const it = S.items[id]; if (!it) return;
  let st = it.store;
  let parsed = splitQtyUnit(it.qty, it.unit);
  let eUnit = parsed.unit || '';
  const curSec = sectionOf(it);
  openSheet(`<h2>Editar</h2>
    <label for="eName">Producto</label><input class="field" id="eName" value="${esc(it.name)}" maxlength="60">
    <label>Cantidad</label><div class="e-qtyrow"><input class="field" id="eQty" value="${esc(parsed.qty)}" placeholder="ej. 2" maxlength="8" inputmode="decimal">
      <select class="field" id="eUnit" aria-label="Unidad">${[...unitsByLabel(), ...(eUnit && !allUnits().some(u => u.id===eUnit) ? [unitById(eUnit)] : [])].map(u => `<option value="${esc(u.id)}" ${u.id===eUnit?'selected':''}>${esc(u.id? (u.label):'Sin unidad')}</option>`).join('')}</select></div>
    <label>Comprar en</label><div class="grid-stamps" id="eStores">${visibleStores().map(s => `<button type="button" class="pick" role="radio" aria-checked="${s.id===st}" data-store="${s.id}">${stamp(s,'lg')}</button>`).join('')}</div>
    <label for="eSec">Sección del supermercado</label><select class="field" id="eSec" aria-label="Sección">${SECTIONS_AZ.map(x => `<option value="${x.id}" ${x.id===curSec?'selected':''}>${esc(x.name)}</option>`).join('')}</select>
    ${moveBlockHTML(it)}
    <div class="btn-row"><button class="btn danger" id="eDel">Borrar</button><button class="btn primary" id="eSave">Guardar</button></div>`, root => {
    let carryMode = 'copy';
    root.querySelector('#eMode')?.addEventListener('click', e => {
      const b = e.target.closest('[data-mode]'); if (!b) return;
      carryMode = b.dataset.mode;
      root.querySelectorAll('#eMode [data-mode]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      root.querySelector('#eModeNote').textContent = carryMode === 'move'
        ? `Sale de «${lname(cur())}» y pasa a la lista que escoja. Puede deshacerlo.`
        : `Sigue igual en «${lname(cur())}» y se agrega una copia a la lista que escoja. Puede deshacerlo.`;
      buzz(5);
    });
    root.querySelector('#eMove')?.addEventListener('click', e => {
      const b = e.target.closest('[data-to]'); if (!b) return;
      const name = root.querySelector('#eName').value.trim() || it.name;
      let qty = root.querySelector('#eQty').value.trim();
      let unit = root.querySelector('#eUnit').value;
      const p = parseQtyUnit(qty); if (p){ qty = p.qty; unit = p.unit; }
      const store = st;
      const secPick = root.querySelector('#eSec').value;
      const section = secPick !== curSec ? secPick : (norm(name) !== norm(it.name) ? sectionFor(name) : it.section);
      closeSheet();
      if (carryMode === 'move') moveItemTo(id, b.dataset.to, { name, qty, unit, store, section });
      else copyItemTo(id, b.dataset.to, { name, qty, unit, store, section });
    });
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
      // sección: si la cambió a mano se recuerda para ese nombre; si solo cambió el nombre, se vuelve a clasificar
      const secPick = root.querySelector('#eSec').value;
      let section = secPick;
      if (secPick !== curSec){ S.sectionPrefs[norm(name)] = { name, section:secPick, updatedAt: now() }; }
      else if (norm(name) !== norm(it.name)) section = sectionFor(name);
      Object.assign(it, { name, qty, unit, store: st, section, updatedAt: now() });
      learn(name, st); commit(); closeSheet(); render();
    };
  });
}

function menuSheet(){
  const fam = L.family ? `Familia: ${L.family.label||'conectada'}` : 'Crear o unirse';
  openSheet(`<h2>Mercar</h2><ul class="menu-list">
    <li><button data-m="lists">Mis listas <small>${esc(lname(cur()))}</small></button></li>
    <li><button data-m="fam">Lista familiar en línea <small>${esc(fam)}</small></button></li>
    <li><button data-m="stores">Mis tiendas <small>mostrar, ocultar, añadir</small></button></li>
    <li><button data-m="order">Ordenar tiendas <small>la que más usa, primero</small></button></li>
    <li><button data-m="share">Compartir la lista <small>toda o por tienda</small></button></li>
    <li><button data-m="install">Instalar en la pantalla de inicio <small>${isStandalone() ? 'volver a instalar, por si cambió el ícono' : 'como app, sin navegador'}</small></button></li>
    <li><button data-m="theme">Modo ${L.theme==='noche'?'día':'noche'}</button></li>
    <li><button data-m="clear">Limpiar</button></li>
  </ul><p class="small-note">Las insignias de tiendas son dibujos propios con los colores de cada cadena; no son logos oficiales.</p>`, root => {
    root.querySelector('.menu-list').addEventListener('click', e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
      if (m === 'lists') listsSheet();
      else if (m === 'fam') familySheet();
      else if (m === 'stores') storesSheet();
      else if (m === 'order') orderSheet();
      else if (m === 'share') shareSheet();
      else if (m === 'install') installFlow();
      else if (m === 'theme'){ L.theme = L.theme === 'noche' ? 'dia' : 'noche'; saveLocal(); applyTheme(); closeSheet(); }
      else if (m === 'clear'){ closeSheet(); clearDone(); }
    });
  });
}
$('#menuBtn').addEventListener('click', menuSheet);

/* ---- crear mercado nuevo (botón + de la barra de tiendas y «Mis tiendas») ---- */
const storeByName = name => allStores().find(s => norm(s.name) === norm(name));
function createStore(name, colorIdx){
  const id = 'c-' + uid(); const [bg, fg] = PALETTE[colorIdx % PALETTE.length];
  S.customStores[id] = { id, name, short: name.length > 11 ? name.slice(0, 10) + '.' : name, bg, fg, updatedAt: now() };
  commit();
  return id;
}
function newStoreSheet(){
  const used = Object.values(S.customStores).filter(s => !s.deleted).length;
  let color = used % PALETTE.length;
  openSheet(`<h2>Crear mercado</h2><p>Para un lugar que no está en la app: una tiendita, una galería, un vendedor de confianza.</p>
    <label for="nmName">Nombre del mercado</label><input class="field" id="nmName" placeholder="ej. Surtimax, La 14, Doña Rosa" maxlength="22" autocomplete="off" enterkeyhint="done">
    <label>Color</label><div class="swatches" id="nmCol">${PALETTE.map((p,i) => `<button type="button" class="swatch" role="radio" aria-checked="${i===color}" aria-label="Color ${i+1}" data-i="${i}" style="background:${p[0]}"></button>`).join('')}</div>
    <label>Así se verá</label><div class="np-prev" id="nmPrev"></div>
    <div class="btn-row"><button class="btn" id="nmNo" type="button">Ahora no</button><button class="btn primary" id="nmOk" type="button" style="flex:1.6">Crear mercado</button></div>`, root => {
    const inp = root.querySelector('#nmName');
    const paint = () => {
      const name = inp.value.trim() || 'Mi mercado'; const [bg, fg] = PALETTE[color];
      root.querySelector('#nmPrev').innerHTML = stamp({ id:'c-prev', custom:true, name, short: name.length > 11 ? name.slice(0, 10) + '.' : name, bg, fg }, 'lg');
    };
    paint();
    inp.addEventListener('input', paint);
    root.querySelector('#nmCol').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (!b) return; color = +b.dataset.i; root.querySelectorAll('#nmCol .swatch').forEach(x => x.setAttribute('aria-checked', String(x===b))); paint(); buzz(5); });
    root.querySelector('#nmNo').onclick = closeSheet;
    const go = () => {
      const name = inp.value.trim(); if (!name){ toast('Escriba el nombre del mercado'); inp.focus(); return; }
      const dup = storeByName(name);
      let id;
      if (dup){ // ya existe (visible u oculto): la dejamos lista en vez de repetirla
        id = dup.id;
        if (isHidden(id)){ S.storeCfg[id] = { hidden:false, updatedAt: now() }; commit(); }
        toast(`«${dup.name}» ya existía; quedó seleccionado`);
      } else { id = createStore(name, color); toast(`Mercado «${name}» creado`); }
      closeSheet(); renderPick(); goTienda(id, { focus:true });
    };
    root.querySelector('#nmOk').onclick = go;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
    setTimeout(() => inp.focus(), 280);
  });
}
$('#addStoreBtn').addEventListener('click', newStoreSheet);

/* ---- crear / editar medidas propias ---- */
const unitSlug = n => squash(n);
function guessPlural(n){
  // «bulto»→bultos, «panal»→panales, «lápiz»→lápices, «bambú»→bambúes; en varias palabras solo la primera («tarro de miel»→«tarros de miel»)
  const words = n.trim().split(/\s+/); let w = words[0];
  if (/s$/i.test(w) && words.length === 1) return n.trim();             // «lunes», «kits»: ya viene en plural
  if (/z$/i.test(w)) w = w.slice(0,-1) + 'ces';
  else if (/[aeiouáéó]$/i.test(w)) w += 's';
  else w += 'es';
  words[0] = w; return words.join(' ');
}
function unitClash(name, plural, exceptId){
  // ¿ya existe (de fábrica o propia)? Compara nombre y plural contra id, nombre, plural, etiqueta y sinónimos.
  const keys = new Set([unitSlug(name), unitSlug(plural)].filter(Boolean));
  for (const u of allUnits()){
    if (!u.id || u.id === exceptId) continue;
    const toks = [u.id, u.short, u.plural, u.label, ...(u.alias||'').split(/\s+/)].filter(Boolean).map(unitSlug);
    if (toks.some(t => keys.has(t))) return u;
  }
  return null;
}
function usesOf(id){ return Object.values(S.lists || {}).reduce((n, l) => n + Object.values(l.items || {}).filter(i => !i.deleted && i.unit === id).length, 0); }
function unitSheet(editId=null, prefill=''){
  const ed = editId ? S.customUnits[editId] : null;
  const mine = Object.values(S.customUnits).filter(c => !c.deleted).sort((a, b) => AZ.compare(a.name, b.name));
  openSheet(`<h2>${ed?'Editar medida':'Crear medida'}</h2><p>${ed?'Cambie cómo se escribe y el producto lo muestra de una vez.':'Para algo que se compra por una medida que no está: bulto, arroba, canasta…'}</p>
    <label for="umName">Nombre de la medida (en singular)</label><input class="field" id="umName" placeholder="ej. bulto" maxlength="16" autocomplete="off" autocapitalize="off" value="${esc(ed?ed.name:prefill)}">
    <label for="umPl">Plural <span style="text-transform:none;letter-spacing:0;font-weight:600">(solo si no sale bien solito)</span></label><input class="field" id="umPl" maxlength="18" autocomplete="off" autocapitalize="off" value="${esc(ed && ed.plural !== guessPlural(ed.name) ? ed.plural : '')}">
    <label>Así se verá</label><div class="um-prev" id="umPrev"></div><p class="um-err" id="umErr" hidden></p>
    <div class="btn-row">${ed?'<button class="btn danger" id="umDel" type="button">Quitar</button>':'<button class="btn" id="umNo" type="button">Ahora no</button>'}<button class="btn primary" id="umOk" type="button" style="flex:1.5">${ed?'Guardar':'Crear medida'}</button></div>
    ${!ed && mine.length ? `<label>Mis medidas</label><ul class="um-list">${mine.map(c => `<li><span class="um-nm">${esc(c.name)}</span><small>${esc(c.plural||'')}</small><button type="button" class="btn" data-ed="${esc(c.id)}">Editar</button></li>`).join('')}</ul>` : ''}`, root => {
    const nameEl = root.querySelector('#umName'), plEl = root.querySelector('#umPl'), err = root.querySelector('#umErr');
    const vals = () => { const name = nameEl.value.trim().toLowerCase().replace(/\s+/g,' '); return { name, plural: (plEl.value.trim().toLowerCase().replace(/\s+/g,' ')) || (name ? guessPlural(name) : '') }; };
    const paint = () => {
      const { name, plural } = vals(); plEl.placeholder = name ? guessPlural(name) : 'ej. bultos';
      root.querySelector('#umPrev').innerHTML = name ? `<span class="qtyb">1 ${esc(name)}</span><span class="qtyb">2 ${esc(plural)}</span>` : '<span class="um-hint">Escriba el nombre y vea cómo queda.</span>';
      err.hidden = true;
    };
    paint(); nameEl.addEventListener('input', paint); plEl.addEventListener('input', paint);
    const go = () => {
      const { name, plural } = vals();
      if (!name){ err.textContent = 'Escriba el nombre de la medida.'; err.hidden = false; nameEl.focus(); return; }
      if (!/[a-záéíóúüñ]/i.test(name)){ err.textContent = 'La medida necesita al menos una letra.'; err.hidden = false; return; }
      const dup = unitClash(name, plural, editId);
      if (dup){
        if (ed){ err.textContent = `Ya existe la medida «${dup.short}». Escoja otro nombre.`; err.hidden = false; return; }
        closeSheet(); setUnit(dup.id); toast(`Ya existe «${dup.short}»; quedó seleccionada`); return;
      }
      if (ed){
        S.customUnits[editId] = { ...ed, name, plural, updatedAt: now() };
        commit(); rebuildUnits(); render(); setUnit(unitSel, {render:false}); closeSheet(); toast(`Medida «${name}» guardada`);
      } else {
        const id = unitSlug(name), old = S.customUnits[id];
        S.customUnits[id] = { id, name, plural, createdAt: old?.createdAt || now(), updatedAt: now() }; // misma medida en dos celulares = mismo id
        commit(); rebuildUnits(); closeSheet(); setUnit(id); toast(`Medida «${name}» creada`);
      }
      buzz(8);
    };
    root.querySelector('#umOk').onclick = go;
    nameEl.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
    plEl.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
    root.querySelector('#umNo')?.addEventListener('click', closeSheet);
    root.querySelector('#umDel')?.addEventListener('click', () => {
      const n = usesOf(editId);
      S.customUnits[editId] = { ...ed, deleted:true, updatedAt: now() };
      commit(); rebuildUnits(); if (unitSel === editId) setUnit('');
      render(); closeSheet();
      toast(n ? `Medida «${ed.name}» quitada. ${n===1?'1 producto la seguirá':n+' productos la seguirán'} mostrando` : `Medida «${ed.name}» quitada`);
    });
    root.querySelector('.um-list')?.addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) unitSheet(b.dataset.ed); });
    if (!ed) setTimeout(() => nameEl.focus(), 280);
  });
}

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
        if (storeByName(name)){ toast(`«${storeByName(name).name}» ya está en sus tiendas`); return; }
        createStore(name, color); renderPick(); draw();
      };
    });
  draw();
}

/* ---- ordenar tiendas: de la que más usa a la que menos (orden de este celular) ---- */
function saveStoreOrder(visIds){
  // las ocultas conservan su puesto; las visibles se reacomodan en los puestos de las visibles
  const full = allStores().map(x => x.id);
  const slots = full.map((id, i) => isHidden(id) ? null : i).filter(i => i != null);
  const out = [...full]; slots.forEach((pos, k) => { out[pos] = visIds[k]; });
  L.storeOrder = out; saveLocal();
}
function orderSheet(){
  let flash = null;
  const draw = () => {
    const sc = $('#sheet').scrollTop;
    const vs = visibleStores();
    openSheet(`<h2>Ordenar tiendas</h2><p>Ponga arriba la que más usa. Ese orden se usa en la barra de abajo, en «Toda la lista» y al compartir. Es de este celular.</p>
      <ul class="order-rows">${vs.map((x, i) => `<li data-id="${x.id}" class="${x.id===flash?'flash':''}"><span class="ord-n">${i+1}</span>${stamp(x)}<span class="nmx">${(x.short||x.name).replace(/<[^>]+>/g,'').trim().toLowerCase()===x.name.toLowerCase() ? '' : esc(x.name)}</span>
        <button type="button" class="ord-btn" data-mv="top" aria-label="Poner ${esc(x.name)} de primera" ${i===0?'disabled':''}><svg width="20" height="20" viewBox="0 0 24 24"><path d="M6 5h12M12 19V9M7 13l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="ord-btn" data-mv="up" aria-label="Subir ${esc(x.name)}" ${i===0?'disabled':''}><svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="ord-btn" data-mv="down" aria-label="Bajar ${esc(x.name)}" ${i===vs.length-1?'disabled':''}><svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></li>`).join('')}</ul>
      <div class="btn-row"><button class="btn" id="ordReset" type="button">Orden de fábrica</button><button class="btn primary" id="ordOk" type="button">Listo</button></div>`, root => {
      root.querySelector('.order-rows').addEventListener('click', e => {
        const b = e.target.closest('[data-mv]'); if (!b || b.disabled) return;
        const id = b.closest('li').dataset.id; const ids = visibleStores().map(x => x.id); const i = ids.indexOf(id);
        const j = b.dataset.mv === 'top' ? 0 : b.dataset.mv === 'up' ? i-1 : i+1;
        if (j < 0 || j >= ids.length) return;
        ids.splice(i, 1); ids.splice(j, 0, id);
        saveStoreOrder(ids); flash = id; buzz(6);
        render(); renderPick(); draw();
      });
      root.querySelector('#ordReset').onclick = () => { L.storeOrder = null; saveLocal(); flash = null; render(); renderPick(); draw(); toast('Orden de fábrica'); };
      root.querySelector('#ordOk').onclick = closeSheet;
      $('#sheet').scrollTop = sc;
      if (flash) root.querySelector(`li[data-id="${flash}"]`)?.scrollIntoView({ block:'nearest' });
    });
  };
  draw();
}

/* ---- compartir: toda la lista o una sola tienda, con secciones y A-Z ---- */
function buildShare({ store=null, done=false }={}){
  const all = live();
  const stores = allStores().filter(x => !store || x.id === store);
  const title = `*Lista del mercado*${cur() && !isNow(cur()) && cur().name !== 'Mi lista' ? ' — ' + cur().name : ''}`;
  let t = title + '\n', n = 0;
  for (const st of stores){
    const its = all.filter(i => i.store === st.id && (done || !i.done));
    if (!its.length) continue;
    t += `\n*${st.name}*\n`;
    for (const g of secGroups(its)){
      t += `_${g.sec.name}_\n`;
      for (const i of g.items.filter(x => !x.done)){ t += `▢ ${i.name}${displayQty(i)?` (${displayQty(i)})`:''}\n`; n++; }
      for (const i of g.items.filter(x => x.done)){ t += `✓ ${i.name}${displayQty(i)?` (${displayQty(i)})`:''}\n`; n++; }
    }
  }
  return { text: n ? t.trimEnd() : '', count: n };
}
function shareSheet(storeId=null){
  let scope = storeId || 'todas', withDone = false;
  const pend = id => live().filter(i => !i.done && (id==='todas' || i.store===id)).length;
  const draw = () => {
    const vs = allStores().filter(x => pend(x.id) || x.id === scope);
    const { text, count } = buildShare({ store: scope==='todas' ? null : scope, done: withDone });
    openSheet(`<h2>Compartir la lista</h2><p>Escoja qué mandar. Sale en texto, por tienda y por sección, en orden A–Z.</p>
      <div class="sh-scope" role="radiogroup" aria-label="Qué compartir">
        <button type="button" class="sh-chip all" role="radio" aria-checked="${scope==='todas'}" data-sc="todas">Toda la lista<small>${pend('todas')}</small></button>
        ${vs.map(x => `<button type="button" class="sh-chip" role="radio" aria-checked="${scope===x.id}" data-sc="${x.id}">${stamp(x)}<small>${pend(x.id)}</small></button>`).join('')}
      </div>
      <div class="sh-opt"><span>Incluir lo ya comprado</span><button class="switch" type="button" role="switch" aria-checked="${withDone}" id="shDone" aria-label="Incluir lo ya comprado"></button></div>
      <label>Así se va a ver</label><pre class="share-prev" id="shPrev">${count ? esc(text) : 'No hay nada pendiente ' + (scope==='todas' ? 'en la lista.' : 'en esta tienda.')}</pre>
      <div class="btn-row"><button class="btn" id="shCopy" type="button" ${count?'':'disabled'}>Copiar</button><button class="btn primary" id="shGo" type="button" ${count?'':'disabled'}>Compartir</button></div>`, root => {
      root.querySelector('.sh-scope').addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (!b) return; scope = b.dataset.sc; draw(); });
      root.querySelector('#shDone').onclick = () => { withDone = !withDone; draw(); };
      root.querySelector('#shCopy').onclick = async () => {
        try { await navigator.clipboard.writeText(text); toast('Lista copiada'); } catch { toast('No se pudo copiar'); }
      };
      root.querySelector('#shGo').onclick = () => {
        if (navigator.share) navigator.share({ text }).catch(()=>{});
        else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      };
    });
  };
  draw();
}

/* ================= listas guardadas ================= */
function paintListBtn(){ const el = $('#listName'); if (el) el.textContent = lname(cur()); }
function countLive(list){ return Object.values(list.items||{}).filter(i => !i.deleted).length; }

function newList(name, { items=null, family=null, nameAt=null, kind='base' }={}){
  const id = uid();
  const copied = {};
  if (items){
    for (const it of Object.values(items)){
      if (it.deleted) continue;
      const nid = uid();
      copied[nid] = { ...JSON.parse(JSON.stringify(it)), id:nid, done:false, doneAt:null, createdAt:now(), updatedAt:now() };
    }
  }
  S.lists[id] = { id, name: (name||'Lista nueva').trim().slice(0,40), kind, items: copied, family: family||null, createdAt: now(), updatedAt: now(), nameAt: nameAt==null? now() : nameAt };
  return id;
}

async function switchTo(id){
  const l = S.lists[id]; if (!l || l.deleted) return;
  if (sync){ sync.stop(); sync = null; }
  S.currentId = id;
  attachItems();
  L.view = 'todas'; L.filterStore = null;
  famStatus = { relays:0, total:0, members:{} };
  persist(); saveLocal();
  renderPick(); render(); paintListBtn(); paintPill();
  ensureNowSync();
  if (cur().family?.code) await startFamily(cur().family.code, cur().family.label);
}

async function saveAs(name){
  const n = (name||'').trim(); if (!n) return null;
  const id = newList(n, { items: cur().items }); // copia local, sin código de familia
  persist();
  toast(`Se guardó como lista base: «${n}»`);
  return id;
}

function renameList(id, name){
  const n = (name||'').trim().slice(0,40); if (!n) return;
  const l = S.lists[id]; if (!l) return;
  l.name = n; l.nameAt = now(); l.updatedAt = now();
  persist(); paintListBtn();
  if (id === cur().id) sync?.schedule();
}

function deleteList(id){
  const l = S.lists[id]; if (!l) return;
  const wasCurrent = id === cur().id;
  if (isNow(l)) return; // «Ahora» no se borra: se vacía con la caneca
  if (wasCurrent && sync){ sync.stop(); sync = null; }
  delete S.lists[id];
  const n = ensureNow();
  if (wasCurrent) S.currentId = n.id;
  attachItems(); persist(); saveLocal();
  renderPick(); render(); paintListBtn(); paintPill();
  ensureNowSync();
  if (wasCurrent && cur().family?.code) startFamily(cur().family.code, cur().family.label);
}

function askName(title, value, onOk, { ok='Guardar', hint='' }={}){
  openSheet(`<h2>${esc(title)}</h2>${hint?`<p>${hint}</p>`:''}
    <label for="lnIn">Nombre</label><input class="field" id="lnIn" value="${esc(value||'')}" maxlength="40" placeholder="ej. Lista la casa">
    <div class="btn-row"><button class="btn" id="lnNo">Cancelar</button><button class="btn primary" id="lnOk">${esc(ok)}</button></div>`, root => {
    const inp = root.querySelector('#lnIn'); inp.focus(); inp.select();
    const go = () => { const v = inp.value.trim(); if (!v){ inp.focus(); toast('Escriba un nombre'); return; } onOk(v); };
    root.querySelector('#lnOk').onclick = go;
    root.querySelector('#lnNo').onclick = closeSheet;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
  });
}

function listsSheet(){
  const nl = ensureNow();
  const meta = l => { const n = countLive(l); return `${n} ${n===1?'producto':'productos'}${l.family?' · en familia':''}${l.id===cur().id?' · esta es':''}`; };
  const nowRow = `<li class="now-row ${nl.id===cur().id?'is-cur':''}" data-id="${nl.id}">
      <button type="button" class="list-go" data-act="go"><span class="ln">Ahora</span><span class="lm">la del mercado de hoy · ${meta(nl)}</span></button>
    </li>`;
  const bases = visibleLists().filter(l => !isNow(l));
  const rows = bases.map(l => `<li class="${l.id===cur().id?'is-cur':''}" data-id="${l.id}">
      <button type="button" class="list-go" data-act="go"><span class="ln">${esc(l.name)}</span><span class="lm">${meta(l)}</span></button>
      <button type="button" class="list-ico" data-act="ren" aria-label="Renombrar">${pencilIco()}</button>
      <button type="button" class="list-ico danger" data-act="del" aria-label="Borrar lista">${miniTrashIco()}</button>
    </li>`).join('');
  openSheet(`<h2>Mis listas</h2>
    <ul class="list-rows">${nowRow}</ul>
    <label>Listas base</label>
    <p>Lo que suele comprar, por tipo. En una lista base, deslice un producto a la derecha y pasa a «Ahora»; en la base se queda.</p>
    ${bases.length ? `<ul class="list-rows">${rows}</ul>` : `<p class="small-note">Todavía no tiene listas base. Cree una con «Lista nueva» o guarde la de ahora con «Guardar como…».</p>`}
    <div class="btn-row" style="margin-top:16px"><button class="btn full" id="lNew">Lista nueva</button></div>
    <div class="btn-row"><button class="btn primary full" id="lAs">Guardar como…</button></div>`, root => {
    root.querySelectorAll('.list-rows').forEach(ul => ul.addEventListener('click', e => {
      const li = e.target.closest('li'); if (!li) return;
      const id = li.dataset.id, act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'go'){ closeSheet(); switchTo(id); }
      else if (act === 'ren') askName('Renombrar', S.lists[id].name, n => { renameList(id, n); listsSheet(); });
      else if (act === 'del') confirmDeleteList(id);
    }));
    root.querySelector('#lNew').onclick = () => askName('Lista nueva', '', n => { const id = newList(n); persist(); closeSheet(); switchTo(id); }, { ok:'Crear', hint:'Queda como lista base, con el nombre que usted le ponga (ej. Aseo del mes, Onces, Asado).' });
    root.querySelector('#lAs').onclick = () => askName('Guardar como', isNow(cur()) ? '' : cur().name + ' (copia)', n => { saveAs(n); listsSheet(); }, { ok:'Guardar', hint:`Se copia «${esc(lname(cur()))}» como lista base, sin tachados. Queda solo en este celular, hasta que la comparta.` });
  });
}

function confirmDeleteList(id){
  const l = S.lists[id]; if (!l) return;
  const n = countLive(l);
  openSheet(`<h2>¿Borrar «${esc(l.name)}»?</h2>
    <p>Se quita de este celular${n?` (${n} ${n===1?'producto':'productos'})`:''}. Esto no se puede deshacer.${l.family?' Si está compartida, los demás seguirán viendo su copia.':''}</p>
    <div class="btn-row"><button class="btn" id="dNo">Cancelar</button><button class="btn danger" id="dYes">Borrar lista</button></div>`, root => {
    root.querySelector('#dNo').onclick = () => listsSheet();
    root.querySelector('#dYes').onclick = () => { deleteList(id); closeSheet(); toast(`Se borró «${l.name}»`); };
  });
}

function pencilIco(){ return `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 20l3.2-.7 L19 7.5 16.5 5 4.7 16.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14.8 6.2l2.6 2.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`; }
function miniTrashIco(){ return `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 8l.7 11.2a1.6 1.6 0 0 0 1.6 1.5h3.4a1.6 1.6 0 0 0 1.6-1.5L16 8M6.5 8h11M10 8V5.8A1.3 1.3 0 0 1 11.3 4.5h1.4A1.3 1.3 0 0 1 14 5.8V8M10.5 11v6M13.5 11v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`; }

$('#listBtn').addEventListener('click', listsSheet);

/* ================= vaciar lista ================= */
function emptyList({ store=null }={}){
  const ids = live().filter(i => !store || i.store === store).map(i => i.id);
  if (!ids.length){ toast(store ? 'En esta tienda no hay nada' : 'La lista ya está vacía'); return; }
  const label = store ? `Se vació ${storeById(store).name}` : `Se vació «${lname(cur())}»`;
  pushUndo(label, ids, 8000);
  ids.forEach(id => { S.items[id].deleted = true; S.items[id].updatedAt = now(); });
  commit(); render(); buzz(12);
}

function trashSheet(){
  const st = filteredStore();
  const n = live().length;
  if (!n){ toast('La lista ya está vacía'); return; }
  if (st){
    const nSt = live().filter(i => i.store === st.id).length;
    openSheet(`<h2>Vaciar</h2>
      <p>Está viendo solo <b>${esc(st.name)}</b>. ¿Qué quiere quitar? Después puede deshacerlo unos segundos.</p>
      <div class="btn-row"><button class="btn danger full" id="tStore">Solo ${esc(st.name)} (${nSt})</button></div>
      <div class="btn-row"><button class="btn danger full" id="tAll">Toda «${esc(lname(cur()))}» (${n})</button></div>
      <div class="btn-row"><button class="btn full" id="tNo">Cancelar</button></div>`, root => {
      root.querySelector('#tStore').onclick = () => { closeSheet(); emptyList({ store: st.id }); };
      root.querySelector('#tAll').onclick = () => { closeSheet(); emptyList(); };
      root.querySelector('#tNo').onclick = closeSheet;
    });
  } else {
    openSheet(`<h2>¿Vaciar «${esc(lname(cur()))}»?</h2>
      <p>Se quitan los ${n} ${n===1?'producto':'productos'}, también los tachados, para empezar de cero. Puede deshacerlo unos segundos.</p>
      <div class="btn-row"><button class="btn" id="tNo">Cancelar</button><button class="btn danger" id="tAll">Vaciar lista</button></div>`, root => {
      root.querySelector('#tNo').onclick = closeSheet;
      root.querySelector('#tAll').onclick = () => { closeSheet(); emptyList(); };
    });
  }
}
$('#trashBtn').addEventListener('click', trashSheet);

/* ================= familia ================= */
let sync = null, famStatus = { relays:0, total:0, members:{} };
function newCode(){
  const r = new Uint32Array(4); crypto.getRandomValues(r);
  const w = i => WORDS[r[i] % WORDS.length];
  return `${w(0)}-${w(1)}-${w(2)}-${String(r[3] % 10000).padStart(4,'0')}`;
}
const famLink = code => location.origin + location.pathname + '#familia=' + code;

function syncState(list){
  const c = list || cur();
  return {
    items: c.items,
    storeCfg: S.storeCfg,
    customStores: S.customStores,
    customUnits: S.customUnits,
    sectionPrefs: S.sectionPrefs,
    prefs: S.prefs,
    listMeta: { name: c.name, updatedAt: c.nameAt || c.updatedAt },
  };
}
function applyRemote(remote){ return applyRemoteTo(cur(), remote); }
function applyRemoteTo(list, remote){
  if (!list) return false;
  const isCur = list.id === cur().id;
  for (const col of ['storeCfg','customStores','customUnits','sectionPrefs','prefs']) S[col] ||= {};
  const target = isCur ? S : { items: list.items, storeCfg:S.storeCfg, customStores:S.customStores, customUnits:S.customUnits, sectionPrefs:S.sectionPrefs, prefs:S.prefs };
  let changed = mergeInto(target, remote);
  const meta = remote?.listMeta;
  if (meta?.name && (meta.updatedAt||0) > (list.nameAt||0)){
    list.name = meta.name; list.nameAt = meta.updatedAt; changed = true; paintListBtn();
  }
  if (changed){ rebuildUnits(); persist(); render(); renderPick(); if (isCur) sync?.schedule(); else sideSyncs.get(list.id)?.schedule(); }
  return changed;
}
/* Una lista con código de familia que no es la que está abierta (por ejemplo «Ahora» mientras usted ve una base,
   o una base con familia propia a la que se movió un producto) sigue conectada por su cuenta, para que los cambios
   le lleguen a esa familia sin esperar a que usted abra esa lista. */
let sideSyncs = new Map(); // listId -> FamilySync
let nowSync = null; // el lateral de «Ahora», si está activo
function publishList(list){
  if (!list) return;
  if (list.id === cur()?.id){ sync?.schedule(); return; }
  sideSyncs.get(list.id)?.schedule();
}
function refreshListSyncs(){
  const c = cur();
  const want = new Map();
  for (const l of visibleLists()){
    const code = l.family?.code;
    if (!code || l.id === c?.id || c?.family?.code === code) continue;
    want.set(l.id, code);
  }
  for (const [id, s] of [...sideSyncs]){
    if (want.get(id) !== s.code){ s.stop(); sideSyncs.delete(id); }
  }
  for (const [id, code] of want){
    if (sideSyncs.has(id)) continue;
    const s = new FamilySync({
      code, deviceId: L.deviceId, deviceName: L.name || 'Alguien',
      getState: () => syncState(S.lists[id]),
      onRemote: r => { const l = S.lists[id]; if (l && !l.deleted && l.id !== cur()?.id) applyRemoteTo(l, r); },
      onStatus: () => {},
    });
    s.listId = id; sideSyncs.set(id, s);
    s.start().then(() => { if (sideSyncs.get(id) === s) s.schedule(); });
  }
  nowSync = sideSyncs.get(nowList()?.id) || null;
}
function ensureNowSync(){ refreshListSyncs(); }
async function startFamily(code, label, { joining=false }={}){
  sync?.stop();
  const fam = { code: normalizeCode(code), label: label || cur().family?.label || L.family?.label || 'Familia' };
  cur().family = fam; L.family = fam; cur().updatedAt = now();
  if (joining) cur().nameAt = 0; // el nombre de quien ya tenía la lista gana
  persist(); saveLocal();
  sync = new FamilySync({
    code: fam.code, deviceId: L.deviceId, deviceName: L.name || 'Alguien',
    getState: syncState,
    onRemote: applyRemote,
    onStatus: st => { famStatus = st; paintPill(); if (!$('#sheet').hidden && $('#famLive')) paintFamLive(); },
  });
  await sync.start();
  sync.schedule();
  paintPill(); paintListBtn();
  ensureNowSync();
}
function leaveFamily(){
  sync?.stop(); sync = null;
  cur().family = null; L.family = null; cur().updatedAt = now();
  persist(); saveLocal(); paintPill(); paintListBtn();
  ensureNowSync();
}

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
      <p class="small-note">El código queda ligado a <b>«${esc(lname(cur()))}»</b>. Las otras listas se comparten por separado. Lo que ya tenga en esta se suma a la de la familia.</p>`, root => {
      const nm = () => { const v = root.querySelector('#fName').value.trim(); if (!v){ root.querySelector('#fName').focus(); toast('Escriba su nombre primero'); return null; } L.name = v; saveLocal(); return v; };
      root.querySelector('#fNew').onclick = async () => { if (!nm()) return; const c = newCode(); await startFamily(c, 'Familia'); familySheet(); };
      root.querySelector('#fJoin').onclick = async () => { if (!nm()) return; const c = normalizeCode(root.querySelector('#fCode').value); if (c.split('-').length < 3){ toast('Ese código no parece completo'); return; } await startFamily(c, 'Familia', { joining:true }); familySheet(); };
    });
  } else {
    openSheet(`<h2>Lista familiar</h2>
      <div class="code-card"><div class="code">${esc(L.family.code)}</div><small>Código de «${esc(lname(cur()))}» · quien lo tenga entra a esta lista, no a las otras</small></div>
      <div class="btn-row"><button class="btn primary" id="fShare">Invitar por WhatsApp</button><button class="btn" id="fCopy">Copiar</button></div>
      <div id="famLive" style="margin-top:14px"></div>
      <label for="fName2">Su nombre en la lista</label><input class="field" id="fName2" value="${esc(L.name)}" maxlength="16">
      <div class="btn-row"><button class="btn danger full" id="fLeave">Salir de la familia (la lista queda en este celular)</button></div>`, root => {
      paintFamLive();
      const link = famLink(L.family.code);
      const msg = `Únase a «${lname(cur())}» en Mercar: ${link}\n(código: ${L.family.code})`;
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
window.addEventListener('storage', e => { if (e.key === KEY){ S = load(KEY, { items:{}, storeCfg:{}, customStores:{}, customUnits:{}, sectionPrefs:{}, prefs:{} }); S.customUnits ||= {}; S.sectionPrefs ||= {}; rebuildUnits(); migrateLists(); render(); renderPick(); paintListBtn(); } });
window.addEventListener('online', paintPill); window.addEventListener('offline', paintPill);

migrateLists();
applyTheme(); renderPick(); render(); paintListBtn(); paintPill(); saveLocal();

// enlace de invitación: #familia=codigo
const hm = location.hash.match(/familia=([a-z0-9-]+)/i);
if (hm){
  history.replaceState(null, '', location.pathname);
  const code = normalizeCode(hm[1]);
  const already = visibleLists().find(l => l.family?.code === code);
  if (already && already.id === cur().id){ /* ya está en esa */ }
  else {
    openSheet(`<h2>Lo invitaron a una lista</h2><p>Código <b>${esc(code)}</b>. Al unirse, verá y editará esa lista de la familia.</p>
      <label for="jName">¿Cómo le decimos a usted?</label><input class="field" id="jName" value="${esc(L.name)}" placeholder="ej. Mamá" maxlength="16">
      <div class="btn-row"><button class="btn" id="jNo">Ahora no</button><button class="btn primary" id="jYes">Unirme</button></div>`, root => {
      root.querySelector('#jNo').onclick = closeSheet;
      root.querySelector('#jYes').onclick = async () => {
        const v = root.querySelector('#jName').value.trim(); if (!v){ toast('Escriba su nombre'); return; }
        L.name = v; saveLocal();
        const found = visibleLists().find(l => l.family?.code === code);
        if (found) await switchTo(found.id);
        else if (cur().family && cur().family.code !== code){
          const id = newList('Lista familiar', { items:{}, nameAt:0 });
          await switchTo(id);
        }
        await startFamily(code, 'Familia', { joining:true }); familySheet();
      };
    });
  }
} else if (cur()?.family?.code) startFamily(cur().family.code, cur().family.label);
ensureNowSync();
/* aviso de una sola vez al pasar a v11 */
if (L.v11note && L.v11note !== 'visto' && !hm){
  const fromMine = L.v11note === 'mi-lista';
  setTimeout(() => {
    if (!$('#sheet').hidden) return;
    L.v11note = 'visto'; saveLocal();
    openSheet(`<h2>Ahora y listas base</h2>
      <p><b>«Ahora»</b> es la lista del mercado de hoy${fromMine ? ': quedó con todo lo que tenía en «Mi lista»' : ''}. Se comparte igual que siempre.</p>
      <p>Sus listas con nombre quedaron como <b>listas base</b>. En una base, deslice un producto a la <b>derecha</b> para pasarlo a Ahora; en la base se queda. A la <b>izquierda</b> sigue borrando.</p>
      <div class="btn-row"><button class="btn primary full" id="v11Ok" type="button">Entendido</button></div>`, root => { root.querySelector('#v11Ok').onclick = closeSheet; });
  }, 900);
}

/* ================= instalar en la pantalla de inicio ================= */
function isStandalone(){
  return !!(navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches || (document.referrer||'').startsWith('android-app://'));
}
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => { installEvt = null; hideInstallHint(); closeSheet(); toast('Mercar quedó en su pantalla de inicio'); });
const ICO_SHARE = `<svg class="how-ico" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M6.5 10.5H6A1.5 1.5 0 0 0 4.5 12v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18 10.5h-.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICO_DOTS = `<svg class="how-ico" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>`;
function howSheet(kind){
  const reinstall = isStandalone();
  const link = location.origin + location.pathname;
  const steps = kind === 'ios' ? [
    ...(reinstall
      ? [`Quite el ícono de Mercar de la pantalla de inicio y abra este enlace en <b>Safari</b> (no desde la app): <b>${link}</b>.`]
      : [`Abra Mercar en <b>Safari</b>. Desde Chrome o desde un enlace dentro de WhatsApp no sale la opción.`]),
    `Toque <b>Compartir</b> ${ICO_SHARE} (el cuadrito con la flecha hacia arriba; abajo en el iPhone, arriba en el iPad).`,
    `Baje en la lista y toque <b>«Agregar a pantalla de inicio»</b>.`,
    `Toque <b>«Agregar»</b>. El ícono de Mercar queda con sus otras apps y abre sin barra del navegador.`
  ] : [
    ...(reinstall
      ? [`Quite el ícono de Mercar de la pantalla de inicio y abra este enlace en <b>Chrome</b> (no desde la app): <b>${link}</b>.`]
      : []),
    `Toque el menú de Chrome ${ICO_DOTS} (los tres puntos, arriba a la derecha).`,
    `Toque <b>«Instalar app»</b> o <b>«Agregar a la pantalla principal»</b>.`,
    `Confirme con <b>«Instalar»</b>. El ícono de Mercar queda con sus otras apps y abre sin barra del navegador.`
  ];
  const lead = reinstall
    ? 'Para ver el ícono nuevo, vuelva a instalarla así:'
    : (kind === 'ios' ? 'En iPhone y iPad se hace a mano, una sola vez:' : 'Si el celular no mostró el aviso solo, se hace desde el menú del navegador:');
  openSheet(`<h2>Mercar en su pantalla de inicio</h2><p>${lead}</p>
    <ol class="how">${steps.map(t => `<li><span>${t}</span></li>`).join('')}</ol>
    <p class="small-note">${kind === 'ios' ? 'Tiene que ser desde Safari.' : 'Funciona en Chrome y Edge de Android. En Safari de iPhone use los pasos de iPhone.'} La lista y la familia siguen igual, y también abre sin señal.</p>
    <div class="btn-row"><button class="btn primary full" id="howOk" type="button">Entendido</button></div>`, root => { root.querySelector('#howOk').onclick = closeSheet; });
}
async function installFlow(){
  hideInstallHint(true);
  if (installEvt){
    const ev = installEvt; closeSheet();
    try {
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      installEvt = null;
      toast(outcome === 'accepted' ? 'Instalando Mercar…' : 'Cuando quiera, la opción sigue en el menú');
    } catch { howSheet('android'); }
  } else howSheet(isIOS() ? 'ios' : 'android');
}
/* aviso pequeño, una sola vez, a partir de la segunda vez que se abre en el navegador */
function hideInstallHint(mark){ const el = document.getElementById('installHint'); if (el) el.remove(); if (mark){ L.installHint = 'cerrado'; saveLocal(); } }
function maybeInstallHint(){
  L.visits = (L.visits || 0) + 1; saveLocal();
  if (isStandalone() || L.installHint || L.visits < 2) return;
  setTimeout(() => {
    if (isStandalone() || L.installHint || !$('#sheet').hidden || !(installEvt || isIOS())) return;
    L.installHint = 'visto'; saveLocal();
    const el = document.createElement('div'); el.id = 'installHint'; el.className = 'install-hint'; el.setAttribute('role', 'note');
    el.innerHTML = `<span>Mercar se instala como app: sin barra del navegador, directo desde su pantalla de inicio.</span><button type="button" class="ih-go">Instalar</button><button type="button" class="ih-x" aria-label="Cerrar aviso">×</button>`;
    document.body.appendChild(el);
    el.querySelector('.ih-x').onclick = () => hideInstallHint(true);
    el.querySelector('.ih-go').onclick = () => installFlow();
    setTimeout(() => { if (document.getElementById('installHint') === el) hideInstallHint(true); }, 20000);
  }, 3500);
}
maybeInstallHint();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(()=>{});

// para pruebas / capturas
window.__mercar = { copyItemTo, moveItemTo, get sideSyncs(){ return sideSyncs; }, copyToNow, nowList, ensureNowSync, lname, get nowSync(){ return nowSync; }, SECTIONS_AZ, allUnits, unitsByLabel, isStandalone, installFlow, howSheet, applyRemote, syncState, buildShare, shareSheet, orderSheet, allStores, sectionOf, sectionFor, secGroups, newStoreSheet, unitSheet, guessPlural, unitMatches, formatQty, parseQtyUnit, get S(){ return S; }, get L(){ return L; }, render, startFamily, switchTo, newList, saveAs, listsSheet, emptyList, cur };
