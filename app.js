(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ID_RE = '[A-Za-z_\\u0370-\\u03FF][A-Za-z0-9_\\u0370-\\u03FF]*';
const rad = Math.PI / 180;
const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, round: Math.round,
  sin: x => Math.sin(x * rad), cos: x => Math.cos(x * rad), tan: x => Math.tan(x * rad)
};
const RESERVED = new Set(['pi', 'ans', ...Object.keys(FUNCS)]);

let pin = localStorage.getItem('kal_pin') || '';
let rows = JSON.parse(localStorage.getItem('kal_rows') || '[]');
let query = '', busy = false, again = false, hIdx = -1;

const save = () => localStorage.setItem('kal_rows', JSON.stringify(rows));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function fmt(n) {
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 10 }).format(n);
}

/* ---------- API ---------- */
async function api(action, data = {}) {
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, pin, ...data })
    });
  } catch (e) { throw new Error('Tidak bisa terhubung ke server'); }
  const j = await res.json();
  if (!j.ok) { const e = new Error(j.error || 'Gagal'); e.auth = !!j.auth; throw e; }
  return j;
}

/* ---------- Parser rumus ---------- */
function tokenize(src) {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-');
  const t = []; let i = 0;
  const prevVal = () => t.length && ['num', 'id', ')'].includes(t[t.length - 1].k);
  const reNum = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/;
  const reId = new RegExp('^' + ID_RE);
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i); let m;
    if ((m = reNum.exec(rest))) { t.push({ k: 'num', v: parseFloat(m[0].replace(',', '.')) }); i += m[0].length; continue; }
    if (c === 'x' && prevVal() && !/[A-Za-z_\u0370-\u03FF]/.test(s[i + 1] || '')) { t.push({ k: 'op', v: '*' }); i++; continue; }
    if ((m = reId.exec(rest))) { t.push({ k: 'id', v: m[0] }); i += m[0].length; continue; }
    if ('+-*/^'.includes(c)) { t.push({ k: 'op', v: c }); i++; continue; }
    if (c === '(' || c === ')') { t.push({ k: c }); i++; continue; }
    throw new Error('Karakter "' + c + '" tidak dikenali');
  }
  return t;
}

