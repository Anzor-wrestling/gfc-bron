// Предварительная запись на взвешивание турнира GFC. Ничего не оплачивается: нужна, чтобы знать, сколько бойцов придёт и когда.
// Регистрация на турнир - после взвешивания, на основном сайте. Все данные хранятся на основном сайте (gfc.gurgteam.asia),
// а настройки записи организатор меняет здесь: кнопка «Организатору» внизу страницы.
'use strict';
const QS = new URLSearchParams(location.search);
// для проверки на своём компьютере можно указать другой сервер: ?api=http://localhost:3322
const API = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && QS.get('api')) || 'https://gfc.gurgteam.asia';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const dayText = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]}` : ''; };
const timeText = (s) => (String(s || '').match(/T(\d{2}:\d{2})/) || [])[1] || '';
const LEVELS = { novice: 'Новичок', intermediate: 'Продолжающий', pro: 'Профи' };
const LEVEL_HELP = { novice: 'первые соревнования', intermediate: 'уже выступал', pro: 'опытный' };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

async function api(path, opt = {}) {
  const r = await fetch(API + path, { method: opt.method || 'GET', credentials: 'include', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error((j && j.error) || 'Сервер не ответил. Проверьте интернет и попробуйте ещё раз.');
  return j;
}

const todayKz = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);

// ---------- взносы (только показать: оплата при регистрации на взвешивании) ----------
const money = (n) => (+n || 0).toLocaleString('ru-RU') + ' ₸';
const feeKzt = (v) => { v = +v || 0; return v > 0 && v < 1000 ? v * 1000 : v; };
const isLate = (e) => !!(e.pricing && e.pricing.earlyUntil && todayKz() > e.pricing.earlyUntil);
const pricedLevels = (e) => Object.keys(LEVELS).filter((l) => e.pricing && e.pricing.levels && e.pricing.levels[l] && (e.pricing.levels[l].e1 || e.pricing.levels[l].l1));
const PAY_LINE = 'Сейчас платить ничего не нужно. Взнос оплачивается при регистрации - на взвешивании, наличными.';
function feesHtml(e) {
  const lv = pricedLevels(e);
  if (!lv.length) return '';
  const L = e.pricing.levels, late = isLate(e), multi = (e.disciplines || []).length > 1, ed = e.pricing.earlyUntil;
  const cell = (r, k1, k2) => `${money(feeKzt(r[k1]))}${multi && r[k2] ? `<div class="small mute">2 дисц.: ${money(feeKzt(r[k2]))}</div>` : ''}`;
  return `<h3 class="ph">Взнос за участие</h3>
    <table class="fees"><tr><th></th><th class="${late ? '' : 'now'}">Ранний${ed ? `<br><span style="text-transform:none;letter-spacing:0">до ${dayText(ed)}</span>` : ''}</th><th class="${late ? 'now' : ''}">Поздний</th></tr>
    ${lv.map((l) => `<tr><td>${LEVELS[l]}</td><td class="${late ? '' : 'now'}">${cell(L[l], 'e1', 'e2')}</td><td class="${late ? 'now' : ''}">${L[l].l1 ? cell(L[l], 'l1', 'l2') : '-'}</td></tr>`).join('')}</table>
    ${multi ? '<div class="small mute" style="margin-top:6px">2 дисциплины - если боец выступает в обеих.</div>' : ''}`;
}
// ---------- коротко о турнире (положение) ----------
function rulesHtml(e) {
  const discs = e.disciplines || [];
  const groups = parseGroups(e.groups);
  const li = (t, v) => (v ? `<div class="prow"><span>${t}</span><b>${v}</b></div>` : '');
  return `<div class="card"><h2>Положение турнира</h2>
    ${li('Турнир', `${dayText(e.date)}${timeText(e.date) ? ', ' + timeText(e.date) : ''} · ${esc(e.place || '')}`)}
    ${discs.length ? li('Дисциплины', discs.map((d) => `${esc(d.name)}${d.date && d.date.slice(0, 10) !== String(e.date).slice(0, 10) ? ` <span class="mute small">(${dayText(d.date)})</span>` : ''}`).join('<br>')) : li('Дисциплина', esc(e.discipline || ''))}
    ${li('Взвешивание', e.weighIn ? `${weighText(e)} · ${esc(e.weighPlace || e.place || '')}` : '')}
    ${li('Уровни', 'Новичок, продолжающий, профи - сетки по уровню, возрасту и весу')}
    <div class="paynote">${PAY_LINE}</div>
    ${feesHtml(e)}
    ${groups.length ? `<details class="pd"><summary>Возраст и весовые категории</summary><table class="fees cats">${groups.map((g) => `<tr><td>${esc(g.label)}</td><td>${g.weights.map((w) => `до ${w}`).join(', ')}${g.weights.length ? `, свыше ${g.weights.at(-1)}` : ''} кг</td></tr>`).join('')}</table><div class="small mute" style="margin-top:6px">Категория определяется по возрасту и весу на взвешивании.</div></details>` : ''}
    <details class="pd"><summary>Что взять на взвешивание</summary><ul class="docs"><li>Свидетельство о рождении или удостоверение</li><li>Разрешение от родителей (можно от руки)</li><li>Взнос наличными - оплата при регистрации</li></ul></details>
    ${e.description ? `<details class="pd"><summary>Подробнее о турнире</summary><div class="desc">${esc(e.description)}</div></details>` : ''}
    <a class="btn ghost" style="margin-top:12px" href="https://gfc.gurgteam.asia/event/${esc(e.id)}">Полное положение на сайте турнира</a>
  </div>`;
}

// ---------- категории ----------
function parseGroups(txt) {
  const out = [];
  for (const line of String(txt || '').split('\n')) {
    const m = line.match(/^\s*(\d+)\s*(?:[-–]\s*(\d+)|(\+))?\s*:\s*(.*)$/);
    if (!m) continue;
    const ws = m[4].split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^\d+(\.\d+)?$/.test(x)).map(Number).sort((a, b) => a - b);
    out.push({ min: +m[1], max: m[3] ? 200 : +(m[2] || m[1]), weights: ws, label: m[3] ? `${m[1]}+ лет` : `${m[1]}–${m[2] || m[1]} лет` });
  }
  return out;
}
function categoryOf(e, age, w) {
  const g = parseGroups(e.groups).find((x) => age >= x.min && age <= x.max);
  if (!g) return null;
  const lim = g.weights.find((x) => w <= x);
  return { group: g.label, weight: lim ? `до ${lim} кг` : g.weights.length ? `свыше ${g.weights.at(-1)} кг` : '' };
}

// ---------- экран ----------
let E = null;
async function boot() {
  try {
    let id = QS.get('e');
    if (!id) {
      const list = await api('/api/events');
      const open = list.filter((x) => x.book && x.book.open);
      const pick = open[0] || list.find((x) => new Date(x.date) >= new Date(Date.now() - 864e5)) || list[0];
      if (!pick) return closed('Сейчас нет турниров с открытой записью.');
      id = pick.id;
    }
    E = await api('/api/events/' + encodeURIComponent(id));
  } catch (ex) { return closed(ex.message); }
  $('#tag').textContent = E.tag || 'GFC';
  $('#mainLink').href = 'https://gfc.gurgteam.asia/event/' + encodeURIComponent(E.id);
  $('#orgLink').onclick = (x) => { x.preventDefault(); window.scrollTo({ top: 0 }); orgPanel(); };
  document.title = `Запись на взвешивание · ${E.tag || E.title}`;
  render();
}
function closed(msg) {
  $('#app').innerHTML = `<div class="card closed"><h2 style="justify-content:center">Запись недоступна</h2><p>${esc(msg)}</p><a class="btn ghost" href="https://gfc.gurgteam.asia">Открыть сайт турниров</a></div>`;
}

function weighText(e) {
  if (!e.weighIn) return '';
  return `${dayText(e.weighIn)}, ${timeText(e.weighIn)}${e.book && e.book.weighEnd ? '–' + e.book.weighEnd : ''}`;
}
function heroHtml() {
  const e = E, b = e.book || {};
  return `<section class="hero">
    <div class="kicker"><span>Запись на взвешивание</span></div>
    <h1>${esc(e.title)}</h1>
    <div class="meta">Турнир: ${dayText(e.date)}${timeText(e.date) ? ', ' + timeText(e.date) : ''} · ${esc(e.place || '')}</div>
  </section>
  <div class="card cash"><div class="ico"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg></div><div>
    <b class="t">Взвешивание</b>
    ${e.weighIn ? `<div><b>${weighText(e)}</b> · ${esc(e.weighPlace || e.place || '')}</div>` : '<div>Дата взвешивания появится позже.</div>'}
    <div class="small mute" style="margin-top:4px">Запишитесь заранее и выберите удобное время - так мы будем знать, сколько бойцов придёт, и взвесим всех без очереди. Регистрация на турнир и оплата взноса - на взвешивании.${b.weighDay ? ` Запись открыта до ${dayText(new Date(new Date(b.until && b.until < b.weighDay ? b.until + 'T12:00' : b.weighDay + 'T12:00').getTime() - (b.until && b.until < b.weighDay ? 0 : 864e5)).toISOString().slice(0, 10))} включительно.` : ''}</div>
    ${b.note ? `<div class="note">${esc(b.note)}</div>` : ''}
  </div></div>`;
}
function render() {
  const e = E, b = e.book || {};
  if (!b.open) return ($('#app').innerHTML = heroHtml() + `<div class="card closed"><h2 style="justify-content:center">Запись закрыта</h2><p>${esc(b.reason || 'Запись на взвешивание сейчас закрыта.')}</p><a class="btn ghost" href="https://gfc.gurgteam.asia/event/${esc(e.id)}">Страница турнира</a></div>` + rulesHtml(e) + mineHtml());
  const last = store.get('bron:last', {});
  const multi = (e.disciplines || []).length > 1;
  const lv = ['novice', 'intermediate', 'pro'];
  $('#app').innerHTML = heroHtml() + `
  <div class="card"><h2>Данные бойца</h2>
  <form id="bf" novalidate autocomplete="on">
    <div class="row2">
      <label class="f">Фамилия<input name="lastName" autocomplete="family-name" required></label>
      <label class="f">Имя<input name="firstName" autocomplete="given-name" required></label>
    </div>
    <div class="f"><span style="font-weight:600;font-size:14.5px">Пол</span>
      <div class="seg"><label><input type="radio" name="gender" value="m"><span>Мальчик / муж.</span></label><label><input type="radio" name="gender" value="f"><span>Девочка / жен.</span></label></div></div>
    <div class="row2">
      <label class="f">Возраст, лет<input name="age" type="number" inputmode="numeric" min="3" max="99" required></label>
      <label class="f">Вес, кг<input name="weight" inputmode="decimal" placeholder="например 34,5" required></label>
    </div>
    <div id="cat"></div>
    <label class="f">Клуб<input name="club" list="clubs" value="${esc(last.club || '')}" placeholder="Название клуба или секции" required></label>
    <datalist id="clubs">${(e.clubs || []).map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="f"><span style="font-weight:600;font-size:14.5px">Уровень</span>
      <div class="seg">${lv.map((l) => `<label><input type="radio" name="level" value="${l}"><span>${LEVELS[l]}<small>${LEVEL_HELP[l]}</small></span></label>`).join('')}</div></div>
    ${multi ? `<div class="f"><span style="font-weight:600;font-size:14.5px">Дисциплины <span class="mute" style="font-weight:400">- можно обе</span></span>
      <div class="seg">${e.disciplines.map((d) => `<label><input type="checkbox" name="disc" value="${esc(d.id)}"><span>${esc(d.name)}${d.date ? `<small>${dayText(d.date)}${timeText(d.date) ? ', ' + timeText(d.date) : ''}</small>` : ''}</span></label>`).join('')}</div></div>` : ''}
    ${b.slots && b.slots.length ? `<div class="f"><span style="font-weight:600;font-size:14.5px">Когда придёте на взвешивание${e.weighIn ? ` (${dayText(e.weighIn)})` : ''}</span>
      <div class="seg slots">${b.slots.map((x) => `<label><input type="radio" name="slot" value="${esc(x.s)}" ${last.slot === x.s ? 'checked' : ''}><span>${esc(x.s.replace('-', '–'))}<small>${x.n ? `уже записано: ${x.n}` : 'свободно'}</small></span></label>`).join('')}</div>
      <div class="small mute">Выберите время, когда в зале меньше людей, - пройдёте быстрее.</div></div>` : ''}
    <label class="f">Телефон родителя или тренера<input name="phone" type="tel" autocomplete="tel" inputmode="tel" value="${esc(last.phone || '')}" placeholder="+7 7__ ___ __ __" required></label>
    <label class="hp" aria-hidden="true">Сайт<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="check"><input type="checkbox" name="agree" required><span>Понимаю: это <b>предварительная запись</b>. Регистрация на турнир и <b>оплата взноса - на взвешивании</b>, наличными. С собой - документ бойца и разрешение от родителей.</span></label>
    <div id="err"></div>
    <button class="btn" id="go">Записаться на взвешивание</button>
  </form></div>` + rulesHtml(e) + mineHtml();
  const f = $('#bf');
  const upd = () => {
    const age = parseInt(f.age.value, 10), w = parseFloat(String(f.weight.value).replace(',', '.'));
    const c = age >= 3 && w >= 10 ? categoryOf(e, age, w) : null;
    $('#cat').innerHTML = c ? `<div class="hint">Категория: <b>${esc(c.group)} · ${esc(c.weight)}</b>. Точно определится на весах.</div>` : '';
  };
  f.addEventListener('input', upd); f.addEventListener('change', upd);
  f.onsubmit = async (x) => {
    x.preventDefault();
    const err = (m) => { $('#err').innerHTML = `<div class="err">${esc(m)}</div>`; $('#err').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
    const v = Object.fromEntries(new FormData(f));
    const disciplines = $$('[name=disc]:checked', f).map((i) => i.value);
    if (!v.lastName.trim() || !v.firstName.trim()) return err('Напишите фамилию и имя бойца');
    if (!v.gender) return err('Выберите пол');
    if (!(+v.age >= 3 && +v.age <= 99)) return err('Возраст - число от 3 до 99');
    const w = parseFloat(String(v.weight).replace(',', '.'));
    if (!(w >= 10 && w <= 250)) return err('Вес - число в килограммах, например 34,5');
    if (!v.club.trim()) return err('Напишите клуб');
    if (!v.level) return err('Выберите уровень');
    if (multi && !disciplines.length) return err('Отметьте дисциплину');
    if (b.slots && b.slots.length && !v.slot) return err('Выберите время прихода на взвешивание');
    if (String(v.phone).replace(/\D/g, '').length < 10) return err('Напишите телефон полностью, например +7 701 123 45 67');
    if (!f.agree.checked) return err('Поставьте галочку внизу формы');
    const btn = $('#go'); btn.disabled = true; btn.textContent = 'Записываем…'; $('#err').innerHTML = '';
    try {
      const r = await api(`/api/events/${encodeURIComponent(e.id)}/book`, { method: 'POST', body: { ...v, weight: w, age: +v.age, disciplines } });
      store.set('bron:last', { club: v.club, phone: v.phone, slot: v.slot });
      const mine = store.get('bron:mine', []);
      mine.unshift({ ev: e.id, n: r.n, name: r.name, slot: r.slot, at: Date.now() });
      store.set('bron:mine', mine.slice(0, 30));
      done(r, disciplines);
    } catch (ex) { btn.disabled = false; btn.textContent = 'Записаться на взвешивание'; err(ex.message); }
  };
  upd();
}
function mineHtml() {
  const mine = store.get('bron:mine', []).filter((x) => x.ev === E.id);
  if (!mine.length) return '';
  return `<div class="card"><h2>Мои записи на этом телефоне</h2><div class="mine">${mine.map((x) => `<div><b>№ ${x.n}</b> · ${esc(x.name)}${x.slot ? ' · ' + esc(x.slot.replace('-', '–')) : ''}</div>`).join('')}</div></div>`;
}
function done(r, discs) {
  const e = E;
  const dn = discs.map((id) => (e.disciplines.find((d) => d.id === id) || {}).name).filter(Boolean).join(' + ');
  $('#app').innerHTML = `<div class="card ok" style="margin-top:22px">
    <div class="kicker"><span>Вы записаны на взвешивание</span></div>
    <div class="num">№ ${r.n}</div>
    <div class="name">${esc(r.name)}</div>
    ${dn ? `<div class="mute">${esc(dn)}</div>` : ''}
    <div class="facts">
      <div class="fact"><div class="l">Взвешивание</div><div class="v">${dayText(e.weighIn)}${r.slot ? ', ' + esc(r.slot.replace('-', '–')) : timeText(e.weighIn) ? ', ' + timeText(e.weighIn) : ''}</div><div class="small">${esc(e.weighPlace || e.place || '')}</div></div>
      <div class="fact"><div class="l">С собой</div><ul class="docs"><li>Свидетельство о рождении или удостоверение</li><li>Разрешение от родителей (можно от руки)</li><li>Взнос наличными</li></ul></div>
      <div class="fact" style="border:2px solid var(--red)"><div class="l">Что дальше</div><div class="small">Придите на взвешивание и назовите номер записи. Там боец регистрируется на турнир и оплачивает взнос - после этого он появится в списке участников.</div></div>
    </div>
    <p class="small mute" style="margin:14px 0">Сделайте скриншот этого экрана.</p>
    <div style="display:grid;gap:10px">
      <button class="btn" id="more">Записать ещё одного бойца</button>
      <a class="btn ghost" href="https://gfc.gurgteam.asia/event/${esc(e.id)}">Страница турнира</a>
    </div></div>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('#more').onclick = async () => { try { E = await api('/api/events/' + encodeURIComponent(e.id)); } catch {} render(); window.scrollTo({ top: 0 }); };
}

