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

test('3D-мир предоставляет актуальный API городов и маршрутов', () => {
  const api=context.VESTARA3D;
  if(!api||typeof api._mk!=='function'||typeof api._route!=='function'||typeof api._sty!=='function'||typeof api.rebuild!=='function') {
    throw new Error('неполный API VESTARA3D');
  }
  const route=api._route({lat:52.52,lng:13.405},{lat:48.137,lng:11.576},'regression-route');
  if(!route||!Array.isArray(route.pts)||route.pts.length<2||!Number.isFinite(route.len)||route.len<=0)throw new Error('маршрут не построен');
  if(typeof api._sty({n:'Berlin',cn:'Germany'},4,3)!=='string')throw new Error('не определён стиль города');
});

test('3D-маркеры и вращающиеся детали инициализируют массивы до цикла рендера', () => {
  if(!world.includes('g.userData.fl=[];'))throw new Error('массив эффектов армии не инициализируется');
  if(!world.includes('g.userData.rot=p.map'))throw new Error('массив роторов дрона не инициализируется');
  if(!world.includes('r.g.userData.fl.forEach'))throw new Error('цикл армейских эффектов не найден');
  if(!world.includes('d.g.userData.rot.forEach'))throw new Error('цикл роторов не найден');
});

test('карта использует штатный физический слой рельефа', () => {
  if(!html.includes("var PAX_RELIEF_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}'")) throw new Error('URL рельефной подложки отсутствует');
  if(!html.includes('paxReliefAttach(map)')) throw new Error('слой рельефа не подключается к карте');
  if(!html.includes('Рельеф: Esri, USGS, NOAA')) throw new Error('нет атрибуции рельефной подложки');
});

test('рельефная подложка находится под границами и использует щадящую загрузку', () => {
  if(!html.includes('pn.style.zIndex = 210')||!html.includes("map.getPane('graticule').style.zIndex = 250")||!html.includes("map.getPane('coastglow').style.zIndex = 300")) throw new Error('неверный порядок рельефа, сетки и берегового свечения');
  if(!html.includes('keepBuffer:3, updateWhenIdle:false')) throw new Error('неверные настройки загрузки рельефных тайлов');
});

test('2D-карта по умолчанию, 3D доступна в настройках как бета', () => {
  if (!html.includes('class="vestara-classic-map"')) throw new Error('2D не является картой по умолчанию');
  const iframe = html.match(/<iframe id="vestara3d-map-frame"[^>]*>/);
  if (!iframe || !/data-src="vestara-map-3d\.html(?:\?[^"]*)?"/.test(iframe[0]) || /\ssrc=/.test(iframe[0])) throw new Error('3D iframe не загружается лениво');
  if (!html.includes('name="vestaraMapMode"') || !html.includes('БЕТА-ТЕСТ') || !html.includes('#ff4545')) throw new Error('бета-метка 3D не найдена или не красная');
  if (!html.includes("localStorage.setItem(MAP_MODE_KEY,next)")) throw new Error('режим карты не сохраняется');
});

test('2024: красная линия фронта не передаётся и слой войны выключен', () => {
  if (!html.includes("warsEnabled=scenario!=='2024'")) throw new Error('слой войны должен быть выключен в сценарии 2024');
  if (!html.includes('frontlines:[]')) throw new Error('координаты фронта продолжают передаваться в 3D');
  if (!html.includes('Линии фронта поверх рельефа отключены')) throw new Error('нет явного отключения рисования линии фронта');
  if (html.includes("drawStroke('#ff4b52',3.1)")) throw new Error('найден старый красный stroke фронта');
});

