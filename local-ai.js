/* VESTARA — локальная языковая модель в браузере (WebLLM + WebGPU).
   Модель выполняется на устройстве игрока; внешний API-ключ и платный inference не нужны. */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'vestara_local_ai_model';
  var DEFAULT_MODEL = 'Qwen3-4B-q4f16_1-MLC';
  var MODEL_INFO = {
    'Qwen3-4B-q4f16_1-MLC': {
      title: 'Qwen3 4B — лучшее качество',
      memory: 'около 3,4 ГБ видеопамяти'
    },
    'Qwen3-1.7B-q4f16_1-MLC': {
      title: 'Qwen3 1.7B — для менее мощных ПК',
      memory: 'около 2,0 ГБ видеопамяти'
    },
    'Qwen3-0.6B-q4f16_1-MLC': {
      title: 'Qwen3 0.6B — самый лёгкий вариант',
      memory: 'около 1,4 ГБ видеопамяти'
    }
  };

  var selectedModel = DEFAULT_MODEL;
  var engine = null;
  var loadedModel = '';
  var enginePromise = null;
  var runtimePromise = null;
  var statusText = 'Модель ещё не загружена. Загрузка начнётся при первом запросе к ИИ.';
  var state = 'idle';

  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved && MODEL_INFO[saved]) selectedModel = saved;
  } catch (e) { /* private browsing / storage disabled */ }

  function $(id) { return document.getElementById(id); }

  function setStatus(message, nextState) {
    statusText = String(message || '');
    if (nextState) state = nextState;

    var el = $('localAiStatus');
    if (el) el.textContent = statusText;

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
    try { localStorage.setItem(STORAGE_KEY, modelId); } catch (e) { /* optional preference */ }
    if (loadedModel && loadedModel !== selectedModel) {
      setStatus('Выбрана ' + MODEL_INFO[selectedModel].title + '. Она будет загружена при следующем запросе.', 'idle');
    } else if (isLoaded()) {
      setStatus('Модель готова к работе: ' + MODEL_INFO[selectedModel].title + '.', 'ready');
    }
    return selectedModel;
  }

  function loadRuntime() {
    if (runtimePromise) return runtimePromise;
    runtimePromise = import('https://esm.run/@mlc-ai/web-llm@0.2.89').catch(function (err) {
      runtimePromise = null;
      throw new Error('Не удалось загрузить движок локального ИИ из CDN. Проверьте подключение к интернету и повторите попытку. ' + (err && err.message ? err.message : ''));
    });
    return runtimePromise;
  }

  var FALLBACK_ORDER = [
    'Qwen3-4B-q4f16_1-MLC',
    'Qwen3-1.7B-q4f16_1-MLC',
    'Qwen3-0.6B-q4f16_1-MLC'
  ];

  function isGpuLostError(err) {
    var message = String(err && (err.message || err) || '');
    return /device\s+was\s+lost|GPUDeviceLost|device\s+lost|insufficient\s+memory|out\s+of\s+memory|allocation\s+failed|GPU\s+.*lost/i.test(message);
  }

  async function disposeEngine() {
    var old = engine;
    engine = null;
    loadedModel = '';
    if (old && typeof old.unload === 'function') {
      try { await old.unload(); } catch (e) { /* device may already be gone */ }
    }
  }

  function nextSmallerModel(modelId) {
    var index = FALLBACK_ORDER.indexOf(modelId);
    return index >= 0 && index < FALLBACK_ORDER.length - 1 ? FALLBACK_ORDER[index + 1] : '';
  }

  function persistModel(modelId) {
    selectedModel = modelId;
    try { localStorage.setItem(STORAGE_KEY, modelId); } catch (e) { /* optional preference */ }
  }

  async function load() {
    if (isLoaded()) return engine;
    if (enginePromise) return enginePromise;

    enginePromise = (async function () {
      if (!global.navigator || !global.navigator.gpu) {
        throw new Error('В этом браузере нет WebGPU. Откройте актуальный Chrome или Edge с включённым аппаратным ускорением.');
      }

      var webllm = await loadRuntime();
      var modelAtStart = selectedModel;
      var candidate = modelAtStart;
      while (candidate) {
        try {
          setStatus('Проверка графического ускорителя…', 'loading');
          var adapter = await global.navigator.gpu.requestAdapter();
          if (!adapter) throw new Error('WebGPU не нашёл совместимый графический ускоритель.');

          var exists = webllm.prebuiltAppConfig && webllm.prebuiltAppConfig.model_list &&
            webllm.prebuiltAppConfig.model_list.some(function (item) { return item.model_id === candidate; });
          if (!exists) throw new Error('Выбранная модель отсутствует в текущей сборке WebLLM: ' + candidate);

          await disposeEngine();
          var config = {
            initProgressCallback: function (progress) {
              var message = progress && progress.text ? progress.text : 'Загрузка локальной модели…';
              setStatus(message, 'loading');
            }
          };
          setStatus('Подготовка ' + MODEL_INFO[candidate].title + ' (' + MODEL_INFO[candidate].memory + '). Первый запуск скачает файлы модели.', 'loading');
          engine = await webllm.CreateMLCEngine(candidate, config);
          loadedModel = candidate;
          if (candidate !== modelAtStart) {
            persistModel(candidate);
            setStatus('Исходная модель не поместилась в память GPU. Автоматически выбрана более лёгкая: ' + MODEL_INFO[candidate].title + '.', 'ready');
          } else {
            setStatus('Локальный ИИ готов: ' + MODEL_INFO[loadedModel].title + '. Запросы выполняются на этом устройстве.', 'ready');
          }
          return engine;
        } catch (err) {
          await disposeEngine();
          var smaller = nextSmallerModel(candidate);
          if (!isGpuLostError(err) || !smaller) throw err;
          candidate = smaller;
          persistModel(candidate);
          setStatus('Видеопамяти не хватило. Переключаюсь на более лёгкую модель: ' + MODEL_INFO[candidate].title + '…', 'loading');
        }
      }
      throw new Error('Не удалось подобрать модель для доступной видеопамяти.');
    })();

    try {
      return await enginePromise;
    } catch (err) {
      state = 'error';
      setStatus('Не удалось запустить локальный ИИ: ' + (err && err.message ? err.message : String(err)), 'error');
      throw err;
    } finally {
      enginePromise = null;
    }
  }

  async function generate(promptText) {
    var attempts = 0;
    while (attempts < FALLBACK_ORDER.length) {
      var activeEngine = await load();
      setStatus('Локальная модель обрабатывает запрос…', 'loading');
      try {
        var result = await activeEngine.chat.completions.create({
          model: loadedModel || selectedModel,
          messages: [
            {
              role: 'system',
              content: 'Ты — игровой ИИ-движок геополитической стратегии VESTARA. Внимательно выполняй инструкции запроса. Для игровых ходов возвращай только один корректный JSON-объект по заданной схеме, без Markdown, пояснений и текста до или после объекта. Не выдумывай несуществующие страны и не смешивай эпохи. Отвечай по-русски, кроме явно запрошенных английских image_prompt.'
            },
            { role: 'user', content: String(promptText || '') }
          ],
          temperature: 0.35,
          top_p: 0.85,
          max_tokens: 4096,
          stream: false,
          extra_body: { enable_thinking: false }
        });
        var content = result && result.choices && result.choices[0] && result.choices[0].message
          ? result.choices[0].message.content : '';
        if (Array.isArray(content)) content = content.map(function (part) { return part && part.text || ''; }).join('');
        content = String(content || '').trim();
        if (!content) throw new Error('Локальная модель вернула пустой ответ. Повторите запрос.');
        setStatus('Локальный ИИ готов к следующему запросу.', 'ready');
        return content;
      } catch (err) {
        if (!isGpuLostError(err)) {
          setStatus('Ошибка генерации: ' + (err && err.message ? err.message : String(err)), 'error');
          throw err;
        }
        await disposeEngine();
        var smaller = nextSmallerModel(selectedModel);
        if (!smaller) {
          setStatus('Графический ускоритель потерян даже на самой лёгкой модели. Перезагрузите страницу или используйте API.', 'error');
          throw new Error('WebGPU потерял устройство; доступные локальные модели исчерпаны.');
        }
        persistModel(smaller);
        attempts++;
        setStatus('GPU потерял устройство. Перезапускаю ИИ на более лёгкой модели: ' + MODEL_INFO[smaller].title + '…', 'loading');
      }
    }
    throw new Error('Не удалось восстановить локальный ИИ после сбоя GPU.');
  }

  function loadFromSettings() {
    if (typeof global.noteVESTARALocalAIAccepted === 'function') global.noteVESTARALocalAIAccepted();
    load().then(function () {
      if (typeof global.toast === 'function') global.toast('Локальный ИИ загружен и готов к игре.');
    }).catch(function (err) {
      if (typeof global.toast === 'function') global.toast(err && err.message ? err.message : 'Не удалось загрузить локальную модель.');
    });
  }

  function initSettings() {
    var select = $('localAiModel');
    if (select) {
      select.value = selectedModel;
      select.addEventListener('change', function () {
        try { setModel(select.value); }
        catch (err) { setStatus(err.message, 'error'); }
      });
    }
    var status = $('localAiStatus');
    if (status) status.textContent = isLoaded() ? 'Локальный ИИ уже загружен и готов к работе.' : statusText;
  }

  global.PAXLocalAI = {
    getModel: getModel,
    setModel: setModel,
    load: load,
    generate: generate,
    loadFromSettings: loadFromSettings,
    initSettings: initSettings,
    isLoaded: isLoaded,
    getStatus: function () { return statusText; },
    models: MODEL_INFO
  };
})(window);
