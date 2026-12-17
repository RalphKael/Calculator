(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ================= 1. Konstanta ================= */
const NAMECH = 'A-Za-z_\\u0370-\\u03BF\\u03C1-\\u03FF'; // huruf Yunani kecuali π
const ID_RE = '[' + NAMECH + '][' + NAMECH + '0-9]*';
const ID_FULL = new RegExp('^' + ID_RE + '$');
let mode = localStorage.getItem('kal_mode') || 'deg';
const R = () => (mode === 'deg' ? Math.PI / 180 : 1);
const z = v => (Math.abs(v) < 1e-14 ? 0 : v);
const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp,
  round: Math.round, floor: Math.floor, ceil: Math.ceil,
  sin: x => z(Math.sin(x * R())), cos: x => z(Math.cos(x * R())), tan: x => z(Math.tan(x * R())),
  asin: x => Math.asin(x) / R(), acos: x => Math.acos(x) / R(), atan: x => Math.atan(x) / R()
};
const RESERVED = new Set(['pi', 'ans', 'x', ...Object.keys(FUNCS)]);
const GREEK = {α:'\\alpha',β:'\\beta',γ:'\\gamma',δ:'\\delta',ε:'\\varepsilon',ζ:'\\zeta',η:'\\eta',θ:'\\theta',ι:'\\iota',κ:'\\kappa',λ:'\\lambda',μ:'\\mu',ν:'\\nu',ξ:'\\xi',ρ:'\\rho',σ:'\\sigma',τ:'\\tau',υ:'\\upsilon',φ:'\\varphi',ϕ:'\\varphi',χ:'\\chi',ψ:'\\psi',ω:'\\omega',π:'\\pi',Γ:'\\Gamma',Δ:'\\Delta',Θ:'\\Theta',Λ:'\\Lambda',Ξ:'\\Xi',Π:'\\Pi',Σ:'\\Sigma',Φ:'\\Phi',Ψ:'\\Psi',Ω:'\\Omega'};

const KEYS_F = [
  ['(', '(', 'fn'], [')', ')', 'fn'], ['^', '^', 'fn'], ['x²', '^2', 'fn'], ['√', '√(', 'fn'],
  ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['ln', 'ln(', 'fn'], ['|a|', 'abs(', 'fn'],
  ['sin⁻¹', 'asin(', 'fn'], ['cos⁻¹', 'acos(', 'fn'], ['tan⁻¹', 'atan(', 'fn'], ['log', 'log(', 'fn'], ['π', 'π', 'fn'],
  ['x³', '^3', 'fn'], ['10ˣ', '10^', 'fn'], ['eˣ', 'e^', 'fn'], ['e', 'e', 'fn'], ['_', '_', 'fn']
];
const KEYS_N = [
  ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['÷', '/', 'op'], ['⌫', '', 'op', 'bksp'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['×', '×', 'op'], ['C', '', 'op', 'clear'],
  ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['−', '-', 'op'], ['=', ' = ', 'op'],
  ['0', '0', 'num'], ['.', '.', 'num'], ['ans', 'ans', 'fn'], ['+', '+', 'op'], ['↵', '', 'go', 'enter']
];
const SYMS = [
  ['Huruf Yunani', ['α','β','γ','δ','ε','ζ','η','θ','ι','κ','λ','μ','ν','ξ','ρ','σ','τ','φ','χ','ψ','ω','π','Γ','Δ','Θ','Λ','Ξ','Σ','Φ','Ψ','Ω']],
  ['Operator (bisa di kalkulator)', ['×','÷','√','²','³','°','π','e','^','(',')']],
  ['Relasi & logika (untuk catatan)', ['±','∓','≈','≠','≡','≤','≥','≪','≫','∝','∴','∵','⇒','⇔','→','←','↔','∈','∉','⊂','∪','∩','∀','∃']],
  ['Kalkulus & vektor (untuk catatan)', ['∑','∏','∫','∬','∮','∂','∇','∞','∠','⊥','∥','‖','⟨','⟩']],
  ['Fisika & satuan (untuk catatan)', ['m/s','m/s²','kg','N','Pa','J','W','Hz','°C','K','mol','ħ','ℓ','Å','µ','₀','₁','₂','₃','⁻¹','⁻²']]
];

/* ================= 2. State ================= */
const inp = $('#inp');
let pin = localStorage.getItem('kal_pin') || '';
let rows = JSON.parse(localStorage.getItem('kal_rows') || '[]');
let groups = JSON.parse(localStorage.getItem('kal_groups') || '[]');
let activeId = localStorage.getItem('kal_active') || '';
let collapsed = new Set(JSON.parse(localStorage.getItem('kal_col') || '[]'));
let query = '', busy = false, again = false, hIdx = -1, needRender = false, noteTimer = 0, lastField = null;
rows.forEach(r => { r.kolom = r.kolom || 'lama'; });

const save = () => {
  localStorage.setItem('kal_rows', JSON.stringify(rows));
  localStorage.setItem('kal_groups', JSON.stringify(groups));
  localStorage.setItem('kal_active', activeId);
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const activeGroup = () => groups.find(g => g.id === activeId);

function fmt(n) {
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 10 }).format(n);
}
const shortNum = v => String(Number(Number(v).toPrecision(10)));
const fullText = r => (r.nama ? r.nama + ' = ' : '') + r.ekspresi;
function chain(r) {
  const ft = fullText(r), sn = shortNum(r.hasil);
  return ft.split('=').pop().trim() === sn ? ft : ft + ' = ' + sn;
}
const noteLine = r => (r.ket ? r.ket + ': ' : '') + '$' + chain(r) + '$';

