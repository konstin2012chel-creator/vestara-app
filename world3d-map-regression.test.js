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
  test('сценарий ' + era + ': публичный API 3D-маркеров зарегистрирован', () => {
    const api = context.VESTARA3D;
    if (!api || typeof api._mk !== 'function' || typeof api._route !== 'function' || typeof api._sty !== 'function') {
      throw new Error('публичный API VESTARA3D неполный');
    }
    if (api._sty({ n: 'Берлин', cn: 'Germany' }, era, 3) !== 'berlin') {
      throw new Error('стиль города не определяется для эпохи ' + era);
    }
  });
}

test('3D-маркеры создают массивы эффектов до запуска анимации', () => {
  if (!world.includes('g.userData.fl=[];for')) throw new Error('массив вспышек маркеров армий не инициализируется');
  if (!world.includes('g.userData.rot=p.map')) throw new Error('массив вращающихся элементов дронов не инициализируется');
  if (!world.includes('r.g.userData.fl.forEach') || !world.includes('d.g.userData.rot.forEach')) {
    throw new Error('анимационный цикл не использует созданные массивы эффектов');
  }
});

test('2D-карта использует исторические контуры и отдельный слой рельефа', () => {
  if (!html.includes("var PAX_RELIEF_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}'")) {
    throw new Error('не найден текущий источник физического рельефа');
  }
  if (!html.includes('function paxReliefAttach(m)') || !html.includes('Рельеф: Esri, USGS, NOAA')) {
    throw new Error('слой рельефа или его атрибуция отсутствуют');
  }
  if (!html.includes('function frontFeatures(g)') || !html.includes('function occupiedFeatures(g)')) {
    throw new Error('локальная геометрия исторических и контрольных территорий отсутствует');
  }
});

test('слои карты имеют правильный порядок и щадящую загрузку рельефа', () => {
  if (!html.includes("pn.style.zIndex = 210") ||
      !html.includes("map.getPane('graticule').style.zIndex = 250") ||
      !html.includes("map.getPane('coastglow').style.zIndex = 300")) {
    throw new Error('неверный порядок слоёв рельефа, сетки и береговой линии');
  }
  if (!html.includes('keepBuffer:3, updateWhenIdle:false')) {
    throw new Error('не найден текущий режим загрузки тайлов рельефа');
  }
});

test('2D-карта по умолчанию, 3D загружается лениво из настроек', () => {
  if (!html.includes('class="vestara-classic-map"')) throw new Error('2D не является картой по умолчанию');
  const iframe = html.match(/<iframe id="vestara3d-map-frame"[^>]*>/);
  if (!iframe || !/data-src="vestara-map-3d\.html(?:\?[^"]*)?"/.test(iframe[0]) || /\ssrc=/.test(iframe[0])) {
    throw new Error('3D iframe не загружается лениво');
  }
  if (!html.includes('name="vestaraMapMode"') || !html.includes('БЕТА-ТЕСТ') || !html.includes('#ff4545')) {
    throw new Error('бета-метка 3D не найдена или не красная');
  }
  if (!html.includes('localStorage.setItem(MAP_MODE_KEY,next)')) throw new Error('режим карты не сохраняется');
});

test('index.html inline JavaScript parses without syntax errors', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (let i = 0; i < scripts.length; i++) {
    const attrs = scripts[i][1] || '';
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    const type = typeMatch ? typeMatch[1].toLowerCase() : '';
    if (type && !/^(text|application)\/(javascript|ecmascript)$/.test(type) && type !== 'module') continue;
    const source = scripts[i][2] || '';
    if (!source.trim()) continue;
    new vm.Script(source, { filename: 'index.inline.' + i + '.js' });
    checked++;
  }
  if (!checked) throw new Error('не найдены встроенные JavaScript-блоки');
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

test('SVO meshes sample terrain heights and update when terrain tiles load', () => {
  let tick = null;
  let terrainLift = 120;

  class MockAttribute {
    constructor(array, itemSize) {
      this.array = array;
      this.itemSize = itemSize;
      this.needsUpdate = false;
    }
  }
  class MockGeometry {
    constructor() {
      this.attributes = {};
      this.index = null;
    }
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
    getAttribute(name) { return this.attributes[name] || null; }
    setIndex(index) { this.index = index; }
    dispose() {}
  }
  class MockMaterial {
    constructor(options) {
      Object.assign(this, options || {});
      this.uniforms = (options && options.uniforms) || {};
    }
    dispose() {}
  }
  class MockMesh {
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
      this.position = { x: 0, y: 0, z: 0 };
      this.userData = {};
    }
  }

  const sampleGeometry = new MockGeometry();
  sampleGeometry.setAttribute('position', new MockAttribute(new Float32Array([0, 0, 0]), 3));
  const sample = new MockMesh(sampleGeometry, new MockMaterial({}));
  const scene = {
    children: [],
    add(mesh) { this.children.push(mesh); },
    remove(mesh) { this.children = this.children.filter(item => item !== mesh); }
  };
  const map = {
    ter: {
      group: { children: [sample] },
      heightVer: 0,
      surfaceAt(lon, mercatorLat) { return terrainLift + lon * 2 + mercatorLat * 3; }
    },
    u: { uExag: { value: 6 } },
    sc: scene
  };
  const fakeWindow = {
    setInterval(callback) { tick = callback; return 1; }
  };

  const state = svoOverlay.install(fakeWindow, map);
  const square = { type: 'Polygon', coordinates: [[[0,0],[0.1,0],[0.1,0.1],[0,0.1],[0,0]]] };
  const frontline = [[[0,0],[0.1,0.1]]];
  svoOverlay.setData(fakeWindow, map, {
    areas: [square],
    frontlines: frontline,
    version: 1,
    phase: 0,
    year: 2024
  });

  if (scene.children.length !== 3) throw new Error('ожидались заливка, тёмная обводка и линия фронта');
  if (!state.fill || !state.frontLine) throw new Error('3D-геометрия территории не создана');
  if (state.fill.mesh.material.depthTest !== true || state.fill.mesh.material.depthWrite !== false) {
    throw new Error('материал заливки должен учитывать рельеф и не перекрывать глубину карты');
  }

  const position = state.fill.mesh.geometry.getAttribute('position').array;
  const expectedHeight = map.ter.surfaceAt(position[0], position[2]) + 2;
  if (Math.abs(position[1] - expectedHeight) > 0.01) {
    throw new Error('вершина заливки не получила высоту поверхности terrain');
  }

  map.u.uExag.value = 9;
  terrainLift = 320;
  map.ter.heightVer = 4;
  if (typeof tick !== 'function') throw new Error('не создан цикл обновления рельефа');
  tick();

  const updated = state.fill.mesh.geometry.getAttribute('position').array;
  const expectedUpdatedHeight = map.ter.surfaceAt(updated[0], updated[2]) + 2;
  if (Math.abs(updated[1] - expectedUpdatedHeight) > 0.01) {
    throw new Error('геометрия не обновила высоту после загрузки новых DEM-тайлов');
  }
  if (state.fill.mesh.material.uniforms.uExag.value !== 9) {
    throw new Error('слой не синхронизирует вертикальное преувеличение карты');
  }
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
test('PWA cache version includes the terrain-aware SVO overlay', () => {
  const sw=fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  if(!sw.includes("const CACHE='vestara-v24';")) throw new Error('PWA cache не обновлён до v24');
  if(!sw.includes("'./svo-3d-overlay.js'")) throw new Error('3D-модуль СВО не добавлен в кэш оболочки');
});

process.exit(failed ? 1 : 0);
