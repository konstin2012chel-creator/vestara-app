const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const map3d = fs.readFileSync(path.join(root, 'vestara-map-3d.html'), 'utf8');

let passed = 0;
function testCase(name, fn) {
  fn();
  passed++;
  console.log('ok   ' + name);
}

testCase('игра использует встроенную 3D-карту VESTARA', () => {
  assert(html.includes('id="vestara3d-map-frame"'), 'не найден iframe 3D-карты');
  assert(html.includes('vestara-map-3d.html?v=20270101-native-2024-map'), 'не обновлён адрес 3D-карты');
  assert(html.includes('id="vestara3d-map-bridge"'), 'нет синхронизации с игровым сценарием');
  assert(html.includes("return '3d'"), '3D не включается по умолчанию для нового запуска');
});

testCase('встроенная карта показывает только саму 3D-карту без внутреннего меню', () => {
  const bridgeStart = html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd = html.indexOf('</script>', bridgeStart);
  assert(bridgeStart >= 0 && bridgeEnd > bridgeStart, 'мост 3D-карты не найден');
  const bridge = html.slice(bridgeStart, bridgeEnd);
  assert(bridge.includes('#root > div > :not(:first-child){display:none!important}'), 'не скрыты внутренние панели, меню и таймлайн');
  assert(bridge.includes('#root > div > div:first-child{left:0!important;right:0!important;width:100%!important}'), 'карта не растянута на всё окно');
});

testCase('2024 использует родную геометрию и датированные этапы из 3D-файла', () => {
  assert(map3d.includes('y:2024,name:"Современные конфликты"'), 'не найден сценарий 2024 в 3D-карте');
  assert(map3d.includes('ds:"20240708"'), 'нет исходного снимка карты за июль 2024');
  assert(map3d.includes('ds:"20241231"'), 'нет исходного снимка карты за декабрь 2024');
  assert(map3d.includes('by:"RUS",ds:"20240708"'), 'не найдены родные зоны контроля 2024');
  assert(map3d.includes('by:"RUS",ds:"20241231"'), 'не найдены родные зоны контроля декабря 2024');
});

testCase('геометрия 2024 в репозитории совпадает с присланным файлом', () => {
  const start = map3d.indexOf('y:2024,name:');
  const end = map3d.indexOf("],DS='", start);
  assert(start >= 0 && end > start, 'не удалось выделить данные сценария 2024');
  const block = map3d.slice(start, end);
  let hash = 2166136261;
  for (let i = 0; i < block.length; i++) {
    hash ^= block.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  assert.strictEqual((hash >>> 0).toString(16), '717a9ef3', 'данные 2024 отличаются от присланного файла vestara-map-3d.html');
});

testCase('игровая дата управляет выбором этапа 3D-карты', () => {
  const start = html.indexOf('function phaseForDate(scenario,date){');
  const end = html.indexOf('\n  function collectMapEvents', start);
  assert(start >= 0 && end > start, 'не найдена функция синхронизации даты');
  const body = html.slice(start, end);
  assert(body.includes("if(year===2024)return month>=12?1:0;"), 'не сопоставлены этапы июля и декабря 2024');
  assert(body.includes('dateYear>year)return year===2024?1'), 'для даты после 2024 не сохраняется последний доступный снимок');
  assert(html.includes("date:date,phase:phase"), 'игровая дата не передаётся 3D-карте');
  assert(html.includes("type:'vestara-map-sync'"), 'нет команды синхронизации этапа');
});

testCase('старый вручную нарисованный слой поверх 3D-рельефа полностью удалён', () => {
  const bridgeStart = html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd = html.indexOf('</script>', bridgeStart);
  const bridge = html.slice(bridgeStart, bridgeEnd);
  for (const token of ['drawSvoTerrainTile','installSvoTerrainPaint','patchSvoTerrainMaterial','__vestaraSvoTerritoryRings2024','territoryRings:']) {
    assert(!bridge.includes(token), 'остался старый 3D-оверлей: ' + token);
  }
  assert(!html.includes('paxSvo2024TerritoryRings'), 'остался генератор старых ручных колец для 3D');
  assert(bridge.includes('function phaseForDate'), 'синхронизация карты по дате удалена');
});

testCase('встроенные JavaScript-блоки index.html синтаксически корректны', () => {
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  let checked = 0;
  for (let i = 0; i < scripts.length; i++) {
    const attrs = scripts[i][1] || '';
    const typeMatch = attrs.match(/\\btype\\s*=\\s*["']([^"']+)["']/i);
    const type = typeMatch ? typeMatch[1].toLowerCase() : '';
    if (type && !/^(text|application)\\/(javascript|ecmascript)$/.test(type) && type !== 'module') continue;
    const code = (scripts[i][2] || '').trim();
    if (!code) continue;
    new vm.Script(code, {filename:'index.inline.'+i+'.js'});
    checked++;
  }
  assert(checked > 0, 'не найдены встроенные скрипты');
  console.log('     проверено встроенных скриптов: ' + checked);
});

console.log('\\nИтого: ' + passed + ' проверок пройдено.');
