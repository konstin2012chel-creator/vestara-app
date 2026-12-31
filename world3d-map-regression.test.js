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

test('2024 СВО: слой боевых действий активен и снимок меняется в декабре', () => {
  if (!html.includes('if(year===2024)return month>=12?1:0;')) throw new Error('не переключается июльский/декабрьский снимок');
  if (!html.includes('warsEnabled=true;') || html.includes("warsEnabled=!(scenario==='2024'&&date<'2024-07')")) throw new Error('слой войны отключён на ранних датах 2024');
  if (!html.includes("frontlines:scenario==='2024'?(FRONTLINES_2024[phase]||[]):[]")) throw new Error('линия фронта не отправляется в 3D-карту');
});

test('3D СВО: линия фронта построена по геометрии DeepState', () => {
  if (!html.includes('vestara-svo-frontline-overlay') || !html.includes('#ff4b52')) throw new Error('нет слоя красной линии фронта');
  const dsStart=map3d.indexOf("DS='")+4, dsEnd=map3d.indexOf("',Ys=Math.PI/180",dsStart);
  if(dsStart<4||dsEnd<0) throw new Error('данные DeepState не найдены');
  const data=JSON.parse(map3d.slice(dsStart,dsEnd));
  ['0','1'].forEach(phase=>{
    const f=data.war&&data.war['2024']&&data.war['2024'][phase];
    if(!f||!Array.isArray(f.fr)||!f.fr.length||!f.b) throw new Error('нет линии или зон для 2024-'+phase);
  });
});

test('3D карта: Абхазия и Южная Осетия имеют отдельные видимые контуры и подписи', () => {
  const bridgeStart=html.indexOf('<script id="vestara3d-map-bridge">');
  const bridgeEnd=html.indexOf('</script>',bridgeStart);
  const bridge=html.slice(bridgeStart,bridgeEnd);
  if(!bridge.includes("name:'АБХАЗИЯ'")||!bridge.includes("name:'ЮЖНАЯ ОСЕТИЯ'")) throw new Error('не найдены подписи обеих территорий');
  if(!bridge.includes('projectGeo')||!bridge.includes("ctx.strokeStyle='rgba(239,211,157,.98)'")) throw new Error('нет проецируемой обводки административных контуров');
  if(!bridge.includes("ctx.fillStyle='rgba(222,194,139,.055)'")) throw new Error('нет мягкой заливки территорий');
  const regionBlock=bridge.slice(bridge.indexOf('var regions=['),bridge.indexOf('];',bridge.indexOf('var regions=[')));
  const polygons=(regionBlock.match(/points:\\[\\[/g)||[]).length;
  if(polygons!==2) throw new Error('ожидались два независимых полигона');
});

test('PWA cache version is bumped for Caucasus map outlines', () => {
  const sw=fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  if(!sw.includes("const CACHE='vestara-v16';")) throw new Error('PWA cache не обновлён до v16');
});

process.exit(failed ? 1 : 0);
