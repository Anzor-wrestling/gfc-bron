// Бронь места на турнир GFC: без предоплаты, оплата наличными на взвешивании.
// Данные турнира и брони - на основном сайте (gfc.gurgteam.asia).
'use strict';
const QS = new URLSearchParams(location.search);
// для проверки на своём компьютере можно указать другой сервер: ?api=http://localhost:3322
const API = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && QS.get('api')) || 'https://gfc.gurgteam.asia';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => (+n || 0).toLocaleString('ru-RU') + ' ₸';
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

// ---------- взносы ----------
const feeKzt = (v) => { v = +v || 0; return v > 0 && v < 1000 ? v * 1000 : v; };
const todayKz = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const isLate = (e) => !!(e.pricing && e.pricing.earlyUntil && todayKz() > e.pricing.earlyUntil);
function feeFor(e, level, n) {
  const L = e.pricing && e.pricing.levels; if (!L || !L[level] || !n) return 0;
  const r = L[level], late = isLate(e);
  const one = feeKzt((late && r.l1) || r.e1), two = feeKzt((late && r.l2) || r.e2);
  return n === 1 ? one : two ? two + one * Math.max(0, n - 2) : one * n;
}
const pricedLevels = (e) => Object.keys(LEVELS).filter((l) => e.pricing && e.pricing.levels && e.pricing.levels[l] && (e.pricing.levels[l].e1 || e.pricing.levels[l].l1));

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
      if (!pick) return closed('Сейчас нет турниров с бронью мест.');
      id = pick.id;
    }
    E = await api('/api/events/' + encodeURIComponent(id));
  } catch (ex) { return closed(ex.message); }
  $('#tag').textContent = E.tag || 'GFC';
  $('#mainLink').href = 'https://gfc.gurgteam.asia/event/' + encodeURIComponent(E.id);
  $('#orgLink').onclick = (x) => { x.preventDefault(); orgPanel(); };
  document.title = `Бронь места · ${E.tag || E.title}`;
  render();
}
function closed(msg) {
  $('#app').innerHTML = `<div class="card closed"><h2 style="justify-content:center">Бронь недоступна</h2><p>${esc(msg)}</p><a class="btn ghost" href="https://gfc.gurgteam.asia">Открыть сайт турниров</a></div>`;
}

function heroHtml() {
  const e = E;
  return `<section class="hero">
    <div class="kicker"><span>Бронь места без предоплаты</span></div>
    <h1>${esc(e.title)}</h1>
    <div class="meta">${dayText(e.date)}${timeText(e.date) ? ', ' + timeText(e.date) : ''} · ${esc(e.place || '')}</div>
  </section>
  <div class="card cash"><div class="ico">💵</div><div>
    <b class="t">Оплата наличными на взвешивании</b>
    ${e.weighIn ? `<div><b>${dayText(e.weighIn)}, ${timeText(e.weighIn)}${e.book && e.book.weighEnd ? '–' + e.book.weighEnd : ''}</b> · ${esc(e.weighPlace || e.place || '')}</div>` : ''}
    <div class="small mute" style="margin-top:4px">Сейчас ничего платить не нужно. Забронируйте место и выберите удобное время прихода - придёте, взвеситесь, оплатите на месте.</div>
  </div></div>
  ${feesHtml()}`;
}
function feesHtml() {
  const e = E, lv = pricedLevels(e);
  if (!lv.length) return '';
  const L = e.pricing.levels, late = isLate(e), multi = (e.disciplines || []).length > 1, ed = e.pricing.earlyUntil;
  const cell = (r, k1, k2) => `${money(feeKzt(r[k1]))}${multi && r[k2] ? `<div class="small mute">2 дисц.: ${money(feeKzt(r[k2]))}</div>` : ''}`;
  return `<div class="card"><h2>Взнос за участие</h2>
    <table class="fees"><tr><th></th><th class="${late ? '' : 'now'}">Ранний${ed ? `<br><span style="text-transform:none;letter-spacing:0">до ${dayText(ed)}</span>` : ''}</th><th class="${late ? 'now' : ''}">Поздний</th></tr>
    ${lv.map((l) => `<tr><td>${LEVELS[l]}</td><td class="${late ? '' : 'now'}">${cell(L[l], 'e1', 'e2')}</td><td class="${late ? 'now' : ''}">${L[l].l1 ? cell(L[l], 'l1', 'l2') : '-'}</td></tr>`).join('')}</table>
    <div class="small mute" style="margin-top:8px">Взнос считается по дате брони: забронировали до ${dayText(ed) || 'конца ранней регистрации'} - платите ранний.</div></div>`;
}

