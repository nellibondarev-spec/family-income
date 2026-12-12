import { firebaseConfig } from './firebase-config.js';

// ---------- constants ----------
const PEOPLE = ['Нелли', 'Коля', 'Совместный'];
const COLORS = { 'Нелли': '#EE8A3C', 'Коля': '#24418F', 'Совместный': '#A9C5F5' };
const AV_BG = { 'Нелли': '#FCE3CF', 'Коля': '#D5DDF2', 'Совместный': '#DDE8FB' };
const SOURCES = ['Уроки', 'Аренда', 'Т-Банк', 'Джон', 'Китай', 'Ильдар', 'Протех'];
const CUR = { RUB: '₽', USD: '$', CNY: '¥' };
const CUR_NAME = { RUB: 'Рубли', USD: 'Доллары', CNY: 'Юани' };
const M_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const M_FULL = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const M_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const DEFAULT_GOAL = 100000;
const MAX_RECEIPT = 900 * 1024; // одна запись в базе ≤ 1 МБ

const isDemo = !firebaseConfig.apiKey || firebaseConfig.apiKey.includes('ВСТАВЬТЕ');

// ---------- helpers ----------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dateLong = (iso) => { const [y, m, d] = iso.split('-').map(Number); return d + ' ' + M_GEN[m - 1] + ' ' + y; };
const parseAmount = (s) => parseFloat(String(s).replace(/\s/g, '').replace(',', '.')) || 0;
const fmtOrig = (e) => e.currency === 'USD' ? '$ ' + fmt(e.amount, e.amount % 1 ? 2 : 0) : fmt(e.amount, e.amount % 1 ? 2 : 0) + ' ' + CUR[e.currency];
let toastTimer;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms); }
const icon = {
  home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  plus: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  stats: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
  clip: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg>',
  clipS: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" role="img" aria-label="есть платёжка"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg>'
};

// ---------- exchange rates (ЦБ РФ) ----------
// Курсы ЦБ РФ берём через cbr-xml-daily.ru: это копия официальных данных cbr.ru, доступная из браузера.
const rateMem = JSON.parse(localStorage.getItem('rates') || '{}');
async function fetchJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }
function pick(j) {
  const v = j.Valute;
  return { USD: v.USD.Value / v.USD.Nominal, CNY: v.CNY.Value / v.CNY.Nominal, date: (j.Date || '').slice(0, 10) };
}
async function getRates(iso) {
  if (rateMem[iso]) return rateMem[iso];
  let res = null;
  if (iso >= todayISO()) {
    res = pick(await fetchJson('https://www.cbr-xml-daily.ru/daily_json.js'));
  } else {
    const d = new Date(iso + 'T12:00:00');
    for (let i = 0; i < 12 && !res; i++) {
      const p = d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
      try { res = pick(await fetchJson('https://www.cbr-xml-daily.ru/archive/' + p + '/daily_json.js')); } catch (e) { d.setDate(d.getDate() - 1); }
    }
  }
  if (!res) throw new Error('no rate');
  if (iso < todayISO()) { rateMem[iso] = res; localStorage.setItem('rates', JSON.stringify(rateMem)); }
  return res;
}
function toUSD(amount, cur, r) { if (cur === 'USD') return amount; if (cur === 'RUB') return amount / r.USD; return amount * r.CNY / r.USD; }

