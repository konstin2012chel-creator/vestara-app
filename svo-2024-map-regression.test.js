const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

let passed = 0;
function testCase(name, fn) {
  fn();
  passed++;
  console.log('ok   ' + name);
}

function declaration(name) {
  const match = html.match(new RegExp('var ' + name + '=(\\[[\\s\\S]*?\\]);'));
  assert(match, 'не найдена геометрия ' + name);
  return match[0];
}

function functionBlock(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert(start >= 0 && end > start, 'не найден блок ' + startMarker);
  return html.slice(start, end).trim();
}

testCase('3D-карта снова встроена и доступна из настроек игры', () => {
  assert(html.includes('<div id="map"></div>'), 'нет контейнера классической карты');
  assert(html.includes('id="vestara3d-map-frame"'), 'не восстановлен iframe 3D-карты');
  assert(html.includes('id="vestara3d-map-toggle"'), 'нет переключателя 2D/3D');
  assert(html.includes('id="vestara3d-map-bridge"'), 'не восстановлен мост обмена с 3D-картой');
  assert(html.includes('name="vestaraMapMode" value="3d"'), 'нет настройки 3D-режима');
  assert(html.includes('vestara-map-3d.html?v=20270101-svo-terrain'), 'не обновлён адрес 3D-карты');
  assert(html.includes("return '3d'"), 'новый запуск не выбирает 3D-карту по умолчанию');
  assert(html.includes('vestara-classic-map'), 'не сохранён механизм переключения в 2D');
});

testCase('область СВО в 3D передаётся как сохранённые полигоны, не как экранная линия', () => {
  const bridgeStart = html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd = html.indexOf('</script>', bridgeStart);
  assert(bridgeStart >= 0 && bridgeEnd > bridgeStart, 'мост 3D-карты не найден');
  const bridge = html.slice(bridgeStart, bridgeEnd);
  assert(bridge.includes('paxSvo2024TerritoryRings'), '3D-карта не получает сохранённую геометрию');
  assert(bridge.includes('territoryRings:'), 'полигоны не передаются в iframe');
  assert(bridge.includes('win.__vestaraSvoTerritoryRings2024'), 'iframe не сохраняет полигоны');
  assert(!bridge.includes('vestara-svo-frontline-overlay'), 'остался экранный canvas линии');
  assert(!bridge.includes('installSvoFrontlineOverlay'), 'осталась старая функция экранной линии');
});

testCase('заливка СВО наносится на текстуру тайлов 3D-рельефа и учитывает освещение', () => {
  const bridgeStart = html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd = html.indexOf('</script>', bridgeStart);
  const bridge = html.slice(bridgeStart, bridgeEnd);
  assert(bridge.includes('function drawSvoTerrainTile'), 'нет рисования на текстуре тайла');
  assert(bridge.includes('terrain.paint=function(tile)'), 'не перехватывается штатная отрисовка тайлов');
  assert(bridge.includes('terrain.build=function(tile)'), 'не обновляется материал новых тайлов');
  assert(bridge.includes('material.fragmentShader=material.fragmentShader.replace'), 'не установлен шейдерный слой заливки');
  assert(bridge.includes('tile.tt.needsUpdate=true'), 'текстура тайла не обновляется');
  assert(bridge.includes('terrain.r.initTexture(tile.tt)'), 'GPU-текстура рельефа не обновляется');
  assert(bridge.includes("ctx.fill('evenodd')"), 'полигон не закрашивается');
  assert(bridge.includes('mercatorY(point[1])'), 'географические координаты не преобразуются в проекцию 3D-карты');
});

testCase('для сценария 2024 включена сохранённая ручная геометрия января 2024', () => {
  assert(html.includes("LAST.frontDate='2024-01'"), 'дата сохранённой карты не задана как январь 2024');
  const start = html.indexOf('function frontFeatures(g){');
  const end = html.indexOf('\n}', start);
  assert(start >= 0 && end > start, 'функция frontFeatures не найдена');
  const body = html.slice(start, end);
  assert(body.includes('return occupiedFeatures(g);'), 'используется не сохранённый полигон');
  assert(!body.includes('GEO.front'), 'функция всё ещё подменяет карту внешним снимком');
  assert(html.includes('pax-ai-precise-borders.html'), 'нет ссылки на исходную сохранённую карту');
});

