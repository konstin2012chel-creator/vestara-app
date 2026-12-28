/* Static regression checks for local model catalogue and in-game role routing.
   Run with: node local-ai-roles.test.js */
const fs = require('fs');
const assert = require('assert');

const ai = fs.readFileSync(require.resolve('./local-ai.js'), 'utf8');
const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');

const models = [
  ['Llama-3.2-1B-Instruct-q4f16_1-MLC', 879],
  ['gemma-2-2b-it-q4f32_1-MLC', 2400],
  ['DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC', 5000]
];

for (const [id, vram] of models) {
  assert(ai.includes("'" + id + "'"), 'Model is missing from MODEL_INFO: ' + id);
  assert(ai.includes("'" + id + "': " + vram), 'Model VRAM estimate is missing: ' + id);
  const gpuOrder = ai.slice(ai.indexOf('var GPU_ORDER'), ai.indexOf('var CPU_ORDER'));
  assert(gpuOrder.includes("'" + id + "'"), 'Model is missing from GPU fallback order: ' + id);
}

const advisorStart = html.indexOf('async function askAdvisor(question){');
const advisorEnd = html.indexOf('function ensureChats()', advisorStart);
assert(advisorStart >= 0 && advisorEnd > advisorStart, 'Advisor function not found');
const advisor = html.slice(advisorStart, advisorEnd);
assert(advisor.includes('РОЛЬ: ЛИЧНЫЙ ГОСУДАРСТВЕННЫЙ СОВЕТНИК'), 'Advisor role prompt is missing');
assert(advisor.includes('fetchAIResponse(prompt)'), 'Advisor does not call the selected AI mode');
assert(!advisor.includes('if (apiConfig.url && apiConfig.key)'), 'Advisor still bypasses local AI without API key');

const ministerStart = html.indexOf('async function askSecretAI(roleId, message){');
const ministerEnd = html.indexOf('function showActionView()', ministerStart);
assert(ministerStart >= 0 && ministerEnd > ministerStart, 'Minister function not found');
const minister = html.slice(ministerStart, ministerEnd);
assert(minister.includes('Ты — военный стратег и министр обороны'), 'Military strategist role prompt is missing');
assert(minister.includes('fetchAIResponse(prompt)'), 'Ministers do not call the selected AI mode');
assert(!minister.includes('if (apiConfig.url && apiConfig.key)'), 'Ministers still bypass local AI without API key');

console.log('PASS: Llama, Gemma, DeepSeek catalogue metadata and advisor/minister local role routing.');
