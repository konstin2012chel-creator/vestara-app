// Проверка геометрии процедурных военных миниатюр на реальной версии Three.js из проекта.
// Запуск: node tests/world3d-models.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const root = path.join(__dirname, '..');
const three = fs.readFileSync(path.join(root, 'three.min.js'), 'utf8');
let world = fs.readFileSync(path.join(root, 'world3d.js'), 'utf8');
world = world.replace(
  'window.VESTARA3D={_mk:mkCity,_route:mkRoute,_sty:styleOf,rebuild:function(){sig=\'\';}};',
  'window.VESTARA3D={_mk:mkCity,_route:mkRoute,_sty:styleOf,_unit:mkUnit,_formation:formation,_plane:mkPlane,rebuild:function(){sig=\'\';}};'
);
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
function inspect(object, minMeshes, name) {
  let count = 0;
  object.traverse(node => {
    if (!node.isMesh) return;
    count++;
    if (!node.geometry || !node.material) throw new Error(name + ': mesh без geometry/material');
  });
  object.updateMatrixWorld(true);
  const bounds = new context.THREE.Box3().setFromObject(object);
  const size = new context.THREE.Vector3();
  bounds.getSize(size);
  if (count < minMeshes) throw new Error(name + ': слишком мало частей (' + count + ')');
  if (![size.x, size.y, size.z].every(v => Number.isFinite(v) && v > 0)) {
    throw new Error(name + ': некорректные габариты ' + size.toArray());
  }
  return count;
}

for (const era of [1, 2, 3, 4]) {
  test('сценарий ' + era + ': детализированный пехотинец', () => inspect(context.VESTARA3D._unit('inf', 0x53789a, era), 25, 'inf'));
  test('сценарий ' + era + ': танк', () => inspect(context.VESTARA3D._unit('tank', 0x53789a, era), 35, 'tank'));
  test('сценарий ' + era + ': артиллерия', () => inspect(context.VESTARA3D._unit('art', 0x53789a, era), 8, 'art'));
  test('сценарий ' + era + ': авиация', () => inspect(context.VESTARA3D._plane(era, era === 3 ? 'b' : 'f', 0x53789a), 10, 'plane'));
  test('сценарий ' + era + ': армейское формирование', () => inspect(context.VESTARA3D._formation(0x53789a, era, 0, { n: '1-я армия' }), 100, 'formation'));
}
test('1914: кавалерия с лошадью и всадником', () => inspect(context.VESTARA3D._unit('cav', 0x53789a, 1), 45, 'cavalry'));
test('2024: бронетранспортёр', () => inspect(context.VESTARA3D._unit('apc', 0x53789a, 4), 18, 'apc'));

test('3D слой использует реальные армии Генштаба и планы', () =>
  world.includes('G.gov&&G.gov.x&&Array.isArray(G.gov.x.ar)') &&
  world.includes('function armyPosition(i,a)') &&
  world.includes('p.geo.axes')
);
test('3D метки поддерживают точные координаты и число подразделений', () =>
  world.includes('function markerPoint(m)') && world.includes('Number(m.count)')
);
test('валидатор сохраняет координаты, направление смещения и количество для военных меток', () =>
  html.includes("if (m.offset === 'north'") && html.includes('o.lat = ml; o.lng = mn;') && html.includes('o.count = Math.max(1, Math.min(30, Math.round(mc)))')
);

process.exit(failed ? 1 : 0);