testCase('сохранены все три части геометрии исходной карты: линия, граница и Крым', () => {
  const front = vm.runInNewContext('(' + declaration('FRONT').replace(/^var FRONT=/, '').replace(/;$/, '') + ')');
  const border = vm.runInNewContext('(' + declaration('FRONT_BORDER').replace(/^var FRONT_BORDER=/, '').replace(/;$/, '') + ')');
  const crimea = vm.runInNewContext('(' + declaration('CRIMEA_POLY').replace(/^var CRIMEA_POLY=/, '').replace(/;$/, '') + ')');
  assert(front.length >= 20, 'линия фронта слишком короткая');
  assert(border.length >= 12, 'внешняя граница территории слишком короткая');
  assert(crimea.length >= 12, 'контур Крыма слишком короткий');
  for (const ring of [front, border, crimea]) {
    for (const point of ring) {
      assert(Array.isArray(point) && point.length === 2, 'неверная координата');
      assert(Number.isFinite(point[0]) && Number.isFinite(point[1]), 'координата не число');
      assert(Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90, 'координата вне диапазона');
    }
  }
});

testCase('сохранённая карта действительно создаёт заполненные GeoJSON-полигоны, а не линию', () => {
  const source = [
    declaration('FRONT'),
    declaration('FRONT_BORDER'),
    declaration('CRIMEA_POLY'),
    functionBlock('function ring(a){', '\nvar SHOW_2024_OVERLAYS'),
    functionBlock('function chaikin(p,n){', '\nfunction occupiedFeatures(g){'),
    functionBlock('function occupiedFeatures(g){', '\n\nvar STATE_DEFS=[];')
  ].join('\n') + '\nthis.result = occupiedFeatures({features:[]});';
  const context = {window:{}, console:{warn:()=>{}}};
  vm.createContext(context);
  vm.runInContext(source, context);
  const features = context.result;
  assert(Array.isArray(features) && features.length === 2, 'ожидались основной полигон и отдельный полигон Крыма');
  assert(features.every(f => f.geometry && f.geometry.type === 'Polygon'), 'геометрия должна быть Polygon, а не LineString');
  assert(features[0].properties.PAX_OVERLAY === 'occupied', 'основная территория не помечена для заливки');
  assert(features[0].geometry.coordinates[0].length > 100, 'основной контур не сглажен и не содержит границы');
  assert(features[1].properties.NAME === 'Crimea (RF-controlled)', 'не найден отдельный контур Крыма');
  for (const feature of features) {
    const ring = feature.geometry.coordinates[0];
    assert(ring.length >= 4, 'полигон слишком короткий');
    assert(ring[0][0] === ring[ring.length-1][0] && ring[0][1] === ring[ring.length-1][1], 'кольцо полигона не замкнуто');
  }
});

testCase('политическая карта заполняет территорию цветом, а не рисует красную линию', () => {
  assert(html.includes("s.fillOpacity=.88"), 'не задана заливка территории');
  assert(html.includes("s.weight=0"), 'у полигона осталась только линия границы');
  assert(html.includes("p.PAX_OVERLAY==='occupied'"), 'стиль не применён к территории СВО');
  assert(html.includes('сохранённая карта СВО из pax-ai-precise-borders.html'), 'пользовательская заметка не указывает на восстановленную карту');
});

testCase('автоматическая подмена июльским снимком и внешней загрузкой отключена', () => {
  assert(html.includes('function scheduleGeo(g){ return;'), 'внешняя загрузка карты не отключена');
  const start = html.indexOf('function frontFeatures(g){');
  const end = html.indexOf('\n}', start);
  const front = html.slice(start, end);
  assert(!front.includes('DS_RAW') && !front.includes('DeepState'), 'осталась подмена внешним источником');
});

testCase('service worker обновлён для загрузки восстановленной карты', () => {
  assert(serviceWorker.includes("const CACHE='vestara-v25';"), 'версия PWA-кэша не обновлена');
});

testCase('встроенные JavaScript-блоки index.html не содержат синтаксических ошибок', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (let i = 0; i < scripts.length; i++) {
    const attrs = scripts[i][1] || '';
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    const type = typeMatch ? typeMatch[1].toLowerCase() : '';
    if (type && !/^(text|application)\/(javascript|ecmascript)$/.test(type) && type !== 'module') continue;
    const code = (scripts[i][2] || '').trim();
    if (!code) continue;
    new vm.Script(code, {filename:'index.inline.'+i+'.js'});
    checked++;
  }
  assert(checked > 0, 'не найдены встроенные скрипты');
  console.log('     проверено встроенных скриптов: ' + checked);
});

console.log('\nИтого: ' + passed + ' проверок пройдено.');