function render() {
  const e = E, b = e.book || {};
  if (!b.open) return ($('#app').innerHTML = heroHtml() + `<div class="card closed"><h2 style="justify-content:center">Бронь закрыта</h2><p>${esc(b.reason || 'Бронь мест сейчас закрыта.')}</p><a class="btn ghost" href="https://gfc.gurgteam.asia/event/${esc(e.id)}">Страница турнира</a></div>` + mineHtml());
  const last = store.get('bron:last', {});
  const multi = (e.disciplines || []).length > 1;
  const lv = pricedLevels(e).length ? pricedLevels(e) : ['novice', 'intermediate', 'pro'];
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
    <div class="total" id="total" hidden><span>К оплате на взвешивании</span><b id="sum"></b></div>
    <label class="check"><input type="checkbox" name="agree" required><span>Понимаю: место бронируется без предоплаты, <b>взнос оплачиваю наличными на взвешивании</b>. С собой - документ бойца и разрешение от родителей.</span></label>
    <div id="err"></div>
    <button class="btn" id="go">Забронировать место</button>
  </form></div>` + mineHtml();
  const f = $('#bf');
  const upd = () => {
    const age = parseInt(f.age.value, 10), w = parseFloat(String(f.weight.value).replace(',', '.'));
    const c = age >= 3 && w >= 10 ? categoryOf(e, age, w) : null;
    $('#cat').innerHTML = c ? `<div class="hint">Категория: <b>${esc(c.group)} · ${esc(c.weight)}</b>. Точно определится на весах.</div>` : '';
    const n = multi ? $$('[name=disc]:checked', f).length : 1, lvl = (f.querySelector('[name=level]:checked') || {}).value;
    const sum = lvl ? feeFor(e, lvl, n) : 0;
    $('#total').hidden = !sum; $('#sum').textContent = money(sum);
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
    if (!f.agree.checked) return err('Поставьте галочку: оплата наличными на взвешивании');
    const btn = $('#go'); btn.disabled = true; btn.textContent = 'Бронируем…'; $('#err').innerHTML = '';
    try {
      const r = await api(`/api/events/${encodeURIComponent(e.id)}/book`, { method: 'POST', body: { ...v, weight: w, age: +v.age, disciplines } });
      store.set('bron:last', { club: v.club, phone: v.phone, slot: v.slot });
      const mine = store.get('bron:mine', []);
      mine.unshift({ ev: e.id, n: r.n, name: r.name, slot: r.slot, amount: r.amount, at: Date.now() });
      store.set('bron:mine', mine.slice(0, 30));
      done(r, disciplines);
    } catch (ex) { btn.disabled = false; btn.textContent = 'Забронировать место'; err(ex.message); }
  };
  upd();
}
function mineHtml() {
  const mine = store.get('bron:mine', []).filter((x) => x.ev === E.id);
  if (!mine.length) return '';
  return `<div class="card"><h2>Мои брони на этом телефоне</h2><div class="mine">${mine.map((x) => `<div><b>№ ${x.n}</b> · ${esc(x.name)}${x.slot ? ' · ' + esc(x.slot) : ''}${x.amount ? ' · ' + money(x.amount) : ''}</div>`).join('')}</div></div>`;
}
function done(r, discs) {
  const e = E;
  const dn = discs.map((id) => (e.disciplines.find((d) => d.id === id) || {}).name).filter(Boolean).join(' + ');
  $('#app').innerHTML = `<div class="card ok" style="margin-top:22px">
    <div class="kicker"><span>Место забронировано</span></div>
    <div class="num">№ ${r.n}</div>
    <div class="name">${esc(r.name)}</div>
    ${dn ? `<div class="mute">${esc(dn)}</div>` : ''}
    <div class="facts">
      <div class="fact"><div class="l">Взвешивание</div><div class="v">${dayText(e.weighIn)}${r.slot ? ', ' + esc(r.slot.replace('-', '–')) : timeText(e.weighIn) ? ', ' + timeText(e.weighIn) : ''}</div><div class="small">${esc(e.weighPlace || e.place || '')}</div></div>
      <div class="fact" style="border:2px solid var(--red)"><div class="l">Оплата наличными на взвешивании</div><div class="v" style="color:var(--gold)">${r.amount ? money(r.amount) : 'по таблице взносов'}</div><div class="small mute">Скажите номер брони - кассир найдёт вас по нему.</div></div>
      <div class="fact"><div class="l">С собой</div><ul class="docs"><li>Свидетельство о рождении или удостоверение</li><li>Разрешение от родителей (можно от руки)</li><li>Взнос наличными</li></ul></div>
    </div>
    <p class="small mute" style="margin:14px 0">Сделайте скриншот этого экрана. После оплаты боец появится в списке участников, а карточку участника выдаст кассир.</p>
    <div style="display:grid;gap:10px">
      <button class="btn" id="more">Забронировать ещё одного бойца</button>
      <a class="btn ghost" href="https://gfc.gurgteam.asia/event/${esc(e.id)}">Страница турнира</a>
    </div></div>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('#more').onclick = async () => { try { E = await api('/api/events/' + encodeURIComponent(e.id)); } catch {} render(); window.scrollTo({ top: 0 }); };
}