/* ================= 3. API ================= */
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

/* ================= 4. Parser rumus ================= */
function tokenize(src) {
  const s = src.replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3');
  const t = []; let i = 0;
  const prevVal = () => t.length > 0 && ['num', 'id', ')', 'deg'].includes(t[t.length - 1].k);
  const reNum = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/;
  const reId = new RegExp('^' + ID_RE);
  const isLetter = new RegExp('[' + NAMECH + ']');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i); let m;
    if ((m = reNum.exec(rest))) { t.push({ k: 'num', v: parseFloat(m[0].replace(',', '.')), raw: m[0] }); i += m[0].length; continue; }
    if (c === 'x' && prevVal() && !isLetter.test(s[i + 1] || '')) { t.push({ k: 'op', v: '*' }); i++; continue; }
    if (c === 'π') { t.push({ k: 'id', v: 'π' }); i++; continue; }
    if (c === '√') { t.push({ k: 'id', v: 'sqrt' }); i++; continue; }
    if (c === '°') { t.push({ k: 'deg' }); i++; continue; }
    if ((m = reId.exec(rest))) { t.push({ k: 'id', v: m[0] }); i += m[0].length; continue; }
    if ('+-*/^'.includes(c)) { t.push({ k: 'op', v: c }); i++; continue; }
    if (c === '(' || c === ')') { t.push({ k: c }); i++; continue; }
    throw new Error('Karakter "' + c + '" tidak dikenali');
  }
  return t;
}

