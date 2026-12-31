// Проверка актуального каталога HD-моделей и адаптера V3D.
// Запуск из корня: node world3d-models.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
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
function inspect(object, name) {
  if (!object || typeof object.traverse !== 'function') throw new Error(name + ': модель не является THREE.Group');
  let meshes = 0, triangles = 0;
  object.traverse(node => {
    if (!node.isMesh) return;
    meshes++;
    if (!node.geometry || !node.material) throw new Error(name + ': mesh без geometry/material');
    const position = node.geometry.attributes && node.geometry.attributes.position;
    if (!position || position.count < 3) throw new Error(name + ': у mesh нет вершин');
    triangles += Math.floor(position.count / 3);
  });
  object.updateMatrixWorld(true);
  const bounds = new context.THREE.Box3().setFromObject(object);
  const size = new context.THREE.Vector3();
  bounds.getSize(size);
  if (!meshes || !triangles) throw new Error(name + ': пустая модель');
  if (![size.x, size.y, size.z].every(v => Number.isFinite(v) && v > 0)) throw new Error(name + ': неверные габариты ' + size.toArray());
  return { meshes, triangles };
}

test('HD-каталог загружается и содержит модели всех четырёх эпох', () => {
  const list = context.V3D_HD && context.V3D_HD.list();
  if (!Array.isArray(list) || list.length < 30) throw new Error('неполный V3D_HD.list()');
  for (const era of [1, 2, 3, 4]) if (!list.some(item => item.era === era)) throw new Error('нет моделей эпохи ' + era);
});
test('каждая модель каталога имеет геометрию и треугольники', () => {
  for (const item of context.V3D_HD.list()) {
    const stats = context.V3D_HD.stats(item.id);
    if (!stats || stats.meshes < 1 || stats.tris < 1) throw new Error(item.id + ': пустая геометрия');
  }
});

for (const era of [1, 2, 3, 4]) {
  test('сценарий ' + era + ': пехота', () => inspect(context.V3D.unit('inf', 0x53789a, era), 'infantry ' + era));
  test('сценарий ' + era + ': бронетехника', () => inspect(context.V3D.unit('tank', 0x53789a, era), 'tank ' + era));
  test('сценарий ' + era + ': артиллерия', () => inspect(context.V3D.unit('art', 0x53789a, era), 'artillery ' + era));
  test('сценарий ' + era + ': авиация', () => inspect(context.V3D.plane(era, era === 3 ? 'b' : 'f', 0x53789a), 'plane ' + era));
  test('сценарий ' + era + ': поезд', () => inspect(context.V3D.train(era, 0x53789a), 'train ' + era));
}
test('1914: отдельная модель кавалерии', () => {
  const cavalry = context.V3D_HD.build('cavalry');
  if (cavalry.userData.id !== 'cavalry' || cavalry.userData.era !== 1) throw new Error('нет модели кавалерии 1914');
  inspect(cavalry, 'cavalry');
});
test('2024: дрон и ракета доступны как отдельные модели', () => {
  inspect(context.V3D_HD.build('drone'), 'drone 2024');
  inspect(context.V3D_HD.build('missile'), 'missile 2024');
});
test('адаптер V3D и 3D-мир подключены к странице', () => {
  if (!context.V3D || typeof context.V3D.unit !== 'function' || typeof context.V3D.train !== 'function') throw new Error('адаптер V3D не загружен');
  if (!context.VESTARA3D || typeof context.VESTARA3D._mk !== 'function') throw new Error('3D-мир не загрузил API городов');
  if (!html.includes('vehicles3d.js')) throw new Error('vehicles3d.js не подключён в index.html');
});
test('изменённый PWA-кэш имеет новую версию', () =>
  fs.readFileSync(path.join(root, 'sw.js'), 'utf8').includes("const CACHE='vestara-v22';")
);

process.exit(failed ? 1 : 0);