// ======================= Организатору: настройки брони и задачи =======================
// Вход - тем же паролем, что и в админку gfc.gurgteam.asia. Данные хранятся там же.
async function orgPanel() {
  window.scrollTo({ top: 0 });
  let who = {};
  try { who = await api('/api/whoami'); } catch {}
  if (who.role !== 'admin') return orgLogin();
  let e;
  try { e = await api('/api/admin/events/' + encodeURIComponent(E.id)); } catch (ex) { return orgLogin(ex.message); }
  const wIn = String(e.weighIn || '');
  const bk = e.bookings || [];
  const cnt = (st) => bk.filter((b) => b.status === st).length;
  const slots = {};
  for (const b of bk) if (b.status !== 'cancelled') slots[b.slot || '-'] = (slots[b.slot || '-'] || 0) + 1;
  const tasks = (e.tasks || []).map((t) => ({ ...t }));
  const done = tasks.filter((t) => t.done).length;
  const today = todayKz();
  $('#app').innerHTML = `
  <section class="hero"><div class="kicker"><span>Организатору</span></div><h1>${esc(e.title)}</h1>
    <div class="meta">Настройки брони и список дел. Меняется сразу и на основном сайте.</div></section>
  <div class="card"><h2>Брони</h2>
    <div class="row2" style="text-align:center"><div class="fact"><div class="l">Ждут оплаты</div><div class="v" style="font-size:26px">${cnt('new')}</div></div><div class="fact"><div class="l">Оформлено</div><div class="v" style="font-size:26px">${cnt('paid')}</div></div></div>
    ${Object.keys(slots).length ? `<div class="mine" style="margin-top:10px">${Object.entries(slots).sort().map(([s, n]) => `<div>${esc(s.replace('-', '–'))}: <b>${n}</b> чел.</div>`).join('')}</div>` : ''}
    <a class="btn ghost" style="margin-top:12px" href="https://gfc.gurgteam.asia/admin#/event/${esc(e.id)}/books" target="_blank" rel="noopener">Список броней и «Оплачено» →</a>
  </div>
  <div class="card"><h2>Настройки брони</h2>
  <form id="of">
    <label class="check"><input type="checkbox" name="bookOpen" ${e.bookOpen ? 'checked' : ''}><span><b>Бронь открыта</b> - родители могут бронировать места на этом сайте</span></label>
    <div class="row2">
      <label class="f">Взвешивание: дата<input name="wDate" type="date" value="${esc(wIn.slice(0, 10))}"></label>
      <label class="f">Начало<input name="wFrom" type="time" value="${esc(wIn.slice(11, 16))}"></label>
    </div>
    <div class="row2">
      <label class="f">Конец взвешивания<input name="weighEnd" type="time" value="${esc(e.weighEnd || '')}"></label>
      <label class="f">Лимит участников<input name="maxParticipants" type="number" min="0" inputmode="numeric" value="${e.maxParticipants || ''}" placeholder="без лимита"></label>
    </div>
    <label class="f">Адрес взвешивания<input name="weighPlace" value="${esc(e.weighPlace || '')}"></label>
    <div class="small mute">Окна прихода делаются сами: по часу от начала до конца взвешивания. Взносы, дисциплины и категории - в админке основного сайта.</div>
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
    <button class="btn ghost" id="oback">← К форме брони</button>
    <button class="btn ghost" id="oout">Выйти</button>
  </div>`;
  const f = $('#of');
  f.onsubmit = async (x) => {
    x.preventDefault();
    const body = { bookOpen: f.bookOpen.checked, weighEnd: f.weighEnd.value, weighPlace: f.weighPlace.value.trim(), maxParticipants: f.maxParticipants.value || 0 };
    if (f.wDate.value) body.weighIn = `${f.wDate.value}T${f.wFrom.value || '09:00'}`;
    if (body.weighEnd && f.wFrom.value && body.weighEnd <= f.wFrom.value) return ($('#oerr').innerHTML = '<div class="err">Конец взвешивания должен быть позже начала</div>');
    try { await api('/api/admin/events/' + encodeURIComponent(e.id), { method: 'PUT', body }); E = await api('/api/events/' + encodeURIComponent(e.id)); orgPanel(); toastB('Сохранено'); }
    catch (ex) { $('#oerr').innerHTML = `<div class="err">${esc(ex.message)}</div>`; }
  };
  const saveTasks = async () => { try { await api(`/api/admin/events/${encodeURIComponent(e.id)}/tasks`, { method: 'PUT', body: { tasks } }); orgPanel(); } catch (ex) { toastB(ex.message); } };
  $$('[data-td]').forEach((c) => (c.onchange = () => { const t = tasks[+c.closest('[data-i]').dataset.i]; t.done = c.checked; t.doneAt = c.checked ? new Date().toISOString() : ''; saveTasks(); }));
  $$('[data-tx]').forEach((b) => (b.onclick = () => { if (confirm('Удалить задачу?')) { tasks.splice(+b.closest('[data-i]').dataset.i, 1); saveTasks(); } }));
  $('#tf').onsubmit = (x) => { x.preventDefault(); const t = x.target; const text = t.text.value.trim(); if (!text) return t.text.focus(); tasks.push({ text, due: t.due.value, who: t.who.value.trim(), done: false }); saveTasks(); };
  $('#oback').onclick = () => { render(); window.scrollTo({ top: 0 }); };
  $('#oout').onclick = async () => { try { await api('/api/logout', { method: 'POST' }); } catch {} render(); };
}
function orgLogin(msg) {
  $('#app').innerHTML = `<section class="hero"><div class="kicker"><span>Организатору</span></div><h1>Вход</h1>
    <div class="meta">Пароль тот же, что в админке gfc.gurgteam.asia.</div></section>
    <div class="card"><form id="lf">
      <label class="f">Пароль организатора<input name="password" type="password" autocomplete="current-password" required></label>
      <div id="lerr">${msg ? `<div class="err">${esc(msg)}</div>` : ''}</div>
      <button class="btn">Войти</button>
      <button type="button" class="btn ghost" id="lback">← К форме брони</button>
    </form></div>`;
  $('#lback').onclick = () => render();
  $('#lf').onsubmit = async (x) => {
    x.preventDefault();
    try { await api('/api/admin/login', { method: 'POST', body: { password: x.target.password.value } }); orgPanel(); }
    catch (ex) { $('#lerr').innerHTML = `<div class="err">${esc(ex.message)}${/fetch|сервер/i.test(ex.message) ? '' : ''}</div>`; }
  };
  $('[name=password]').focus();
}
function toastB(t) { const d = document.createElement('div'); d.className = 'toastb'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2500); }
boot();