function parse(src) {
  const tk = tokenize(src); let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const isOp = o => peek() && peek().k === 'op' && peek().v === o;
  const close = () => { if (!peek() || peek().k !== ')') throw new Error('Kurung ")" kurang'); next(); };
  function expr() {
    let a = term();
    while (isOp('+') || isOp('-')) { const o = next().v; a = { t: 'bin', o, a, b: term() }; }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) { const o = next().v; a = { t: 'bin', o, a, b: unary() }; }
      else if (peek() && (peek().k === 'id' || peek().k === '(')) { a = { t: 'bin', o: '*', imp: true, a, b: unary() }; }
      else break;
    }
    return a;
  }
  function unary() {
    if (isOp('-')) { next(); return { t: 'neg', a: unary() }; }
    if (isOp('+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (isOp('^')) { next(); return { t: 'pow', a: b, b: unary() }; }
    return b;
  }
  function postfix() {
    let a = atom();
    while (peek() && peek().k === 'deg') { next(); a = { t: 'deg', a }; }
    return a;
  }
  function atom() {
    const t = next();
    if (!t) throw new Error('Rumus belum lengkap');
    if (t.k === 'num') return { t: 'num', v: t.v, raw: t.raw };
    if (t.k === '(') { const a = expr(); close(); return { t: 'grp', a }; }
    if (t.k === 'id') {
      if (FUNCS[t.v]) {
        if (peek() && peek().k === '(') { next(); const a = expr(); close(); return { t: 'fn', name: t.v, a }; }
        if (t.v === 'sqrt') return { t: 'fn', name: 'sqrt', a: atom() };
        throw new Error('Fungsi "' + t.v + '" butuh kurung, contoh ' + t.v + '(30)');
      }
      return { t: 'id', name: t.v };
    }
    throw new Error('Rumus tidak valid');
  }
  const ast = expr();
  if (p < tk.length) throw new Error(peek().k === ')' ? 'Kurung ")" berlebih' : 'Ada bagian rumus yang tidak dikenali');
  return ast;
}

function evalAst(n, vars) {
  switch (n.t) {
    case 'num': return n.v;
    case 'id':
      if (vars.has(n.name)) return vars.get(n.name).hasil;
      if (n.name === 'π' || n.name === 'pi') return Math.PI;
      if (n.name === 'e') return Math.E;
      throw new Error('"' + n.name + '" belum didefinisikan');
    case 'grp': return evalAst(n.a, vars);
    case 'neg': return -evalAst(n.a, vars);
    case 'deg': { const v = evalAst(n.a, vars); return mode === 'deg' ? v : v * Math.PI / 180; }
    case 'pow': return Math.pow(evalAst(n.a, vars), evalAst(n.b, vars));
    case 'fn': return FUNCS[n.name](evalAst(n.a, vars));
    case 'bin': {
      const a = evalAst(n.a, vars), b = evalAst(n.b, vars);
      return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : a / b;
    }
  }
  throw new Error('Rumus tidak valid');
}

// "W = m x g = 5 x 9.81" -> nama W, hasil dari bagian pertama yang bisa dihitung
function parseLine(src, vars) {
  const segs = src.split('=').map(s => s.trim());
  if (segs.some(s => !s)) throw new Error('Ada bagian kosong di sekitar tanda "="');
  let nama = '';
  if (segs.length >= 2 && ID_FULL.test(segs[0])) {
    nama = segs.shift();
    if (RESERVED.has(nama)) throw new Error(nama === 'x' ? '"x" dipakai sebagai tanda kali, pakai nama lain (mis. x_1)' : '"' + nama + '" nama khusus, pakai nama lain');
  }
  const asts = segs.map(parse);
  let hasil = null, lastErr = null;
  for (const a of asts) {
    try { hasil = evalAst(a, vars); break; } catch (e) { lastErr = e; }
  }
  if (hasil === null) throw lastErr;
  if (!Number.isFinite(hasil)) throw new Error('Hasil tidak terdefinisi (bagi nol atau akar negatif?)');
  return { nama, ekspresi: segs.join(' = '), hasil: Number(hasil.toPrecision(15)) };
}

/* ================= 5. Rumus -> tampilan (KaTeX) ================= */
function texName(name) {
  const i = name.indexOf('_');
  const base = (i > 0 ? name.slice(0, i) : name).replace(/_/g, '\\_');
  const sub = i > 0 ? name.slice(i + 1).replace(/_/g, ',') : '';
  const g1 = c => (GREEK[c] ? GREEK[c] + ' ' : c);
  let s = [...base].length === 1 ? g1(base) : '\\mathit{' + [...base].map(g1).join('') + '}';
  if (sub) {
    const st = [...sub].map(g1).join('');
    s += '_{' + ([...sub].length > 1 ? '\\mathrm{' + st + '}' : st) + '}';
  }
  return s;
}
function numTex(raw) {
  const m = /^(.*?)[eE]([+-]?\d+)$/.exec(raw);
  const mant = (m ? m[1] : raw).replace(',', '{,}');
  return m ? mant + ' \\times 10^{' + m[2] + '}' : mant;
}
const inner = n => (n.t === 'grp' ? tex(n.a) : tex(n));
function fnTex(n) {
  if (n.name === 'sqrt') return '\\sqrt{' + tex(n.a) + '}';
  if (n.name === 'abs') return '\\left|' + tex(n.a) + '\\right|';
  if (n.name === 'exp') return 'e^{' + inner(n.a) + '}';
  const map = { sin: '\\sin', cos: '\\cos', tan: '\\tan', ln: '\\ln', log: '\\log', asin: '\\sin^{-1}', acos: '\\cos^{-1}', atan: '\\tan^{-1}',
    round: '\\operatorname{round}', floor: '\\operatorname{floor}', ceil: '\\operatorname{ceil}' };
  return map[n.name] + '\\left(' + tex(n.a) + '\\right)';
}
function tex(n) {
  switch (n.t) {
    case 'num': return numTex(n.raw);
    case 'id': return n.name === 'pi' || n.name === 'π' ? '\\pi' : texName(n.name);
    case 'grp': return '\\left(' + tex(n.a) + '\\right)';
    case 'neg': return '-' + tex(n.a);
    case 'deg': return tex(n.a) + '^{\\circ}';
    case 'pow': return tex(n.a) + '^{' + inner(n.b) + '}';
    case 'fn': return fnTex(n);
    case 'bin':
      if (n.o === '/') return '\\frac{' + inner(n.a) + '}{' + inner(n.b) + '}';
      if (n.o === '*') return tex(n.a) + (n.imp ? ' \\, ' : ' \\times ') + tex(n.b);
      return tex(n.a) + ' ' + n.o + ' ' + tex(n.b);
  }
  return '';
}
function katexHtml(t) {
  if (!window.katex) return null;
  try { return katex.renderToString(t, { throwOnError: false, output: 'html' }); } catch (e) { return null; }
}

const cache = new Map();
function formulaHtml(src) {
  if (cache.has(src)) return cache.get(src);
  let h = null;
  try { h = katexHtml(src.split('=').map(s => tex(parse(s.trim()))).join(' = ')); } catch (e) {}
  if (!h) h = '<span class="raw">' + esc(src) + '</span>';
  if (cache.size > 3000) cache.clear();
  cache.set(src, h);
  return h;
}
function soften(s) {
  let t = s.replace(/(?:a?sin|a?cos|a?tan|ln|log|exp|abs|sqrt|round|floor|ceil|√)\s*\(\s*$/, '');
  t = t.replace(/\s+x\s*$/, '').replace(/[\s+\-*\/^×÷−·(]+$/, '');
  const open = (t.match(/\(/g) || []).length, closeN = (t.match(/\)/g) || []).length;
  return t + ')'.repeat(Math.max(0, open - closeN));
}
function softParse(s) { try { return parse(s); } catch (e) { return parse(soften(s)); } }

function noteFormula(f) {
  const src = f.trim(); if (!src) return '';
  if (src.includes('\\')) return katexHtml(src) || '<span class="raw">' + esc(src) + '</span>';
  return formulaHtml(src);
}
function noteHtml(s) {
  const txt = t => esc(t).replace(/\n/g, '<br>');
  const re = /\$([^$\n]+)\$/g; let out = '', last = 0, m;
  while ((m = re.exec(s))) { out += txt(s.slice(last, m.index)) + noteFormula(m[1]); last = re.lastIndex; }
  return out + txt(s.slice(last));
}

/* ================= 6. Tampilan ================= */
function rowHtml(r) {
  const ft = fullText(r);
  return '<div class="row' + (r.pending ? ' pending' : '') + '">' +
    '<div class="main"><div class="eq" data-load="' + esc(ft) + '" title="Klik untuk memakai ulang rumus ini">' + formulaHtml(ft) + '</div>' +
    '<span class="res" data-k="' + esc(shortNum(r.hasil)) + '" title="Klik untuk memasukkan hasil ke input">= ' + fmt(r.hasil) + '</span>' +
    '<button type="button" class="ico" data-tonote="' + esc(r.id) + '" title="Sisipkan ke catatan">✎</button>' +
    '<button type="button" class="ico del" data-del="' + esc(r.id) + '" title="Hapus baris">✕</button></div>' +
    '<input class="ket" data-id="' + esc(r.id) + '" placeholder="+ keterangan (arti variabel / simbol)" value="' + esc(r.ket) + '"></div>';
}
function groupHtml(g, gr) {
  const col = collapsed.has(g.id);
  const d = new Date(g.t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  return '<section class="grp' + (g.id === activeId ? ' active' : '') + (col ? ' collapsed' : '') + '" data-gid="' + esc(g.id) + '">' +
    '<div class="gh"><button type="button" class="tg" data-toggle="' + esc(g.id) + '" title="Lipat / buka">' + (col ? '▸' : '▾') + '</button>' +
    '<input class="gt" data-gtitle="' + esc(g.id) + '" value="' + esc(g.judul) + '" maxlength="80">' +
    '<span class="gc">' + d + ' · ' + gr.length + ' baris</span>' +
    '<button type="button" class="ico del" data-gdel="' + esc(g.id) + '" title="Hapus kolom ini">🗑</button></div>' +
    '<div class="gb">' + (gr.length ? gr.map(rowHtml).join('') : '<div class="empty small">Belum ada perhitungan di kolom ini.</div>') + '</div>' +
    '<div class="concl" data-concl="' + esc(g.id) + '"' + (g.catatan ? '' : ' hidden') + '>' + (g.catatan ? '<b>Kesimpulan</b><div>' + noteHtml(g.catatan) + '</div>' : '') + '</div>' +
    '</section>';
}
function render(scrollTo) {
  const el = $('#list'), st = el.scrollTop;
  const q = query.trim().toLowerCase();
  let html = '';
  groups.forEach(g => {
    let gr = rows.filter(r => r.kolom === g.id);
    if (q) {
      const titleHit = g.judul.toLowerCase().includes(q);
      const hit = gr.filter(r => (r.nama + ' ' + r.ekspresi + ' ' + r.ket).toLowerCase().includes(q));
      if (!titleHit && !hit.length) return;
      if (!titleHit) gr = hit;
    }
    html += groupHtml(g, gr);
  });
  el.innerHTML = html || '<div class="empty">Tidak ada yang cocok.</div>';
  el.scrollTop = st;
  if (scrollTo === 'bottom') el.scrollTop = el.scrollHeight;
  if (scrollTo === 'active') {
    const s = el.querySelector('.grp.active');
    if (s) el.scrollTop = s.offsetTop + s.offsetHeight - el.clientHeight + 8;
  }
  updateLabels(); renderVars(); loadNote(false); livePreview();
}
function softRender() {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.closest && (a.closest('#list') || a.closest('#vars'))) { needRender = true; return; }
  render();
}
function updateLabels() {
  const g = activeGroup(), n = g ? g.judul : '';
  $('#curGrp').textContent = n;
  $$('.gname').forEach(e => { e.textContent = n; });
}
function updateConcl(g) {
  const el = document.querySelector('[data-concl="' + g.id + '"]'); if (!el) return;
  el.hidden = !g.catatan;
  el.innerHTML = g.catatan ? '<b>Kesimpulan</b><div>' + noteHtml(g.catatan) + '</div>' : '';
}
function nameHtml(k) { return katexHtml(texName(k)) || esc(k); }
function renderVars() {
  const el = $('#vars');
  if (el.contains(document.activeElement)) return;
  const vars = [...buildVars(activeId)].filter(([k]) => k !== 'ans');
  el.innerHTML = vars.length ? vars.map(([k, r]) =>
    '<div class="var"><div class="top" data-k="' + esc(k) + '"><span class="nm">' + nameHtml(k) + '</span><span class="vl">' + fmt(r.hasil) + '</span></div>' +
    '<input class="ket" data-id="' + esc(r.id) + '" placeholder="+ arti variabel" value="' + esc(r.ket) + '"></div>').join('')
    : '<div class="empty">Belum ada variabel di kolom ini.</div>';
}
function loadNote(force) {
  const g = activeGroup(), ta = $('#noteTa'); if (!g) return;
  if ((force || document.activeElement !== ta) && ta.value !== g.catatan) ta.value = g.catatan;
  $('#notePrev').innerHTML = noteHtml(ta.value) || '<span class="ph">Teks dan rumus tampil di sini.</span>';
}
function showTab(name) {
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  $$('.pane').forEach(p => { p.hidden = p.dataset.pane !== name; });
  if (name === 'note') loadNote(false);
}

/* ================= 7. Kolom & variabel ================= */
function buildVars(gid) {
  const m = new Map(); let last = null;
  rows.forEach(r => { if (r.kolom !== gid) return; last = r; if (r.nama) m.set(r.nama, r); });
  if (last) m.set('ans', { nama: 'ans', hasil: last.hasil, ket: '' });
  return m;
}
function ensureGroups(createDefault) {
  if (rows.some(r => r.kolom === 'lama') && !groups.some(g => g.id === 'lama')) {
    groups.push({ id: 'lama', t: rows.find(r => r.kolom === 'lama').t, judul: 'Riwayat lama', catatan: '', virtual: true });
  }
  groups.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  if (!groups.length && createDefault) {
    groups.push({ id: uid(), t: new Date().toISOString(), judul: 'Kolom 1', catatan: '', gnew: true });
  }
  if (groups.length && !groups.some(g => g.id === activeId)) activeId = groups[groups.length - 1].id;
}
function setActive(id) {
  if (id === activeId || !groups.some(g => g.id === id)) return;
  activeId = id; localStorage.setItem('kal_active', id);
  $$('.grp').forEach(el => el.classList.toggle('active', el.dataset.gid === id));
  updateLabels(); renderVars(); loadNote(true); livePreview();
}
function newGroup() {
  const g = { id: uid(), t: new Date().toISOString(), judul: 'Kolom ' + (groups.length + 1), catatan: '', gnew: true };
  groups.push(g); activeId = g.id; save();
  render('active'); loadNote(true);
  const t = document.querySelector('.grp.active .gt'); if (t) { t.focus(); t.select(); }
  sync();
}
function toggleGrp(id) {
  if (collapsed.has(id)) collapsed.delete(id); else collapsed.add(id);
  localStorage.setItem('kal_col', JSON.stringify([...collapsed]));
  const sec = document.querySelector('.grp[data-gid="' + id + '"]');
  if (sec) { sec.classList.toggle('collapsed', collapsed.has(id)); sec.querySelector('.tg').textContent = collapsed.has(id) ? '▸' : '▾'; }
}
function setTitle(id, val, el) {
  const g = groups.find(x => x.id === id); if (!g) return;
  const v = val.trim();
  if (!v) { el.value = g.judul; return; }
  if (v === g.judul) return;
  g.judul = v; g.dirty = true; save(); updateLabels(); setStatus(); sync();
}
function setKet(id, ket) {
  const r = rows.find(x => x.id === id);
  if (!r || r.ket === ket) return;
  r.ket = ket; r.dirtyKet = true; save();
  $$('.ket[data-id="' + id + '"]').forEach(i => { if (i !== document.activeElement && i.value !== ket) i.value = ket; });
  setStatus(); sync();
}
async function hapus(id) {
  const r = rows.find(x => x.id === id); if (!r) return;
  if (!confirm('Hapus baris ini?\n' + fullText(r))) return;
  if (!r.pending) {
    try { setStatus('● Menghapus…'); await api('delete', { id }); } catch (e) { handleErr(e); return; }
  }
  rows = rows.filter(x => x.id !== id); save(); render(); setStatus();
}
async function hapusGrup(id) {
  const g = groups.find(x => x.id === id); if (!g) return;
  const n = rows.filter(r => r.kolom === id).length;
  if (!confirm('Hapus kolom "' + g.judul + '" beserta ' + n + ' baris perhitungannya?')) return;
  if (!g.gnew) {
    try { setStatus('● Menghapus…'); await api('gdel', { id }); } catch (e) { handleErr(e); return; }
  }
  rows = rows.filter(r => r.kolom !== id);
  groups = groups.filter(x => x.id !== id);
  ensureGroups(true); save(); render(); loadNote(true); setStatus();
}

/* ================= 8. Input, keypad, simbol ================= */
function targetField() {
  const f = document.activeElement;
  return f && (f.id === 'inp' || f.id === 'noteTa') ? f : (lastField || inp);
}
function insertText(t) {
  const f = targetField(); f.focus();
  const s = f.selectionStart == null ? f.value.length : f.selectionStart;
  const e = f.selectionEnd == null ? s : f.selectionEnd;
  f.setRangeText(t, s, e, 'end');
  f.dispatchEvent(new Event('input', { bubbles: true }));
}
function act(name) {
  const f = targetField();
  if (name === 'bksp') {
    f.focus();
    const s = f.selectionStart, e = f.selectionEnd;
    if (s !== e) f.setRangeText('', s, e, 'end'); else if (s > 0) f.setRangeText('', s - 1, s, 'end');
    f.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (name === 'clear') {
    inp.value = ''; inp.focus(); inp.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (name === 'enter') {
    $('#cform').requestSubmit();
  } else if (name === 'mathmark') {
    const ta = $('#noteTa'); ta.focus();
    const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e);
    ta.setRangeText('$' + sel + '$', s, e, 'end');
    if (!sel) ta.setSelectionRange(s + 1, s + 1);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (name === 'allrows') {
    const txt = rows.filter(r => r.kolom === activeId).map(noteLine).join('\n');
    if (txt) appendNote(txt);
  }
}
function appendNote(text) {
  const ta = $('#noteTa'), cur = ta.value;
  ta.value = cur + (cur && !cur.endsWith('\n') ? '\n' : '') + text + '\n';
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function livePreview() {
  const v = inp.value.trim();
  $('#err').textContent = '';
  const box = $('#pvf'), res = $('#pvr');
  if (!v) { box.innerHTML = '<span class="ph">Rumus yang kamu ketik tampil rapi di sini</span>'; res.textContent = ''; return; }
  let h = null;
  try {
    const body = v.replace(/[\s=]+$/, '');
    h = katexHtml(body.split('=').map(s => tex(softParse(s.trim()))).join(' = ') + (/=\s*$/.test(v) ? ' =' : ''));
  } catch (e) {}
  box.innerHTML = h || '<span class="raw">' + esc(v) + '</span>';
  try { res.textContent = '= ' + fmt(parseLine(v, buildVars(activeId)).hasil); } catch (e) { res.textContent = ''; }
}
function submit(ev) {
  ev.preventDefault();
  const src = inp.value.trim(); if (!src) return;
  const vars = buildVars(activeId);
  let h;
  try { h = parseLine(src, vars); } catch (e) { $('#err').textContent = e.message; return; }
  const prev = h.nama ? vars.get(h.nama) : null;
  rows.push({ id: uid(), t: new Date().toISOString(), kolom: activeId, nama: h.nama, ekspresi: h.ekspresi, hasil: h.hasil, ket: prev && prev.ket ? prev.ket : '', pending: true });
  save(); inp.value = ''; hIdx = -1; render('active'); sync();
}
function buildKeys() {
  const mk = a => a.map(([l, t, c, a2]) => '<button type="button" class="key ' + (c || '') + '"' + (a2 ? ' data-act="' + a2 + '"' : ' data-k="' + esc(t) + '"') + '>' + l + '</button>').join('');
  $('#kgF').innerHTML = mk(KEYS_F); $('#kgN').innerHTML = mk(KEYS_N);
}
function buildSyms() {
  $('#symBox').innerHTML = SYMS.map(([title, items]) => '<h4>' + title + '</h4><div class="sg">' +
    items.map(s => '<button type="button" class="sb" data-k="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>').join('');
}

/* ================= 9. Sinkron ================= */
const pendingCount = () => rows.filter(r => r.pending || r.dirtyKet).length + groups.filter(g => g.gnew || g.dirty).length;
function setStatus(text) {
  const n = pendingCount();
  $('#status').textContent = text || (n ? '● ' + n + ' belum terkirim' : '● Tersinkron');
}
function showLogin(msg) {
  $('#app').hidden = true; $('#login').hidden = false;
  $('#lerr').textContent = msg || ''; $('#pin').value = ''; $('#pin').focus();
}
function handleErr(e) {
  if (e.auth) { showLogin(e.message); return; }
  setStatus('● ' + e.message + (pendingCount() ? ' (data tersimpan di perangkat)' : ''));
}
async function sync() {
  if (busy) { again = true; return; }
  busy = true; setStatus('● Menyinkronkan…');
  try {
    for (const g of groups.filter(x => x.gnew)) {
      const sj = g.judul, sc = g.catatan;
      await api('gadd', { g: { id: g.id, t: g.t, judul: sj, catatan: sc } });
      g.gnew = false; g.dirty = g.judul !== sj || g.catatan !== sc; save();
    }
    for (const g of groups.filter(x => x.dirty && !x.gnew)) {
      const sj = g.judul, sc = g.catatan;
      await api('gset', { g: { id: g.id, t: g.t, judul: sj, catatan: sc } });
      g.virtual = false; if (g.judul === sj && g.catatan === sc) g.dirty = false; save();
    }
    for (const r of rows.filter(x => x.pending)) {
      const sent = r.ket;
      await api('add', { row: { id: r.id, t: r.t, kolom: r.kolom, nama: r.nama, ekspresi: r.ekspresi, hasil: r.hasil, ket: sent } });
      r.pending = false; r.dirtyKet = r.ket !== sent; save();
    }
    for (const r of rows.filter(x => x.dirtyKet && !x.pending)) {
      const sent = r.ket;
      await api('note', { id: r.id, ket: sent });
      if (r.ket === sent) r.dirtyKet = false; save();
    }
    const data = await api('list');
    const localR = new Map(rows.map(r => [r.id, r]));
    const sIds = new Set(data.rows.map(r => r.id));
    rows = data.rows.map(r => {
      r.kolom = r.kolom || 'lama';
      const l = localR.get(r.id);
      return l && l.dirtyKet ? { ...r, ket: l.ket, dirtyKet: true } : r;
    }).concat(rows.filter(r => r.pending && !sIds.has(r.id)));
    const sg = data.groups || [];
    const localG = new Map(groups.map(g => [g.id, g]));
    const sgIds = new Set(sg.map(g => g.id));
    groups = sg.map(g => {
      const l = localG.get(g.id);
      return l && l.dirty ? { ...g, judul: l.judul, catatan: l.catatan, dirty: true } : g;
    }).concat(groups.filter(g => (g.gnew || g.virtual) && !sgIds.has(g.id)));
    ensureGroups(false); save(); softRender(); setStatus();
  } catch (e) { handleErr(e); }
  finally { busy = false; if (again) { again = false; sync(); } }
}
async function startApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  if (!groups.length && !rows.length) { setStatus('● Memuat…'); await sync(); if ($('#app').hidden) return; }
  ensureGroups(true); save(); render('bottom'); setStatus(); inp.focus();
  sync();
}

/* ================= 10. Event ================= */
$('#cform').addEventListener('submit', submit);
inp.addEventListener('input', () => { hIdx = -1; livePreview(); });
inp.addEventListener('keydown', e => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  const past = rows.filter(r => r.kolom === activeId).map(fullText);
  if (!past.length) return;
  e.preventDefault();
  hIdx = e.key === 'ArrowUp' ? Math.min(hIdx + 1, past.length - 1) : Math.max(hIdx - 1, -1);
  inp.value = hIdx < 0 ? '' : past[past.length - 1 - hIdx];
  livePreview();
});
$('#search').addEventListener('input', e => { query = e.target.value; render(); });
$('#vbtn').addEventListener('click', () => $('#side').classList.toggle('open'));
$('#newGrp').addEventListener('click', newGroup);
$('#kpBtn').addEventListener('click', () => {
  const k = $('#kp'); k.hidden = !k.hidden;
  localStorage.setItem('kal_kp', k.hidden ? '0' : '1');
});
$('#modeBtn').addEventListener('click', () => {
  mode = mode === 'deg' ? 'rad' : 'deg';
  localStorage.setItem('kal_mode', mode);
  $('#modeBtn').textContent = mode.toUpperCase(); livePreview();
});
$('#lock').addEventListener('click', () => {
  ['kal_pin', 'kal_rows', 'kal_groups', 'kal_active'].forEach(k => localStorage.removeItem(k));
  pin = ''; rows = []; groups = []; activeId = ''; showLogin();
});
$$('.tab').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
$('#noteTa').addEventListener('input', e => {
  const g = activeGroup(); if (!g) return;
  g.catatan = e.target.value; g.dirty = true; save();
  $('#notePrev').innerHTML = noteHtml(g.catatan) || '<span class="ph">Teks dan rumus tampil di sini.</span>';
  updateConcl(g); setStatus();
  clearTimeout(noteTimer); noteTimer = setTimeout(sync, 1000);
});

document.addEventListener('focusin', e => {
  if (e.target.id === 'inp' || e.target.id === 'noteTa') lastField = e.target;
  const g = e.target.closest && e.target.closest('.grp'); if (g) setActive(g.dataset.gid);
});
document.addEventListener('focusout', () => {
  if (!needRender) return;
  setTimeout(() => { if (needRender) { needRender = false; softRender(); } }, 80);
});
document.addEventListener('mousedown', e => {
  if (e.target.closest('.key, .sb, .nbtns button')) e.preventDefault(); // jaga fokus di kolom input
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.classList.contains('ket')) setKet(t.dataset.id, t.value.trim());
  else if (t.dataset.gtitle) setTitle(t.dataset.gtitle, t.value, t);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gtitle) { e.preventDefault(); inp.focus(); }
});
document.addEventListener('click', e => {
  const t = e.target;
  const gEl = t.closest('.grp'); if (gEl) setActive(gEl.dataset.gid);
  let b;
  if ((b = t.closest('[data-k]'))) { insertText(b.dataset.k); return; }
  if ((b = t.closest('[data-act]'))) { act(b.dataset.act); return; }
  if ((b = t.closest('[data-load]'))) { inp.value = b.dataset.load; hIdx = -1; inp.focus(); livePreview(); return; }
  if ((b = t.closest('[data-tonote]'))) {
    const r = rows.find(x => x.id === b.dataset.tonote); if (!r) return;
    setActive(r.kolom); showTab('note'); $('#side').classList.add('open'); appendNote(noteLine(r)); return;
  }
  if ((b = t.closest('[data-del]'))) { hapus(b.dataset.del); return; }
  if ((b = t.closest('[data-gdel]'))) { hapusGrup(b.dataset.gdel); return; }
  if ((b = t.closest('[data-toggle]'))) { toggleGrp(b.dataset.toggle); return; }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && pin && !$('#app').hidden) sync(); });
window.addEventListener('online', () => { if (pin) sync(); });

$('#lform').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('#pin').value.trim(); if (!v) return;
  pin = v; $('#lerr').textContent = 'Memeriksa…';
  try { await api('list'); localStorage.setItem('kal_pin', pin); startApp(); }
  catch (err) { $('#lerr').textContent = err.message; }
});

/* ================= 11. Mulai ================= */
buildKeys(); buildSyms();
$('#modeBtn').textContent = mode.toUpperCase();
$('#kp').hidden = localStorage.getItem('kal_kp') === '0';
if (pin) startApp(); else showLogin();
})();
