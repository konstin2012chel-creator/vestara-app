// Регрессии 3D-маркеров и географической подложки карты.
// Запуск: node world3d-map-regression.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = __dirname;
const three = fs.readFileSync(path.join(root, 'three.min.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world3d.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const map3d = fs.readFileSync(path.join(root, 'vestara-map-3d.html'), 'utf8');
const svoOverlay = require(path.join(root, 'svo-3d-overlay.js'));

const context = {
  console,
  setInterval: () => 0,
  clearInterval: () => {},
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  performance: { now: () => 0 },
  document: { createElement: () => ({ getContext: () => ({}) }) }
};
context.window = context;
context.self = context;
vm.createContext(context);
vm.runInContext(three, context, { filename: 'three.min.js' });
vm.runInContext(world, context, { filename: 'world3d.js' });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.message); }
}

for (const era of [1, 2, 3, 4]) {
  test('сценарий ' + era + ': маркер армейской части имеет безопасный массив эффектов', () => {
    const group = context.VESTARA3D._unitMarker({ count: 6, pc: 0x56789a, n: '1-я армия' }, era);
    if (!group || !group.userData || !Array.isArray(group.userData.fl)) {
      throw new Error('unitMarkerGroup не создал userData.fl');
    }
    group.traverse(node => {
      if (node.isMesh && (!node.geometry || !node.material)) throw new Error('неполная геометрия модели');
    });
  });
  test('сценарий ' + era + ': маркер боя имеет массив эффектов', () => {
    const group = context.VESTARA3D._battleGroup({ n: 'фронт', pc: 0x56789a, ec: 0x995544, count: 6 }, era);
    if (!group || !group.userData || !Array.isArray(group.userData.fl)) {
      throw new Error('battleGroup не создал userData.fl');
    }
  });
}

test('цикл 3D-рендера не вызывает forEach у отсутствующих массивов маркера', () => {
  if (!world.includes('Array.isArray(r.g.userData.fl)?r.g.userData.fl:[]')) {
    throw new Error('нет защиты массива вспышек WR');
  }
  if (!world.includes('Array.isArray(d.g.userData.rot)?d.g.userData.rot:[]')) {
    throw new Error('нет защиты вращающихся элементов DR');
  }
});

test('карта использует актуальную географическую подложку OSM', () => {
  if (!html.includes("https://tile.openstreetmap.org/{z}/{x}/{y}.png")) {
    throw new Error('OSM tile URL отсутствует');
  }
  if (!html.includes('OpenStreetMap contributors')) throw new Error('нет видимой атрибуции OSM');
  if (!html.includes('paxBaseMap')) throw new Error('отдельный слой подложки отсутствует');
  if (html.includes('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/')) {
    throw new Error('остался выводимый из эксплуатации Esri World Physical Map');
  }
});

test('подложка рисуется ниже исторических границ и не предзагружает карты', () => {
  if (!html.includes("pn.style.zIndex = 180") || !html.includes("map.getPane('graticule').style.zIndex = 250") || !html.includes("map.getPane('coastglow').style.zIndex = 300")) {
    throw new Error('неверный порядок слоёв подложки и сетки');
  }
  if (!html.includes('keepBuffer:2, updateWhenIdle:true, updateWhenZooming:false')) {
    throw new Error('не включён щадящий режим загрузки тайлов');
  }
});

test('2D-карта по умолчанию, 3D доступна в настройках как бета', () => {
  if (!html.includes('class="vestara-classic-map"')) throw new Error('2D не является картой по умолчанию');
  const iframe = html.match(/<iframe id="vestara3d-map-frame"[^>]*>/);
  if (!iframe || !iframe[0].includes('data-src="vestara-map-3d.html"') || /\ssrc=/.test(iframe[0])) throw new Error('3D iframe не загружается лениво');
  if (!html.includes('name="vestaraMapMode"') || !html.includes('БЕТА-ТЕСТ') || !html.includes('#ff4545')) throw new Error('бета-метка 3D не найдена или не красная');
  if (!html.includes("localStorage.setItem(MAP_MODE_KEY,next)")) throw new Error('режим карты не сохраняется');
});

test('2024: territory polygons and frontline are sent to the 3D map', () => {
  if (!html.includes("warsEnabled=scenario!=='2024'")) throw new Error('механика войны должна оставаться выключенной в сценарии 2024');
  if (!html.includes("frontlines:(scenario==='2024'&&Array.isArray(FRONTLINES_2024[String(phase)])? [FRONTLINES_2024[String(phase)]] : [])")) throw new Error('координаты линии СВО не передаются в 3D');
  if (!html.includes('window.__vestaraSvoTerritory2024=fr.map')) throw new Error('геометрия основной карты не публикуется для 3D');
  if (!html.includes('frontAreas:') || !html.includes('territoryVersion:territoryVersion')) throw new Error('GeoJSON территории не передаётся в iframe');
  if (!html.includes('VestaraSvo3DOverlay.install') || !html.includes('VestaraSvo3DOverlay.setData')) throw new Error('3D-модуль СВО не подключён к карте');
  if (html.includes('function installSvoFrontlineOverlay') || html.includes('vestara-svo-frontline-overlay')) throw new Error('старый экранный Canvas-слой всё ещё используется');
  if (html.includes('__vestaraCaucasusRegions') || html.includes('caucasus-regions-2024.geojson')) throw new Error('в 3D-слое снова подключены спорные регионы');
});

