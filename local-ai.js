/* VESTARA — локальная языковая модель в браузере.
   Два движка:
     • WebLLM + WebGPU — быстрые модели Qwen3 на видеокарте (ПК, Android Chrome с WebGPU).
     • Transformers.js + ONNX (WebAssembly/CPU) — Qwen2.5 0.5B, работает там, где нет WebGPU
       (iPhone/iPad, Telegram/внутренние браузеры, старые устройства). Медленнее, но работает.
   Если выбранная модель не загрузилась, модуль сам пробует следующую, включая CPU-вариант.
   Внешний API-ключ и платный inference не нужны. */
(function (global) {
  'use strict';

  // Версии зафиксированы. Не используйте «latest» и не меняйте без проверки на npm.
  // ВАЖНО: 0.2.78 не содержит моделей Qwen3 — выбранная по умолчанию модель в ней
  // отсутствует и падает у всех с WebGPU. 0.2.89 содержит все Qwen3 из MODEL_INFO
  // (проверено: model_list 173 модели, Qwen3-4B/8B/1.7B/0.6B на месте).
  var WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
  var TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.2.0/+esm';

  var STORAGE_KEY = 'vestara_local_ai_model';

  // backend: 'webllm' — нужна видеокарта (WebGPU); 'transformers' — работает на процессоре (WASM).
  // tier: 'pc' — мощный ПК, 'mid' — средний ПК/телефон, 'light' — любой телефон.
  var MODEL_INFO = {
    'Qwen3-8B-q4f16_1-MLC': { backend: 'webllm', tier: 'pc', title: 'Qwen3 8B — максимальное качество', memory: 'около 5,6 ГБ видеопамяти' },
    'Qwen3-4B-q4f16_1-MLC': { backend: 'webllm', tier: 'pc', title: 'Qwen3 4B — хорошее качество', memory: 'около 3,4 ГБ видеопамяти' },
    'Qwen2.5-3B-Instruct-q4f16_1-MLC': { backend: 'webllm', tier: 'pc', title: 'Qwen2.5 3B — хороший русский', memory: 'около 2,4 ГБ видеопамяти' },
    'Qwen3-1.7B-q4f16_1-MLC': { backend: 'webllm', tier: 'mid', title: 'Qwen3 1.7B — для средних устройств', memory: 'около 2,0 ГБ видеопамяти' },
    'Qwen3-0.6B-q4f16_1-MLC': { backend: 'webllm', tier: 'light', title: 'Qwen3 0.6B — лёгкая', memory: 'около 1,4 ГБ видеопамяти' },
    'SmolLM2-360M-Instruct-q4f16_1-MLC': { backend: 'webllm', tier: 'light', title: 'SmolLM2 360M — самая лёгкая, слабее в русском', memory: 'около 0,4 ГБ видеопамяти' },
    'Qwen3-0.6B-ONNX-CPU': {
      backend: 'transformers', repo: 'onnx-community/Qwen3-0.6B-ONNX', tier: 'light',
      title: 'Qwen3 0.6B — телефоны без WebGPU, хороший русский', memory: 'около 0,5 ГБ памяти браузера'
    },
    'Qwen2.5-0.5B-Instruct-CPU': {
      backend: 'transformers', repo: 'onnx-community/Qwen2.5-0.5B-Instruct', tier: 'light',
      title: 'Qwen2.5 0.5B — телефоны без WebGPU', memory: 'около 0,6 ГБ памяти браузера'
    },
    'SmolLM2-360M-Instruct-CPU': {
      backend: 'transformers', repo: 'HuggingFaceTB/SmolLM2-360M-Instruct', tier: 'light',
      title: 'SmolLM2 360M — самая лёгкая, слабее в русском', memory: 'около 0,4 ГБ памяти браузера'
    }
  };

  // Порядок попыток: от самой сильной модели к самой лёгкой. Если модель не запустилась, берём следующую.
  var GPU_ORDER = [
    'Qwen3-8B-q4f16_1-MLC',
    'Qwen3-4B-q4f16_1-MLC',
    'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    'Qwen3-1.7B-q4f16_1-MLC',
    'Qwen3-0.6B-q4f16_1-MLC',
    'SmolLM2-360M-Instruct-q4f16_1-MLC'
  ];
  var CPU_ORDER = [
    'Qwen3-0.6B-ONNX-CPU',
    'Qwen2.5-0.5B-Instruct-CPU',
    'SmolLM2-360M-Instruct-CPU'
  ];
  var CPU_MODEL = CPU_ORDER[0];

  var SYSTEM_PROMPT = 'Ты — игровой ИИ-движок геополитической стратегии VESTARA. Внимательно выполняй инструкции запроса. ' +
    'Для игровых ходов возвращай только один корректный JSON-объект по заданной схеме, без Markdown, пояснений и текста до или после объекта. ' +
    'Не выдумывай несуществующие страны и не смешивай эпохи. Отвечай по-русски, кроме явно запрошенных английских image_prompt.';

  function hasWebGpu() { return !!(global.navigator && global.navigator.gpu); }

  // Настоящий доступный адаптер, а не просто наличие navigator.gpu.
  // Без этой проверки ONNX пытается работать на неисправном WebGPU и РОНИВАЕТ ВКЛАДКУ
  // (виртуальные машины, заблокированный/программный GPU, часть ноутбуков) — это
  // воспроизводилось: страница падала на 98% загрузки модели.
  var adapterPromise = null;
  function gpuAdapter() {
    if (!hasWebGpu()) return Promise.resolve(null);
    if (!adapterPromise) {
      adapterPromise = global.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
        .catch(function () { return null; })
        .then(function (a) {
          if (a) return a;
          return global.navigator.gpu.requestAdapter().catch(function () { return null; });
        });
    }
    return adapterPromise;
  }

  function isMobile() {
    var nav = global.navigator || {};
    if (nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean') return nav.userAgentData.mobile;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
  }

  // Примерная видеопамять моделей WebLLM (по официальной таблице), МБ
  var VRAM_MB = {
    'Qwen3-8B-q4f16_1-MLC': 5600, 'Qwen3-4B-q4f16_1-MLC': 3400, 'Qwen2.5-3B-Instruct-q4f16_1-MLC': 2400,
    'Qwen3-1.7B-q4f16_1-MLC': 2000, 'Qwen3-0.6B-q4f16_1-MLC': 1400, 'SmolLM2-360M-Instruct-q4f16_1-MLC': 376
  };

  // Журнал загрузок: если вкладка упала во время загрузки, при следующем открытии это видно
  var LOADING_KEY = 'vestara_local_ai_loading';
  var CRASHED_KEY = 'vestara_local_ai_crashed';
  var CRASH_COUNT_KEY = 'vestara_local_ai_crash_count';
  function setLoadingFlag(id) { try { localStorage.setItem(LOADING_KEY, id); } catch (e) { /* необязательно */ } }
  function clearLoadingFlag() { try { localStorage.removeItem(LOADING_KEY); } catch (e) { /* необязательно */ } }
  function crashedList() {
    try { return JSON.parse(localStorage.getItem(CRASHED_KEY) || '[]'); } catch (e) { return []; }
  }
  function markCrashed(id) {
    var list = crashedList();
    if (list.indexOf(id) < 0) list.push(id);
    try { localStorage.setItem(CRASHED_KEY, JSON.stringify(list)); } catch (e) { /* необязательно */ }
  }
  // Снимает «аварийную» пометку: после явного восстановления/выбора модель получает второй шанс.
  function clearCrashed(id) {
    var list = crashedList();
    var at = list.indexOf(id);
    if (at < 0) return;
    list.splice(at, 1);
    try { localStorage.setItem(CRASHED_KEY, JSON.stringify(list)); } catch (e) { /* необязательно */ }
  }

  var selectedModel = (hasWebGpu() && !isMobile()) ? 'Qwen3-4B-q4f16_1-MLC' : CPU_MODEL;
  var engine = null;          // { id, chat(messages) -> Promise<string>, unload(), clearCache() }
  var loadedModel = '';
  var enginePromise = null;
  var repairPromise = null;
  var operationQueue = Promise.resolve();   // все операции с движком идут по очереди
  var libPromises = {};
  var statusText = 'Модель ещё не загружена. Загрузка начнётся при первом запросе к ИИ.';
  var state = 'idle';
  var tooWeak = false;   // вкладка уже падала дважды — без ручного выбора больше не грузим

  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved && MODEL_INFO[saved]) selectedModel = saved;
  } catch (e) { /* режим приватного просмотра или хранилище отключено */ }

  var crashNotice = '';
  try {
    var interrupted = localStorage.getItem('vestara_local_ai_loading');
    if (interrupted) {
      localStorage.removeItem('vestara_local_ai_loading');
      markCrashed(interrupted);
      var crashCount = parseInt(localStorage.getItem(CRASH_COUNT_KEY) || '0', 10) + 1;
      try { localStorage.setItem(CRASH_COUNT_KEY, String(crashCount)); } catch (e2) { /* необязательно */ }
      if (crashCount >= 2) {
        // Вкладка уже падала дважды подряд — вероятно, устройству не хватает памяти.
        // Без ручного выбора больше ничего не грузим, иначе падения зациклятся.
        tooWeak = true;
        crashNotice = 'Локальный ИИ не запускается: вкладка дважды падала из-за нехватки памяти. ' +
          'Выберите более лёгкую модель в настройках или подключите внешний API.';
      } else {
        crashNotice = 'Прошлая загрузка «' + (MODEL_INFO[interrupted] ? MODEL_INFO[interrupted].title : interrupted) +
          '» не завершилась: вкладка закрылась, скорее всего из-за памяти. Выбрана более лёгкая модель.';
        selectedModel = CPU_ORDER.indexOf(interrupted) >= 0 && interrupted !== 'SmolLM2-360M-Instruct-CPU'
          ? 'SmolLM2-360M-Instruct-CPU' : CPU_MODEL;
        localStorage.setItem('vestara_local_ai_model', selectedModel);
      }
    }
  } catch (e) { /* хранилище недоступно */ }
  if (crashNotice) statusText = crashNotice;

  function $(id) { return document.getElementById(id); }
  function noop() {}

  function friendly(message, cause) {
    var err = new Error(message);
    err.name = 'VESTARALocalAIError';
    err.vestaraFriendly = true;
    err.cause = cause;
    return err;
  }

  function errorMessage(err) { return String(err && (err.message || err) || ''); }

  /* ---------- статус и интерфейс ---------- */
  function setStatus(message, nextState) {
    statusText = String(message || '');
    if (nextState) state = nextState;

    var el = $('localAiStatus');
    if (el) el.textContent = statusText;

    var errorBox = $('localAiError');
    if (errorBox) {
      errorBox.hidden = state !== 'error';
      errorBox.textContent = state === 'error' ? statusText : '';
    }
    var repairButton = $('localAiRepairButton');
    if (repairButton) { repairButton.disabled = state === 'loading'; }

    var recoveryModal = $('localAiRecoveryModal');
    var recoveryMessage = $('localAiRecoveryMessage');
    if (state === 'error' && recoveryModal) {
      if (recoveryMessage) recoveryMessage.textContent = statusText;
      recoveryModal.classList.remove('hidden');
    } else if ((state === 'loading' || state === 'ready') && recoveryModal) {
      recoveryModal.classList.add('hidden');
    }

    var loading = $('loading');
    if (loading && loading.classList.contains('show')) {
      var label = loading.querySelector('div:last-child');
      if (label && state === 'loading') label.textContent = statusText;
    }
  }

  function getModel() { return selectedModel; }
  function getCrashNotice() { return crashNotice; }
  function isLoaded() { return !!engine && loadedModel === selectedModel; }

  function setModel(modelId) {
    if (!MODEL_INFO[modelId]) throw new Error('Выбрана неизвестная локальная модель.');
    selectedModel = modelId;
    clearCrashed(modelId);   // явный выбор пользователя даёт модели второй шанс
    tooWeak = false;
    try { localStorage.removeItem(CRASH_COUNT_KEY); } catch (e) { /* необязательно */ }
    try { localStorage.setItem(STORAGE_KEY, modelId); } catch (e) { /* необязательная настройка */ }
    if (loadedModel && loadedModel !== selectedModel) {
      setStatus('Выбрана ' + MODEL_INFO[selectedModel].title + '. Она будет загружена при следующем запросе.', 'idle');
    } else if (isLoaded()) {
      setStatus('Модель готова к работе: ' + MODEL_INFO[selectedModel].title + '.', 'ready');
    }
    return selectedModel;
  }

  /* ---------- загрузка библиотек ---------- */
  function importLib(url, label) {
    if (libPromises[url]) return libPromises[url];
    libPromises[url] = (async function () {
      try {
        return await import(url);
      } catch (first) {
        // Одна повторная попытка: сбой CDN/сети не должен ломать весь локальный ИИ.
        await new Promise(function (r) { setTimeout(r, 1500); });
        try {
          return await import(url);
        } catch (err) {
          delete libPromises[url];
          throw friendly('Не удалось загрузить ' + label + ' с CDN. Проверьте интернет и обновите страницу. ' + errorMessage(err), err);
        }
      }
    })();
    return libPromises[url];
  }

  /* ---------- бэкенды ---------- */
  function stripThinking(text) {
    return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\/?think>/gi, '').trim();
  }

  async function openWebLlmModel(modelId, onProgress) {
    if (!hasWebGpu()) throw friendly('В этом браузере нет WebGPU, поэтому видеокарта не используется. Выберите модель «работает без видеокарты».');
    var adapter = await gpuAdapter();
    if (!adapter) throw friendly('WebGPU не нашёл совместимый графический ускоритель на этом устройстве.');

    var lib = await importLib(WEBLLM_URL, 'движок WebLLM');
    var known = lib.prebuiltAppConfig && lib.prebuiltAppConfig.model_list &&
      lib.prebuiltAppConfig.model_list.some(function (m) { return m.model_id === modelId; });
    if (!known) throw friendly('Модель ' + modelId + ' отсутствует в этой версии WebLLM.');

    var config = { initProgressCallback: function (p) { onProgress(p && p.text ? p.text : 'Загрузка модели…'); } };
    var inst;
    if (typeof lib.MLCEngine === 'function') {
      inst = new lib.MLCEngine(config);
      await inst.reload(modelId);
    } else {
      inst = await lib.CreateMLCEngine(modelId, config);
    }
    if (!inst || !inst.chat || !inst.chat.completions) throw friendly('WebLLM не вернул готовый интерфейс чата.');

    return {
      id: modelId,
      chat: async function (messages) {
        var res = await inst.chat.completions.create({ messages: messages, temperature: 0.35, top_p: 0.85, max_tokens: 4096, stream: false });
        return res && res.choices && res.choices[0] && res.choices[0].message ? res.choices[0].message.content : '';
      },
      unload: async function () { if (typeof inst.unload === 'function') await inst.unload().catch(noop); },
      clearCache: async function () {
        if (typeof lib.deleteModelAllInfoInCache === 'function') await lib.deleteModelAllInfoInCache(modelId, lib.prebuiltAppConfig);
      }
    };
  }

  async function openTransformersModel(modelId, onProgress) {
    var info = MODEL_INFO[modelId];
    var tf = await importLib(TRANSFORMERS_URL, 'движок Transformers.js');
    var progress = function (p) {
      if (p && p.status === 'progress' && p.file) onProgress('Скачивается ' + p.file + ' — ' + Math.round(p.progress || 0) + '%');
      else if (p && p.status) onProgress('Подготовка модели…');
    };

    var tokenizer = await tf.AutoTokenizer.from_pretrained(info.repo, { progress_callback: progress });

    // Всегда WASM/процессор. Раньше здесь была попытка WebGPU, когда «navigator.gpu есть»:
    // на устройствах без настоящего ускорителя сессия ONNX роняла вкладку (воспроизводилось).
    var model = null;
    var lastError = null;
    var loadArgs = { device: 'wasm', dtype: 'q4', progress_callback: progress };
    try {
      model = await tf.AutoModelForCausalLM.from_pretrained(info.repo, loadArgs);
    } catch (err) {
      lastError = err;
      // Если у хранилища браузера закончилось место (quota) — пробуем без кэша на диске.
      if (/quota|exceeded/i.test(errorMessage(err)) && tf.env) {
        try {
          tf.env.useBrowserCache = false;
          model = await tf.AutoModelForCausalLM.from_pretrained(info.repo, loadArgs);
        } catch (err2) { lastError = err2; }
      }
    }
    if (!model) throw friendly('Не удалось загрузить модель на процессоре: ' + errorMessage(lastError), lastError);

    return {
      id: modelId,
      chat: async function (messages) {
        var inputs = tokenizer.apply_chat_template(messages, { add_generation_prompt: true, return_dict: true, enable_thinking: false });
        var promptLength = inputs.input_ids.dims[1];
        var out = await model.generate(Object.assign({}, inputs, { max_new_tokens: 768, do_sample: false }));
        var generated = out.slice(null, [promptLength, null]);
        return tokenizer.batch_decode(generated, { skip_special_tokens: true })[0] || '';
      },
      unload: async function () { if (typeof model.dispose === 'function') await model.dispose().catch(noop); },
      clearCache: async function () {
        if (!global.caches) return;
        var keys = await global.caches.keys();
        await Promise.all(keys.filter(function (k) { return /transformers|onnx/i.test(k); }).map(function (k) { return global.caches.delete(k); }));
      }
    };
  }

  function openModel(modelId, onProgress) {
    var info = MODEL_INFO[modelId];
    return info.backend === 'webllm' ? openWebLlmModel(modelId, onProgress) : openTransformersModel(modelId, onProgress);
  }

  /* ---------- порядок попыток ---------- */
  // Для выбранной модели строим список: сама модель, затем более лёгкие GPU-модели, затем CPU-вариант.
  // Если выбран CPU-вариант — дальше только он.
  function candidatesFor(modelId) {
    var info = MODEL_INFO[modelId];
    var order = info.backend === 'webllm' ? GPU_ORDER : CPU_ORDER;
    var start = order.indexOf(modelId);
    var list = start >= 0 ? order.slice(start) : [modelId];
    if (info.backend === 'webllm') list = list.concat(CPU_ORDER);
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

  /* ---------- загрузка с перебором моделей ---------- */
  function load() {
    if (isLoaded()) return Promise.resolve(engine);
    if (enginePromise) return enginePromise;
    if (tooWeak) {
      var weakErr = friendly(crashNotice || 'Локальный ИИ отключён после повторных падений. Выберите модель вручную в настройках.');
      setStatus(weakErr.message, 'error');
      return Promise.reject(weakErr);
    }

    enginePromise = (async function () {
      var wanted = selectedModel;
      var candidates = candidatesFor(wanted);
      var lastError = null;
      var skipped = [];

      for (var i = 0; i < candidates.length; i++) {
        var id = candidates[i];
        // Выбранную пользователем модель пробуем ВСЕГДА (точную причину скажет сам движок).
        // Пропускаем только запасные, чтобы не тратить время на заведомо неподходящие.
        if (i > 0 && caps && assess(id).level === 'not') {
          lastError = friendly(assess(id).text);
          skipped.push(MODEL_INFO[id].title + ' — ' + assess(id).text);
          continue;
        }
        try {
          await unloadCurrent();
          setLoadingFlag(id);
          setStatus('Подготовка: ' + MODEL_INFO[id].title + '…', 'loading');
          var next = await openModel(id, function (text) { setStatus(text, 'loading'); });
          engine = next;
          loadedModel = id;
          markInstalled(id, true);
          clearLoadingFlag();
          tooWeak = false;
          try { localStorage.removeItem(CRASH_COUNT_KEY); } catch (e2) { /* необязательно */ }
          refreshModelList();
          if (id !== wanted) {
            setStatus('Выбранная модель недоступна на этом устройстве. Работает: ' + MODEL_INFO[id].title + '.', 'ready');
          } else {
            setStatus('Модель готова к работе: ' + MODEL_INFO[id].title + '.', 'ready');
          }
          return engine;
        } catch (err) {
          clearLoadingFlag();
          lastError = err;
          setStatus('Не получилось с моделью «' + MODEL_INFO[id].title + '», пробую следующую…', 'loading');
        }
      }
      var why = skipped.length ? ' Причины: ' + skipped.join('; ') + '.' : '';
      throw friendly('Ни одна локальная модель не запустилась на этом устройстве.' + why + ' ' + errorMessage(lastError), lastError);
    })().catch(function (err) {
      enginePromise = null;
      var friendlyErr = err && err.vestaraFriendly ? err : friendly(errorMessage(err), err);
      setStatus(friendlyErr.message, 'error');
      throw friendlyErr;
    }).then(function (e) { enginePromise = null; return e; });

    return enginePromise;
  }

  /* ---------- генерация ---------- */
  async function generateInternal(promptText) {
    var messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: String(promptText || '') }
    ];
    var attempt = 0;
    while (true) {
      var active = await load();
      setStatus('Локальная модель обрабатывает запрос…', 'loading');
      try {
        var content = stripThinking(await active.chat(messages));
        if (!content) {
          // Qwen3 может «думать» до упора в лимит токенов — просим ответить сразу, без рассуждений.
          content = stripThinking(await active.chat(messages.concat([{
            role: 'user', content: 'Хватит рассуждать. Ответь сразу, коротко и по делу, только итог.'
          }])));
        }
        if (!content) throw friendly('Локальная модель вернула пустой ответ. Попробуйте ещё раз.');
        setStatus('Модель готова к работе: ' + MODEL_INFO[loadedModel].title + '.', 'ready');
        return content;
      } catch (err) {
        // Движок мог потерять видеоконтекст или выгрузиться — один раз перезагружаем и повторяем.
        if (attempt === 0 && /lost|disposed|not\s+loaded|out\s+of\s+memory/i.test(errorMessage(err))) {
          attempt++;
          await unloadCurrent();
          continue;
        }
        throw err && err.vestaraFriendly ? err : friendly(errorMessage(err), err);
      }
    }
  }

  function generate(promptText) {
    return enqueue(function () { return generateInternal(promptText); });
  }

  /* ---------- публичные действия из настроек ---------- */
  function loadFromSettings() {
    if (typeof global.noteVESTARALocalAIAccepted === 'function') global.noteVESTARALocalAIAccepted();
    enqueue(function () { return load(); }).then(function () {
      if (typeof global.toast === 'function') global.toast('Локальный ИИ загружен и готов к игре.');
    }).catch(function (err) {
      if (typeof global.toast === 'function') global.toast(errorMessage(err));
    });
  }

  function retry() {
    return enqueue(function () { return load(); });
  }

  function repairFromSettings() {
    if (repairPromise) return repairPromise;
    var modelToRepair = selectedModel;
    var confirmed = typeof global.confirm !== 'function' || global.confirm(
      'VESTARA удалит файлы выбранной локальной модели (' + MODEL_INFO[modelToRepair].title + ') из хранилища этого браузера и скачает их заново. ' +
      'Сохранения игры, аккаунт и настройки API останутся нетронутыми. Продолжить?'
    );
    if (!confirmed) return Promise.resolve(false);

    var settingsPanel = $('settingsModal');
    if (settingsPanel && settingsPanel.classList.contains('hidden')) {
      var settingsButton = $('btn-settings');
      if (settingsButton && typeof settingsButton.click === 'function') settingsButton.click();
      else settingsPanel.classList.remove('hidden');
    }

    repairPromise = enqueue(async function () {
      setStatus('Шаг 1 из 3: останавливаю локальную модель…', 'loading');
      var current = engine;
      clearCrashed(modelToRepair);
      tooWeak = false;
      try { localStorage.removeItem(CRASH_COUNT_KEY); } catch (e2) { /* необязательно */ }
      await unloadCurrent();
      enginePromise = null;

      setStatus('Шаг 2 из 3: удаляю кэш модели из браузера…', 'loading');
      if (current && typeof current.clearCache === 'function') await current.clearCache().catch(noop);

      setStatus('Шаг 3 из 3: скачиваю модель заново — не закрывайте вкладку…', 'loading');
      await load();
      setStatus('ИИ восстановлен: ' + MODEL_INFO[loadedModel].title + '. Сохранения игры не затронуты.', 'ready');
      if (typeof global.toast === 'function') global.toast('ИИ восстановлен. Модель загружена заново.');
      return true;
    }).catch(function (err) {
      setStatus('Восстановление ИИ не завершено.\n' + errorMessage(err), 'error');
      if (typeof global.toast === 'function') global.toast('Не удалось восстановить ИИ. ' + errorMessage(err));
      return false;
    }).finally(function () {
      repairPromise = null;
      var button = $('localAiRepairButton');
      if (button) button.disabled = false;
    });
    return repairPromise;
  }

  function describeError(err) {
    return err && err.vestaraFriendly ? err.message : errorMessage(err);
  }

  /* ---------- оценка устройства и рекомендации ---------- */
  // Сколько видеобуфера нужно модели (по данным браузера). Оценка, а не гарантия.
  var MIN_BUFFER_MB = {
    'Qwen3-8B-q4f16_1-MLC': 4096, 'Qwen3-4B-q4f16_1-MLC': 2048, 'Qwen2.5-3B-Instruct-q4f16_1-MLC': 2048,
    'Qwen3-1.7B-q4f16_1-MLC': 1024, 'Qwen3-0.6B-q4f16_1-MLC': 512, 'SmolLM2-360M-Instruct-q4f16_1-MLC': 512
  };
  var LEVEL = {
    recommended: { text: 'Рекомендуется', color: '#2e7d32' },
    maybe: { text: 'Можно попробовать', color: '#b26a00' },
    not: { text: 'Крайне не рекомендуется', color: '#c62828' },
    pending: { text: 'Проверяем…', color: '#6b7280' }
  };
  var caps = null;
  var capsPromise = null;
  var INSTALLED_KEY = 'vestara_local_ai_installed';

  function detectCaps() {
    if (capsPromise) return capsPromise;
    capsPromise = (async function () {
      var nav = global.navigator || {};
      var out = {
        webgpu: hasWebGpu(), adapter: false, maxBufferMB: null,
        deviceMemoryGB: nav.deviceMemory || null
      };
      if (out.webgpu) {
        try {
          var adapter = await nav.gpu.requestAdapter();
          if (adapter) {
            out.adapter = true;
            var limit = adapter.limits && adapter.limits.maxBufferSize;
            if (limit) out.maxBufferMB = Math.round(limit / 1048576);
          }
        } catch (e) { /* WebGPU есть, но адаптер недоступен */ }
      }
      caps = out;
      return out;
    })();
    return capsPromise;
  }

  // Возвращает { level, text } для модели на этом устройстве.
  function assess(modelId) {
    var info = MODEL_INFO[modelId];
    if (!info) return { level: 'not', text: 'Неизвестная модель' };
    if (!caps) return { level: 'pending', text: LEVEL.pending.text };
    var mem = caps.deviceMemoryGB;

    if (crashedList().indexOf(modelId) >= 0) {
      return { level: 'not', text: 'Вкладка закрывалась при загрузке этой модели. Выберите более лёгкую.' };
    }
    if (info.backend === 'webllm') {
      if (isMobile() && (VRAM_MB[modelId] || 0) > 1000) {
        return { level: 'not', text: 'На телефоне такая модель не помещается в память вкладки и приводит к падению.' };
      }
      if (!caps.webgpu || !caps.adapter) {
        return { level: 'not', text: 'Нет WebGPU или видеокарты — модель не запустится. Выберите модель для процессора.' };
      }
      var needMB = MIN_BUFFER_MB[modelId] || 1024;
      if (caps.maxBufferMB && caps.maxBufferMB < needMB) {
        return { level: 'not', text: 'Браузер ограничивает видеобуфер (' + caps.maxBufferMB + ' МБ), модели нужно ' + needMB + ' МБ.' };
      }
      if (info.tier === 'pc' && mem && mem < 8) return { level: 'maybe', text: 'Памяти мало (' + mem + ' ГБ), возможны тормоза.' };
      if (info.tier === 'mid' && mem && mem < 4) return { level: 'maybe', text: 'Памяти мало (' + mem + ' ГБ), возможны тормоза.' };
      if (modelId.indexOf('SmolLM2') === 0) return { level: 'maybe', text: 'Работает, но заметно слабее в русском.' };
      return { level: 'recommended', text: 'Подходит для этого устройства.' };
    }

    // Модели для процессора
    if (mem && mem <= 1) return { level: 'not', text: 'Слишком мало памяти (' + mem + ' ГБ), модель может не запуститься.' };
    if (mem && mem <= 2) return { level: 'maybe', text: 'Памяти мало (' + mem + ' ГБ), возможны сбои.' };
    if (modelId === 'SmolLM2-360M-Instruct-CPU') return { level: 'maybe', text: 'Работает, но заметно слабее в русском.' };
    return { level: 'recommended', text: 'Работает на телефонах без видеокарты.' };
  }

  function bestModelFor() {
    var order = GPU_ORDER.concat(CPU_ORDER);
    var ids = order.filter(function (id) { return MODEL_INFO[id] && MODEL_INFO[id].backend; });
    // Автовыбор не ставит модели тяжелее ~3,5 ГБ (Qwen3-8B): на средних ПК это OOM
    // и падения вкладки. 8B можно выбрать вручную в настройках.
    var safe = ids.filter(function (id) { return !VRAM_MB[id] || VRAM_MB[id] <= 3500; });
    if (!safe.length) safe = ids;
    var recommended = safe.filter(function (id) { return assess(id).level === 'recommended'; });
    if (recommended.length) return recommended[0];
    var maybe = safe.filter(function (id) { return assess(id).level === 'maybe'; });
    return maybe.length ? maybe[0] : CPU_MODEL;
  }

  /* ---------- установленные модели ---------- */
  function installedSet() {
    try { return JSON.parse(localStorage.getItem(INSTALLED_KEY) || '[]'); } catch (e) { return []; }
  }
  function markInstalled(modelId, on) {
    var list = installedSet();
    var at = list.indexOf(modelId);
    if (on && at < 0) list.push(modelId);
    if (!on && at >= 0) list.splice(at, 1);
    try { localStorage.setItem(INSTALLED_KEY, JSON.stringify(list)); } catch (e) { /* необязательно */ }
  }
  function isInstalled(modelId) { return installedSet().indexOf(modelId) >= 0; }

  // Удаляет файлы модели из хранилища браузера (не трогая другие модели и данные игры).
  async function deleteModelFiles(modelId) {
    var info = MODEL_INFO[modelId];
    if (info.backend === 'webllm') {
      var lib = await importLib(WEBLLM_URL, 'движок WebLLM');
      if (typeof lib.deleteModelAllInfoInCache !== 'function') {
        throw friendly('Этот движок не умеет удалять отдельную модель. Очистите данные сайта в настройках браузера.');
      }
      await lib.deleteModelAllInfoInCache(modelId, lib.prebuiltAppConfig);
      return;
    }
    if (!global.caches) return;
    var names = await global.caches.keys();
    for (var n = 0; n < names.length; n++) {
      var cache = await global.caches.open(names[n]);
      var requests = await cache.keys();
      await Promise.all(requests.filter(function (r) { return r.url.indexOf(info.repo) !== -1; })
        .map(function (r) { return cache.delete(r); }));
    }
  }

  function removeModel(modelId) {
    var title = MODEL_INFO[modelId].title;
    var confirmed = typeof global.confirm !== 'function' || global.confirm(
      'Удалить модель «' + title + '» с этого устройства? Её можно будет скачать снова. Сохранения игры не затронуты.'
    );
    if (!confirmed) return Promise.resolve(false);
    return enqueue(async function () {
      setStatus('Удаляю «' + title + '»…', 'loading');
      if (loadedModel === modelId) await unloadCurrent();
      enginePromise = null;
      await deleteModelFiles(modelId);
      markInstalled(modelId, false);
      setStatus('Модель «' + title + '» удалена с устройства.', 'idle');
      refreshModelList();
      return true;
    }).catch(function (err) {
      setStatus('Не удалось удалить модель: ' + errorMessage(err), 'error');
      return false;
    });
  }

  function updateModel(modelId) {
    var title = MODEL_INFO[modelId].title;
    var confirmed = typeof global.confirm !== 'function' || global.confirm(
      'Скачать «' + title + '» заново? Старые файлы этой модели будут удалены, сохранения игры останутся.'
    );
    if (!confirmed) return Promise.resolve(false);
    selectedModel = modelId;
    try { localStorage.setItem(STORAGE_KEY, modelId); } catch (e) { /* необязательно */ }
    return enqueue(async function () {
      setStatus('Обновляю «' + title + '»: удаляю старые файлы…', 'loading');
      if (loadedModel === modelId) await unloadCurrent();
      enginePromise = null;
      await deleteModelFiles(modelId).catch(noop);
      markInstalled(modelId, false);
      setStatus('Скачиваю «' + title + '» заново — не закрывайте вкладку…', 'loading');
      await load();
      refreshModelList();
      return true;
    }).catch(function (err) {
      setStatus('Не удалось обновить модель: ' + errorMessage(err), 'error');
      return false;
    });
  }

  function chooseModel(modelId) {
    try { setModel(modelId); } catch (err) { setStatus(err.message, 'error'); }
    refreshModelList();
  }

  /* ---------- список моделей в настройках ---------- */
  var listBox = null;

  function badge(level) {
    var span = document.createElement('span');
    span.textContent = LEVEL[level].text;
    span.style.cssText = 'display:inline-block;padding:2px 8px;border-radius:10px;color:#fff;font-size:12px;background:' + LEVEL[level].color;
    return span;
  }

  function button(label, onClick, danger) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'margin:4px 6px 0 0;padding:4px 10px;border-radius:8px;border:1px solid ' + (danger ? '#c62828' : '#888') + ';background:transparent;cursor:pointer;';
    b.addEventListener('click', onClick);
    return b;
  }

  function renderRow(modelId) {
    var info = MODEL_INFO[modelId];
    var verdict = assess(modelId);
    var row = document.createElement('div');
    row.style.cssText = 'padding:10px;margin:6px 0;border:1px solid rgba(128,128,128,.35);border-radius:10px;';

    var head = document.createElement('div');
    var name = document.createElement('strong');
    name.textContent = info.title;
    head.appendChild(name);
    head.appendChild(document.createTextNode(' '));
    head.appendChild(badge(verdict.level));
    if (modelId === selectedModel) {
      var chosen = document.createElement('span');
      chosen.textContent = ' · выбрана';
      head.appendChild(chosen);
    }
    row.appendChild(head);

    var meta = document.createElement('div');
    meta.style.cssText = 'font-size:13px;opacity:.85;margin-top:4px;';
    meta.textContent = info.memory + ' · ' + (isInstalled(modelId) ? 'скачана' : 'не скачана') + ' · ' + verdict.text;
    row.appendChild(meta);

    var actions = document.createElement('div');
    actions.appendChild(button('Выбрать', function () { chooseModel(modelId); }));
    actions.appendChild(button('Обновить', function () { updateModel(modelId); }));
    actions.appendChild(button('Удалить', function () { removeModel(modelId); }, true));
    row.appendChild(actions);
    return row;
  }

  function refreshModelList() {
    if (!listBox) return;
    listBox.innerHTML = '';
    var ids = GPU_ORDER.concat(CPU_ORDER).filter(function (id, index, all) {
      return MODEL_INFO[id] && all.indexOf(id) === index;
    });
    if (!caps) {
      var note = document.createElement('div');
      note.textContent = 'Проверяем возможности устройства…';
      listBox.appendChild(note);
    }

    function section(title, description, models) {
      if (!models.length) return;
      var group = document.createElement('section');
      group.style.cssText = 'margin:14px 0 18px;';
      var heading = document.createElement('div');
      heading.style.cssText = 'font-weight:700;font-size:15px;margin:0 0 3px;';
      heading.textContent = title;
      group.appendChild(heading);
      if (description) {
        var sub = document.createElement('div');
        sub.style.cssText = 'font-size:12px;opacity:.72;margin:0 0 8px;';
        sub.textContent = description;
        group.appendChild(sub);
      }
      models.forEach(function (id) { group.appendChild(renderRow(id)); });
      listBox.appendChild(group);
    }

    var recommended = ids.filter(function (id) { return assess(id).level === 'recommended'; });
    var light = ids.filter(function (id) { return MODEL_INFO[id].tier === 'light'; });
    var medium = ids.filter(function (id) { return MODEL_INFO[id].tier === 'mid'; });
    var powerful = ids.filter(function (id) { return MODEL_INFO[id].tier === 'pc'; });

    section('Рекомендуемые для вашего устройства', 'Модели, которые предварительная проверка считает подходящими.', recommended);
    section('Лёгкие модели', 'Для телефонов, слабых компьютеров и ограниченной памяти.', light);
    section('Средние модели', 'Для устройств с достаточной памятью и поддержкой ускорения.', medium);
    section('Мощные модели', 'Требуют производительного графического ускорителя и большего объёма памяти.', powerful);

    var uncertain = ids.filter(function (id) { return assess(id).level === 'maybe'; });
    section('Можно попробовать', 'Совместимость возможна, но скорость или стабильность не гарантированы.', uncertain);

    var unavailable = ids.filter(function (id) { return assess(id).level === 'not'; });
    section('Не подходят этому устройству', 'Можно выбрать вручную, но запуск сейчас не рекомендуется.', unavailable);

    var help = document.createElement('div');
    help.style.cssText = 'font-size:12px;opacity:.7;margin-top:8px;';
    help.textContent = 'Рекомендация приблизительная: браузер не сообщает точный объём свободной оперативной и видеопамяти. Реальную совместимость подтверждает только успешная загрузка модели.';
    listBox.appendChild(help);
  }

  /* ---------- публичный вход ---------- */
  function initSettings() {
    var select = $('localAiModel');
    if (select) {
      if (select.style) select.style.display = 'none';
      select.onchange = function () { chooseModel(select.value); };
      if (!listBox) {
        listBox = document.createElement('div');
        listBox.id = 'localAiModelList';
        if (select.parentNode) select.parentNode.insertBefore(listBox, select.nextSibling);
      }
    }
    var status = $('localAiStatus');
    if (status) status.textContent = isLoaded() ? 'Локальный ИИ уже загружен и готов к работе.' : statusText;

    refreshModelList();
    detectCaps().then(function () {
      // Если пользователь ещё не выбирал модель, берём лучшую подходящую для его устройства.
      var userChose = false;
      try { userChose = !!localStorage.getItem(STORAGE_KEY); } catch (e) { /* хранилище недоступно */ }
      if (!userChose) selectedModel = bestModelFor();
      if (select) select.value = selectedModel;
      refreshModelList();
    });
  }

  global.PAXLocalAI = {
    getModel: getModel,
    setModel: setModel,
    load: function () { return enqueue(function () { return load(); }); },
    retry: retry,
    generate: generate,
    loadFromSettings: loadFromSettings,
    repairFromSettings: repairFromSettings,
    describeError: describeError,
    initSettings: initSettings,
    isLoaded: isLoaded,
    getStatus: function () { return statusText; },
    getRecommendation: assess,
    getCrashNotice: getCrashNotice,
    isInstalled: isInstalled,
    updateModel: updateModel,
    removeModel: removeModel,
    models: MODEL_INFO
  };
})(window);
