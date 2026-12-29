/* VESTARA — локальные языковые модели в браузере и приложении.
   Два движка:
     • WebLLM + WebGPU — быстрые модели на видеокарте;
     • wllama (llama.cpp в WebAssembly) — модели GGUF на процессоре, на любом устройстве.
   Каталог — ai-library.js, роли и проверка ответов — ai-roles.js (подключаются раньше).
   Отвечает всегда сама модель: заготовленных реплик нет. */
(function (global) {
  'use strict';

  // Версии зафиксированы. Не используйте «latest» и не меняйте без проверки на npm.
  var WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
  var WLLAMA_DIR = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/';

  var STORAGE_KEY = 'vestara_local_ai_model';
  var INSTALLED_KEY = 'vestara_local_ai_installed';
  var LOADING_KEY = 'vestara_local_ai_loading';
  var CRASHED_KEY = 'vestara_local_ai_crashed';
  var CRASH_COUNT_KEY = 'vestara_local_ai_crash_count';

  var Roles = global.VestaraRoles;
  var MODEL_INFO = global.VestaraLibrary.models;
  var ALIASES = global.VestaraLibrary.aliases;

  Object.keys(MODEL_INFO).forEach(function (id) {
    var m = MODEL_INFO[id];
    var gb = function (mb) { return (mb / 1000).toFixed(1).replace('.', ','); };
    m.size = m.download >= 1000 ? gb(m.download) + ' ГБ' : m.download + ' МБ';
    m.memory = m.backend === 'webllm' ? 'видеопамять ' + gb(m.vram) + ' ГБ' : 'память от ' + m.minRam + ' ГБ';
  });

  // Запасные варианты, если выбранная модель не запустилась (только легче неё).
  var GPU_LADDER = ['Qwen3-4B-q4f16_1-MLC', 'Qwen3-1.7B-q4f16_1-MLC', 'gemma3-1b-it-q4f16_1-MLC', 'Qwen3-0.6B-q4f16_1-MLC'];
  var CPU_LADDER = ['qwen3.5-0.8b', 'qwen3-0.6b', 'gemma3-270m'];

  var SYSTEM_PROMPT = 'Ты — игровой ИИ-движок геополитической стратегии VESTARA. Внимательно выполняй инструкции запроса. ' +
    'Для игровых ходов возвращай только один корректный JSON-объект по заданной схеме, без Markdown, пояснений и текста до или после объекта. ' +
    'Не выдумывай несуществующие страны и не смешивай эпохи. Отвечай по-русски, кроме явно запрошенных английских image_prompt. Не задавай вопросов и не повторяй запрос.';
  var TEXT_PROMPT = 'Ты — персонаж стратегии VESTARA. Отвечай по-русски, ясно и по делу, не повторяя вопрос. ' + Roles.NO_QUESTIONS;

  /* ---------- состояние ---------- */
  var engine = null;          // { id, info, context, chat(messages, opts), unload() }
  var loadedModel = '';
  var selectedModel = '';
  var userChose = false;
  var tooWeak = false;
  var crashNotice = '';
  var operationQueue = Promise.resolve();   // все операции с движком идут по очереди
  var repairPromise = null;
  var loading = null;         // { id, abort() } — текущая загрузка, её можно отменить
  var libPromises = {};
  var listeners = [];
  var status = { state: 'idle', text: 'Модель ещё не загружена. Загрузка начнётся при первом запросе к ИИ.', percent: null, id: '' };
  var caps = null;
  var capsPromise = null;

  function $(id) { return global.document ? global.document.getElementById(id) : null; }
  function noop() {}
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* хранилище отключено */ } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) { write(key, ''); } }
  function readList(key) { try { return JSON.parse(read(key) || '[]'); } catch (e) { return []; } }
  function toggle(key, id, on) {
    var list = readList(key), at = list.indexOf(id);
    if (on && at < 0) list.push(id);
    if (!on && at >= 0) list.splice(at, 1);
    write(key, JSON.stringify(list));
  }
  function resolveId(id) { return ALIASES[id] !== undefined ? ALIASES[id] : id; }

  function friendly(message, cause) {
    var err = new Error(message);
    err.name = 'VESTARALocalAIError';
    err.vestaraFriendly = true;
    err.cause = cause;
    return err;
  }
  function errorMessage(err) { return String(err && (err.message || err) || ''); }
  function isMemoryError(err) { return /memory|lost|oom|allocat|buffer|quota|памят/i.test(errorMessage(err)); }

  function describeError(err) {
    if (err && err.vestaraFriendly) return err.message;
    var m = errorMessage(err);
    if (/quota|exceeded the|storage/i.test(m)) return 'Недостаточно места в хранилище.\nЧто сделать: освободите место на диске или удалите лишние модели в библиотеке ИИ.';
    if (/lost|memory|oom|allocat/i.test(m)) return 'Не хватило видеопамяти или памяти устройства.\nЧто сделать: закройте лишние вкладки и программы или выберите модель полегче.';
    if (/fetch|network|import|load failed|http/i.test(m)) return 'Не удалось скачать файлы модели.\nЧто сделать: проверьте интернет и повторите загрузку.';
    return 'Локальный ИИ сообщил об ошибке: ' + m + '\nЧто сделать: выберите другую модель или нажмите «Восстановить ИИ».';
  }

  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) { /* интерфейс не должен ломать ИИ */ } }); }

  function setStatus(message, state, percent, id) {
    status = { state: state || status.state, text: String(message || ''), percent: percent === undefined ? null : percent, id: id || (state === 'loading' ? status.id : '') };
    var line = status.text + (status.percent != null ? ' — ' + status.percent + '%' : '');
    var el = $('localAiStatus');
    if (el) el.textContent = line;
    var errorBox = $('localAiError');
    if (errorBox) { errorBox.hidden = status.state !== 'error'; errorBox.textContent = status.state === 'error' ? status.text : ''; }
    var repairButton = $('localAiRepairButton');
    if (repairButton) repairButton.disabled = status.state === 'loading';
    var modal = $('localAiRecoveryModal');
    if (modal) {
      var msg = $('localAiRecoveryMessage');
      if (status.state === 'error') { if (msg) msg.textContent = status.text; modal.classList.remove('hidden'); }
      else if (status.state === 'loading' || status.state === 'ready') modal.classList.add('hidden');
    }
    var overlay = $('loading');
    if (overlay && overlay.classList.contains('show') && status.state === 'loading') {
      var label = overlay.querySelector('div:last-child');
      if (label) label.textContent = line;
    }
    emit();
  }

  /* ---------- устройство ---------- */
  function hasWebGpu() { return !!(global.navigator && global.navigator.gpu); }

  function isMobile() {
    var nav = global.navigator || {};
    if (nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean') return nav.userAgentData.mobile;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '') || (/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1);
  }

  var adapterPromise = null;
  // Настоящий адаптер, а не просто наличие navigator.gpu: на неисправном GPU вкладка падает.
  function gpuAdapter() {
    if (!hasWebGpu()) return Promise.resolve(null);
    if (!adapterPromise) {
      var req = function (o) { return Promise.resolve(global.navigator.gpu.requestAdapter(o)).catch(function () { return null; }); };
      adapterPromise = req({ powerPreference: 'high-performance' }).then(function (a) { return a || req(); });
    }
    return adapterPromise;
  }

  function detectCaps() {
    if (capsPromise) return capsPromise;
    capsPromise = gpuAdapter().then(function (a) {
      var nav = global.navigator || {};
      var limit = a && a.limits && a.limits.maxBufferSize;
      caps = {
        adapter: !!a,
        f16: !!a && (!a.features || a.features.has('shader-f16')),
        maxBufferMB: limit ? Math.round(limit / 1048576) : null,
        mem: nav.deviceMemory || null,
        cores: nav.hardwareConcurrency || 4,
        threads: typeof global.SharedArrayBuffer !== 'undefined',
        wasm: typeof global.WebAssembly === 'object',
        mobile: isMobile()
      };
      // пока пользователь не выбирал сам, рекомендация уточняется по настоящей видеокарте
      if (!userChose && !tooWeak && !engine) selectedModel = recommend()[0];
      return caps;
    });
    return capsPromise;
  }

  var LEVEL = {
    recommended: { text: 'Подходит', color: '#2e7d32' },
    maybe: { text: 'Можно попробовать', color: '#b26a00' },
    not: { text: 'Не подойдёт', color: '#c62828' },
    pending: { text: 'Проверяем…', color: '#6b7280' }
  };
  function verdict(level, text) { return { level: level, text: text || LEVEL[level].text, label: LEVEL[level].text, color: LEVEL[level].color }; }

  function assess(modelId) {
    var id = resolveId(modelId), info = MODEL_INFO[id];
    if (!info) return verdict('not', 'Неизвестная модель');
    if (!caps) return verdict('pending');
    if (readList(CRASHED_KEY).indexOf(id) >= 0) return verdict('not', 'Приложение закрывалось при запуске этой модели.');
    if (info.backend === 'webllm') {
      if (!caps.adapter) return verdict('not', 'Нужна видеокарта с WebGPU.');
      if (info.f16 && !caps.f16) return verdict('not', 'Видеокарта не поддерживает нужный режим вычислений.');
      if (caps.mobile) {
        if (info.vram <= 1000) return verdict('recommended', 'Подходит для телефона.');
        if (info.vram <= 1700 && (!caps.mem || caps.mem >= 8)) return verdict('maybe', 'Только для мощного телефона.');
        return verdict('not', 'Не помещается в память телефона.');
      }
      var buffer = caps.maxBufferMB || 2048, ram = caps.mem || 8;
      if (info.vram > 4000) return buffer >= 2048 && ram >= 8 ? verdict('maybe', 'Нужна видеокарта с 8 ГБ памяти и больше.') : verdict('not', 'Мало памяти для этой модели.');
      if (info.vram > 2600) return buffer >= 1024 && ram >= 8 ? verdict('recommended', 'Подходит для ПК с хорошей видеокартой.') : verdict('maybe', 'Может не хватить памяти.');
      return buffer >= 512 && ram >= 4 ? verdict('recommended', 'Подходит.') : verdict('maybe', 'Может работать медленно.');
    }
    if (!caps.wasm) return verdict('not', 'Браузер не поддерживает WebAssembly.');
    var mem = caps.mem || (caps.mobile ? 4 : 8);
    if (mem < info.minRam) return verdict('not', 'Нужно от ' + info.minRam + ' ГБ памяти.');
    if (caps.mobile && info.download > 1200) return verdict('not', 'Слишком большая для телефона.');
    if (caps.mobile && info.download > 600) return verdict('maybe', 'На телефоне будет отвечать медленно.');
    if (info.download > 1800) return verdict('maybe', 'Крупная модель: ответы будут неторопливыми.');
    if (!caps.threads && info.download > 900) return verdict('maybe', 'Без многопоточности ответы будут медленными.');
    return verdict('recommended', 'Подходит этому устройству.');
  }

  // Рекомендации по убыванию качества для этого устройства (первая — лучшая из подходящих).
  function recommend() {
    var c = caps || {
      adapter: hasWebGpu(), mem: (global.navigator && global.navigator.deviceMemory) || null, mobile: isMobile(),
      maxBufferMB: null, threads: typeof global.SharedArrayBuffer !== 'undefined', wasm: true
    };
    var mem = c.mem || (c.mobile ? 4 : 8), buffer = c.maxBufferMB || 2048;
    var list;
    if (c.adapter && !c.mobile) {
      list = [mem >= 8 && buffer >= 2048 ? 'Qwen3-4B-q4f16_1-MLC' : '', mem >= 4 && buffer >= 1024 ? 'Qwen3-1.7B-q4f16_1-MLC' : '', 'gemma3-1b-it-q4f16_1-MLC', 'qwen3.5-0.8b'];
    } else if (c.adapter) {
      list = [mem >= 4 ? 'gemma3-1b-it-q4f16_1-MLC' : '', 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', 'qwen3-0.6b'];
    } else if (!c.mobile) {
      // с многопоточностью (приложение) берём модели посильнее; по нашим пробам русская Vikhr лучше держит роль
      list = [mem >= 8 && c.threads ? 'qwen3.5-2b' : '', mem >= 4 && c.threads ? 'vikhr-qwen-1.5b' : '', mem >= 4 ? 'qwen3.5-0.8b' : '', 'qwen3-0.6b', 'gemma3-270m'];
    } else {
      list = [mem >= 6 ? 'qwen3.5-0.8b' : '', mem >= 3 ? 'qwen3-0.6b' : '', 'gemma3-270m'];
    }
    var crashed = readList(CRASHED_KEY);
    var out = list.filter(function (id) { return id && crashed.indexOf(id) < 0 && (!caps || assess(id).level !== 'not'); });
    return out.length ? out : ['gemma3-270m'];
  }

  /* ---------- начальный выбор и защита от падений ---------- */
  var loadingNow = '';
  function setLoadingFlag(id) { loadingNow = id; write(LOADING_KEY, id); }
  function clearLoadingFlag() { loadingNow = ''; drop(LOADING_KEY); }
  // Обычное закрытие или сворачивание — не падение: флаг снимаем, при возврате ставим снова.
  if (global.addEventListener) global.addEventListener('pagehide', function () { drop(LOADING_KEY); });
  if (global.document && global.document.addEventListener) {
    global.document.addEventListener('visibilitychange', function () {
      if (!loadingNow) return;
      if (global.document.visibilityState === 'hidden') drop(LOADING_KEY); else write(LOADING_KEY, loadingNow);
    });
  }

  (function init() {
    var saved = read(STORAGE_KEY);
    // Модель прошлой версии (старый движок) не считаем выбором: вместо неё ставится рекомендуемая.
    if (saved && MODEL_INFO[saved]) { selectedModel = saved; userChose = true; }
    else selectedModel = recommend()[0];

    var interrupted = read(LOADING_KEY);
    if (!interrupted) return;
    drop(LOADING_KEY);
    interrupted = resolveId(interrupted);
    var info = MODEL_INFO[interrupted];
    if (!info) return;
    toggle(CRASHED_KEY, interrupted, true);
    var count = parseInt(read(CRASH_COUNT_KEY) || '0', 10) + 1;
    write(CRASH_COUNT_KEY, String(count));
    selectedModel = info.backend === 'webllm' ? 'gemma3-1b-it-q4f16_1-MLC' : 'qwen3-0.6b';
    if (selectedModel === interrupted || count >= 2) selectedModel = 'gemma3-270m';
    userChose = true;
    write(STORAGE_KEY, selectedModel);
    if (count >= 3) tooWeak = true;
    crashNotice = 'Прошлый запуск «' + info.title + '» не завершился (похоже, не хватило памяти). Выбрана более лёгкая модель: ' + MODEL_INFO[selectedModel].title + '.';
    status.text = crashNotice;
  })();

  /* ---------- загрузка библиотек ---------- */
  function importModule(url) { return global.__vestaraImport ? global.__vestaraImport(url) : import(url); }
  // Адреса по очереди: основной, он же в обход битого кэша браузера, запасной CDN.
  function mirrors(url) {
    var list = [url, url + (url.indexOf('?') < 0 ? '?' : '&') + 'vestara-retry=1'];
    if (url === WEBLLM_URL) list.push('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm');
    if (url === WLLAMA_DIR + 'index.js') list.push('https://unpkg.com/@wllama/wllama@4.1.0/esm/index.js');
    return list;
  }
  function importLib(url, label) {
    if (libPromises[url]) return libPromises[url];
    var urls = mirrors(url);
    function attempt(i) {
      return importModule(urls[i]).catch(function (err) {
        if (i + 1 >= urls.length) throw err;
        return new Promise(function (r) { setTimeout(r, 800); }).then(function () { return attempt(i + 1); });
      });
    }
    libPromises[url] = attempt(0).catch(function (err) {
      delete libPromises[url];
      throw friendly('Не удалось загрузить ' + label + '. Проверьте интернет и повторите. ' + errorMessage(err), err);
    });
    return libPromises[url];
  }

  /* ---------- движок: видеокарта (WebLLM) ---------- */
  function variantFor(lib, modelId) {
    var list = (lib.prebuiltAppConfig && lib.prebuiltAppConfig.model_list) || [];
    function has(id) { return list.some(function (m) { return m.model_id === id; }); }
    // без shader-f16 берём f32-вариант той же модели, если он есть
    if (caps && caps.adapter && !caps.f16) {
      var alt = modelId.replace('q4f16_1', 'q4f32_1');
      if (alt !== modelId && has(alt)) return alt;
    }
    return has(modelId) ? modelId : '';
  }

  async function openWebLlmModel(modelId, onProgress, handle) {
    if (!hasWebGpu()) throw friendly('В этом браузере нет WebGPU. Выберите модель для процессора.');
    if (!(await gpuAdapter())) throw friendly('WebGPU не нашёл совместимый графический ускоритель на этом устройстве.');
    await detectCaps();
    var info = MODEL_INFO[modelId];
    var lib = await importLib(WEBLLM_URL, 'движок WebLLM');
    var realId = variantFor(lib, modelId);
    if (!realId) throw friendly('Модель ' + modelId + ' отсутствует в этой версии WebLLM.');

    var config = { initProgressCallback: function (p) { onProgress('Загрузка ' + info.title, p && p.progress != null ? Math.floor(p.progress * 100) : null); } };
    var ctx = !isMobile() && info.vram >= 2000 ? 8192 : 4096;
    var inst;
    setLoadingFlag(modelId);
    if (typeof lib.MLCEngine === 'function') {
      inst = new lib.MLCEngine(config);
      handle.stop = function () { if (inst.unload) inst.unload().catch(noop); };
      try { await inst.reload(realId, { context_window_size: ctx }); }
      catch (err) {
        if (ctx === 4096 || handle.aborted) throw err;
        ctx = 4096;
        await inst.reload(realId, { context_window_size: ctx });
      }
    } else {
      inst = await lib.CreateMLCEngine(realId, config);
      ctx = 4096;
    }
    if (!inst || !inst.chat || !inst.chat.completions) throw friendly('WebLLM не вернул готовый интерфейс чата.');

    return {
      id: modelId, info: info, context: ctx,
      chat: async function (messages, opts) {
        var request = { messages: messages, stream: false, temperature: opts.temperature, top_p: 0.9, max_tokens: opts.maxTokens };
        if (opts.penalty) request.frequency_penalty = 0.4;
        if (/^Qwen3/.test(modelId)) request.extra_body = { enable_thinking: false };
        if (opts.schema) request.response_format = { type: 'json_object', schema: JSON.stringify(opts.schema) };
        if (opts.signal && opts.signal.aborted) return '';
        var interrupt = function () { if (typeof inst.interruptGenerate === 'function') inst.interruptGenerate(); };
        if (opts.signal) opts.signal.addEventListener('abort', interrupt, { once: true });
        try {
          var res = await inst.chat.completions.create(request);
          return res && res.choices && res.choices[0] && res.choices[0].message ? res.choices[0].message.content : '';
        } finally {
          if (opts.signal) opts.signal.removeEventListener('abort', interrupt);
        }
      },
      unload: async function () { if (typeof inst.unload === 'function') await inst.unload().catch(noop); }
    };
  }

  /* ---------- движок: процессор (llama.cpp) ---------- */
  // OPFS запрещён в настольном приложении (file://) и в приватных окнах — там кэшируем модели в IndexedDB.
  function opfsAvailable() {
    var s = global.navigator && global.navigator.storage;
    if (!s || !s.getDirectory) return Promise.resolve(false);
    return Promise.resolve(s.getDirectory()).then(function () { return true; }, function () { return false; });
  }

  function idbStorage() {
    var opened = null;
    function db() {
      return opened || (opened = new Promise(function (resolve, reject) {
        var req = global.indexedDB.open('vestara-models', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('files'); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { opened = null; reject(req.error); };
      }));
    }
    function tx(mode, run) {
      return db().then(function (d) {
        return new Promise(function (resolve, reject) {
          var t = d.transaction('files', mode), request = run(t.objectStore('files'));
          t.oncomplete = function () { resolve(request && request.result); };
          t.onerror = t.onabort = function () { reject(t.error || new Error('Ошибка хранилища моделей')); };
        });
      });
    }
    function get(key) { return tx('readonly', function (s) { return s.get(key); }).then(function (b) { return b || null; }); }
    return {
      isSupported: function () { return !!global.indexedDB; },
      canWriteAt: function () { return false; },
      read: get,
      write: function (key, stream) {
        return new global.Response(stream).blob().then(function (blob) { return tx('readwrite', function (s) { return s.put(blob, key); }); });
      },
      getSize: function (key) { return get(key).then(function (b) { return b ? b.size : -1; }); },
      list: function () {
        return tx('readonly', function (s) { return s.getAllKeys(); }).then(function (keys) {
          return Promise.all((keys || []).map(function (k) { return get(k).then(function (b) { return { key: k, size: b ? b.size : 0 }; }); }));
        });
      },
      delete: function (key) { return tx('readwrite', function (s) { return s.delete(key); }).then(noop); }
    };
  }

  var quiet = { debug: noop, log: noop, warn: noop, error: function () { if (global.console) global.console.warn.apply(global.console, arguments); } };

  async function newWllama(lib) {
    var options = { suppressNativeLog: true, allowOffline: true, logger: quiet };
    if (lib.CacheManager && global.indexedDB && !(await opfsAvailable())) options.cacheManager = new lib.CacheManager([idbStorage()]);
    return new lib.Wllama({ default: WLLAMA_DIR + 'wasm/wllama.wasm' }, options);
  }

  // Одно ядро оставляем игре: при переполнении ядер llama.cpp резко замедляется.
  function threadCount() {
    var cores = (global.navigator && global.navigator.hardwareConcurrency) || 4;
    return Math.max(1, Math.min(isMobile() ? 4 : 8, cores - 1));
  }

  // Модели прошлой версии (ONNX) больше не используются — освобождаем место.
  function dropLegacyCache() {
    if (global.caches) global.caches.delete('transformers-cache').catch(noop);
  }

  async function openLlamaModel(modelId, onProgress, handle) {
    if (!global.WebAssembly) throw friendly('Этот браузер не поддерживает WebAssembly.');
    var info = MODEL_INFO[modelId];
    var lib = await importLib(WLLAMA_DIR + 'index.js', 'движок llama.cpp');
    var w = await newWllama(lib);
    var controller = global.AbortController ? new global.AbortController() : null;
    if (controller) handle.stop = function () { controller.abort(); };
    if (global.navigator && global.navigator.storage && global.navigator.storage.persist) global.navigator.storage.persist().catch(noop);
    var context = isMobile() ? 2048 : 4096;
    try {
      var source = await w.modelManager.getModelOrDownload({ url: info.url }, {
        signal: controller ? controller.signal : undefined,
        progressCallback: function (p) { if (p && p.total) onProgress('Скачивается ' + info.title, Math.floor(p.loaded / p.total * 100)); }
      });
      if (handle.aborted) throw friendly('Загрузка отменена.');
      onProgress('Запускается ' + info.title, null);
      setLoadingFlag(modelId);
      await w.loadModel(source, { n_ctx: context, n_gpu_layers: 0, n_threads: threadCount(), jinja: true, reasoning: false });
    } catch (err) {
      await w.exit().catch(noop);
      throw err;
    }
    dropLegacyCache();
    return {
      id: modelId, info: info, context: context,
      chat: async function (messages, opts) {
        var request = {
          messages: messages, max_tokens: opts.maxTokens, temperature: opts.temperature,
          top_p: 0.9, top_k: 40, repeat_penalty: opts.penalty ? 1.15 : 1.05,
          chat_template_kwargs: { enable_thinking: false }
        };
        if (!opts.done && !opts.signal && !opts.onText) {
          var res = await w.createChatCompletion(request);
          return res && res.choices && res.choices[0] && res.choices[0].message ? res.choices[0].message.content || '' : '';
        }
        // читаем по частям и прерываем, как только ответ уже полный, — на процессоре это экономит время
        if (opts.signal && opts.signal.aborted) return '';
        var text = '', stop = new global.AbortController();
        var interrupt = function () { stop.abort(); };
        if (opts.signal) opts.signal.addEventListener('abort', interrupt, { once: true });
        request.stream = true;
        request.abortSignal = stop.signal;
        request.onData = function (chunk) {
          var delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
          if (!delta || !delta.content || stop.signal.aborted) return;
          text += delta.content;
          if (opts.onText) opts.onText(text);
          if (opts.done && opts.done(text)) stop.abort();
        };
        try { await w.createChatCompletion(request); }
        catch (err) { if (!stop.signal.aborted) throw err; }
        finally { if (opts.signal) opts.signal.removeEventListener('abort', interrupt); }
        return text;
      },
      unload: function () { return w.exit().catch(noop); }
    };
  }

  function openModel(modelId, onProgress, handle) {
    return MODEL_INFO[modelId].backend === 'webllm' ? openWebLlmModel(modelId, onProgress, handle) : openLlamaModel(modelId, onProgress, handle);
  }

  /* ---------- загрузка с запасными вариантами ---------- */
  function weight(id) { var i = MODEL_INFO[id]; return i.vram || i.download; }
  function candidatesFor(modelId) {
    var info = MODEL_INFO[modelId];
    var list = [modelId];
    if (info.backend === 'webllm') {
      GPU_LADDER.forEach(function (id) { if (id !== modelId && weight(id) < weight(modelId)) list.push(id); });
      CPU_LADDER.forEach(function (id) { list.push(id); });
    } else {
      CPU_LADDER.forEach(function (id) { if (id !== modelId && weight(id) < weight(modelId)) list.push(id); });
    }
    return list;
  }

  function unloadCurrent() {
    var old = engine;
    engine = null;
    loadedModel = '';
    return old ? old.unload() : Promise.resolve();
  }

  function enqueue(fn) {
    var run = operationQueue.then(fn, fn);
    operationQueue = run.catch(noop);
    return run;
  }

  function isLoaded() { return !!engine && loadedModel === selectedModel; }

  // Загружает выбранную (или указанную) модель. strict — без запасных вариантов (проверка из библиотеки),
  // quiet — при сбое не открывать окно восстановления (фоновая установка).
  async function load(options) {
    options = options || {};
    await detectCaps();
    var wanted = options.id;
    if (!wanted) {
      if (tooWeak) throw friendly(crashNotice || 'Локальный ИИ отключён после повторных сбоев. Выберите модель в библиотеке ИИ.');
      if (!userChose) selectedModel = recommend()[0];
      wanted = selectedModel;
    }
    if (engine && loadedModel === wanted) return engine;

    var candidates = options.strict ? [wanted] : candidatesFor(wanted);
    var lastError = null, memoryFailure = false;
    for (var i = 0; i < candidates.length; i++) {
      var id = candidates[i], info = MODEL_INFO[id];
      if (i > 0 && assess(id).level === 'not') continue;
      var handle = { id: id, aborted: false, stop: null };
      handle.abort = function () { this.aborted = true; if (this.stop) this.stop(); };
      try {
        await unloadCurrent();
        loading = handle;
        setStatus('Подготовка: ' + info.title, 'loading', null, id);
        engine = await openModel(id, function (text, percent) { setStatus(text, 'loading', percent, handle.id); }, handle);
        clearLoadingFlag();
        loading = null;
        if (handle.aborted) { await unloadCurrent(); throw friendly('Загрузка отменена.'); }
        loadedModel = id;
        toggle(INSTALLED_KEY, id, true);
        drop(CRASH_COUNT_KEY);
        if (!options.strict) { selectedModel = id; syncSelect(); }
        if (id === wanted) setStatus('Модель готова: ' + info.title + '.', 'ready');
        else {
          // выбор сохраняем только при нехватке памяти: сбой сети не должен навсегда понижать модель
          if (memoryFailure) { write(STORAGE_KEY, id); userChose = true; }
          setStatus('«' + MODEL_INFO[wanted].title + '» не запустилась (' + describeError(lastError).split('\n')[0] + ') Сейчас работает: ' + info.title + '.', 'ready');
          toast('Включена запасная модель: ' + info.title);
        }
        return engine;
      } catch (err) {
        clearLoadingFlag();
        loading = null;
        if (handle.aborted) { setStatus('Загрузка отменена.', 'idle'); throw friendly('Загрузка отменена.'); }
        lastError = err;
        if (isMemoryError(err)) memoryFailure = true;
        if (i + 1 < candidates.length) setStatus('«' + info.title + '» не запустилась, пробую модель полегче…', 'loading', null, id);
      }
    }
    var failure = friendly('Локальная модель не запустилась. ' + describeError(lastError), lastError);
    setStatus(failure.message, options.quiet ? 'idle' : 'error');
    throw failure;
  }

  function cancel() {
    if (!loading) return false;
    loading.abort();
    return true;
  }

  /* ---------- генерация ---------- */
  // Выполняет задачу на загруженной модели; при потере движка один раз перезагружает.
  async function withEngine(task, options) {
    for (var attempt = 0; ; attempt++) {
      var active = await load(options);
      setStatus('Модель ' + active.info.title + ' обдумывает ответ…', 'loading', null, active.id);
      try {
        var result = await task(active);
        setStatus('Модель готова: ' + active.info.title + '.', 'ready');
        return result;
      } catch (err) {
        if (attempt === 0 && /lost|disposed|not\s+loaded|out\s+of\s+memory|abort|exited|crash/i.test(errorMessage(err))) {
          await unloadCurrent();
          continue;
        }
        var wrapped = err && err.vestaraFriendly ? err : friendly(describeError(err), err);
        setStatus(wrapped.message, options && options.quiet ? 'idle' : 'error');
        throw wrapped;
      }
    }
  }

  // Набралось столько законченных предложений, что дальше писать незачем.
  function enoughSentences(count) {
    return function (text) {
      var ends = text.match(/[^\d\s.!?…]["»”)]*[.!?…]+["»”)]*(?=\s)/g);
      return text.length > 220 && !!ends && ends.length >= count;
    };
  }
  function summaryWritten(text) { return /ИТОГ\s*:[^\n]{20,}?[.!?…](?=\s)/i.test(text); }

  async function turnTask(active, prompt) {
    var info = active.info;
    // Строгий JSON доверяем только достаточно сильным моделям на видеокарте.
    if (info.backend === 'webllm' && info.ru >= 4) {
      var out = 1800;
      var body = (prompt.length / 2.4 + out + 200 < active.context) ? prompt : Roles.compactTurnPrompt(prompt);
      var messages = Roles.withSystem(SYSTEM_PROMPT, [{ role: 'user', content: body }], info.gemma);
      var opts = { temperature: 0.4, maxTokens: out, schema: Roles.turnSchema(Roles.parseTurn(prompt).individual) };
      for (var i = 0; i < 2; i++) {
        var raw;
        try { raw = await active.chat(messages, opts); }
        catch (err) {
          if (/lost|disposed|not\s+loaded|memory/i.test(errorMessage(err))) throw err;
          raw = '';
        }
        var done = Roles.finishTurnJson(raw, prompt);
        if (done) return done;
        opts = { temperature: 0.2, maxTokens: out };   // вторая попытка без грамматики
      }
    }
    var result = '';
    for (var t = 0; t < 2; t++) {
      var text = await active.chat(Roles.turnTextMessages(prompt, info.gemma), { temperature: (info.backend === 'llama' ? 0.45 : 0.6) + t * 0.3, maxTokens: info.backend === 'webllm' ? 600 : 320, penalty: true, done: info.backend === 'llama' ? summaryWritten : null });
      result = Roles.buildTextTurn(text, prompt);
      if (result.indexOf(Roles.TURN_FAILED) < 0) break;
    }
    return result;
  }

  async function plainTask(active, prompt) {
    var json = /JSON/.test(prompt);
    var messages = Roles.withSystem(json ? SYSTEM_PROMPT : TEXT_PROMPT, [{ role: 'user', content: prompt }], active.info.gemma);
    var opts = { temperature: 0.35, maxTokens: active.info.backend === 'webllm' ? 1500 : 600 };
    var content = stripThinking(await active.chat(messages, opts));
    if (!content) content = stripThinking(await active.chat(messages, { temperature: 0.8, maxTokens: opts.maxTokens }));
    if (!content) throw friendly('Модель вернула пустой ответ. Выберите модель посильнее в библиотеке ИИ.');
    return /^\s*(\{|```)/.test(content) || json ? content : (Roles.cleanReply(content) || content);
  }

  // Реплика персонажа. Три попытки с разной подачей; отвечает только сама модель.
  async function replyTask(active, spec, options) {
    options = options || {};
    var stopped = function () { return !!(options.signal && options.signal.aborted); };
    var info = active.info, merge = !!info.gemma;
    var strong = info.ru >= 4 && info.backend === 'webllm';
    var maxTokens = spec.maxTokens || (info.backend === 'webllm' ? (strong ? 380 : 260) : 190);
    // реплике персонажа хватает трёх предложений — так на процессоре ждать меньше
    var done = info.backend === 'llama' ? enoughSentences(spec.stopAfter || 3) : null;
    // по пробам: маленькие модели на процессоре при низкой температуре пишут чётче и грамотнее
    var calm = info.backend === 'llama' ? 0.35 : 0.6;
    var attempts = [
      { messages: Roles.toMessages(spec, { mergeSystem: merge, example: strong }), temperature: calm },
      { messages: Roles.toMessages(Object.assign({}, spec, { history: [] }), { mergeSystem: merge, example: false }), temperature: 0.9 },
      { messages: Roles.bareMessages(spec, merge), temperature: 0.8 }
    ];
    for (var i = 0; i < attempts.length && !stopped(); i++) {
      var raw = await active.chat(attempts[i].messages, {
        temperature: attempts[i].temperature, maxTokens: maxTokens, penalty: true, done: done,
        signal: options.signal, onText: options.onText
      });
      var text = Roles.finishReply(spec, raw);
      if (text) return text;
    }
    if (stopped()) return '⏹ Остановлено.';
    return '⚠️ Модель «' + info.title + '» не смогла составить свой ответ. Выберите модель посильнее в библиотеке ИИ.';
  }

  function stripThinking(text) {
    return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\/?think>/gi, '').trim();
  }

  function generate(promptText) {
    var prompt = String(promptText || '');
    return enqueue(function () {
      return withEngine(function (active) { return Roles.isTurnPrompt(prompt) ? turnTask(active, prompt) : plainTask(active, prompt); });
    });
  }

  // Выбор конкретной модели без запасных вариантов и без смены модели игры.
  function exact(modelId) { return modelId ? { id: resolveId(modelId), strict: true, quiet: true } : undefined; }

  // Реплика: spec создаётся функциями VestaraRoles.*Role. options: model — именно эта модель,
  // signal — остановить, onText — текст по мере появления.
  function chat(spec, options) {
    options = options || {};
    return enqueue(function () { return withEngine(function (active) { return replyTask(active, spec, options); }, exact(options.model)); });
  }

  // Скачать и запустить модель заранее (страница проверки).
  function prepare(modelId) {
    return enqueue(function () { return load(exact(modelId)); }).then(function (e) { return e.id; });
  }

  // Проверка модели из библиотеки: пробный вопрос именно этой моделью.
  function test(modelId) {
    var spec = {
      kind: 'advisor', name: 'Советник', history: [],
      system: 'Ты — советник правителя в исторической стратегии. Отвечай своими словами по-русски в двух-трёх предложениях. ' + Roles.NO_QUESTIONS,
      user: 'Подскажите, как укрепить хозяйство страны после неурожая.'
    };
    var id = resolveId(modelId);
    return enqueue(function () { return withEngine(function (active) { return replyTask(active, spec); }, { id: id, strict: true, quiet: true }); });
  }

  /* ---------- действия из настроек и библиотеки ---------- */
  function setModel(modelId) {
    var id = resolveId(modelId);
    if (!MODEL_INFO[id]) throw new Error('Выбрана неизвестная локальная модель.');
    var changed = selectedModel !== id;
    selectedModel = id;
    userChose = true;
    toggle(CRASHED_KEY, id, false);
    tooWeak = false;
    drop(CRASH_COUNT_KEY);
    write(STORAGE_KEY, id);
    if (changed && loadedModel !== id && status.state !== 'loading') setStatus('Выбрана ' + MODEL_INFO[id].title + '. Она запустится при следующем запросе.', 'idle');
    else emit();
    syncSelect();
    return selectedModel;
  }

  // Скачивает и запускает модель (кнопка в библиотеке и автоустановка в приложении).
  function install(modelId, options) {
    var id = setModel(modelId);
    return enqueue(async function () {
      await load({ id: id, quiet: !!(options && options.quiet) });
      var ready = loadedModel;
      if (isMobile()) await unloadCurrent();   // на телефоне не держим модель в памяти без дела
      emit();
      return ready;
    });
  }

  function toast(text) { if (typeof global.toast === 'function') global.toast(text); }
  function ask(text) { return typeof global.confirm !== 'function' || global.confirm(text); }

  function loadFromSettings() {
    if (typeof global.noteVESTARALocalAIAccepted === 'function') global.noteVESTARALocalAIAccepted();
    enqueue(function () { return load(); }).then(function () { toast('Локальный ИИ готов: ' + MODEL_INFO[loadedModel].title); })
      .catch(function (err) { toast(describeError(err)); });
  }
  function retry() { return enqueue(function () { return load(); }); }

  async function deleteModelFiles(modelId) {
    var info = MODEL_INFO[modelId];
    if (info.backend === 'webllm') {
      var lib = await importLib(WEBLLM_URL, 'движок WebLLM');
      if (typeof lib.deleteModelAllInfoInCache !== 'function') throw friendly('Очистите данные сайта в настройках браузера.');
      await lib.deleteModelAllInfoInCache(variantFor(lib, modelId) || modelId, lib.prebuiltAppConfig);
      return;
    }
    var w = await newWllama(await importLib(WLLAMA_DIR + 'index.js', 'движок llama.cpp'));
    await w.cacheManager.delete(info.url);
  }

  function repairFromSettings() {
    if (repairPromise) return repairPromise;
    var target = selectedModel;
    if (!ask('VESTARA удалит файлы модели «' + MODEL_INFO[target].title + '» и скачает их заново. Сохранения игры, аккаунт и настройки останутся. Продолжить?')) return Promise.resolve(false);
    setModel(target);
    repairPromise = enqueue(async function () {
      setStatus('Восстановление: удаляю файлы модели…', 'loading');
      await unloadCurrent();
      await deleteModelFiles(target).catch(noop);
      toggle(INSTALLED_KEY, target, false);
      await load({ id: target });
      setStatus('ИИ восстановлен: ' + MODEL_INFO[loadedModel].title + '. Сохранения игры не затронуты.', 'ready');
      toast('ИИ восстановлен.');
      return true;
    }).catch(function (err) {
      setStatus('Восстановление ИИ не завершено.\n' + describeError(err), 'error');
      return false;
    }).finally(function () {
      repairPromise = null;
      var button = $('localAiRepairButton');
      if (button) button.disabled = false;
    });
    return repairPromise;
  }

  function removeModel(modelId) {
    var id = resolveId(modelId), title = MODEL_INFO[id].title;
    if (!ask('Удалить модель «' + title + '» с этого устройства? Сохранения игры не затронуты.')) return Promise.resolve(false);
    return enqueue(async function () {
      if (loadedModel === id) await unloadCurrent();
      await deleteModelFiles(id);
      toggle(INSTALLED_KEY, id, false);
      setStatus('Модель «' + title + '» удалена с устройства.', 'idle');
      return true;
    }).catch(function (err) { setStatus('Не удалось удалить модель: ' + describeError(err), 'error'); return false; });
  }

  function isInstalled(modelId) { return readList(INSTALLED_KEY).indexOf(resolveId(modelId)) >= 0; }

  /* ---------- связь с настройками игры ---------- */
  function syncSelect() {
    var select = $('localAiModel');
    if (!select) return;
    if (select.options && global.document.createElement) {
      var ids = Object.keys(MODEL_INFO);
      if (select.options.length !== ids.length) {
        select.innerHTML = '';
        ids.forEach(function (id) {
          var option = global.document.createElement('option');
          option.value = id;
          option.textContent = MODEL_INFO[id].title;
          select.appendChild(option);
        });
      }
    }
    select.value = selectedModel;
  }

  function initSettings() {
    var select = $('localAiModel');
    if (select) {
      if (select.style) select.style.display = 'none';
      select.onchange = function () { setModel(select.value); };
    }
    var line = $('localAiStatus');
    if (line) line.textContent = isLoaded() ? 'Локальный ИИ уже загружен и готов к работе.' : status.text;
    syncSelect();
    emit();
    detectCaps().then(function () {
      if (!userChose && !tooWeak && !engine) selectedModel = recommend()[0];
      syncSelect();
      emit();
    });
  }

  global.PAXLocalAI = {
    models: MODEL_INFO,
    getModel: function () { return selectedModel; },
    hasUserChoice: function () { return userChose; },
    setModel: setModel,
    load: function () { return enqueue(function () { return load(); }); },
    retry: retry,
    generate: generate,
    chat: chat,
    prepare: prepare,
    install: install,
    test: test,
    cancel: cancel,
    removeModel: removeModel,
    loadFromSettings: loadFromSettings,
    repairFromSettings: repairFromSettings,
    describeError: describeError,
    initSettings: initSettings,
    isLoaded: isLoaded,
    isInstalled: isInstalled,
    getStatus: function () { return status.text; },
    getState: function () { return status; },
    getCrashNotice: function () { return crashNotice; },
    getRecommendation: assess,
    recommend: function () { return recommend()[0]; },
    detectCaps: detectCaps,
    isMobile: isMobile,
    onChange: function (fn) { listeners.push(fn); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