function evaluate(src, vars) {
  const tk = tokenize(src); let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const isOp = o => peek() && peek().k === 'op' && peek().v === o;
  const tutup = () => { if (!peek() || peek().k !== ')') throw new Error('Kurung ")" kurang'); next(); };
  function expr() {
    let v = term();
    while (isOp('+') || isOp('-')) { const o = next().v; const r = term(); v = o === '+' ? v + r : v - r; }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) { const o = next().v; const r = unary(); v = o === '*' ? v * r : v / r; }
      else if (peek() && (peek().k === 'id' || peek().k === '(')) { v *= unary(); }
      else break;
    }
    return v;
  }
  function unary() {
    if (isOp('-')) { next(); return -unary(); }
    if (isOp('+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const b = atom();
    if (isOp('^')) { next(); return Math.pow(b, unary()); }
    return b;
  }
  function atom() {
    const t = next();
    if (!t) throw new Error('Rumus belum lengkap');
    if (t.k === 'num') return t.v;
    if (t.k === '(') { const v = expr(); tutup(); return v; }
    if (t.k === 'id') {
      if (FUNCS[t.v] && peek() && peek().k === '(') { next(); const v = expr(); tutup(); return FUNCS[t.v](v); }
      if (t.v === 'pi') return Math.PI;
      if (vars.has(t.v)) return vars.get(t.v).hasil;
      throw new Error('"' + t.v + '" belum didefinisikan');
    }
    throw new Error('Rumus tidak valid');
  }
  const v = expr();
  if (p < tk.length) throw new Error('Ada bagian rumus yang tidak dikenali');
  return v;
}

function buildVars() {
  const m = new Map();
  rows.forEach(r => { if (r.nama) m.set(r.nama, r); });
  if (rows.length) m.set('ans', { nama: 'ans', hasil: rows[rows.length - 1].hasil, ket: '' });
  return m;
}

function parseInput(src) {
  let nama = '', expr = src.trim();
  const m = new RegExp('^\\s*(' + ID_RE + ')\\s*=\\s*(.+)$').exec(expr);
  if (m) {
    nama = m[1]; expr = m[2].trim();
    if (RESERVED.has(nama)) throw new Error('"' + nama + '" nama khusus, pakai nama lain');
  }
  const hasil = evaluate(expr, buildVars());
  if (!Number.isFinite(hasil)) throw new Error('Hasil tidak terdefinisi (bagi nol?)');
  return { nama, expr, hasil };
}

/* ---------- Tampilan ---------- */
function rowHtml(r) {
  const eq = r.nama ? '<b>' + esc(r.nama) + '</b> = ' + esc(r.ekspresi) : esc(r.ekspresi);
  return '<div class="row' + (r.pending ? ' pending' : '') + '">' +
    '<div class="main"><span class="eq">' + eq + '</span>' +
    '<span class="res" data-ins="' + esc(String(r.hasil)) + '" title="Klik untuk dimasukkan ke input">= ' + fmt(r.hasil) + '</span>' +
    '<button class="del" data-del="' + esc(r.id) + '" title="Hapus">✕</button></div>' +
    '<input class="ket" data-id="' + esc(r.id) + '" placeholder="+ keterangan" value="' + esc(r.ket) + '"></div>';
}

function render(scroll) {
  const q = query.toLowerCase();
  const list = rows.filter(r => !q || (r.nama + ' ' + r.ekspresi + ' ' + r.ket).toLowerCase().includes(q));
  let html = '', lastDay = '';
  list.forEach(r => {
    const d = new Date(r.t).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (d !== lastDay) { html += '<div class="day">' + d + '</div>'; lastDay = d; }
    html += rowHtml(r);
  });
  const el = $('#list');
  el.innerHTML = html || '<div class="empty">' + (q ? 'Tidak ada yang cocok.' : 'Belum ada catatan. Coba ketik <code>W = 5 x 9.81</code>') + '</div>';
  if (scroll) el.scrollTop = el.scrollHeight;

  const vars = [...buildVars()].filter(([k]) => k !== 'ans');
  $('#vars').innerHTML = vars.length ? vars.map(([k, r]) =>
    '<div class="var"><div class="top" data-ins="' + esc(k) + '"><span class="nm">' + esc(k) + '</span><span class="vl">' + fmt(r.hasil) + '</span></div>' +
    '<input class="ket" data-id="' + esc(r.id) + '" placeholder="+ arti variabel" value="' + esc(r.ket) + '"></div>').join('')
    : '<div class="empty">Belum ada variabel.</div>';
}

function setStatus(text) {
  const n = rows.filter(r => r.pending || r.dirtyKet).length;
  $('#status').textContent = text || (n ? '● ' + n + ' belum terkirim' : '● Tersinkron');
}

function showLogin(msg) {
  $('#app').hidden = true; $('#login').hidden = false;
  $('#lerr').textContent = msg || ''; $('#pin').value = ''; $('#pin').focus();
}

function handleErr(e) {
  if (e.auth) { showLogin(e.message); return; }
  setStatus('● ' + e.message + (rows.some(r => r.pending || r.dirtyKet) ? ' (data tersimpan di perangkat)' : ''));
}

/* ---------- Sinkron ---------- */
async function sync() {
  if (busy) { again = true; return; }
  busy = true; setStatus('● Menyinkronkan…');
  try {
    for (const r of rows.filter(x => x.pending)) {
      const sent = r.ket;
      await api('add', { row: { id: r.id, t: r.t, nama: r.nama, ekspresi: r.ekspresi, hasil: r.hasil, ket: sent } });
      r.pending = false; r.dirtyKet = r.ket !== sent; save();
    }
    for (const r of rows.filter(x => x.dirtyKet && !x.pending)) {
      const sent = r.ket;
      await api('note', { id: r.id, ket: sent });
      if (r.ket === sent) r.dirtyKet = false; save();
    }
    const server = (await api('list')).rows;
    const local = new Map(rows.map(r => [r.id, r]));
    const ids = new Set(server.map(r => r.id));
    rows = server.map(r => { const l = local.get(r.id); return l && l.dirtyKet ? { ...r, ket: l.ket, dirtyKet: true } : r; })
      .concat(rows.filter(r => r.pending && !ids.has(r.id)));
    save(); render(false); setStatus();
  } catch (e) { handleErr(e); }
  finally { busy = false; if (again) { again = false; sync(); } }
}

/* ---------- Aksi ---------- */
function insert(t) {
  const i = $('#inp');
  const s = i.selectionStart == null ? i.value.length : i.selectionStart;
  const e = i.selectionEnd == null ? s : i.selectionEnd;
  i.setRangeText(t, s, e, 'end'); i.focus(); preview();
}

function preview() {
  const v = $('#inp').value.trim(); $('#err').textContent = '';
  const p = $('#prev');
  if (!v) { p.textContent = ''; return; }
  try { p.textContent = '= ' + fmt(parseInput(v).hasil); } catch (e) { p.textContent = ''; }
}

function submit(ev) {
  ev.preventDefault();
  const src = $('#inp').value.trim(); if (!src) return;
  let h;
  try { h = parseInput(src); } catch (e) { $('#err').textContent = e.message; return; }
  const prev = h.nama ? buildVars().get(h.nama) : null;
  rows.push({ id: uid(), t: new Date().toISOString(), nama: h.nama, ekspresi: h.expr, hasil: h.hasil, ket: prev ? prev.ket : '', pending: true });
  save(); $('#inp').value = ''; hIdx = -1; preview(); render(true); sync();
}

function setNote(id, ket) {
  const r = rows.find(x => x.id === id);
  if (!r || r.ket === ket) return;
  r.ket = ket; r.dirtyKet = true; save(); render(false); sync();
}

async function hapus(id) {
  const r = rows.find(x => x.id === id); if (!r) return;
  if (!confirm('Hapus baris ini?\n' + (r.nama ? r.nama + ' = ' : '') + r.ekspresi)) return;
  if (r.pending) { rows = rows.filter(x => x !== r); save(); render(false); setStatus(); return; }
  try {
    setStatus('● Menghapus…');
    await api('delete', { id });
    rows = rows.filter(x => x.id !== id); save(); render(false); setStatus();
  } catch (e) { handleErr(e); }
}

function startApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  render(true); setStatus(); sync(); $('#inp').focus();
}

