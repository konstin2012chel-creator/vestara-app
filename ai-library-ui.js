/* VESTARA — окно «Библиотека ИИ», полоса загрузки и автоустановка модели в приложении.
   Подключается после local-ai.js. */
(function (global) {
  'use strict';

  var AI = global.PAXLocalAI;
  var doc = global.document;
  if (!AI || !doc) return;

  var AUTO_KEY = 'vestara_ai_autoinstall';
  var MODE_KEY = 'vestara_ai_mode';                 // те же ключи, что в index.html
  var FIRST_CHOICE_KEY = 'vestara_ai_first_choice_v1';

  var view = { scope: 'fit', family: '', query: '' };
  var results = {};          // ответы на «Проверить»
  var modal = null, body = null, banner = null;
  var lastKey = '';

  function read(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { global.localStorage.setItem(k, v); } catch (e) { /* хранилище отключено */ } }
  function toast(t) { if (typeof global.toast === 'function') global.toast(t); }

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(label, onClick, cls) {
    var b = el('button', cls || '', label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function injectStyle() {
    var s = el('style');
    s.textContent =
      '#aiLibraryModal{z-index:3200;padding:10px}' +
      '#aiLibraryModal .modal-content{max-width:860px;width:100%;max-height:92vh;overflow-y:auto;padding:18px}' +
      '.ail-head{display:flex;justify-content:space-between;align-items:center;gap:10px}' +
      '.ail-head h2{margin:0;font-size:18px}' +
      '.ail-note{font-size:12px;color:var(--dim,#9090a8);line-height:1.5;margin:6px 0 10px}' +
      '.ail-best{border:1px solid var(--accent,#d4af37);border-radius:12px;padding:12px;margin:8px 0 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}' +
      '.ail-filters{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center}' +
      '.ail-filters button.on{border-color:var(--accent,#d4af37);color:var(--accent,#d4af37)}' +
      '.ail-filters select,.ail-filters input{width:auto;min-width:130px;flex:1 1 130px;margin:0}' +
      '.ail-group{margin:14px 0 6px;font-weight:700;font-size:13px;color:var(--accent,#d4af37)}' +
      '.ail-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}' +
      '.ail-card{border:1px solid var(--border,#2d2d3d);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:4px;min-width:0}' +
      '.ail-card.sel{border-color:var(--accent,#d4af37)}' +
      '.ail-title{display:flex;justify-content:space-between;gap:6px;align-items:flex-start;font-weight:700;font-size:14px}' +
      '.ail-badge{font-size:10px;color:#fff;border-radius:9px;padding:2px 7px;white-space:nowrap;font-weight:600}' +
      '.ail-meta{font-size:11px;color:var(--dim,#9090a8)}' +
      '.ail-text{font-size:12px;line-height:1.45}' +
      '.ail-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:6px}' +
      '.ail-actions button,.ail-best button,.ail-filters button{padding:6px 10px;font-size:12px}' +
      '.ail-answer{font-size:12px;line-height:1.5;border-left:3px solid var(--accent,#d4af37);padding:4px 8px;margin-top:6px;white-space:pre-wrap}' +
      '.ail-bar{height:6px;border-radius:4px;background:rgba(128,128,128,.3);overflow:hidden}' +
      '.ail-bar i{display:block;height:100%;width:0;background:var(--accent,#d4af37);transition:width .3s}' +
      '#aiInstallBanner{position:fixed;left:10px;right:10px;bottom:10px;max-width:460px;margin:0 auto;z-index:3100;background:var(--panel,#181822);color:var(--text,#e8e8f0);border:1px solid var(--accent,#d4af37);border-radius:12px;padding:10px 12px;box-shadow:0 10px 30px rgba(0,0,0,.6);font-size:12px}' +
      '#aiInstallBanner .row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}' +
      '#aiInstallBanner button{padding:5px 10px;font-size:12px}';
    doc.head.appendChild(s);
  }

  /* ---------- окно библиотеки ---------- */
  function build() {
    if (modal) return;
    modal = el('div', 'modal hidden');
    modal.id = 'aiLibraryModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Библиотека ИИ-моделей');
    var content = el('div', 'modal-content');
    var head = el('div', 'ail-head');
    head.appendChild(el('h2', '', '📚 Библиотека ИИ'));
    head.appendChild(button('✕', close));
    content.appendChild(head);
    content.appendChild(el('div', 'ail-note', 'Модели работают прямо на вашем устройстве, бесплатно и без ключей. Интернет нужен только для скачивания.'));
    var best = el('div', 'ail-best');
    best.id = 'ailBest';
    content.appendChild(best);
    var filters = el('div', 'ail-filters');
    [['fit', 'Подходят мне'], ['all', 'Все'], ['installed', 'Скачанные']].forEach(function (f) {
      var b = button(f[1], function () { view.scope = f[0]; render(); });
      b.setAttribute('data-scope', f[0]);
      filters.appendChild(b);
    });
    var family = el('select');
    family.setAttribute('aria-label', 'Семейство моделей');
    var seen = {};
    [''].concat(Object.keys(AI.models).map(function (id) { return AI.models[id].family; })).forEach(function (name) {
      if (seen[name] !== undefined) return;
      seen[name] = true;
      var o = el('option', '', name ? name : 'Все семейства');
      o.value = name;
      family.appendChild(o);
    });
    family.addEventListener('change', function () { view.family = family.value; render(); });
    filters.appendChild(family);
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Поиск по названию';
    search.addEventListener('input', function () { view.query = search.value.trim().toLowerCase(); render(); });
    filters.appendChild(search);
    content.appendChild(filters);
    body = el('div');
    content.appendChild(body);
    modal.appendChild(content);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    doc.body.appendChild(modal);
  }

  function isOpen() { return !!modal && !modal.classList.contains('hidden'); }

  function open() {
    build();
    modal.classList.remove('hidden');
    updateBanner();
    render();
    AI.detectCaps().then(render);
  }
  function close() {
    if (modal) modal.classList.add('hidden');
    updateBanner();
  }

  function stars(n) { return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(n); }

  function visible(id) {
    var m = AI.models[id];
    if (view.family && m.family !== view.family) return false;
    if (view.query && (m.title + ' ' + m.family).toLowerCase().indexOf(view.query) < 0) return false;
    if (view.scope === 'installed') return AI.isInstalled(id);
    if (view.scope === 'fit') return AI.getRecommendation(id).level !== 'not' || AI.isInstalled(id);
    return true;
  }

  function install(id) {
    write(AUTO_KEY, 'done');
    accept();
    AI.install(id).then(function (ready) { toast('ИИ готов: ' + AI.models[ready].title); })
      .catch(function (err) { toast(AI.describeError(err)); });
    render();
  }

  function check(id) {
    results[id] = 'Модель отвечает на пробный вопрос «Как укрепить хозяйство после неурожая»…';
    render();
    AI.test(id).then(function (text) { results[id] = text; }, function (err) { results[id] = '⚠️ ' + AI.describeError(err); })
      .then(render);
  }

  function card(id) {
    var m = AI.models[id], verdict = AI.getRecommendation(id), state = AI.getState();
    var selected = AI.getModel() === id, installed = AI.isInstalled(id), busy = state.state === 'loading' && state.id === id;
    var box = el('div', 'ail-card' + (selected ? ' sel' : ''));
    box.setAttribute('data-id', id);
    var title = el('div', 'ail-title');
    title.appendChild(el('span', '', m.title));
    var badge = el('span', 'ail-badge', verdict.label || verdict.text);
    badge.style.background = verdict.color || '#6b7280';
    title.appendChild(badge);
    box.appendChild(title);
    box.appendChild(el('div', 'ail-meta', (m.backend === 'webllm' ? 'видеокарта' : 'процессор') + ' · скачать ' + m.size + ' · ' + m.memory));
    box.appendChild(el('div', 'ail-meta', 'Русский: ' + stars(m.ru)));
    box.appendChild(el('div', 'ail-text', m.note));
    box.appendChild(el('div', 'ail-meta', (installed ? 'Скачана. ' : '') + verdict.text));
    if (busy) {
      var bar = el('div', 'ail-bar');
      var fill = el('i');
      fill.style.width = (state.percent || 0) + '%';
      bar.appendChild(fill);
      box.appendChild(bar);
      box.appendChild(el('div', 'ail-meta ail-progress', state.text + (state.percent != null ? ' — ' + state.percent + '%' : '')));
    }
    var actions = el('div', 'ail-actions');
    if (busy && state.percent != null) actions.appendChild(button('Отменить', function () { AI.cancel(); }));
    else if (!installed) actions.appendChild(button('⬇ Установить', function () { install(id); }, 'primary'));
    else {
      if (!selected) actions.appendChild(button('Выбрать', function () { AI.setModel(id); accept(); render(); }, 'primary'));
      else actions.appendChild(el('span', 'ail-meta', '✓ Используется в игре'));
      actions.appendChild(button('Проверить', function () { check(id); }));
      actions.appendChild(button('Удалить', function () { AI.removeModel(id).then(render); }, 'danger'));
    }
    box.appendChild(actions);
    if (results[id]) box.appendChild(el('div', 'ail-answer', results[id]));
    return box;
  }

  function renderBest() {
    var box = doc.getElementById('ailBest');
    if (!box) return;
    var id = AI.recommend(), m = AI.models[id];
    box.textContent = '';
    var text = el('div');
    text.appendChild(el('div', 'ail-meta', 'Рекомендуем для вашего устройства'));
    text.appendChild(el('strong', '', m.title + ' · ' + m.size));
    text.appendChild(el('div', 'ail-meta', m.note));
    box.appendChild(text);
    if (AI.getModel() === id && AI.isInstalled(id)) box.appendChild(el('span', 'ail-meta', '✓ Установлена и используется'));
    else box.appendChild(button(AI.isInstalled(id) ? 'Использовать' : '⬇ Установить и использовать', function () { install(id); }, 'primary'));
  }

  function render() {
    if (!isOpen()) return;
    renderBest();
    Array.prototype.forEach.call(modal.querySelectorAll('[data-scope]'), function (b) {
      b.className = b.getAttribute('data-scope') === view.scope ? 'on' : '';
    });
    body.textContent = '';
    var ids = Object.keys(AI.models).filter(visible);
    [['llama', 'Для процессора — работают на любом устройстве'], ['webllm', 'Для видеокарты (WebGPU) — отвечают быстрее']].forEach(function (group) {
      var list = ids.filter(function (id) { return AI.models[id].backend === group[0]; });
      if (!list.length) return;
      body.appendChild(el('div', 'ail-group', group[1] + ' (' + list.length + ')'));
      var grid = el('div', 'ail-grid');
      list.forEach(function (id) { grid.appendChild(card(id)); });
      body.appendChild(grid);
    });
    if (!ids.length) body.appendChild(el('div', 'ail-note', view.scope === 'installed' ? 'Пока ничего не скачано.' : 'Ничего не найдено. Откройте вкладку «Все».'));
  }

  function updateProgress() {
    var state = AI.getState();
    if (!isOpen() || state.percent == null) return;
    var box = modal.querySelector('[data-id="' + state.id + '"]');
    if (!box) return;
    var fill = box.querySelector('.ail-bar i'), label = box.querySelector('.ail-progress');
    if (fill) fill.style.width = state.percent + '%';
    if (label) label.textContent = state.text + ' — ' + state.percent + '%';
    else render();
  }

  /* ---------- полоса загрузки внизу экрана ---------- */
  var hidden = '';
  function removeBanner() { if (banner) { banner.remove(); banner = null; } }
  function showBanner(text, percent, buttons) {
    if (!banner) { banner = el('div'); banner.id = 'aiInstallBanner'; banner.setAttribute('role', 'status'); doc.body.appendChild(banner); }
    banner.textContent = '';
    banner.appendChild(el('div', '', text));
    if (percent != null) {
      var bar = el('div', 'ail-bar');
      bar.style.marginTop = '6px';
      var fill = el('i');
      fill.style.width = percent + '%';
      bar.appendChild(fill);
      banner.appendChild(bar);
    }
    var row = el('div', 'row');
    buttons.forEach(function (b) { row.appendChild(b); });
    banner.appendChild(row);
  }

  function updateBanner() {
    var state = AI.getState();
    if (state.state !== 'loading' || isOpen() || hidden === state.id) { if (!banner || !banner.getAttribute('data-offer')) removeBanner(); return; }
    if (state.percent == null && !banner) return;
    var title = state.id && AI.models[state.id] ? AI.models[state.id].title : '';
    showBanner('⬇ ' + state.text + (state.percent != null ? ' — ' + state.percent + '%' : '') + (title ? ' (' + AI.models[state.id].size + ')' : ''), state.percent, [
      button('Отменить', function () { write(AUTO_KEY, 'cancelled'); AI.cancel(); removeBanner(); }),
      button('Скрыть', function () { hidden = state.id; removeBanner(); })
    ]);
  }

  AI.onChange(function () {
    var state = AI.getState();
    var key = state.state + '|' + state.id + '|' + AI.getModel() + '|' + (state.percent == null);
    updateBanner();
    if (key !== lastKey) { lastKey = key; render(); } else updateProgress();
  });

  /* ---------- приложение: сразу ставим рекомендуемую модель ---------- */
  function appKind() {
    var nav = global.navigator || {}, ua = nav.userAgent || '';
    if (/Electron\//.test(ua)) return 'desktop';
    var cap = global.Capacitor;
    if (cap && ((typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) || cap.isNative ||
      (typeof cap.getPlatform === 'function' && cap.getPlatform() !== 'web'))) return 'android';
    if (/; wv\)/.test(ua) && global.location && global.location.hostname === 'localhost') return 'android';
    if (nav.standalone || (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches)) return 'pwa';
    return '';
  }

  // Локальный ИИ принят: окно первого выбора больше не нужно.
  function accept() {
    write(FIRST_CHOICE_KEY, '1');
    if (typeof global.noteVESTARALocalAIAccepted === 'function') global.noteVESTARALocalAIAccepted();
  }

  // Один раз на устройство: удалённую пользователем модель повторно не ставим.
  function autoInstall() {
    if (!appKind() || read(MODE_KEY) === 'api' || read(AUTO_KEY)) return Promise.resolve(false);
    return AI.detectCaps().then(function () {
      var id = AI.hasUserChoice() ? AI.getModel() : AI.recommend();
      if (AI.isInstalled(id)) return false;
      var title = AI.models[id].title + ' (' + AI.models[id].size + ')';
      var conn = global.navigator.connection;
      if (conn && (conn.saveData || conn.type === 'cellular')) {
        // мобильный трафик не тратим без согласия
        showBanner('Рекомендуемый ИИ для этого устройства: ' + title + '. Сейчас мобильная сеть.', null, [
          button('Позже', function () { banner.removeAttribute('data-offer'); removeBanner(); }),
          button('Скачать', function () { banner.removeAttribute('data-offer'); install(id); }, 'primary')
        ]);
        banner.setAttribute('data-offer', '1');
        return false;
      }
      if (global.navigator.onLine === false) { global.addEventListener('online', autoInstall, { once: true }); return false; }
      accept();
      toast('Устанавливаю рекомендуемый ИИ: ' + title + '. Это делается один раз.');
      return AI.install(id, { quiet: true }).then(function (ready) {
        write(AUTO_KEY, 'done');
        removeBanner();
        toast('ИИ установлен и готов: ' + AI.models[ready].title);
        return true;
      }, function (err) {
        if (read(AUTO_KEY) !== 'cancelled') {
          toast('Не удалось установить ИИ: ' + AI.describeError(err).split('\n')[0] + ' Повторю при следующем запуске.');
          global.addEventListener('online', autoInstall, { once: true });
        }
        return false;
      });
    });
  }

  injectStyle();
  global.VestaraLibraryUI = { open: open, close: close, appKind: appKind, autoInstall: autoInstall };
  // даём игре загрузиться и только потом начинаем скачивание
  function schedule() { global.setTimeout(autoInstall, 2500); }
  if (doc.readyState === 'complete') schedule(); else global.addEventListener('load', schedule);
})(window);