test('2024: SVO overlay follows the real 3D terrain surface', () => {
  const overlay = fs.readFileSync(path.join(root, 'svo-3d-overlay.js'), 'utf8');
  for (const token of ['map.ter.surfaceAt', 'map.ter.heightAt', 'uExag', 'depthTest: true', 'map.sc.add(mesh)']) {
    if (!overlay.includes(token)) throw new Error('в 3D-модуле отсутствует привязка к рельефу: ' + token);
  }
  if (overlay.includes("createElement('canvas')") || overlay.includes('getBoundingClientRect')) {
    throw new Error('SVO по-прежнему рисуется в экранных координатах');
  }
});

test('SVO polygon triangulation handles rectangles, concave shapes, and multipolygons', () => {
  const square = { type: 'Polygon', coordinates: [[[0,0],[2,0],[2,2],[0,2],[0,0]]] };
  const concave = { type: 'Polygon', coordinates: [[[0,0],[2,0],[2,1],[1,1],[1,2],[0,2],[0,0]]] };
  const multi = { type: 'MultiPolygon', coordinates: [
    [[[0,0],[1,0],[1,1],[0,1],[0,0]]],
    [[[2,0],[3,0],[3,1],[2,1],[2,0]]]
  ] };
  const squareMesh = svoOverlay.buildAreaTopology([square], { maxEdge: 10, maxDepth: 0 });
  const concaveMesh = svoOverlay.buildAreaTopology([concave], { maxEdge: 10, maxDepth: 0 });
  const multiMesh = svoOverlay.buildAreaTopology([multi], { maxEdge: 10, maxDepth: 0 });
  if (squareMesh.triangleCount !== 2) throw new Error('прямоугольник должен состоять из двух треугольников');
  if (concaveMesh.triangleCount !== 4) throw new Error('вогнутый контур триангулирован неверно');
  if (multiMesh.triangleCount !== 4) throw new Error('MultiPolygon потерял одну из частей');
  const ribbon = svoOverlay.buildRibbonTopology([[[0,0],[1,1],[2,1]]], 0.02);
  if (ribbon.segmentCount !== 2 || ribbon.indices.length !== 12) throw new Error('геометрия линии фронта построена неверно');
});

test('2024: disputed states are removed while the SVO map remains', () => {
  if(html.includes('function installSvoFrontlineOverlay') || html.includes('vestara-svo-frontline-overlay')) {
    throw new Error('старый Canvas-слой Кавказа остался');
  }
  const geo=JSON.parse(fs.readFileSync(path.join(root,'caucasus-regions-2024.geojson'),'utf8'));
  if(!Array.isArray(geo.features)||geo.features.length!==0) throw new Error('в GeoJSON остались спорные территории');
  const ci=html.indexOf('var CITIES_DATA = {'), ce=html.indexOf('\\n};',ci), cities=html.slice(ci,ce);
  if(/"Abkhazia"|"South Ossetia"|"Transnistria"|Сухум|Цхинвал|Тирасполь/.test(cities)) throw new Error('остались городские маркеры спорных территорий');
  if(!html.includes('var SHOW_2024_OVERLAYS=true')) throw new Error('слой карты СВО выключен');
  if(!html.includes('var OVERLAYS=[]') || !html.includes('var STATE_DEFS=[]')) throw new Error('остались геометрии спорных государств');
  if(!html.includes('function frontFeatures(g)') || !html.includes('function occupiedFeatures(g)')) throw new Error('потерян слой территорий под контролем РФ');
  const lp=html.indexOf('"2024": ["Германия"'), le=html.indexOf(']',lp), playable=html.slice(lp,le);
  if(lp<0 || /Абхазия|Южная Осетия|Приднестровье/.test(playable)) throw new Error('спорные территории доступны в списке стран 2024');
});
test('2024: карта СВО сохраняет геометрию линии контроля', () => {
  if(!html.includes('var FRONT=[') || !html.includes('var FRONT_BORDER=[')) throw new Error('нет встроенной геометрии линии контроля СВО');
  if(!html.includes('var SHOW_2024_OVERLAYS=true')) throw new Error('отрисовка слоя 2024 выключена');
});
test('PWA cache version is bumped for Caucasus map outlines', () => {
  const sw=fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  if(!sw.includes("const CACHE='vestara-v24';")) throw new Error('PWA cache не обновлён до v24');
  if(!sw.includes("'./svo-3d-overlay.js'")) throw new Error('3D-модуль СВО не добавлен в кэш оболочки');
});

process.exit(failed ? 1 : 0);