/* ---------- Event ---------- */
$('#cform').addEventListener('submit', submit);
$('#inp').addEventListener('input', () => { hIdx = -1; preview(); });
$('#inp').addEventListener('keydown', e => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  const past = rows.map(r => (r.nama ? r.nama + ' = ' : '') + r.ekspresi);
  if (!past.length) return;
  e.preventDefault();
  hIdx = e.key === 'ArrowUp' ? Math.min(hIdx + 1, past.length - 1) : Math.max(hIdx - 1, -1);
  e.target.value = hIdx < 0 ? '' : past[past.length - 1 - hIdx];
  preview();
});
$('#search').addEventListener('input', e => { query = e.target.value; render(false); });
$('#vbtn').addEventListener('click', () => $('#side').classList.toggle('open'));
$('#lock').addEventListener('click', () => {
  localStorage.removeItem('kal_pin'); localStorage.removeItem('kal_rows');
  pin = ''; rows = []; showLogin();
});
document.addEventListener('change', e => {
  if (e.target.classList.contains('ket')) setNote(e.target.dataset.id, e.target.value.trim());
});
document.addEventListener('click', e => {
  const ins = e.target.closest('[data-ins]'); if (ins) { insert(ins.dataset.ins); return; }
  const del = e.target.closest('[data-del]'); if (del) hapus(del.dataset.del);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && pin && !$('#app').hidden) sync(); });
window.addEventListener('online', () => { if (pin) sync(); });

$('#lform').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('#pin').value.trim(); if (!v) return;
  pin = v; $('#lerr').textContent = 'Memeriksa…';
  try {
    await api('list');
    localStorage.setItem('kal_pin', pin); startApp();
  } catch (err) { $('#lerr').textContent = err.message; }
});

if (pin) startApp(); else showLogin();
})();