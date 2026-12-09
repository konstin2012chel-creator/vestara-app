/* Node smoke test: node local-ai-recovery.test.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let source = fs.readFileSync(path.join(__dirname, 'local-ai.js'), 'utf8');
source = source.replace("import('https://esm.run/@mlc-ai/web-llm@0.2.89')", 'global.__importWebLLM()');
const attempts = [];
const webllm = {
  prebuiltAppConfig: { model_list: [
    'Qwen3-4B-q4f16_1-MLC',
    'Qwen3-1.7B-q4f16_1-MLC',
    'Qwen3-0.6B-q4f16_1-MLC'
  ].map(model_id => ({ model_id })) },
  CreateMLCEngine: async modelId => {
    attempts.push(modelId);
    if (modelId === 'Qwen3-4B-q4f16_1-MLC') {
      throw new Error('Device was lost due to insufficient memory');
    }
    return {
      chat: { completions: { create: async () => ({
        choices: [{ message: { content: '{"ok":true}' } }]
      }) } },
      unload: async () => {}
    };
  }
};
const storage = {};
const context = {
  console, Promise, Error, String, Object, Array, Math, RegExp, JSON,
  localStorage: {
    getItem: key => storage[key] || null,
    setItem: (key, value) => { storage[key] = value; }
  },
  document: { getElementById: () => null },
  navigator: { gpu: { requestAdapter: async () => ({}) } },
  __importWebLLM: async () => webllm
};
context.window = context;
context.globalThis = context;
vm.runInNewContext(source, context);

(async () => {
  const output = await context.PAXLocalAI.generate('recovery test');
  if (output !== '{"ok":true}') throw new Error('Unexpected generation result');
  const expected = 'Qwen3-4B-q4f16_1-MLC,Qwen3-1.7B-q4f16_1-MLC';
  if (attempts.join(',') !== expected) throw new Error('Fallback order failed: ' + attempts.join(','));
  if (context.PAXLocalAI.getModel() !== 'Qwen3-1.7B-q4f16_1-MLC') {
    throw new Error('Fallback model was not persisted');
  }
  console.log('PASS: GPU loss retries with a smaller model and persists the selection.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
