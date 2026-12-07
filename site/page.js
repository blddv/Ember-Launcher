// Страница мини-сайта EMBER как модуль: её отдаёт функция api/index.js,
// а scripts/build-site.js кладёт её же в dist/index.html для статических хостингов.
// Единственный источник разметки — этот файл.
module.exports = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EMBER — счётчики и обращения</title>
<meta name="description" content="Сколько людей сейчас пользуется EMBER Launcher и играет с Orange Visuals. Форма обращений в поддержку.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ctext y='25' font-size='26'%3E%F0%9F%94%A5%3C/text%3E%3C/svg%3E">
<style>
  :root {
    --bg: #0d0b0a;
    --panel: #171311;
    --panel-2: #1f1916;
    --line: #2c2420;
    --text: #efe7e2;
    --muted: #a4918a;
    --ember: #ff6b2c;
    --ember-soft: rgba(255, 107, 44, .14);
    --ok: #4fbe7a;
    --radius: 14px;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    background:
      radial-gradient(900px 420px at 15% -10%, rgba(255, 107, 44, .16), transparent 60%),
      radial-gradient(700px 380px at 100% 0%, rgba(255, 168, 44, .08), transparent 55%),
      var(--bg);
    color: var(--text);
    font: 15px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif;
    min-height: 100vh;
  }
  a { color: var(--ember); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .wrap { max-width: 940px; margin: 0 auto; padding: 28px 18px 64px; }
  header.top { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 26px; }
  .logo {
    width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center;
    background: linear-gradient(160deg, #ff8a3d, #c73c11); font-size: 22px;
    box-shadow: 0 8px 24px rgba(255, 107, 44, .28);
  }
  .brand { font-weight: 700; letter-spacing: .5px; font-size: 19px; }
  .brand small { display: block; font-weight: 400; letter-spacing: 0; color: var(--muted); font-size: 13px; }
  header.top nav { margin-left: auto; display: flex; gap: 16px; font-size: 14px; }
  header.top nav a { color: var(--muted); }
  header.top nav a:hover { color: var(--text); }

  h1 { font-size: 26px; line-height: 1.2; margin: 0 0 8px; }
  h2 { font-size: 18px; margin: 0 0 14px; }
  p.lead { color: var(--muted); margin: 0 0 22px; max-width: 640px; }

  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 18px; }
  .card {
    background: linear-gradient(180deg, var(--panel-2), var(--panel));
    border: 1px solid var(--line); border-radius: var(--radius); padding: 18px;
  }
  .card .label { color: var(--muted); font-size: 13px; margin-bottom: 8px; }
  .card .value { font-size: 34px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -1px; }
  .card .value.ember { color: var(--ember); }
  .card .note { color: var(--muted); font-size: 12px; margin-top: 6px; }
  .stamp { color: var(--muted); font-size: 13px; margin: 0 0 30px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); box-shadow: 0 0 0 4px rgba(79, 190, 122, .14); }
  .dot.stale { background: #c9a227; box-shadow: 0 0 0 4px rgba(201, 162, 39, .14); }

  section { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px; margin-bottom: 18px; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  label { display: block; font-size: 13px; color: var(--muted); margin: 0 0 6px; }
  input, textarea, select, button { font: inherit; color: inherit; }
  input, textarea {
    width: 100%; background: #100d0c; border: 1px solid var(--line); border-radius: 10px;
    padding: 10px 12px; color: var(--text); outline: none;
  }
  textarea { min-height: 130px; resize: vertical; }
  input:focus, textarea:focus { border-color: var(--ember); box-shadow: 0 0 0 3px var(--ember-soft); }
  .field { margin-bottom: 14px; }
  .hint { color: var(--muted); font-size: 12px; margin-top: 6px; }
  button.primary {
    background: linear-gradient(160deg, #ff8a3d, #d0440f); border: 0; color: #1a0d06; font-weight: 700;
    padding: 11px 20px; border-radius: 10px; cursor: pointer;
  }
  button.primary:disabled { opacity: .6; cursor: default; }
  button.ghost {
    background: transparent; border: 1px solid var(--line); color: var(--text);
    padding: 9px 16px; border-radius: 10px; cursor: pointer;
  }
  .row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .status { font-size: 13px; }
  .status.ok { color: var(--ok); }
  .status.err { color: #ff7a6b; }

  .report { border: 1px solid var(--line); border-radius: 12px; padding: 14px; margin-bottom: 12px; background: #141010; }
  .report .head { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
  .report .title { font-weight: 600; }
  .report .meta { color: var(--muted); font-size: 12px; margin-left: auto; font-variant-numeric: tabular-nums; }
  .report .text { white-space: pre-wrap; margin: 8px 0 0; color: #d9cec9; }
  .reply { margin-top: 12px; border-left: 3px solid var(--ember); background: var(--ember-soft); border-radius: 0 10px 10px 0; padding: 10px 12px; }
  .reply b { font-size: 12px; letter-spacing: .4px; text-transform: uppercase; color: var(--ember); }
  .reply p { margin: 6px 0 0; white-space: pre-wrap; }
  .tag { font-size: 11px; border: 1px solid var(--line); border-radius: 999px; padding: 2px 8px; color: var(--muted); }
  .empty { color: var(--muted); font-size: 14px; }
  footer { color: var(--muted); font-size: 13px; text-align: center; margin-top: 28px; }
  @media (max-width: 720px) {
    .cards, .grid-2 { grid-template-columns: 1fr; }
    .card .value { font-size: 30px; }
    header.top nav { width: 100%; margin-left: 0; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div class="logo" aria-hidden="true">🔥</div>
    <div class="brand">EMBER Launcher<small>статистика и обращения</small></div>
    <nav>
      <a href="https://blddv.github.io/Ember-Launcher/">Сайт</a>
      <a href="https://github.com/blddv/Ember-Launcher">GitHub</a>
      <a href="#report">Обращение</a>
    </nav>
  </header>

  <h1>Кто сейчас в EMBER</h1>
  <p class="lead">
    Цифры обновляются сами: лаунчер присылает короткий сигнал раз в две минуты — только
    случайный идентификатор установки, без аккаунтов и без имён. Ничего личного здесь нет.
  </p>

  <div class="cards">
    <div class="card">
      <div class="label">Лаунчеров на связи</div>
      <div class="value" id="launchers">—</div>
      <div class="note">за последние 2 минуты</div>
    </div>
    <div class="card">
      <div class="label">Сейчас играют</div>
      <div class="value" id="playing">—</div>
      <div class="note">запущен Minecraft через EMBER</div>
    </div>
    <div class="card">
      <div class="label">Играют с Orange Visuals</div>
      <div class="value ember" id="withmod">—</div>
      <div class="note">мод включён в игре</div>
    </div>
  </div>
  <p class="stamp"><span class="dot" id="dot"></span><span id="stamp">Получаю данные…</span></p>

  <section id="report">
    <h2>Сообщить об ошибке</h2>
    <form id="form" novalidate>
      <div class="field">
        <label for="title">Коротко о проблеме</label>
        <input id="title" maxlength="120" placeholder="Например: лаунчер не запускает сборку 1.21.4" required>
      </div>
      <div class="field">
        <label for="body">Что произошло</label>
        <textarea id="body" maxlength="4000" placeholder="Шаги, текст ошибки, что уже пробовали — от 10 символов" required></textarea>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="contact">Связь (необязательно)</label>
          <input id="contact" maxlength="190" placeholder="ник в Discord, почта…" autocomplete="off">
        </div>
        <div class="field">
          <label for="version">Версия лаунчера (необязательно)</label>
          <input id="version" maxlength="40" placeholder="2.2.6A" autocomplete="off">
        </div>
      </div>
      <div class="row">
        <button class="primary" id="send" type="submit">Отправить</button>
        <span class="status" id="form-status"></span>
      </div>
      <div class="hint">
        Обращение видно только вам (по идентификатору в этом браузере) и администратору.
        После ответа оно остаётся на двое суток и затем удаляется — сам ответ тоже.
      </div>
    </form>
  </section>

  <section id="mine">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <h2 style="margin:0">Мои обращения</h2>
      <button class="ghost" id="reload" type="button">Обновить</button>
    </div>
    <div id="list"><p class="empty">Пока ничего не отправлено.</p></div>
  </section>

  <footer>
    EMBER Launcher · статистика и обращения живут на Vercel и Supabase,
    сам лаунчер — <a href="https://blddv.github.io/Ember-Launcher/">здесь</a>.
  </footer>
</div>

<script>
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var STORAGE = 'ember.reportClient';

  function clientId() {
    var fromQuery = params.get('client');
    if (fromQuery && /^[A-Za-z0-9-]{8,64}$/.test(fromQuery)) {
      try { localStorage.setItem(STORAGE, fromQuery); } catch (e) { /* приватный режим */ }
      return fromQuery;
    }
    var saved = null;
    try { saved = localStorage.getItem(STORAGE); } catch (e) { /* приватный режим */ }
    if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return saved;
    var id = newClientId();
    try { localStorage.setItem(STORAGE, id); } catch (e) { /* приватный режим */ }
    return id;
  }

  function newClientId() {
    var bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    var hex = Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  var client = clientId();

  // Из лаунчера форму открывают со ссылкой вида ?from=launcher&v=2.2.6A&os=Windows
  var versionInput = document.getElementById('version');
  if (params.get('v')) versionInput.value = params.get('v').slice(0, 40);
  var os = params.get('os') || '';

  function $(id) { return document.getElementById(id); }

  function fmt(n) {
    return typeof n === 'number' ? n.toLocaleString('ru-RU') : '—';
  }

  function timeText(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  var statsStale = false;
  function loadStats() {
    fetch('/api/stats', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (data) {
        $('launchers').textContent = fmt(data.launchers);
        $('playing').textContent = fmt(data.playing);
        $('withmod').textContent = fmt(data.withMod);
        $('stamp').textContent = 'Обновлено в ' + timeText(data.at) + ' · обновляется каждые 30 секунд';
        $('dot').className = 'dot';
        statsStale = false;
      })
      .catch(function () {
        if (!statsStale) $('stamp').textContent = 'Данные временно недоступны, пробую снова…';
        $('dot').className = 'dot stale';
        statsStale = true;
      });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function deadline(iso) {
    var t = iso ? new Date(iso).getTime() : NaN;
    if (isNaN(t)) return 'скоро';
    var left = t + 2 * 24 * 3600 * 1000 - Date.now();
    if (left <= 0) return 'удаляется';
    var hours = Math.ceil(left / 3600000);
    return hours >= 24 ? 'удалится через ' + Math.round(hours / 24) + ' дн.' : 'удалится через ' + hours + ' ч.';
  }

  function renderReports(reports) {
    var list = $('list');
    if (!reports.length) {
      list.innerHTML = '<p class="empty">Пока ничего не отправлено. Всё, что вы пришлёте здесь, появится в этом списке.</p>';
      return;
    }
    list.innerHTML = reports.map(function (r) {
      var when = r.created_at ? new Date(r.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      var reply = r.admin_reply
        ? '<div class="reply"><b>Ответ администратора</b><p>' + escapeHtml(r.admin_reply) + '</p>' +
          '<div class="tag" style="display:inline-block;margin-top:8px">' + escapeHtml(deadline(r.replied_at || r.created_at)) + '</div></div>'
        : '<div class="hint" style="margin-top:10px">Ответа пока нет. Обращение закрыто не будет, пока админ не ответит.</div>';
      return '<article class="report"><div class="head"><span class="title">' + escapeHtml(r.title) + '</span>' +
        (r.admin_reply ? '' : '<span class="tag">ждёт ответа</span>') +
        '<span class="meta">' + escapeHtml(when) + '</span></div>' +
        '<p class="text">' + escapeHtml(r.body) + '</p>' + reply + '</article>';
    }).join('');
  }

  function loadReports() {
    fetch('/api/reports?client=' + encodeURIComponent(client), { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (data) { renderReports(data.reports || []); })
      .catch(function () { /* не мешаем форме, если список не загрузился */ });
  }

  var send = $('send');
  $('form').addEventListener('submit', function (event) {
    event.preventDefault();
    var title = $('title').value.trim();
    var text = $('body').value.trim();
    var status = $('form-status');
    if (title.length < 3) { status.className = 'status err'; status.textContent = 'Заголовок: минимум 3 символа'; return; }
    if (text.length < 10) { status.className = 'status err'; status.textContent = 'Описание: минимум 10 символов'; return; }
    send.disabled = true;
    status.className = 'status';
    status.textContent = 'Отправляю…';
    fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client: client,
        title: title,
        body: text,
        contact: $('contact').value.trim(),
        appVersion: versionInput.value.trim(),
        os: os
      })
    }).then(function (r) {
      return r.json().then(function (data) { return { ok: r.ok, data: data }; });
    }).then(function (result) {
      if (!result.ok) throw new Error((result.data && result.data.error) || 'Не получилось отправить');
      status.className = 'status ok';
      status.textContent = 'Отправлено. Следите за ответом в списке ниже.';
      $('body').value = '';
      $('title').value = '';
      loadReports();
    }).catch(function (err) {
      status.className = 'status err';
      status.textContent = err.message || 'Не получилось отправить';
    }).then(function () {
      send.disabled = false;
    });
  });

  $('reload').addEventListener('click', loadReports);

  loadStats();
  loadReports();
  setInterval(loadStats, 30000);
})();
</script>
</body>
</html>
`;