// ---------- data store ----------
let store;
async function makeStore() {
  if (isDemo) {
    const L = (k, d) => JSON.parse(localStorage.getItem('demo_' + k) || JSON.stringify(d));
    const S = (k, v) => localStorage.setItem('demo_' + k, JSON.stringify(v));
    let cbE, cbG;
    const emit = () => { cbE && cbE(L('entries', [])); cbG && cbG(L('goals', {})); };
    return {
      demo: true,
      onAuth(cb) { cb({ email: 'demo', name: localStorage.getItem('me') || '' }); },
      async login() {}, async logout() { toast('Это демо-режим'); },
      subscribe(onE, onG) { cbE = onE; cbG = onG; emit(); },
      async add(e) { const all = L('entries', []); const id = 'd' + Date.now(); all.push({ ...e, id }); S('entries', all); emit(); return id; },
      async update(id, e) { S('entries', L('entries', []).map((x) => x.id === id ? { ...x, ...e, id } : x)); emit(); },
      async remove(id) { S('entries', L('entries', []).filter((x) => x.id !== id)); localStorage.removeItem('demo_r_' + id); emit(); },
      async putMany(list) { const all = L('entries', []).filter((x) => !list.some((n) => n.id === x.id)); S('entries', all.concat(list)); emit(); },
      async saveReceipt(id, r) { try { localStorage.setItem('demo_r_' + id, JSON.stringify(r)); } catch (e) { throw new Error('В демо-режиме места мало, файл не сохранён'); } },
      async getReceipt(id) { return JSON.parse(localStorage.getItem('demo_r_' + id) || 'null'); },
      async deleteReceipt(id) { localStorage.removeItem('demo_r_' + id); },
      async setGoal(y, v) { const g = L('goals', {}); g[y] = v; S('goals', g); emit(); }
    };
  }
  const V = '11.0.2';
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  await A.setPersistence(auth, A.browserLocalPersistence);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() });
  const entriesCol = F.collection(db, 'entries');
  const clean = (e) => { const o = { ...e }; delete o.id; return o; };
  return {
    demo: false,
    onAuth(cb) { A.onAuthStateChanged(auth, (u) => cb(u ? { email: u.email, name: localStorage.getItem('me') || '' } : null)); },
    login: (em, pw) => A.signInWithEmailAndPassword(auth, em, pw),
    logout: () => A.signOut(auth),
    subscribe(onE, onG) {
      F.onSnapshot(entriesCol, (snap) => onE(snap.docs.map((d) => ({ ...d.data(), id: d.id }))));
      F.onSnapshot(F.doc(db, 'settings', 'goals'), (d) => onG(d.exists() ? d.data() : {}));
    },
    async add(e) { const r = await F.addDoc(entriesCol, { ...clean(e), createdAt: F.serverTimestamp() }); return r.id; },
    update: (id, e) => F.updateDoc(F.doc(db, 'entries', id), clean(e)),
    async putMany(list) { for (let i = 0; i < list.length; i += 400) { const b = F.writeBatch(db); list.slice(i, i + 400).forEach((e) => b.set(F.doc(db, 'entries', e.id), clean(e))); await b.commit(); } },
    async remove(id) { await F.deleteDoc(F.doc(db, 'entries', id)); await F.deleteDoc(F.doc(db, 'receipts', id)); },
    saveReceipt: (id, r) => F.setDoc(F.doc(db, 'receipts', id), r),
    async getReceipt(id) { const d = await F.getDoc(F.doc(db, 'receipts', id)); return d.exists() ? d.data() : null; },
    deleteReceipt: (id) => F.deleteDoc(F.doc(db, 'receipts', id)),
    setGoal: (y, v) => F.setDoc(F.doc(db, 'settings', 'goals'), { [y]: v }, { merge: true })
  };
}

// ---------- receipts ----------
function readAsDataURL(file) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); }); }
async function prepareReceipt(file) {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_RECEIPT * 0.74) throw new Error('PDF больше 650 КБ. Сделайте скриншот платёжки и прикрепите его.');
    return { data: await readAsDataURL(file), type: 'pdf', name: file.name };
  }
  const url = await readAsDataURL(file);
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Не удалось открыть картинку')); i.src = url; });
  let max = 1600, q = 0.75, out;
  for (let k = 0; k < 8; k++) {
    const sc = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length < MAX_RECEIPT) break;
    max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.05);
  }
  return { data: out, type: 'image', name: file.name || 'photo.jpg' };
}
async function openReceipt(id) {
  toast('Открываю платёжку…', 1200);
  const r = await store.getReceipt(id);
  if (!r) { toast('Платёжка не найдена'); return; }
  const v = document.createElement('div'); v.className = 'viewer';
  v.innerHTML = `<div class="bar2"><button type="button" data-close>Закрыть</button><a href="${r.data}" download="${esc(r.name || 'platezhka')}">Сохранить</a></div>` +
    (r.type === 'pdf' ? `<iframe src="${r.data}" title="Платёжка"></iframe>` : `<img src="${r.data}" alt="Платёжка">`);
  v.querySelector('[data-close]').onclick = () => v.remove();
  document.body.appendChild(v);
}

// ---------- state ----------
const st = { src: null, user: null, entries: [], goals: {}, view: 'home', year: new Date().getFullYear(), month: null, form: null, listYear: new Date().getFullYear(), listMonth: null };

