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
  var WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.78';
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

  var selectedModel = hasWebGpu() ? 'Qwen3-4B-q4f16_1-MLC' : CPU_MODEL;
  var engine = null;          // { id, chat(messages) -> Promise<string>, unload(), clearCache() }
  var loadedModel = '';
  var enginePromise = null;
  var repairPromise = null;
  var operationQueue = Promise.resolve();   // все операции с движком идут по очереди
  var libPromises = {};
  var statusText = 'Модель ещё не загружена. Загрузка начнётся при первом запросе к ИИ.';
  var state = 'idle';

  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved && MODEL_INFO[saved]) selectedModel = saved;
  } catch (e) { /* режим приватного просмотра или хранилище отключено */ }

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
  function isLoaded() { return !!engine && loadedModel === selectedModel; }

  function setModel(modelId) {
    if (!MODEL_INFO[modelId]) throw new Error('Выбрана неизвестная локальная модель.');
    selectedModel = modelId;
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
    libPromises[url] = import(url).catch(function (err) {
      delete libPromises[url];
      throw friendly('Не удалось загрузить ' + label + ' с CDN. Проверьте интернет и обновите страницу. ' + errorMessage(err), err);
    });
    return libPromises[url];
  }

  /* ---------- бэкенды ---------- */
  function stripThinking(text) {
    return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\/?think>/gi, '').trim();
  }

  async function openWebLlmModel(modelId, onProgress) {
    if (!hasWebGpu()) throw friendly('В этом браузере нет WebGPU, поэтому видеокарта не используется. Выберите модель «работает без видеокарты».');
    var adapter = await global.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) ||
      await global.navigator.gpu.requestAdapter();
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
        var res = await inst.chat.completions.create({ messages: messages, temperature: 0.35, top_p: 0.85, max_tokens: 2048, stream: false });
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

    // Сначала пробуем видеокарту через WebGPU, если не вышло — процессор (WASM).
    var model = null;
    var attempts = hasWebGpu() ? [['webgpu', 'q4f16'], ['wasm', 'q4']] : [['wasm', 'q4']];
    var lastError = null;
    for (var i = 0; i < attempts.length && !model; i++) {
      try {
        model = await tf.AutoModelForCausalLM.from_pretrained(info.repo, {
          device: attempts[i][0], dtype: attempts[i][1], progress_callback: progress
        });
      } catch (err) { lastError = err; }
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

    enginePromise = (async function () {
      var wanted = selectedModel;
      var candidates = candidatesFor(wanted);
      var lastError = null;

      for (var i = 0; i < candidates.length; i++) {
        var id = candidates[i];
        try {
          await unloadCurrent();
          setStatus('Подготовка: ' + MODEL_INFO[id].title + '…', 'loading');
          var next = await openModel(id, function (text) { setStatus(text, 'loading'); });
          engine = next;
          loadedModel = id;
          if (id !== wanted) {
            setStatus('Выбранная модель недоступна на этом устройстве. Работает: ' + MODEL_INFO[id].title + '.', 'ready');
          } else {
            setStatus('Модель готова к работе: ' + MODEL_INFO[id].title + '.', 'ready');
          }
          return engine;
        } catch (err) {
          lastError = err;
          setStatus('Не получилось с моделью «' + MODEL_INFO[id].title + '», пробую следующую…', 'loading');
        }
      }
      throw friendly('Ни одна локальная модель не запустилась на этом устройстве. ' + errorMessage(lastError), lastError);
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

  // Строит список моделей в настройках из MODEL_INFO, чтобы новые модели появлялись сами.
  function initSettings() {
    var select = $('localAiModel');
    if (select) {
      select.innerHTML = '';
      Object.keys(MODEL_INFO).forEach(function (id) {
        var opt = document.createElement('option');
        opt.value = id;
        opt.textContent = MODEL_INFO[id].title + ' (' + MODEL_INFO[id].memory + ')';
        select.appendChild(opt);
      });
      select.value = selectedModel;
      select.onchange = function () {
        try { setModel(select.value); } catch (err) { setStatus(err.message, 'error'); }
      };
    }
    var status = $('localAiStatus');
    if (status) status.textContent = isLoaded() ? 'Локальный ИИ уже загружен и готов к работе.' : statusText;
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
    models: MODEL_INFO
  };
})(window);
