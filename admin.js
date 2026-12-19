/* VESTARA — админ-панель. Грузится только по адресу …/#admin.
   Все данные хранит бот; без входа администратора (подтверждение в Telegram или токен) API ничего не отдаёт. */
(function () {
  'use strict';
  if (window.VSAdmin) return;

  var HOUR = 3600000, DAY = 86400000, POLL = 15000;
  var S = { tok: null, ov: null, tab: 'players', q: '', sel: null, timer: null, poll: null };
  var root = null, content = null, stats = null, drawer = null;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function base() {
    var g = window.VS_GUARD && window.VS_GUARD.api && window.VS_GUARD.api();
    return g || '';
  }
  function h(tag, props, kids) {
    var e = document.createElement(tag), k;
    if (props) for (k in props) {
      var v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function fmt(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function ago(ts) {
    if (!ts) return '—';
    var d = Date.now() - ts;
    if (d < 60000) return 'только что';
    if (d < HOUR) return Math.floor(d / 60000) + ' мин назад';
    if (d < DAY) return Math.floor(d / HOUR) + ' ч назад';
    return Math.floor(d / DAY) + ' дн назад';
  }
  function short(uid) { return String(uid || '').slice(0, 6); }

  /* ---------- запросы к боту ---------- */
  function call(method, path, body, noAuth) {
    var o = { method: method, cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    if (S.tok && !noAuth) o.headers['Authorization'] = 'Bearer ' + S.tok;
    return fetch(base() + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) {
          var e = new Error((d && d.error) || ('HTTP ' + r.status));
          e.status = r.status; e.data = d;
          if (r.status === 401 && !noAuth) { S.tok = null; ssSet('vs_admin_sess', null); }
          throw e;
        }
        return d;
      });
    }, function () { var e = new Error('network'); e.status = 0; throw e; });
  }
  function errText(e) {
    if (!e) return 'Ошибка';
    if (e.status === 0) return 'Нет связи с ботом: проверьте адрес API и что бот запущен';
    if (e.status === 401) return 'Доступ запрещён или сессия истекла';
    if (e.status === 429) return 'Слишком много попыток, подождите несколько минут';
    if (e.status === 503) return 'Бот не смог отправить сообщение в Telegram (проверьте ADMIN_ID и что бот запущен)';
    if (e.status === 400) {
      var f = e.data && e.data.field;
      return ({ reason: 'Укажите причину', nick: 'У игрока нет ника: выберите бан по устройству', self: 'Нельзя заблокировать администратора',
        player: 'Игрок не найден', text: 'Введите текст' })[f] || 'Некорректные данные';
    }
    return 'Ошибка: ' + (e.message || e);
  }
  function load() {
    return call('GET', '/api/admin/overview').then(function (d) { S.ov = d; });
  }
  function selfUid() { return lsGet('vs_device_id') || ''; }
  function plist() {
    var me = selfUid();
    return ((S.ov && S.ov.players) || []).filter(function (p) { return p.uid !== me; });
  }

  /* ---------- стили ---------- */
  function css() {
    if (document.getElementById('vsAdminCss')) return;
    var st = document.createElement('style'); st.id = 'vsAdminCss';
    st.textContent =
      '#vsAdmin{position:fixed;inset:0;z-index:2147483200;background:#0d1117;color:#e6e9ef;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;flex-direction:column}' +
      '#vsAdmin *{box-sizing:border-box}' +
      '#vsAdmin button,#vsAdmin input,#vsAdmin select,#vsAdmin textarea{font:inherit;color:inherit}' +
      '.va-top{display:flex;align-items:center;gap:18px;padding:12px 20px;border-bottom:1px solid #232b38;flex-wrap:wrap}' +
      '.va-brand{font-weight:700;letter-spacing:.08em;color:#d4af37}' +
      '.va-stats{display:flex;gap:10px;flex-wrap:wrap;flex:1}' +
      '.va-chip{background:#151b24;border:1px solid #232b38;border-radius:8px;padding:6px 12px}' +
      '.va-chip b{display:block;font-size:18px;line-height:1.1}' +
      '.va-chip span{font-size:11px;color:#8b93a3}' +
      '.va-btn{background:transparent;border:1px solid #2a3342;border-radius:8px;padding:8px 14px;cursor:pointer}' +
      '.va-btn:hover{border-color:#8b93a3}' +
      '.va-btn.primary{background:#d4af37;border-color:#d4af37;color:#111;font-weight:600}' +
      '.va-btn.danger{background:#b23a48;border-color:#b23a48;color:#fff;font-weight:600}' +
      '.va-btn[disabled]{opacity:.5;cursor:not-allowed}' +
      '.va-link{background:none;border:0;color:#8b93a3;cursor:pointer;text-decoration:underline;padding:8px 0;width:100%}' +
      '.va-tabs{display:flex;gap:2px;padding:0 20px;border-bottom:1px solid #232b38}' +
      '.va-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:12px 14px;color:#8b93a3;cursor:pointer}' +
      '.va-tabs button.active{color:#e6e9ef;border-bottom-color:#d4af37}' +
      '.va-main{flex:1;min-height:0;display:flex}' +
      '.va-content{flex:1;overflow:auto;padding:16px 20px}' +
      '#vsAdmin .va-search{width:100%;max-width:420px;background:#151b24;border:1px solid #2a3342;border-radius:8px;padding:9px 12px;margin-bottom:12px}' +
      '.va-table{width:100%;border-collapse:collapse}' +
      '.va-table th{text-align:left;font-weight:500;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8b93a3;padding:6px 10px;border-bottom:1px solid #232b38}' +
      '.va-table td{padding:10px;border-bottom:1px solid #1a212c}' +
      '.va-table tr.row{cursor:pointer}' +
      '.va-table tr.row:hover td{background:#151b24}' +
      '.va-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#3a4354;margin-right:8px}' +
      '.va-dot.on{background:#3fb950}' +
      '.va-tag{display:inline-block;font-size:11px;border-radius:6px;padding:1px 7px;margin-left:6px;background:#b23a48;color:#fff}' +
      '.va-dim{color:#8b93a3}' +
      '.va-drawer{width:380px;max-width:100%;border-left:1px solid #232b38;background:#121820;overflow:auto;padding:18px}' +
      '.va-drawer h3{margin:0 0 4px;font-size:17px}' +
      '.va-kv{display:grid;grid-template-columns:110px 1fr;gap:4px 10px;margin:12px 0 16px;font-size:13px}' +
      '.va-kv span:nth-child(odd){color:#8b93a3}' +
      '.va-box{border:1px solid #232b38;border-radius:10px;padding:14px;margin-bottom:14px}' +
      '.va-box h4{margin:0 0 10px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#8b93a3;font-weight:600}' +
      '.va-row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}' +
      '.va-row label{display:flex;align-items:center;gap:6px;cursor:pointer}' +
      '#vsAdmin .va-in,#vsAdmin .va-sel,#vsAdmin .va-ta{width:100%;background:#0d1117;border:1px solid #2a3342;border-radius:8px;padding:8px 10px}' +
      '.va-ta{min-height:70px;resize:vertical}' +
      '.va-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}' +
      '.va-chips button{background:#151b24;border:1px solid #2a3342;border-radius:14px;padding:3px 10px;font-size:12px;cursor:pointer}' +
      '.va-msg{min-height:18px;font-size:13px;margin-top:8px}' +
      '.va-msg.err{color:#ff7b72}.va-msg.ok{color:#3fb950}' +
      '.va-login{margin:auto;width:380px;max-width:92vw;background:#151b24;border:1px solid #232b38;border-radius:14px;padding:26px}' +
      '.va-login h2{margin:0 0 4px}' +
      '.va-login label{display:block;font-size:12px;color:#8b93a3;margin:12px 0 4px}' +
      '.va-empty{color:#8b93a3;padding:30px 0}' +
      '@media(max-width:800px){.va-main{flex-direction:column}.va-drawer{width:100%;border-left:0;border-top:1px solid #232b38}}';
    document.head.appendChild(st);
  }

  /* ---------- вход ---------- */
  function renderLogin(note) {
    stopPoll();
    root.textContent = '';
    var msg = h('div', { class: 'va-msg err', text: note || '' });
    var box = h('div', { class: 'va-login' }, [h('h2', { text: 'VESTARA · Админ' }), h('div', { class: 'va-dim', text: 'Вход только для администратора' })]);
    var url = null;
    if (!base()) {
      box.appendChild(h('div', { class: 'va-msg err', text: 'Не задан адрес API бота. Впишите его один раз — он сохранится в этом браузере.' }));
      url = h('input', { class: 'va-in', placeholder: 'https://адрес-бота', autocomplete: 'off' });
      box.appendChild(h('label', { text: 'Адрес API бота' })); box.appendChild(url);
    }
    function needUrl() {
      if (!url) return true;
      var u = url.value.trim().replace(/\/+$/, '');
      if (!/^https?:\/\/[^\s?#]+$/.test(u)) { msg.className = 'va-msg err'; msg.textContent = 'Введите адрес вида https://…'; return false; }
      lsSet('vs_api_url', u); return true;
    }
    var tg = h('button', { class: 'va-btn primary', style: 'width:100%;margin-top:16px', type: 'button', text: 'Войти через Telegram' });
    var tokWrap = h('div', { style: 'display:none' });
    var tok = h('input', { class: 'va-in', type: 'password', autocomplete: 'off', placeholder: 'Секретный токен (ADMIN_TOKEN)' });
    var tokGo = h('button', { class: 'va-btn', style: 'width:100%;margin-top:8px', type: 'button', text: 'Войти по токену' });
    tokWrap.appendChild(tok); tokWrap.appendChild(tokGo);
    var link = h('button', { class: 'va-link', type: 'button', text: 'Войти по токену', onclick: function () { tokWrap.style.display = tokWrap.style.display ? '' : 'none'; if (!tokWrap.style.display) tok.focus(); } });
    var close = h('button', { class: 'va-btn', style: 'width:100%;margin-top:8px', type: 'button', text: 'Закрыть', onclick: closePanel });

    tg.addEventListener('click', function () {
      if (!needUrl()) return;
      tg.disabled = true; msg.className = 'va-msg'; msg.textContent = 'Отправляем запрос боту…';
      call('POST', '/api/admin/login-request', {}, true).then(function (r) {
        msg.className = 'va-msg ok';
        msg.textContent = 'Открой Telegram: бот прислал сообщение. Нажми «Это я, впустить».';
        var until = Date.now() + (r.ttl || 180000);
        stopPoll();
        S.poll = setInterval(function () {
          if (Date.now() > until) { stopPoll(); tg.disabled = false; msg.className = 'va-msg err'; msg.textContent = 'Время ожидания вышло. Попробуйте ещё раз.'; return; }
          call('GET', '/api/admin/login-status?id=' + encodeURIComponent(r.id) + '&secret=' + encodeURIComponent(r.secret), undefined, true).then(function (st) {
            if (st.status === 'approved') { stopPoll(); enter(st.session); }
            else if (st.status === 'denied') { stopPoll(); tg.disabled = false; msg.className = 'va-msg err'; msg.textContent = 'Вход отклонён в Telegram.'; }
            else if (st.status === 'expired') { stopPoll(); tg.disabled = false; msg.className = 'va-msg err'; msg.textContent = 'Запрос устарел. Попробуйте ещё раз.'; }
          }, function () {});
        }, 2000);
      }, function (e) { tg.disabled = false; msg.className = 'va-msg err'; msg.textContent = errText(e); });
    });
    function viaToken() {
      if (!needUrl()) return;
      if (!tok.value) { msg.className = 'va-msg err'; msg.textContent = 'Введите токен'; return; }
      tokGo.disabled = true; msg.className = 'va-msg'; msg.textContent = 'Проверяем…';
      call('POST', '/api/admin/token-login', { token: tok.value }, true).then(function (r) {
        tok.value = ''; enter(r.session);
      }, function (e) { tokGo.disabled = false; msg.className = 'va-msg err'; msg.textContent = e.status === 401 ? 'Неверный токен' : errText(e); });
    }
    tokGo.addEventListener('click', viaToken);
    tok.addEventListener('keydown', function (e) { if (e.key === 'Enter') viaToken(); });
    box.appendChild(msg); box.appendChild(tg); box.appendChild(link); box.appendChild(tokWrap); box.appendChild(close);
    root.appendChild(box);
  }
  function stopPoll() { if (S.poll) { clearInterval(S.poll); S.poll = null; } }
  function enter(session) {
    S.tok = session; ssSet('vs_admin_sess', session);
    load().then(renderPanel, function (e) { renderLogin(errText(e)); });
  }

  /* ---------- основная панель ---------- */
  function renderPanel() {
    root.textContent = '';
    stats = h('div', { class: 'va-stats' });
    var top = h('div', { class: 'va-top' }, [
      h('div', { class: 'va-brand', text: 'VESTARA · АДМИН' }), stats,
      h('button', { class: 'va-btn', type: 'button', text: '↻ Обновить', onclick: function () { refresh(false); } }),
      h('button', { class: 'va-btn', type: 'button', text: 'Выйти', onclick: logout })
    ]);
    var tabs = h('div', { class: 'va-tabs', role: 'tablist' });
    [['players', 'Игроки'], ['bans', 'Баны'], ['broadcast', 'Рассылка'], ['log', 'Журнал']].forEach(function (t) {
      tabs.appendChild(h('button', { type: 'button', 'data-tab': t[0], class: t[0] === S.tab ? 'active' : '', text: t[1], onclick: function () {
        S.tab = t[0]; S.sel = null;
        Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === S.tab); });
        renderContent(); refresh(true);
      } }));
    });
    content = h('div', { class: 'va-content' });
    drawer = h('div', { class: 'va-drawer', style: 'display:none' });
    root.appendChild(top); root.appendChild(tabs);
    root.appendChild(h('div', { class: 'va-main' }, [content, drawer]));
    renderStats(); renderContent();
    clearInterval(S.timer); S.timer = setInterval(function () { if (S.tok) refresh(true); }, POLL);
  }
  function chip(n, label) { return h('div', { class: 'va-chip' }, [h('b', { text: String(n) }), h('span', { text: label })]); }
  function renderStats() {
    if (!stats || !S.ov) return;
    var pl = plist(), on = pl.filter(function (p) { return p.online; });
    var mp = on.filter(function (p) { return p.mp; }).length;
    var d24 = pl.filter(function (p) { return p.last > Date.now() - DAY; }).length;
    stats.textContent = '';
    [[on.length, 'онлайн сейчас'], [on.length - mp, 'одиночная'], [mp, 'мультиплеер'], [d24, 'за 24 часа'], [pl.length, 'всего игроков'], [S.ov.stats.bans, 'активных банов']]
      .forEach(function (x) { stats.appendChild(chip(x[0], x[1])); });
  }
  function refresh(silent) {
    if (!S.tok) return Promise.resolve();
    return load().then(function () {
      renderStats();
      /* Вкладки с полями ввода не перерисовываем, чтобы не стереть набираемый текст */
      if (S.tab === 'players') { if (S.fillPlayers) S.fillPlayers(); }
      else if ((S.tab === 'bans' || S.tab === 'log') && !S.sel) renderContent();
    }, function (e) {
      if (e.status === 401) { renderLogin('Сессия истекла, войдите снова'); return; }
      if (!silent) setMsg(content, 'Не удалось обновить: ' + errText(e), true);
    });
  }
  function setMsg(host, text, err) {
    var m = host && host.querySelector && host.querySelector('.va-msg');
    if (m) { m.textContent = text; m.className = 'va-msg ' + (err ? 'err' : 'ok'); }
  }
  function renderContent() {
    if (!content) return;
    content.textContent = '';
    S.fillPlayers = null;
    if (S.tab === 'players') tabPlayers();
    else if (S.tab === 'bans') tabBans();
    else if (S.tab === 'broadcast') tabBroadcast();
    else tabLog();
    drawer.style.display = S.sel ? '' : 'none';
    if (!S.sel) drawer.textContent = '';
  }

  /* ----- Игроки ----- */
  function tabPlayers() {
    var tbody = h('tbody');
    var search = h('input', { class: 'va-search', placeholder: 'Поиск по нику, стране, Telegram или ID', value: S.q, oninput: function () { S.q = search.value; fill(); } });
    function fill() {
      tbody.textContent = '';
      var q = S.q.trim().toLowerCase(), n = 0;
      plist().forEach(function (p) {
        var hay = [p.nick, p.c, p.uid, p.tg].join(' ').toLowerCase();
        if (q && hay.indexOf(q) < 0) return;
        if (++n > 300) return;
        var name = h('td', {}, [h('span', { class: 'va-dot' + (p.online ? ' on' : '') }), p.nick || ('Гость ' + short(p.uid))]);
        if (p.ban) name.appendChild(h('span', { class: 'va-tag', text: 'БАН' }));
        tbody.appendChild(h('tr', { class: 'row', onclick: function () { openDrawer(p.uid); } }, [
          name, h('td', { text: p.c || '—' }), h('td', { text: p.tn != null ? 'Ход ' + p.tn : '—' }),
          h('td', { text: p.online ? (p.mp ? 'Мультиплеер' : 'Одиночная') : '—' }),
          h('td', { class: 'va-dim', text: p.online ? 'в игре' : ago(p.last) })
        ]));
      });
      if (!tbody.firstChild) tbody.appendChild(h('tr', {}, [h('td', { colspan: 5, class: 'va-empty', text: 'Игроков не найдено' })]));
    }
    content.appendChild(search);
    content.appendChild(h('div', { style: 'overflow:auto' }, [h('table', { class: 'va-table' }, [
      h('thead', {}, [h('tr', {}, ['Игрок', 'Страна', 'Ход', 'Режим', 'Активность'].map(function (t) { return h('th', { text: t }); }))]), tbody
    ])]));
    content.appendChild(h('div', { class: 'va-msg' }));
    S.fillPlayers = fill;
    fill();
  }

  /* ----- Карточка игрока ----- */
  function openDrawer(uid) {
    var p = plist().filter(function (x) { return x.uid === uid; })[0];
    if (!p) return;
    S.sel = uid; drawer.style.display = ''; drawer.textContent = '';
    drawer.appendChild(h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start' }, [
      h('div', {}, [h('h3', { text: p.nick || ('Гость ' + short(p.uid)) }), h('div', { class: 'va-dim', text: p.online ? '● в игре сейчас' : 'был ' + ago(p.last) })]),
      h('button', { class: 'va-btn', type: 'button', text: '✕', 'aria-label': 'Закрыть', onclick: function () { S.sel = null; renderContent(); } })
    ]));
    drawer.appendChild(h('div', { class: 'va-kv' }, [
      h('span', { text: 'Страна' }), h('span', { text: p.c || '—' }),
      h('span', { text: 'Ход' }), h('span', { text: p.tn != null ? String(p.tn) : '—' }),
      h('span', { text: 'Режим' }), h('span', { text: p.online ? (p.mp ? 'Мультиплеер' : 'Одиночная') : '—' }),
      h('span', { text: 'Telegram' }), h('span', { text: p.tg || 'не из Telegram' }),
      h('span', { text: 'Первый вход' }), h('span', { text: fmt(p.first) }),
      h('span', { text: 'ID устройства' }), h('span', { text: p.uid, style: 'word-break:break-all;font-size:12px' })
    ]));
    if (p.ban) {
      var un = h('button', { class: 'va-btn', type: 'button', text: 'Снять бан' });
      var box = h('div', { class: 'va-box' }, [
        h('h4', { text: 'Активный бан' }),
        h('div', { text: (p.ban.kind === 'account' ? 'По аккаунту' : 'По устройству') + ' · ' + (p.ban.until === 0 ? 'навсегда' : 'до ' + fmt(p.ban.until)) }),
        h('div', { class: 'va-dim', text: 'Причина: ' + (p.ban.reason || '—') }),
        h('div', { class: 'va-row' }, [un]), h('div', { class: 'va-msg' })
      ]);
      un.addEventListener('click', function () { unban(p.ban.id, p.uid, un, box); });
      drawer.appendChild(box);
    }
    drawer.appendChild(banForm(p));
    drawer.appendChild(warnForm(p));
  }

  function banForm(p) {
    var hasNick = !!p.nick, kind = hasNick ? 'account' : 'device';
    var reason = h('textarea', { class: 'va-ta', placeholder: 'Причина (её увидит игрок)', maxlength: 300 });
    var dur = h('select', { class: 'va-sel' }, [
      h('option', { value: String(HOUR), text: '1 час' }), h('option', { value: String(DAY), text: '24 часа' }),
      h('option', { value: String(3 * DAY), text: '3 дня' }), h('option', { value: String(7 * DAY), text: '7 дней' }),
      h('option', { value: String(30 * DAY), text: '30 дней' }), h('option', { value: '0', text: 'Навсегда' })
    ]);
    var rAcc = h('input', { type: 'radio', name: 'vaKind', value: 'account', checked: hasNick, disabled: !hasNick, onchange: function () { kind = 'account'; } });
    var rDev = h('input', { type: 'radio', name: 'vaKind', value: 'device', checked: !hasNick, onchange: function () { kind = 'device'; } });
    var msg = h('div', { class: 'va-msg' });
    var go = h('button', { class: 'va-btn danger', type: 'button', text: 'Забанить' });
    var armed = false;
    go.addEventListener('click', function () {
      var why = reason.value.trim();
      if (!why) { msg.className = 'va-msg err'; msg.textContent = 'Укажите причину'; return; }
      if (!armed) { armed = true; go.textContent = 'Нажмите ещё раз для подтверждения'; setTimeout(function () { armed = false; go.textContent = 'Забанить'; }, 4000); return; }
      armed = false; go.disabled = true; msg.className = 'va-msg'; msg.textContent = 'Сохраняем…';
      call('POST', '/api/admin/ban', { kind: kind, uid: p.uid, reason: why, duration: Number(dur.value) })
        .then(load).then(function () { renderStats(); openDrawer(p.uid); }, function (e) {
          go.disabled = false; go.textContent = 'Забанить'; msg.className = 'va-msg err'; msg.textContent = errText(e);
        });
    });
    var chips = h('div', { class: 'va-chips' });
    ['Читы', 'Оскорбления', 'Спам', 'Мультиаккаунт', 'Эксплойт'].forEach(function (t) {
      chips.appendChild(h('button', { type: 'button', text: t, onclick: function () { reason.value = t; } }));
    });
    return h('div', { class: 'va-box' }, [
      h('h4', { text: 'Бан' }),
      h('div', { class: 'va-row' }, [
        h('label', {}, [rAcc, 'По аккаунту' + (hasNick ? ' («' + p.nick + '»)' : ' (нет ника)')]),
        h('label', {}, [rDev, 'По устройству'])
      ]),
      h('div', { class: 'va-dim', style: 'font-size:12px', text: 'Аккаунт: блокируется ник на любом устройстве. Устройство: блокируется этот браузер, а если игрок заходит из Telegram — ещё и его Telegram-аккаунт.' }),
      h('div', { class: 'va-row' }, [dur]), chips, reason, h('div', { class: 'va-row' }, [go]), msg
    ]);
  }

  function warnForm(p) {
    var ta = h('textarea', { class: 'va-ta', placeholder: 'Текст предупреждения', maxlength: 400 });
    var msg = h('div', { class: 'va-msg' });
    var go = h('button', { class: 'va-btn', type: 'button', text: 'Отправить предупреждение' });
    go.addEventListener('click', function () {
      var t = ta.value.trim();
      if (!t) { msg.className = 'va-msg err'; msg.textContent = 'Введите текст'; return; }
      go.disabled = true; msg.className = 'va-msg'; msg.textContent = 'Отправляем…';
      call('POST', '/api/admin/warn', { uid: p.uid, text: t }).then(function () {
        go.disabled = false; ta.value = ''; msg.className = 'va-msg ok'; msg.textContent = 'Отправлено: игрок увидит окно в течение 30 секунд';
      }, function (e) { go.disabled = false; msg.className = 'va-msg err'; msg.textContent = errText(e); });
    });
    return h('div', { class: 'va-box' }, [h('h4', { text: 'Предупреждение' }), ta, h('div', { class: 'va-row' }, [go]), msg]);
  }

  function unban(id, uid, btn, box) {
    btn.disabled = true;
    call('POST', '/api/admin/unban', { id: id }).then(load).then(function () {
      renderStats();
      if (uid && S.sel) openDrawer(uid); else renderContent();
    }, function (e) { btn.disabled = false; setMsg(box || content, errText(e), true); });
  }

  /* ----- Баны ----- */
  function tabBans() {
    var list = (S.ov && S.ov.bans) || [];
    if (!list.length) { content.appendChild(h('div', { class: 'va-empty', text: 'Банов нет' })); return; }
    var tbody = h('tbody');
    list.forEach(function (b) {
      var cell = h('td', {});
      if (b.active) {
        var btn = h('button', { class: 'va-btn', type: 'button', text: 'Снять' });
        btn.addEventListener('click', function () { unban(b.id, null, btn, content); });
        cell.appendChild(btn);
      }
      var state = b.active ? (b.until === 0 ? 'Навсегда' : 'до ' + fmt(b.until)) : (b.until && b.until < Date.now() ? 'истёк ' + fmt(b.until) : 'снят');
      tbody.appendChild(h('tr', {}, [
        h('td', { text: b.kind === 'account' ? 'Аккаунт' : 'Устройство' }),
        h('td', { text: b.nick || ('Гость ' + short(b.uid)) }),
        h('td', { text: b.reason || '—' }),
        h('td', { text: state, class: b.active ? '' : 'va-dim' }), cell
      ]));
    });
    content.appendChild(h('div', { style: 'overflow:auto' }, [h('table', { class: 'va-table' }, [
      h('thead', {}, [h('tr', {}, ['Тип', 'Игрок', 'Причина', 'Срок', ''].map(function (t) { return h('th', { text: t }); }))]), tbody
    ])]));
    content.appendChild(h('div', { class: 'va-msg' }));
  }

  /* ----- Рассылка ----- */
  function tabBroadcast() {
    var bc = S.ov && S.ov.bc;
    var ta = h('textarea', { class: 'va-ta', placeholder: 'Например: через 5 минут перезагрузка сервера', maxlength: 400 });
    var msg = h('div', { class: 'va-msg' });
    var send = h('button', { class: 'va-btn primary', type: 'button', text: 'Отправить всем онлайн' });
    var cur = bc && bc.text ? h('div', { class: 'va-box' }, [h('h4', { text: 'Последнее сообщение' }), h('div', { text: bc.text }),
      h('div', { class: 'va-dim', text: 'Отправлено ' + fmt(bc.at) + ' · игроки видят сообщение 15 минут' }),
      h('div', { class: 'va-row' }, [h('button', { class: 'va-btn', type: 'button', text: 'Отозвать', onclick: function () {
        call('POST', '/api/admin/broadcast/clear', {}).then(load).then(renderContent, function (e) { setMsg(content, errText(e), true); });
      } })])]) : null;
    send.addEventListener('click', function () {
      var t = ta.value.trim(); if (!t) { msg.className = 'va-msg err'; msg.textContent = 'Введите текст'; return; }
      send.disabled = true; msg.className = 'va-msg'; msg.textContent = 'Отправляем…';
      call('POST', '/api/admin/broadcast', { text: t }).then(load).then(function () {
        renderContent(); setMsg(content, 'Отправлено: игроки увидят сообщение в течение 30 секунд', false);
      }, function (e) { send.disabled = false; msg.className = 'va-msg err'; msg.textContent = errText(e); });
    });
    content.appendChild(h('div', { style: 'max-width:520px' }, [cur, h('div', { class: 'va-box' }, [h('h4', { text: 'Новое сообщение' }), ta, h('div', { class: 'va-row' }, [send]), msg])]));
  }

  /* ----- Журнал ----- */
  function tabLog() {
    var items = (S.ov && S.ov.log) || [];
    if (!items.length) { content.appendChild(h('div', { class: 'va-empty', text: 'Журнал пуст' })); return; }
    var names = { ban: 'Бан', unban: 'Снятие бана', warn: 'Предупреждение', broadcast: 'Рассылка' };
    var tbody = h('tbody');
    items.forEach(function (x) {
      tbody.appendChild(h('tr', {}, [
        h('td', { class: 'va-dim', text: fmt(x.at) }), h('td', { text: names[x.action] || x.action || '' }),
        h('td', { text: x.nick || (x.uid ? 'Гость ' + short(x.uid) : '—') }), h('td', { text: x.detail || '' })
      ]));
    });
    content.appendChild(h('div', { style: 'overflow:auto' }, [h('table', { class: 'va-table' }, [
      h('thead', {}, [h('tr', {}, ['Когда', 'Действие', 'Кому', 'Детали'].map(function (t) { return h('th', { text: t }); }))]), tbody
    ])]));
  }

  /* ---------- жизненный цикл ---------- */
  function closePanel() {
    stopPoll(); clearInterval(S.timer); S.timer = null;
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null; content = null; drawer = null; stats = null; S.sel = null;
    document.documentElement.style.overflow = '';
    try { if (location.hash === '#admin') history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  function logout() {
    var t = S.tok;
    if (t) call('POST', '/api/admin/logout', {}).catch(function () {});
    S.tok = null; S.ov = null; ssSet('vs_admin_sess', null);
    closePanel();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && S.sel && root) { S.sel = null; renderContent(); }
  });
  function open() {
    css();
    if (root) return;
    root = h('div', { id: 'vsAdmin', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Админ-панель' });
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    var saved = ssGet('vs_admin_sess');
    if (saved && base()) { S.tok = saved; load().then(renderPanel, function () { S.tok = null; renderLogin(); }); }
    else renderLogin();
  }
  window.VSAdmin = { open: open, close: closePanel };
})();