const yearOf = (e) => Number(e.date.slice(0, 4));
const monthOf = (e) => Number(e.date.slice(5, 7)) - 1;
const goalFor = (y) => Number(st.goals[y]) || DEFAULT_GOAL;
const sum = (arr) => arr.reduce((t, e) => t + (Number(e.usd) || 0), 0);
// Сумма в рублях: рублёвые доходы как есть, остальные по курсу ЦБ на дату дохода.
const rubPending = new Set(); const rubFailed = new Set();
function rubOf(e) {
  if (e.currency === 'RUB') return Number(e.amount) || 0;
  const r = e.rate && e.rate.USD ? e.rate : rateMem[e.date];
  if (r && r.USD) return (Number(e.usd) || 0) * r.USD;
  if (!rubFailed.has(e.date)) rubPending.add(e.date); return null;
}
function rubSum(arr) { let t = 0, missing = 0; arr.forEach((e) => { const v = rubOf(e); if (v === null) missing++; else t += v; }); return { t, missing }; }
let rubLoading = false;
async function fillRates() {
  if (rubLoading || !rubPending.size) return; rubLoading = true;
  const dates = [...rubPending]; rubPending.clear();
  for (const d of dates) { try { const r = await getRates(d); rateMem[d] = r; } catch (e) { rubFailed.add(d); } }
  localStorage.setItem('rates', JSON.stringify(rateMem));
  rubLoading = false; if (st.view !== 'form') render();
}
function years() { const s = new Set(st.entries.map(yearOf)); s.add(new Date().getFullYear()); s.add(new Date().getFullYear() + 1); return [...s].sort(); }
function sortedEntries(list) { return list.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); }

function entryRow(e) {
  return `<button type="button" class="entry" data-edit="${esc(e.id)}">
    <div class="av" style="background:${AV_BG[e.who] || '#EEF0F4'}">${esc((e.who || '?')[0])}</div>
    <div class="t"><div>${esc(e.source)}${e.detail ? ' · ' + esc(e.detail) : ''}</div>
      <div class="muted row" style="gap:4px">${dateLong(e.date)} · ${esc(e.who)} ${e.hasReceipt ? icon.clipS : ''}</div></div>
    <div class="amt">${fmtOrig(e)}${e.currency !== 'USD' ? `<small>$ ${fmt(e.usd, 2)}</small>` : ''}</div>
  </button>`;
}