test('2024: три замкнутые территории имеют корректные границы и столицы внутри', () => {
  const bridgeStart=html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd=html.indexOf('</script>',bridgeStart);
  const bridge=html.slice(bridgeStart,bridgeEnd);
  const renderer=fs.readFileSync(path.join(root,'vestara-sovereign-territories.js'),'utf8');
  if(!bridge.includes('caucasus-regions-2024.geojson')) throw new Error('3D мост не загружает общий GeoJSON');
  if(!bridge.includes('VESTARA_SOVEREIGN_TERRITORIES')) throw new Error('3D мост не передаёт геометрию штатному рендереру');
  if(bridge.includes('vestara-svo-frontline-overlay')) throw new Error('остался отдельный экранный Canvas-слой');
  if(!renderer.includes('terrain.paint')||!renderer.includes('map.labels')) throw new Error('нет интеграции с текстурами стран и общими подписями 3D-карты');
  if(!renderer.includes('s: 900')||!renderer.includes('p: 900000 - i'))throw new Error('подписи территорий не используют размер и приоритет обычных стран');
  if(!renderer.includes("k: 'ct'")||!renderer.includes('capital_coordinates'))throw new Error('столицы не добавляются как обычные городские маркеры');
  if(renderer.includes('strokeStyle')||renderer.includes('context.stroke'))throw new Error('3D-рендерер рисует видимую границу территории');
  if(!html.includes('PAX_FILL_ONLY:true'))throw new Error('для трёх территорий не включён режим невидимой границы');
  if(!html.includes('style.stroke=false;style.weight=0;style.opacity=0;style.color=\'transparent\''))throw new Error('2D-полигон сохраняет видимую границу');
  if(!html.includes('fillOpacity: fo'))throw new Error('не найдена стандартная непрозрачность заливки стран');
  if(!html.includes('if(!props.PAX_FILL_ONLY)'))throw new Error('наведение может включить обводку территории');
  if(!renderer.includes('context.globalAlpha = 0.88'))throw new Error('3D-заливка не использует стандартную непрозрачность страны');
  if(!renderer.includes("var hidden = { Abkhazia: true, 'South Ossetia': true }"))throw new Error('Абхазия и Южная Осетия не исключены из 3D beta-карты');
  if(!renderer.includes('properties.name_ru !== \'Абхазия\' && properties.name_ru !== \'Южная Осетия\''))throw new Error('фильтр 3D-карты не учитывает русские названия территорий');
  if(!bridge.includes('geometryContains(feature.geometry,lon,lat)')) throw new Error('клик 3D-карты не передаётся в общий слой стран');
  const geo=JSON.parse(fs.readFileSync(path.join(root,'caucasus-regions-2024.geojson'),'utf8'));
  if(!Array.isArray(geo.features)||geo.features.length!==3) throw new Error('ожидались три полигона');
  const expected=['Абхазия','Южная Осетия','Приднестровье'];
  const expectedColors=['#1f9e6b','#c9623a','#b0457f'];
  geo.features.forEach((f,i)=>{
    const p=f.properties||{},ring=f.geometry&&f.geometry.coordinates&&f.geometry.coordinates[0];
    if(p.name_ru!==expected[i]||p.admin_level!==3||p.boundary!=='administrative'||p.disputed!==true) throw new Error('неверные свойства региона: '+p.name_ru);
    if(p.color!==expectedColors[i])throw new Error('нет отдельного цвета страны: '+p.name_ru);
    if(!Array.isArray(ring)||(i<2?ring.length<100:(ring.length<60||ring.length>120))) throw new Error('неверная детализация геометрии: '+p.name_ru);
    const first=ring[0],last=ring[ring.length-1];
    if(first[0]!==last[0]||first[1]!==last[1]) throw new Error('полигон не замкнут: '+p.name_ru);
    const point=p.capital_coordinates;let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[i],b=ring[j];
      if(((a[1]>point[1])!==(b[1]>point[1]))&&(point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]))inside=!inside;
    }
    if(!inside)throw new Error('координаты столицы вне полигона: '+p.name_ru);
    if(!Array.isArray(p.label_coordinates)||p.label_coordinates.length!==2)throw new Error('нет координат подписи: '+p.name_ru);
  });
  const pmr=geo.features[2].properties;
  if(pmr.source!=='simplified outline along the Dniester, not OSM-derived'||pmr.capital!=='Тирасполь') throw new Error('неверный источник или столица Приднестровья');
  if(pmr.capital_coordinates[0]!==29.6362||pmr.capital_coordinates[1]!==46.8403) throw new Error('неверные координаты Тирасполя');
});

