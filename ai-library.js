/* VESTARA — библиотека локальных моделей (только данные).
   backend: 'webllm' — на видеокарте (WebGPU); 'llama' — llama.cpp на процессоре (любое устройство).
   ru — сила русского языка по нашим пробам: 1 слабый … 5 отличный.
   download — объём скачивания, МБ. Версии файлов на Hugging Face зафиксированы хэшем коммита. */
(function (global) {
  'use strict';

  var models = {};
  var HF = 'https://huggingface.co/';

  // Модель на процессоре (GGUF). minRam — сколько памяти (ГБ) нужно устройству.
  function cpu(id, family, title, download, ru, minRam, note, repo, rev, file, extra) {
    models[id] = Object.assign({
      backend: 'llama', family: family, title: title, download: download, ru: ru, minRam: minRam, note: note,
      url: HF + repo + '/resolve/' + rev + '/' + file
    }, extra || {});
  }

  // Модель на видеокарте (WebLLM). vram — нужная видеопамять, МБ.
  function gpu(id, family, title, download, vram, ru, note, extra) {
    models[id + '-q4f16_1-MLC'] = Object.assign({
      backend: 'webllm', family: family, title: title, download: download, vram: vram, ru: ru, note: note
    }, extra || {});
  }

  /* ---------- процессор: работают без видеокарты ---------- */
  cpu('gemma3-270m', 'Gemma', 'Gemma 3 270M', 292, 2, 2, 'Самая маленькая. Простые короткие фразы для очень слабых устройств.',
    'unsloth/gemma-3-270m-it-GGUF', 'c90975dbd40c0c7b275fefaae758c3415c906238', 'gemma-3-270m-it-Q8_0.gguf', { gemma: true });
  cpu('qwen3-0.6b', 'Qwen', 'Qwen3 0.6B', 397, 3, 3, 'Маленькая и быстрая, хороший выбор для телефона.',
    'unsloth/Qwen3-0.6B-GGUF', '50968a4468ef4233ed78cd7c3de230dd1d61a56b', 'Qwen3-0.6B-Q4_K_M.gguf');
  cpu('vikhr-qwen-0.5b', 'Vikhr', 'Vikhr Qwen 0.5B (русская)', 398, 3, 3, 'Дообучена на русском. Иногда фантазирует.',
    'Vikhrmodels/Vikhr-Qwen-2.5-0.5B-instruct-GGUF', 'a2bc2797ec4dd39dd99f20a92f7a05a71c8122bf', 'Vikhr-Qwen-2.5-0.5B-instruct-Q4_K_M.gguf');
  cpu('qwen2.5-0.5b', 'Qwen', 'Qwen2.5 0.5B', 491, 2, 3, 'Лёгкая, иногда ошибается в окончаниях.',
    'Qwen/Qwen2.5-0.5B-Instruct-GGUF', '9217f5db79a29953eb74d5343926648285ec7e67', 'qwen2.5-0.5b-instruct-q4_k_m.gguf');
  cpu('qwen3.5-0.8b', 'Qwen', 'Qwen3.5 0.8B', 533, 4, 3, 'Лучшая из лёгких: связная речь в роли.',
    'unsloth/Qwen3.5-0.8B-GGUF', '6ab461498e2023f6e3c1baea90a8f0fe38ab64d0', 'Qwen3.5-0.8B-Q4_K_M.gguf');
  cpu('gemma3-1b', 'Gemma', 'Gemma 3 1B', 806, 4, 4, 'Красивый литературный слог.',
    'unsloth/gemma-3-1b-it-GGUF', 'f0b45be0aac41bd6a100a4b5734cad5f67255bfb', 'gemma-3-1b-it-Q4_K_M.gguf', { gemma: true });
  cpu('vikhr-llama-1b', 'Vikhr', 'Vikhr Llama 1B (русская)', 808, 2, 4, 'Дообучена на русском, но часто ошибается.',
    'Vikhrmodels/Vikhr-Llama-3.2-1B-instruct-GGUF', 'dd9d8ec10bf0eb62019b4347ad7f48687b14ab75', 'Vikhr-Llama-3.2-1B-Q4_K_M.gguf');
  cpu('vikhr-qwen-1.5b', 'Vikhr', 'Vikhr Qwen 1.5B (русская)', 986, 4, 4, 'Сильный русский при небольшом весе.',
    'Vikhrmodels/Vikhr-Qwen-2.5-1.5B-Instruct-GGUF', 'f3d0a36f09a910b9f50ae1bf388d147aca0b75d4', 'Vikhr-Qwen-2.5-1.5b-Instruct-Q4_K_M.gguf');
  cpu('qvikhr-1.7b', 'Vikhr', 'QVikhr 3 1.7B (русская)', 1107, 4, 4, 'Qwen3, дообученный на русском.',
    'Vikhrmodels/QVikhr-3-1.7B-Instruction-noreasoning-GGUF', 'f110f16bba76d25148374ca017e659343defe583', 'QVikhr-3-1.7B-Instruction-noreasoning-Q4_K_M.gguf');
  cpu('qwen3-1.7b', 'Qwen', 'Qwen3 1.7B', 1107, 4, 4, 'Уравновешенная модель для компьютера.',
    'unsloth/Qwen3-1.7B-GGUF', 'd7f544eead698dbd1f15126ef60b45a1e1933222', 'Qwen3-1.7B-Q4_K_M.gguf');
  cpu('qwen2.5-1.5b', 'Qwen', 'Qwen2.5 1.5B', 1117, 3, 4, 'Надёжная модель прошлого поколения.',
    'Qwen/Qwen2.5-1.5B-Instruct-GGUF', '91cad51170dc346986eccefdc2dd33a9da36ead9', 'qwen2.5-1.5b-instruct-q4_k_m.gguf');
  cpu('qwen3.5-2b', 'Qwen', 'Qwen3.5 2B', 1281, 4, 6, 'Новое поколение: умнее и связнее.',
    'unsloth/Qwen3.5-2B-GGUF', 'f6d5376be1edb4d416d56da11e5397a961aca8ae', 'Qwen3.5-2B-Q4_K_M.gguf');
  cpu('lfm2.5-1.2b', 'Другие', 'LFM2.5 1.2B', 731, 3, 4, 'Очень быстрая, речь простая и ясная.',
    'LiquidAI/LFM2.5-1.2B-Instruct-GGUF', '8ed288026e23958ad9dfa92d53ed773a8eee7125', 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf');
  cpu('vikhr-gemma-2b', 'Vikhr', 'Vikhr Gemma 2B (русская)', 1709, 5, 6, 'Красивый и грамотный русский.',
    'Vikhrmodels/Vikhr-Gemma-2B-instruct-GGUF', 'a6692ebe86866fccec82b59ab1b32e44880f7eec', 'Vikhr-Gemma-2B-instruct-Q4_K_M.gguf', { gemma: true });
  cpu('gemma2-2b', 'Gemma', 'Gemma 2 2B', 1709, 4, 6, 'Выразительная речь.',
    'bartowski/gemma-2-2b-it-GGUF', '855f67caed130e1befc571b52bd181be2e858883', 'gemma-2-2b-it-Q4_K_M.gguf', { gemma: true });
  cpu('llama3.2-3b', 'Llama', 'Llama 3.2 3B', 2019, 3, 8, 'Крупная модель для мощного компьютера.',
    'bartowski/Llama-3.2-3B-Instruct-GGUF', '5ab33fa94d1d04e903623ae72c95d1696f09f9e8', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf');
  cpu('ministral-3b', 'Mistral', 'Ministral 3 3B', 2147, 4, 8, 'Хороший дипломатический стиль.',
    'mistralai/Ministral-3-3B-Instruct-2512-GGUF', 'eb599d408350ea2bb60452cb86be7c7b2fc28227', 'Ministral-3-3B-Instruct-2512-Q4_K_M.gguf');
  cpu('phi-4-mini', 'Phi', 'Phi-4 mini', 2492, 3, 8, 'Рассудительный аналитик.',
    'bartowski/microsoft_Phi-4-mini-instruct-GGUF', '7ff82c2aaa4dde30121698a973765f39be5288c0', 'microsoft_Phi-4-mini-instruct-Q4_K_M.gguf');
  cpu('gemma3-4b', 'Gemma', 'Gemma 3 4B', 2490, 5, 8, 'Отличный русский, нужен мощный компьютер.',
    'unsloth/gemma-3-4b-it-GGUF', '5a3566e716d80f709ed7b79817eaf7733d2a1fce', 'gemma-3-4b-it-Q4_K_M.gguf', { gemma: true });
  cpu('qvikhr-4b', 'Vikhr', 'QVikhr 3 4B (русская)', 2497, 5, 8, 'Самая сильная русская модель для процессора.',
    'Vikhrmodels/QVikhr-3-4B-Instruction-GGUF', 'ab5a2e9090cd1643ea48f3eb86d7b8fde8df8db6', 'QVikhr-3-4B-Instruction-Q4_K_M.gguf');
  cpu('qwen3.5-4b', 'Qwen', 'Qwen3.5 4B', 2741, 5, 8, 'Самая умная для процессора, отвечает неторопливо.',
    'unsloth/Qwen3.5-4B-GGUF', 'e87f176479d0855a907a41277aca2f8ee7a09523', 'Qwen3.5-4B-Q4_K_M.gguf');

  /* ---------- видеокарта: быстрые ответы на ПК и новых телефонах ---------- */
  gpu('Qwen3.5-9B', 'Qwen', 'Qwen3.5 9B', 5061, 6433, 5, 'Самая сильная модель в библиотеке.');
  gpu('gemma-2-9b-it', 'Gemma', 'Gemma 2 9B', 5222, 6422, 5, 'Красивый литературный слог.', { f16: true, gemma: true });
  gpu('Qwen3-8B', 'Qwen', 'Qwen3 8B', 4624, 5696, 5, 'Точное следование правилам.');
  gpu('Qwen2.5-7B-Instruct', 'Qwen', 'Qwen2.5 7B', 4296, 5107, 4, 'Умная и стабильная.');
  gpu('Llama-3.1-8B-Instruct', 'Llama', 'Llama 3.1 8B', 4527, 5001, 4, 'Живой собеседник.');
  gpu('Hermes-3-Llama-3.1-8B', 'Llama', 'Hermes 3 8B', 4527, 4876, 4, 'Мастер отыгрыша ролей.');
  gpu('Mistral-7B-Instruct-v0.3', 'Mistral', 'Mistral 7B', 4081, 4573, 3, 'Европейский стиль.', { f16: true });
  gpu('Qwen3.5-4B', 'Qwen', 'Qwen3.5 4B', 2390, 3868, 5, 'Лучший баланс для видеокарты на 6–8 ГБ.');
  gpu('Qwen3-4B', 'Qwen', 'Qwen3 4B', 2279, 3432, 4, 'Хорошее качество на обычном ПК.');
  gpu('Phi-4-mini-instruct', 'Phi', 'Phi-4 mini', 2180, 3438, 3, 'Рассудительный аналитик.');
  gpu('Phi-3.5-mini-instruct', 'Phi', 'Phi-3.5 mini', 2152, 3672, 3, 'Спокойные и точные ответы.');
  gpu('gemma-4-E2B-it', 'Gemma', 'Gemma 4 E2B', 2831, 3387, 4, 'Новое поколение Google.', { f16: true, gemma: true });
  gpu('Ministral-3-3B-Instruct-2512-BF16', 'Mistral', 'Ministral 3 3B', 1946, 2864, 4, 'Быстрый дипломат.');
  gpu('Qwen2.5-3B-Instruct', 'Qwen', 'Qwen2.5 3B', 1748, 2505, 4, 'Надёжный русский.');
  gpu('Llama-3.2-3B-Instruct', 'Llama', 'Llama 3.2 3B', 1817, 2264, 3, 'Разговорчивая.');
  gpu('Hermes-3-Llama-3.2-3B', 'Llama', 'Hermes 3 3B', 1817, 2264, 3, 'Яркие характеры.');
  gpu('Qwen3.5-2B', 'Qwen', 'Qwen3.5 2B', 1083, 2245, 4, 'Компактная новинка для ноутбука.');
  gpu('Qwen3-1.7B', 'Qwen', 'Qwen3 1.7B', 984, 2037, 4, 'Для средних устройств.');
  gpu('gemma-2-2b-it', 'Gemma', 'Gemma 2 2B', 1493, 1895, 4, 'Красивый русский.', { f16: true, gemma: true });
  gpu('Qwen3.5-0.8B', 'Qwen', 'Qwen3.5 0.8B', 447, 1629, 4, 'Лёгкая и связная.');
  gpu('Qwen2.5-1.5B-Instruct', 'Qwen', 'Qwen2.5 1.5B', 880, 1630, 3, 'Для слабых ноутбуков.');
  gpu('Qwen3-0.6B', 'Qwen', 'Qwen3 0.6B', 352, 1403, 3, 'Простые быстрые реплики.');
  gpu('Qwen2.5-0.5B-Instruct', 'Qwen', 'Qwen2.5 0.5B', 290, 945, 3, 'Очень быстрая, для слабых телефонов.');
  gpu('gemma3-1b-it', 'Gemma', 'Gemma 3 1B', 602, 711, 4, 'Лучший выбор для телефона с WebGPU.', { gemma: true });

  // Идентификаторы прошлых версий → ближайшая модель из библиотеки.
  var aliases = {
    'SmolLM2-360M-Instruct-q4f16_1-MLC': 'gemma3-1b-it-q4f16_1-MLC',
    'SmolLM2-360M-Instruct-CPU': 'gemma3-270m',
    'Qwen2.5-0.5B-Instruct-CPU': 'qwen2.5-0.5b',
    'Qwen3-0.6B-ONNX-CPU': 'qwen3-0.6b',
    'Qwen3-1.7B-CPU': 'qwen3-1.7b',
    'Llama-3.2-1B-CPU': 'vikhr-qwen-0.5b',
    'llama3.2-1b': 'vikhr-qwen-0.5b',
    'Llama-3.2-1B-Instruct-q4f16_1-MLC': 'gemma3-1b-it-q4f16_1-MLC',
    'gemma-3-1b-CPU': 'gemma3-1b',
    'gemma-3-270m-CPU': 'gemma3-270m',
    'VESTARA-BASIC': ''
  };

  global.VestaraLibrary = { models: models, aliases: aliases };
})(typeof window !== 'undefined' ? window : globalThis);