// ---------- source filter & donut ----------
const SRC_COLORS = ['#24418F', '#EE8A3C', '#A9C5F5', '#0F766E', '#F2C14E', '#8A94A6'];
function srcTotals(list) { const m = {}; list.forEach((e) => { m[e.source] = (m[e.source] || 0) + (Number(e.usd) || 0); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
const bySrc = (list) => st.src ? list.filter((e) => e.source === st.src) : list;
function srcChips(list) {
  const names = srcTotals(list).map(([n]) => n);
  if (st.src) { const i = names.indexOf(st.src); if (i >= 0) names.splice(i, 1); names.unshift(st.src); }
  return `<div class="pills">${[['', 'Все источники']].concat(names.map((n) => [n, n])).map(([v, l]) => `<button type="button" class="pill ${(st.src || '') === v ? 'on' : ''}" data-srcf="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
}
function topSegments(list) {
  const t = srcTotals(list); const top = t.slice(0, 5); const rest = t.slice(5).reduce((a, [, v]) => a + v, 0);
  const segs = top.map(([n, v], i) => ({ label: n, value: v, color: SRC_COLORS[i] }));
  if (rest > 0) segs.push({ label: 'Остальные', value: rest, color: SRC_COLORS[5] });
  return segs;
}
function donut(segs, big, small) {
  const R = 70, C = 2 * Math.PI * R, tot = segs.reduce((a, s) => a + s.value, 0) || 1; let off = 0;
  const arcs = segs.filter((s) => s.value > 0).map((s) => { const len = s.value / tot * C; const a = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${s.color}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 90 90)"/>`; off += len; return a; }).join('');
  return `<div class="ring" style="width:180px;height:180px"><svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="${R}" fill="none" stroke="#E6E9F0" stroke-width="22"/>${arcs}</svg>
    <div class="c"><div class="num" style="font-size:26px">${big}</div><div class="muted" style="text-align:center;max-width:110px">${small}</div></div></div>`;
}
function legend(segs, total) {
  return segs.map((s) => `<button type="button" class="row between" data-srcf="${s.label === 'Остальные' ? '' : esc(s.label)}" style="width:100%;font-size:14px;min-height:36px"><span class="row" style="gap:8px"><span class="dot" style="background:${s.color}"></span>${esc(s.label)}</span><span style="font-weight:600">$ ${fmt(s.value)} · ${total ? Math.round(s.value / total * 100) : 0}%</span></button>`).join('');
}
function srcCard(ye) {
  const total = sum(ye);
  if (st.src) {
    const part = ye.filter((e) => e.source === st.src), v = sum(part), share = total ? v / total : 0;
    const rub = rubSum(part); if (rub.missing) setTimeout(fillRates, 0);
    const segs = [{ label: st.src, value: v, color: SRC_COLORS[0] }, { label: 'Остальные', value: Math.max(0, total - v), color: '#E6E9F0' }];
    return `${donut(segs, Math.round(share * 100) + '%', 'от всех доходов за ' + st.year)}
      <div class="grid2"><div class="stat"><div class="muted" style="font-size:12px">${esc(st.src)}, в долларах</div><div class="num">$ ${fmt(v)}</div></div>
        <div class="stat"><div class="muted" style="font-size:12px">${esc(st.src)}, в рублях</div><div class="num">${rub.missing && !rub.t ? 'считаю…' : (rub.missing ? '≈ ' : '') + fmt(rub.t) + ' ₽'}</div></div></div>
      <div class="muted">${part.length} записей · всего за год $ ${fmt(total)}</div>`;
  }
  const segs = topSegments(ye);
  return segs.length ? `${donut(segs, '$ ' + fmt(total), 'всего за ' + st.year)}<div>${legend(segs, total)}</div>` : '<div class="empty">Нет данных</div>';
}

// ---------- screens ----------
function renderHome() {
  const y = st.year;
  const ye = st.entries.filter((e) => yearOf(e) === y);
  const total = sum(ye), goal = goalFor(y), pct = goal ? total / goal : 0;
  const rub = rubSum(ye); if (rub.missing) setTimeout(fillRates, 0);
  const C = 2 * Math.PI * 80;
  const byP = PEOPLE.map((p) => sum(ye.filter((e) => e.who === p)));
  const recent = sortedEntries(bySrc(st.entries)).slice(0, 5);
  return `<div class="screen">
    <div class="row between"><div><div class="muted">Привет, ${esc(st.user.name)}</div><h1>Доходы семьи</h1></div>
      <select aria-label="Год" data-year class="pill" style="border:none">${years().map((v) => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="card" style="display:flex;flex-direction:column;gap:12px">
      <div class="row between"><div class="muted">Цель на ${y} год: $ ${fmt(goal)}</div><button type="button" class="link" data-goal>Изменить</button></div>
      <div class="ring"><svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="80" fill="none" stroke="#E6E9F0" stroke-width="18"/>
        ${pct > 0 ? `<circle cx="100" cy="100" r="80" fill="none" stroke="#24418F" stroke-width="18" stroke-linecap="round" stroke-dasharray="${(C * Math.min(pct, 1)).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>` : ''}</svg>
        <div class="c"><div class="num" style="font-size:34px">${Math.round(pct * 100)}%</div><div class="muted">выполнено</div></div></div>
      <div class="grid2"><div class="stat"><div class="muted" style="font-size:12px">Заработано в долларах</div><div class="num">$ ${fmt(total)}</div></div>
        <div class="stat"><div class="muted" style="font-size:12px">Заработано в рублях</div><div class="num">${rub.missing && !rub.t ? 'считаю…' : (rub.missing ? '≈ ' : '') + fmt(rub.t) + ' ₽'}</div></div></div>
      <div class="stat"><div class="muted" style="font-size:12px">Осталось до цели</div><div class="num">$ ${fmt(Math.max(0, goal - total))}</div></div>
    </div>
    <div class="card" style="display:flex;flex-direction:column;gap:12px"><div class="muted">Сколько заработали по источникам</div>${srcChips(ye)}${srcCard(ye)}</div>
    <div class="grid3">${PEOPLE.map((p, i) => `<div class="person"><div class="dot" style="background:${COLORS[p]}"></div><div class="muted" style="font-size:12px">${p}</div><div class="num" style="font-size:15px">$ ${fmt(byP[i])}</div></div>`).join('')}</div>
    <div class="card" style="padding:8px 16px">
      <div class="row between"><div class="muted">Последние записи${st.src ? ': ' + esc(st.src) : ''}</div><button type="button" class="link" data-go="list">Все записи</button></div>
      ${recent.length ? recent.map(entryRow).join('') : '<div class="empty">Пока нет записей. Нажмите «+» внизу.</div>'}
    </div>
  </div>`;
}

function renderStats() {
  const y = st.year;
  const yAll = st.entries.filter((e) => yearOf(e) === y);
  const ye = bySrc(yAll);
  const months = M_SHORT.map((_, i) => PEOPLE.map((p) => sum(ye.filter((e) => monthOf(e) === i && e.who === p))));
  const max = Math.max(1, ...months.map((m) => m[0] + m[1] + m[2]));
  const sel = st.month === null ? ye : ye.filter((e) => monthOf(e) === st.month);
  const per = PEOPLE.map((p) => sum(sel.filter((e) => e.who === p)));
  const pt = per[0] + per[1] + per[2];
  const selAll = st.month === null ? yAll : yAll.filter((e) => monthOf(e) === st.month);
  const segs = topSegments(selAll), selTotal = sum(selAll);
  const srcs = srcTotals(selAll);
  const h = (v) => Math.round(v / max * 150);
  return `<div class="screen">
    <h1>Статистика</h1>
    <div class="pills">${years().map((v) => `<button type="button" class="pill ${v === y ? 'on' : ''}" data-setyear="${v}">${v}</button>`).join('')}</div>
    ${srcChips(yAll)}
    <div class="card">
      <div class="row between" style="align-items:baseline"><div class="muted">${st.src ? esc(st.src) + ' · ' : ''}${st.month === null ? 'Весь ' + y + ' год' : M_FULL[st.month] + ' ' + y}</div><div class="num" style="font-size:22px">$ ${fmt(pt)}</div></div>
      <div class="bars">${months.map((m, i) => `<button type="button" class="bar ${st.month !== null && st.month !== i ? 'dim' : ''}" data-month="${i}" aria-label="${M_FULL[i]}: $ ${fmt(m[0] + m[1] + m[2])}">
        <div style="height:${h(m[2])}px;background:${COLORS['Совместный']}"></div><div style="height:${h(m[1])}px;background:${COLORS['Коля']}"></div><div style="height:${h(m[0])}px;background:${COLORS['Нелли']}"></div></button>`).join('')}</div>
      <div class="blabels">${M_SHORT.map((m) => `<div>${m}</div>`).join('')}</div>
      <div class="muted" style="margin-top:10px;font-size:12px">Нажмите на месяц, чтобы посмотреть подробно. Ещё раз, чтобы вернуться ко всему году.</div>
    </div>
    <div class="card" style="display:flex;flex-direction:column;gap:14px"><div class="muted">По людям</div>
      ${PEOPLE.map((p, i) => `<div style="display:flex;flex-direction:column;gap:6px"><div class="row between" style="font-size:14px"><div class="row" style="gap:8px"><div class="dot" style="background:${COLORS[p]}"></div>${p}</div><div style="font-weight:600">$ ${fmt(per[i])} · ${pt ? Math.round(per[i] / pt * 100) : 0}%</div></div>
        <div class="track"><div style="width:${pt ? (per[i] / pt * 100).toFixed(1) : 0}%;background:${COLORS[p]}"></div></div></div>`).join('')}
    </div>
    <div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="muted">По источникам (нажмите, чтобы выбрать)</div>
      ${srcs.length ? donut(segs, '$ ' + fmt(selTotal), st.month === null ? 'за ' + y + ' год' : 'за ' + M_FULL[st.month]) + srcs.map(([n, v]) => `<button type="button" data-srcf="${esc(n)}" style="width:100%;display:flex;flex-direction:column;gap:6px;text-align:left;padding:4px 0"><span class="row between" style="font-size:14px;width:100%"><span style="font-weight:${st.src === n ? 700 : 400}">${esc(n)}</span><span style="font-weight:600">$ ${fmt(v)} · ${selTotal ? Math.round(v / selTotal * 100) : 0}%</span></span><span class="track" style="width:100%"><span style="display:block;height:8px;border-radius:999px;width:${selTotal ? (v / selTotal * 100).toFixed(1) : 0}%;background:${st.src === n ? '#EE8A3C' : '#24418F'}"></span></span></button>`).join('') : '<div class="empty">Нет данных за этот период</div>'}
    </div>
  </div>`;
}

function renderList() {
  const y = st.listYear;
  let list = st.entries.filter((e) => yearOf(e) === y);
  if (st.listMonth !== null) list = list.filter((e) => monthOf(e) === st.listMonth);
  const allSrc = srcTotals(st.entries).map(([n]) => n);
  list = bySrc(list);
  list = sortedEntries(list);
  return `<div class="screen">
    <div class="row between"><h1>Все записи</h1><button type="button" class="link" data-go="home">Назад</button></div>
    <div class="row" style="gap:8px">
      <select aria-label="Год" data-listyear class="pill" style="border:none">${years().map((v) => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select aria-label="Месяц" data-listmonth class="pill" style="border:none;flex:1"><option value="">Все месяцы</option>${M_FULL.map((m, i) => `<option value="${i}" ${st.listMonth === i ? 'selected' : ''}>${m}</option>`).join('')}</select>
    </div>
    <select aria-label="Источник" data-listsrc class="pill" style="border:none;width:100%"><option value="">Все источники</option>${allSrc.map((n) => `<option ${st.src === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="muted">${list.length} записей · $ ${fmt(sum(list))}</div>
    <label class="attach">Импорт из Excel (таблица доходов)<input type="file" accept=".xlsx,.xls" data-import></label>
    <div class="card" style="padding:4px 16px">${list.length ? list.map(entryRow).join('') : '<div class="empty">Записей нет</div>'}</div>
  </div>`;
}

function renderForm() {
  const f = st.form;
  const rateLine = f.currency === 'USD' ? 'Доход в долларах, пересчёт не нужен'
    : f.rate ? `Курс ЦБ РФ на ${dateLong(f.date)}: 1 $ = ${fmt(f.rate.USD, 4)} ₽${f.currency === 'CNY' ? `, 1 ¥ = ${fmt(f.rate.CNY, 4)} ₽` : ''}`
    : f.rateErr ? 'Не удалось получить курс ЦБ. Проверьте интернет.' : 'Получаю курс ЦБ РФ…';
  const amt = parseAmount(f.amount);
  const usd = f.currency === 'USD' ? amt : f.rate ? toUSD(amt, f.currency, f.rate) : null;
  const srcList = [...new Set([...SOURCES, ...st.entries.map((e) => e.source)])];
  return `<div class="screen form">
    <div class="row between"><h1>${f.id ? 'Запись' : 'Новый доход'}</h1><button type="button" class="pill" style="background:var(--bg)" data-cancel>Отмена</button></div>
    <label class="field">Сумма<input class="big" inputmode="decimal" placeholder="0" value="${esc(f.amount)}" data-f="amount" autocomplete="off"></label>
    <div class="field">Валюта<div class="grid3">${Object.keys(CUR).map((c) => `<button type="button" class="seg ${f.currency === c ? 'on' : ''}" data-cur="${c}">${CUR[c]} ${CUR_NAME[c]}</button>`).join('')}</div></div>
    <div class="field">Чей доход<div class="grid3">${PEOPLE.map((p) => `<button type="button" class="seg ${f.who === p ? 'on' : ''}" data-who="${p}">${p}</button>`).join('')}</div></div>
    <label class="field">Источник<input list="srcs" value="${esc(f.source)}" data-f="source" placeholder="Например, Уроки"></label>
    <datalist id="srcs">${srcList.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
    <div class="chips">${srcList.slice(0, 8).map((s) => `<button type="button" class="chip ${f.source === s ? 'on' : ''}" data-src="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <label class="field">Детали (необязательно)<input value="${esc(f.detail)}" data-f="detail" placeholder="Например, имя ученика"></label>
    <label class="field">Дата получения<input type="date" value="${esc(f.date)}" data-f="date" max="${todayISO()}"></label>
    <div class="info"><div style="font-weight:600">${rateLine}</div><div>${usd === null ? '' : 'В долларах: $ ' + fmt(usd, 2)}</div></div>
    ${f.receipt ? (f.receipt.type === 'image' ? `<img class="thumb" src="${f.receipt.data}" alt="Платёжка">` : `<div class="info">PDF: ${esc(f.receipt.name)}</div>`) + `<button type="button" class="btn ghost" data-delreceipt>Убрать платёжку</button>`
      : f.hasReceipt && !f.receiptRemoved ? `<button type="button" class="btn ghost" data-showreceipt>${icon.clip} Посмотреть платёжку</button><button type="button" class="btn ghost" data-delreceipt>Убрать платёжку</button>`
      : `<label class="attach">${icon.clip} Прикрепить платёжку (фото, скриншот, PDF)<input type="file" accept="image/*,application/pdf" data-file></label>`}
    <button type="button" class="btn" data-save ${f.saving ? 'disabled' : ''}>${f.saving ? 'Сохраняю…' : 'Сохранить'}</button>
    ${f.id ? '<button type="button" class="btn danger" data-delete>Удалить запись</button>' : ''}
  </div>`;
}

function render() {
  const app = $('#app');
  if (!st.user) { app.innerHTML = renderLogin(); bindLogin(); return; }
  if (!st.user.name) { app.innerHTML = `<div class="login"><h1>Кто вы?</h1><div class="muted">Это нужно один раз на этом телефоне, чтобы подставлять ваше имя в новые записи.</div>${['Нелли', 'Коля'].map((n) => `<button type="button" class="btn" data-me="${n}">${n}</button>`).join('')}</div>`; return; }
  const v = st.view;
  const body = v === 'home' ? renderHome() : v === 'stats' ? renderStats() : v === 'list' ? renderList() : renderForm();
  const tabs = v === 'form' ? '' : `<nav class="tabs">
    <button type="button" class="${v === 'home' || v === 'list' ? 'on' : ''}" data-go="home">${icon.home}Главная</button>
    <button type="button" class="plus" data-new aria-label="Добавить доход">${icon.plus}</button>
    <button type="button" class="${v === 'stats' ? 'on' : ''}" data-go="stats">${icon.stats}Статистика</button></nav>`;
  const demo = store.demo ? '<div class="info" style="margin:12px 20px 0">Демо-режим: данные хранятся только на этом устройстве, пока не подключена общая база.</div>' : '';
  app.innerHTML = `<div class="wrap">${demo}${body}${tabs}</div>`;
}

function renderLogin() {
  return `<form class="login" data-login><h1>Доходы семьи</h1><div class="muted">Войдите своим семейным аккаунтом</div>
    <label class="field">Почта<input type="email" name="email" autocomplete="username" required></label>
    <label class="field">Пароль<input type="password" name="password" autocomplete="current-password" required></label>
    <div class="err" data-err></div><button class="btn" type="submit">Войти</button></form>`;
}
function bindLogin() {
  const f = $('[data-login]');
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try { await store.login(f.email.value.trim(), f.password.value); } catch (e) { f.querySelector('[data-err]').textContent = 'Не получилось войти. Проверьте почту и пароль.'; }
  };
}

// ---------- form logic ----------
function newForm(e) {
  st.form = e ? { ...e, amount: String(e.amount).replace('.', ','), rate: e.rate || null, receipt: null, receiptRemoved: false }
    : { id: null, amount: '', currency: 'RUB', who: st.user.name, source: 'Уроки', detail: '', date: todayISO(), rate: null, receipt: null, hasReceipt: false };
  st.view = 'form'; render(); window.scrollTo(0, 0);
  if (!e || !e.rate) loadRate();
}
async function loadRate() {
  const f = st.form; if (!f) return;
  const want = f.date; f.rate = null; f.rateErr = false;
  try { const r = await getRates(want); if (st.form && st.form.date === want) { st.form.rate = r; } }
  catch (e) { if (st.form && st.form.date === want) st.form.rateErr = true; }
  if (st.view === 'form') { const keep = document.activeElement?.dataset?.f; render(); if (keep) { const el = document.querySelector(`[data-f="${keep}"]`); el && el.focus(); } }
}
async function saveForm() {
  const f = st.form; const amt = parseAmount(f.amount);
  if (!amt) return toast('Введите сумму');
  if (!f.source.trim()) return toast('Укажите источник');
  if (f.currency !== 'USD' && !f.rate) return toast('Нет курса ЦБ, попробуйте ещё раз через минуту');
  const keepRate = f.rate ? { USD: f.rate.USD, CNY: f.rate.CNY, date: f.rate.date || f.date } : null;
  f.saving = true; render();
  const rec = {
    date: f.date, amount: amt, currency: f.currency, who: f.who, source: f.source.trim(), detail: (f.detail || '').trim(),
    rate: keepRate,
    usd: Math.round(toUSD(amt, f.currency, f.rate) * 100) / 100,
    hasReceipt: !!f.receipt || (!!f.hasReceipt && !f.receiptRemoved), by: st.user.name
  };
  try {
    let id = f.id;
    if (id) await store.update(id, rec); else id = await store.add(rec);
    if (f.receipt) await store.saveReceipt(id, f.receipt);
    else if (f.id && f.receiptRemoved) await store.deleteReceipt(id);
    st.form = null; st.view = 'home'; render();
    toast('Сохранено: ' + fmtOrig(rec));
  } catch (e) { f.saving = false; render(); toast('Ошибка: ' + (e.message || 'не удалось сохранить'), 4000); }
}

// ---------- import from Excel ----------
// Формат таблицы: №, Дата, Чей доход, Источник, Детализация, Сумма Р., Эквивалент $, Сумма $.
async function importExcel(file) {
  try {
    toast('Читаю таблицу…', 3000);
    const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
    const wb = XLSX.read(await file.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true });
    const out = [];
    for (const r of rows) {
      const [n, d, who, src, det, rub, eq, usd] = r;
      if (typeof n !== 'number' || !d) continue;
      if (typeof d !== 'number') continue;
      const dc = XLSX.SSF.parse_date_code(d); if (!dc || !dc.y) continue;
      const iso = dc.y + '-' + String(dc.m).padStart(2, '0') + '-' + String(dc.d).padStart(2, '0');
      const base = { date: iso, who: PEOPLE.includes(String(who).trim()) ? String(who).trim() : 'Совместный', source: String(src || 'Другое').trim(), detail: String(det || '').trim(), hasReceipt: false, by: 'импорт' };
      let e;
      if (Number(rub) > 0 && Number(eq) > 0) e = { ...base, amount: Number(rub), currency: 'RUB', usd: Math.round(Number(eq) * 100) / 100, rate: { USD: Number(rub) / Number(eq), CNY: null, date: iso, from: 'таблица' } };
      else if (Number(usd) > 0) e = { ...base, amount: Number(usd), currency: 'USD', usd: Number(usd), rate: null };
      else if (Number(rub) > 0) { const rt = await getRates(iso); e = { ...base, amount: Number(rub), currency: 'RUB', usd: Math.round(Number(rub) / rt.USD * 100) / 100, rate: rt }; }
      else continue;
      e.id = 'xlsx-' + dc.y + '-' + n;
      out.push(e);
    }
    if (!out.length) { toast('В таблице не нашлось записей', 4000); return; }
    const total = out.reduce((t, e) => t + e.usd, 0);
    if (!window.confirm(`Найдено ${out.length} записей на $ ${fmt(total)}. Загрузить? Повторная загрузка той же таблицы не создаст дублей.`)) return;
    await store.putMany(out);
    toast(`Загружено ${out.length} записей`, 3000);
  } catch (e) { toast('Не удалось прочитать таблицу: ' + (e.message || e), 5000); }
}

// ---------- events ----------
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, [data-month]'); if (!t || !st.user) return;
  const d = t.dataset;
  if (d.me) { localStorage.setItem('me', d.me); st.user.name = d.me; render(); return; }
  if (d.go) { st.view = d.go; if (d.go === 'list') { st.listYear = st.year; st.listMonth = null; } render(); window.scrollTo(0, 0); }
  else if (d.new !== undefined) newForm(null);
  else if (d.edit) { const e = st.entries.find((x) => String(x.id) === d.edit); e && newForm(e); }
  else if (d.cancel !== undefined) { st.form = null; st.view = 'home'; render(); }
  else if (d.cur) { st.form.currency = d.cur; render(); if (d.cur !== 'USD' && !st.form.rate) loadRate(); }
  else if (d.who) { st.form.who = d.who; render(); }
  else if (d.src) { st.form.source = d.src; render(); }
  else if (d.save !== undefined) saveForm();
  else if (d.delete !== undefined) { if (window.confirm('Удалить эту запись?')) { await store.remove(st.form.id); st.form = null; st.view = 'home'; render(); toast('Запись удалена'); } }
  else if (d.delreceipt !== undefined) { st.form.receipt = null; st.form.receiptRemoved = true; render(); }
  else if (d.showreceipt !== undefined) openReceipt(st.form.id);
  else if (d.srcf !== undefined) { st.src = d.srcf || null; render(); }
  else if (d.setyear) { st.year = Number(d.setyear); st.month = null; render(); }
  else if (d.month !== undefined) { const m = Number(d.month); st.month = st.month === m ? null : m; render(); }
  else if (d.goal !== undefined) {
    const v = window.prompt(`Цель на ${st.year} год в долларах`, String(goalFor(st.year)));
    const n = v === null ? 0 : parseAmount(v); if (n > 0) { await store.setGoal(String(st.year), n); toast('Цель сохранена'); }
  }
});
document.addEventListener('input', (ev) => {
  const k = ev.target.dataset.f; if (!k || !st.form) return;
  st.form[k] = ev.target.value;
  if (k === 'amount') { const info = document.querySelector('.info div:last-child'); const amt = parseAmount(ev.target.value); const f = st.form; const usd = f.currency === 'USD' ? amt : f.rate ? toUSD(amt, f.currency, f.rate) : null; if (info) info.textContent = usd === null ? '' : 'В долларах: $ ' + fmt(usd, 2); }
});
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.dataset.f === 'date' && st.form) { st.form.date = t.value || todayISO(); render(); loadRate(); }
  else if (t.dataset.f === 'source' && st.form) render();
  else if (t.dataset.year !== undefined) { st.year = Number(t.value); render(); }
  else if (t.dataset.listyear !== undefined) { st.listYear = Number(t.value); render(); }
  else if (t.dataset.listsrc !== undefined) { st.src = t.value || null; render(); }
  else if (t.dataset.listmonth !== undefined) { st.listMonth = t.value === '' ? null : Number(t.value); render(); }
  else if (t.dataset.import !== undefined && t.files[0]) { importExcel(t.files[0]); t.value = ''; }
  else if (t.dataset.file !== undefined && t.files[0]) {
    try { toast('Обрабатываю файл…', 1500); st.form.receipt = await prepareReceipt(t.files[0]); st.form.receiptRemoved = false; render(); }
    catch (e) { toast(e.message, 4000); }
  }
});

// ---------- start ----------
(async () => {
  try { store = await makeStore(); }
  catch (e) { $('#app').innerHTML = '<div class="loading">Не удалось загрузить приложение. Проверьте интернет.</div>'; return; }
  let subscribed = false;
  store.onAuth((u) => {
    st.user = u;
    if (u && !subscribed) {
      subscribed = true;
      store.subscribe((entries) => { st.entries = entries; if (st.view !== 'form') render(); }, (goals) => { st.goals = goals; if (st.view !== 'form') render(); });
    }
    render();
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