// ======================= Организатору: все настройки записи, список записавшихся и задачи =======================
// Вход - тем же паролем, что и в админку gfc.gurgteam.asia. Данные хранятся там же.
const STEPS = [[15, '15 мин'], [20, '20 мин'], [30, '30 мин'], [60, '1 час']];
let OQ = '', OF = 'new';
async function orgPanel() {
  let who = {};
  try { who = await api('/api/whoami'); } catch {}
  if (who.role !== 'admin') return orgLogin();
  let e;
  try { e = await api('/api/admin/events/' + encodeURIComponent(E.id)); } catch (ex) { return orgLogin(ex.message); }
  const y = window.scrollY;
  const wIn = String(e.weighIn || '');
  const bk = e.bookings || [];
  const act = bk.filter((b) => b.status !== 'cancelled');
  const slots = {};
  for (const b of act) slots[b.slot || '-'] = (slots[b.slot || '-'] || 0) + 1;
  const clubs = new Set(act.map((b) => b.club.toLowerCase())).size;
  const tasks = (e.tasks || []).map((t) => ({ ...t }));
  const done = tasks.filter((t) => t.done).length;
  const today = todayKz();
  const step = e.bookStep || 60;
  $('#app').innerHTML = `
  <section class="hero"><div class="kicker"><span>Организатору</span></div><h1>${esc(e.title)}</h1>
    <div class="meta">Запись на взвешивание: настройки, список и дела. Всё сохраняется на основном сайте.</div></section>
  <div class="card"><h2>Записались</h2>
    <div class="row2" style="text-align:center"><div class="fact"><div class="l">Бойцов</div><div class="v" style="font-size:26px">${act.length}${e.bookLimit ? `<span class="small mute"> из ${e.bookLimit}</span>` : ''}</div></div><div class="fact"><div class="l">Клубов</div><div class="v" style="font-size:26px">${clubs}</div></div></div>
    ${Object.keys(slots).length ? `<div class="mine" style="margin-top:10px">${Object.entries(slots).sort().map(([s, n]) => `<div>${esc(s.replace('-', '–'))}: <b>${n}</b> чел.</div>`).join('')}</div>` : ''}
    <div class="seg" style="margin-top:12px">${[['new', 'Записаны'], ['cancelled', 'Убраны'], ['all', 'Все']].map(([k, t]) => `<label><input type="radio" name="of" value="${k}" ${OF === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
    <label class="f" style="margin-top:8px">Поиск<input id="oq" value="${esc(OQ)}" placeholder="фамилия, клуб, телефон или №" autocomplete="off"></label>
    <div id="olist" class="olist"></div>
    <button class="btn ghost" id="ocsv" style="margin-top:10px">Скачать список (Excel)</button>
  </div>
  <div class="card"><h2>Настройки записи</h2>
  <form id="of">
    <label class="check"><input type="checkbox" name="bookOn" ${e.bookOff ? '' : 'checked'}><span><b>Запись открыта</b> - родители записываются в любое время, в день взвешивания запись закрывается сама${e.published ? '' : '. <b style="color:#ff6b6b">Турнир не опубликован на основном сайте - пока его не видно.</b>'}</span></label>
    <div class="row2">
      <label class="f">Взвешивание: дата<input name="wDate" type="date" value="${esc(wIn.slice(0, 10))}"></label>
      <label class="f">Адрес взвешивания<input name="weighPlace" value="${esc(e.weighPlace || '')}" placeholder="если не там же, где турнир"></label>
    </div>
    <div class="row2">
      <label class="f">Начало<input name="wFrom" type="time" value="${esc(wIn.slice(11, 16))}"></label>
      <label class="f">Конец<input name="weighEnd" type="time" value="${esc(e.weighEnd || '')}"></label>
    </div>
    <div class="f"><span style="font-weight:600;font-size:14.5px">Окна прихода по</span>
      <div class="seg">${STEPS.map(([v, t]) => `<label><input type="radio" name="bookStep" value="${v}" ${+step === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>
    <div class="row2">
      <label class="f">Лимит записей<input name="bookLimit" type="number" min="0" inputmode="numeric" value="${e.bookLimit || ''}" placeholder="без лимита"></label>
      <label class="f">Запись до (включительно)<input name="bookUntil" type="date" value="${esc(e.bookUntil || '')}"></label>
    </div>
    <label class="f">Сообщение для родителей<textarea name="bookNote" rows="3" maxlength="500" placeholder="Например: вход со двора, возьмите сменную обувь">${esc(e.bookNote || '')}</textarea></label>
    <div class="small mute">Если указан конец взвешивания - родители выбирают время прихода (окна делаются сами). Без конца - просто записываются. Дисциплины, категории и регистрация на турнир - в админке основного сайта.</div>
    <div id="oerr"></div>
    <button class="btn">Сохранить</button>
  </form></div>
  <div class="card"><h2>Задачи</h2>
    ${tasks.length ? `<div class="small mute">Сделано ${done} из ${tasks.length}</div><div style="height:8px;background:#222;border-radius:99px;overflow:hidden;margin:6px 0 10px"><div style="height:100%;width:${Math.round((done / tasks.length) * 100)}%;background:var(--green)"></div></div>` : ''}
    <div id="tl">${tasks.map((t, i) => `<div class="task ${t.done ? 'done' : ''}" data-i="${i}">
      <label class="task-ch"><input type="checkbox" data-td ${t.done ? 'checked' : ''}><span></span></label>
      <div class="task-tx"><div class="task-t">${esc(t.text)}</div>${t.due || t.who ? `<div class="small mute">${t.due ? `<span style="${!t.done && t.due < today ? 'color:#ff6b6b' : ''}">до ${dayText(t.due)}</span>` : ''}${t.due && t.who ? ' · ' : ''}${esc(t.who || '')}</div>` : ''}</div>
      <button type="button" class="tdel" data-tx aria-label="Удалить">✕</button></div>`).join('') || '<div class="small mute" style="padding:8px 0">Задач пока нет.</div>'}</div>
    <form id="tf" style="margin-top:12px">
      <label class="f">Новая задача<input name="text" maxlength="300" placeholder="Например: заказать медали" autocomplete="off"></label>
      <div class="row2"><label class="f">Срок<input name="due" type="date"></label><label class="f">Кто<input name="who" maxlength="40" placeholder="Имя"></label></div>
      <button class="btn ghost">Добавить задачу</button>
    </form>
  </div>
  <div style="display:grid;gap:10px;margin:14px 0">
    <button class="btn ghost" id="oback">← К форме записи</button>
    <button class="btn ghost" id="oout">Выйти</button>
  </div>`;
  window.scrollTo({ top: y });
  // ---- список ----
  const discName = (id) => ((e.disciplines || []).find((d) => d.id === id) || {}).name || '';
  const drawList = () => {
    const q = OQ.trim().toLowerCase();
    const list = bk.filter((b) => (OF === 'all' || (OF === 'cancelled' ? b.status === 'cancelled' : b.status !== 'cancelled')) && (!q || `${b.n} ${b.lastName} ${b.firstName} ${b.club} ${b.phone}`.toLowerCase().includes(q)))
      .sort((a, b) => String(a.slot).localeCompare(String(b.slot)) || a.n - b.n);
    $('#olist').innerHTML = list.length ? list.map((b) => `<div class="orow ${b.status === 'cancelled' ? 'off' : ''}" data-id="${esc(b.id)}">
      <div class="on">№ ${b.n}</div>
      <div class="ob"><b>${esc(b.lastName)} ${esc(b.firstName)}</b> <span class="mute small">${b.gender === 'f' ? 'Ж' : 'М'} · ${b.age} лет · ${esc(String(b.weight))} кг · ${esc(LEVELS[b.level] || '')}</span>
        <div class="small">${esc(b.club)}${(b.disciplines || []).length ? ' · ' + esc(b.disciplines.map(discName).filter(Boolean).join(' + ')) : ''}</div>
        <div class="small"><b>${esc((b.slot || '-').replace('-', '–'))}</b> · <a href="tel:${esc(String(b.phone).replace(/[^\d+]/g, ''))}">${esc(b.phone)}</a></div></div>
      <button type="button" class="btn ghost sm" data-ob>${b.status === 'cancelled' ? 'Вернуть' : 'Убрать'}</button></div>`).join('') : `<div class="small mute" style="padding:10px 0">${bk.length ? 'Ничего не найдено' : 'Пока никто не записался.'}</div>`;
    $$('[data-ob]').forEach((x) => (x.onclick = async () => {
      const b = bk.find((z) => z.id === x.closest('[data-id]').dataset.id);
      const back = b.status === 'cancelled';
      if (!back && !confirm(`Убрать запись № ${b.n} (${b.lastName} ${b.firstName})? Вернуть можно во вкладке «Убраны».`)) return;
      try { await api(`/api/admin/events/${encodeURIComponent(e.id)}/bookings/${encodeURIComponent(b.id)}`, { method: 'PUT', body: { status: back ? 'new' : 'cancelled' } }); orgPanel(); } catch (ex) { toastB(ex.message); }
    }));
  };
  drawList();
  $('#oq').oninput = (x) => { OQ = x.target.value; drawList(); };
  $$('[name=of]').forEach((r) => (r.onchange = () => { OF = r.value; drawList(); }));
  $('#ocsv').onclick = () => {
    const rows = [['№', 'Фамилия', 'Имя', 'Пол', 'Возраст', 'Вес', 'Уровень', 'Клуб', 'Дисциплины', 'Время прихода', 'Телефон', 'Статус', 'Записан']];
    for (const b of [...bk].sort((a, c) => a.n - c.n)) rows.push([b.n, b.lastName, b.firstName, b.gender === 'f' ? 'Ж' : 'М', b.age, String(b.weight).replace('.', ','), LEVELS[b.level] || '', b.club, (b.disciplines || []).map(discName).join(' + '), b.slot || '', b.phone, b.status === 'cancelled' ? 'убран' : 'записан', String(b.createdAt || '').slice(0, 10)]);
    const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `zapis-${(e.tag || 'gfc').replace(/\s+/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  // ---- настройки ----
  const f = $('#of');
  f.onsubmit = async (x) => {
    x.preventDefault();
    const body = { bookOff: !f.bookOn.checked, weighEnd: f.weighEnd.value, weighPlace: f.weighPlace.value.trim(), bookStep: +((f.querySelector('[name=bookStep]:checked') || {}).value || 60),
      bookLimit: f.bookLimit.value || 0, bookUntil: f.bookUntil.value, bookNote: f.bookNote.value.trim() };
    if (f.wDate.value) body.weighIn = `${f.wDate.value}T${f.wFrom.value || '09:00'}`;
    if (body.weighEnd && f.wFrom.value && body.weighEnd <= f.wFrom.value) return ($('#oerr').innerHTML = '<div class="err">Конец взвешивания должен быть позже начала</div>');
    if (!body.bookOff && !f.wDate.value) return ($('#oerr').innerHTML = '<div class="err">Чтобы открыть запись, укажите дату взвешивания</div>');
    try { await api('/api/admin/events/' + encodeURIComponent(e.id), { method: 'PUT', body }); E = await api('/api/events/' + encodeURIComponent(e.id)); toastB('Сохранено'); orgPanel(); }
    catch (ex) { $('#oerr').innerHTML = `<div class="err">${esc(ex.message)}</div>`; }
  };
  // ---- задачи ----
  const saveTasks = async () => { try { await api(`/api/admin/events/${encodeURIComponent(e.id)}/tasks`, { method: 'PUT', body: { tasks } }); orgPanel(); } catch (ex) { toastB(ex.message); } };
  $$('[data-td]').forEach((c) => (c.onchange = () => { const t = tasks[+c.closest('[data-i]').dataset.i]; t.done = c.checked; t.doneAt = c.checked ? new Date().toISOString() : ''; saveTasks(); }));
  $$('[data-tx]').forEach((b) => (b.onclick = () => { if (confirm('Удалить задачу?')) { tasks.splice(+b.closest('[data-i]').dataset.i, 1); saveTasks(); } }));
  $('#tf').onsubmit = (x) => { x.preventDefault(); const t = x.target; const text = t.text.value.trim(); if (!text) return t.text.focus(); tasks.push({ text, due: t.due.value, who: t.who.value.trim(), done: false }); saveTasks(); };
  $('#oback').onclick = async () => { try { E = await api('/api/events/' + encodeURIComponent(e.id)); } catch {} render(); window.scrollTo({ top: 0 }); };
  $('#oout').onclick = async () => { try { await api('/api/logout', { method: 'POST' }); } catch {} render(); window.scrollTo({ top: 0 }); };
}
function orgLogin(msg) {
  $('#app').innerHTML = `<section class="hero"><div class="kicker"><span>Организатору</span></div><h1>Вход</h1>
    <div class="meta">Пароль тот же, что в админке gfc.gurgteam.asia.</div></section>
    <div class="card"><form id="lf">
      <label class="f">Пароль организатора<input name="password" type="password" autocomplete="current-password" required></label>
      <div id="lerr">${msg ? `<div class="err">${esc(msg)}</div>` : ''}</div>
      <button class="btn">Войти</button>
      <button type="button" class="btn ghost" id="lback">← К форме записи</button>
    </form></div>`;
  $('#lback').onclick = () => render();
  $('#lf').onsubmit = async (x) => {
    x.preventDefault();
    try { await api('/api/admin/login', { method: 'POST', body: { password: x.target.password.value } }); window.scrollTo({ top: 0 }); orgPanel(); }
    catch (ex) { $('#lerr').innerHTML = `<div class="err">${esc(ex.message)}${/fetch|сервер/i.test(ex.message) ? '' : ''}</div>`; }
  };
  $('[name=password]').focus();
}
function toastB(t) { const d = document.createElement('div'); d.className = 'toastb'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2500); }
boot();