test('столицы трёх государств включены в обычный список городов 2024', () => {
  const cities=html.slice(html.indexOf('var CITIES_DATA'),html.indexOf('for (var c in CITIES_DATA)'));
  for(const name of ['Сухум','Цхинвал','Тирасполь']){
    const start=cities.indexOf('name:"'+name+'"');
    if(start<0)throw new Error('нет города '+name);
    const entry=cities.slice(start,cities.indexOf('}',start)+1);
    if(!entry.includes('capital:true')||!entry.includes('capitalScenarios:["2024"]'))throw new Error('город не настроен как столица 2024: '+name);
  }
  if(cities.includes('столица де-факто'))throw new Error('в подписи города остался суффикс столицы');
});
test('подписи территорий используют общий класс и общий алгоритм коллизий', () => {
  if(!html.includes("className:'country-label'"))throw new Error('не используется общий класс country-label');
  if(!html.includes('props.label_coordinates')||!html.includes('layer.getBounds().getCenter()'))throw new Error('нет общего позиционирования страновых подписей');
  if(!html.includes('pax-label-me'))throw new Error('нет подсветки страны игрока');
  if(!html.includes('pax-label-overlap'))throw new Error('нет общей логики коллизий подписей');
  if(html.includes('PAX_STATE'))throw new Error('осталась специальная ветка рендера PAX_STATE');
  if(!html.includes('font-size: var(--pax-country-label-size, 13px)'))throw new Error('размер страновой подписи изменён');
});
test('три территории зарегистрированы как полноценные игровые страны 2024', () => {
  const names=['Абхазия','Южная Осетия','Приднестровье'];
  const english=['Abkhazia','South Ossetia','Transnistria'];
  const registry=html.slice(html.indexOf('var SCENARIO_PLAYER_COUNTRIES'),html.indexOf('var COUNTRY_COLORS'));
  const flags=html.slice(html.indexOf('PAX_FLAG_CUSTOM='),html.indexOf('function paxSvgUri'));
  const stats=html.slice(html.indexOf('var PAX_SCEN_DEFAULTS'),html.indexOf('function paxRelationsFor'));
  const states=html.slice(html.indexOf('var STATE_DEFS'),html.indexOf('var GEO_KEY'));
  const ensure=html.slice(html.indexOf('function ensureStates()'),html.indexOf('function scheduleGeo'));
  names.forEach((name,i)=>{
    if(!registry.includes(name))throw new Error('нет в списке играбельных стран: '+name);
    if(!flags.includes(name)||!flags.includes(english[i]))throw new Error('нет пользовательского флага: '+name);
    if(!stats.includes(name))throw new Error('нет стартовой экономики: '+name);
    if(!states.includes(name)||!states.includes(english[i]))throw new Error('нет записи в страновом реестре: '+name);
  });
  const flagCodes=['ab','os','pm'];
  const colors=['#1f9e6b','#c9623a','#b0457f'];
  flagCodes.forEach((code,i)=>{
    if(!html.includes('PAX_FLAG_SVG.'+code+'=')||!flags.includes("':'"+code+"'"))throw new Error('нет двухбуквенного кода флага: '+code);
    if(!states.includes("flagCode:'"+code+"'")||!states.includes("color:'"+colors[i]+"'"))throw new Error('в страновом реестре нет кода/цвета: '+code);
  });
  if(!ensure.includes('G.relations=G.relations||{}')||!ensure.includes('G.countryOwners=G.countryOwners||{}')||!ensure.includes('STATE_DEFS.forEach'))throw new Error('старые сохранения не инициализируют отношения и владельцев');
  if(!html.includes("className:'country-label'")||!html.includes('pax-label-me'))throw new Error('2D-подпись не использует общий класс/класс игрока');
  if(!html.includes('paxSovereignStatesPrompt()'))throw new Error('игровые государства не упомянуты в промптах ИИ');
  if(!html.includes("getJson('./caucasus-regions-2024.geojson')"))throw new Error('2D-геометрия не загружается из локального GeoJSON');
});

test('статус Сухума и Цхинвала зависит от исторического сценария', () => {
  if(!html.includes('capitalScenarios:["2024"]')) throw new Error('столицы де-факто не ограничены сценарием 2024');
  if(!html.includes('adminCenterScenarios:["1936","1945"]')) throw new Error('административные центры не настроены для 1936/1945');
  if(!html.includes("city.capitalScenarios.indexOf(scenario) !== -1")) throw new Error('маркер столицы не учитывает эпоху');
  if(!html.includes("city.adminCenterScenarios.indexOf(scenario) !== -1")) throw new Error('административный центр не учитывает эпоху');
});

test('PWA cache version is bumped for Caucasus map outlines', () => {
  const sw=fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  if(!sw.includes("const CACHE='vestara-v22';")) throw new Error('PWA cache не обновлён до v22');
});

process.exit(failed ? 1 : 0);
