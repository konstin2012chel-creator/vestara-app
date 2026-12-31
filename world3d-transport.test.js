// Проверка исторических наборов транспорта и адаптера V3D.
// Запуск из корня: node world3d-transport.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = __dirname;
const three = fs.readFileSync(path.join(root, 'three.min.js'), 'utf8');
const vehicles = fs.readFileSync(path.join(root, 'vehicles3d.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world3d.js'), 'utf8');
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
vm.runInContext(vehicles, context, { filename: 'vehicles3d.js' });
vm.runInContext(world, context, { filename: 'world3d.js' });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.message); }
}
function inspect(model, name) {
  if (!model || !model.isGroup || !model.children.length) throw new Error(name + ': пустая модель');
  let meshes = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    meshes++;
    if (!node.geometry || !node.material) throw new Error(name + ': mesh без геометрии или материала');
  });
  if (!meshes) throw new Error(name + ': нет mesh');
  return model.userData.kind;
}

const api = context.V3D;
const catalog = context.V3D_HD.list();
const expected = {
  1: ['wagon','carriage','truck1914','van1914','steamTrain','infantry1914','cavalry','artillery1914','biplane'],
  2: ['car1936','houseBrick','apartment'],
  3: ['truck1945','van1945','steamTrain1945','infantry1945','artillery1945','tank1945','fighter','bomber'],
  4: ['carModern','truckModern','modernTrain','infantryModern','tankModern','airliner','jetFighter','drone','missile','modernBlock']
};
for (const era of [1, 2, 3, 4]) {
  test('сценарий ' + era + ': каталог содержит соответствующие модели', () => {
    const available = catalog.filter(item => item.era === era).map(item => item.id);
    for (const id of expected[era]) if (!available.includes(id)) throw new Error('нет модели ' + id + ' в эпохе ' + era);
  });
  test('сценарий ' + era + ': все транспортные модели эпохи собираются', () => {
    for (const item of catalog.filter(x => x.era === era && ['transport','rail'].includes(x.cat))) {
      const model = context.V3D_HD.build(item.id);
      inspect(model, item.id);
      const stats = context.V3D_HD.stats(item.id);
      if (stats.tris < 1) throw new Error(item.id + ': нулевая геометрия');
    }
  });
  test('сценарий ' + era + ': адаптер возвращает поезд своей эпохи', () => {
    const train = api.train(era, 0x536b83);
    const kind = inspect(train, 'train ' + era);
    if (kind !== (era === 4 ? 'modernTrain' : 'steamTrain')) throw new Error('неверный поезд: ' + kind);
  });
  test('сценарий ' + era + ': адаптер возвращает авиацию', () => {
    const plane = api.plane(era, era === 4 ? 'c' : (era === 3 ? 'b' : 'f'), 0x536b83);
    const kind = inspect(plane, 'plane ' + era);
    const allowed = era === 1 ? ['biplane'] : era === 4 ? ['airliner'] : ['fighter','bomber'];
    if (!allowed.includes(kind)) throw new Error('неверный тип самолёта: ' + kind);
  });
}
test('конная повозка использует модель wagon', () => {
  if (inspect(api.cart(0x8a6a4a), 'cart') !== 'wagon') throw new Error('адаптер повозки сломан');
});
test('современный и ранний грузовики доступны в каталоге', () => {
  for (const id of ['truck1914','truck1945','truckModern']) {
    const model = context.V3D_HD.build(id);
    inspect(model, id);
  }
});
test('world3d.js использует совместимый адаптер V3D', () => {
  if (!context.VESTARA3D || typeof context.VESTARA3D._mk !== 'function') throw new Error('не загружен 3D-мир');
  if (!context.V3D || typeof context.V3D.car !== 'function') throw new Error('не загружен адаптер техники');
});

process.exit(failed ? 1 : 0);
