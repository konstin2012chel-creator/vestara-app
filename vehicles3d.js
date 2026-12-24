/* ============================================================================
   VESTARA — 3D-модели техники (HD-версия, v2.0)
   ----------------------------------------------------------------------------
   Файл заменяет прежний vehicles3d.js. Раздел 1–5 — библиотека HD-моделей
   (ядро, транспорт, армия, город, каталог V3D_HD), в конце — адаптер,
   который выставляет window.V3D с ТЕМИ ЖЕ сигнатурами, что и старая версия:
     V3D.car(c) · V3D.cart(c) · V3D.train(e, c) · V3D.plane(e, kind, c) · V3D.unit(k, c, e)
   и сохраняет соглашения world3d.js: userData.wh — колёса (вращение Y),
   userData.pr — винт (вращение X). Модели отдаются СВЕЖИМИ на каждый вызов,
   вешаются в сцену самим world3d.js. Эпоха/цвет — как раньше.
   Оригинальный файл: vehicles3d-old.js (в 3d-studio и в исходном ZIP).
   ========================================================================== */

/* ===== part1-core.js ===== */
/* ============================================================================
   VESTARA · HD 3D-модели, версия 2 (витрина)
   ----------------------------------------------------------------------------
   Отдельная библиотека. Ничего в игре не меняет и ни от чего в игре не зависит:
   нужен только three.min.js (r128), который уже лежит в проекте.

   Система координат — как в игре (world3d.js / vehicles3d.js):
     · Z вверх, земля на z = 0;
     · модель смотрит в +X (вперёд по ходу движения);
     · колёса вращаются вокруг оси Y  →  userData.wh = [меши колёс];
     · винт самолёта вокруг оси X     →  userData.pr = меш винта;
     · винты дрона вокруг оси Z       →  userData.rot = [меши];
     · огни/вспышки                  →  userData.led, userData.fl.

   Каждая модель собирается из десятков и сотен деталей и склеивается
   в 3–5 мешей по материалу (матовый, краска, металл, стекло, огонь),
   поэтому нагрузка на видеокарту остаётся малой.
   ========================================================================== */
(function (global) {
'use strict';

var T = global.THREE;
if (!T) { global.V3D_HD = null; return; }

var PI = Math.PI, HALF = PI / 2, TAU = PI * 2;
var VERSION = '2.0.0';

/* ---------------------------------------------------------------- материалы */
var MATS = null;
function materials() {
  if (MATS) return MATS;
  function std(o) { return new T.MeshStandardMaterial(o); }
  MATS = {
    m: std({ vertexColors: true, roughness: 0.88, metalness: 0.02 }),                    // матовое: дерево, ткань, резина, камень
    p: std({ vertexColors: true, roughness: 0.42, metalness: 0.18 }),                    // краска: кузова, обшивка
    t: std({ vertexColors: true, roughness: 0.30, metalness: 0.85 }),                    // металл: стволы, рельсы, детали
    g: std({ vertexColors: true, roughness: 0.06, metalness: 0.10, transparent: true,
             opacity: 0.42, side: T.DoubleSide }),                                      // стекло
    e: new T.MeshBasicMaterial({ vertexColors: true }),                                  // огни, фары, пламя
    f: std({ vertexColors: true, roughness: 0.95, metalness: 0.0, side: T.DoubleSide }), // ткань, брезент, флаги
    /* отдельные материалы для города — каждый со своей «поверхностью» */
    w: std({ vertexColors: true, roughness: 0.95, metalness: 0.0 }),                     // стены: штукатурка, брёвна, кирпич
    r: std({ vertexColors: true, roughness: 0.72, metalness: 0.08 }),                    // кровля: дранка, жесть, черепица
    d: std({ vertexColors: true, roughness: 0.70, metalness: 0.0 }),                     // дерево: двери, рамы, забор
    k: std({ vertexColors: true, roughness: 0.92, metalness: 0.0 }),                     // камень: фундамент, крыльцо, мостовая
    l: std({ vertexColors: true, roughness: 0.22, metalness: 0.35, transparent: true, opacity: 0.62 }) // окна домов
  };
  MATS.g.depthWrite = false;
  MATS.e.toneMapped = false;
  return MATS;
}

/* ---------------------------------------------------------------- утилиты цветов */
var _c = new T.Color();
var LIN = true;                       // переводить цвета в линейное пространство (r128 + sRGB-кодирование)
function toLin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function rgb(hex) {
  if (typeof hex !== 'number' && hex && hex.length === 3) return hex;      // уже готовый [r,g,b]
  _c.set(hex);
  return LIN ? [toLin(_c.r), toLin(_c.g), toLin(_c.b)] : [_c.r, _c.g, _c.b];
}
function lin3(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
function shade(hex, k) { var c = lin3(hex); return [c[0] * k, c[1] * k, c[2] * k]; }
function mix(a, b, k) {
  var x = lin3(a), y = lin3(b);
  return [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
}

/* ---------------------------------------------------------------- строитель */
function B() { this.L = []; this.M = new T.Matrix4(); this._st = []; }

/* подсборка: сдвиг/поворот всего, что добавлено внутри fn */
B.prototype.at = function (x, y, z, rx, ry, rz, fn) {
  var m = new T.Matrix4();
  m.compose(new T.Vector3(x || 0, y || 0, z || 0),
            new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'XYZ')),
            new T.Vector3(1, 1, 1));
  this._st.push(this.M);
  this.M = this.M.clone().multiply(m);
  fn(this);
  this.M = this._st.pop();
  return this;
};
B.prototype.push = function (x, y, z, rx, ry, rz) {
  var m = new T.Matrix4();
  m.compose(new T.Vector3(x || 0, y || 0, z || 0),
            new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'XYZ')),
            new T.Vector3(1, 1, 1));
  this._st.push(this.M);
  this.M = this.M.clone().multiply(m);
  return this;
};
B.prototype.pop = function () { this.M = this._st.pop(); return this; };

/* добавить готовую геометрию */
B.prototype.add = function (geo, col, cls) {
  var g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(this.M);
  if (!g.attributes.normal) g.computeVertexNormals();
  this.L.push({ g: g, c: typeof col === 'number' ? rgb(col) : col, k: cls || 'm' });
  return this;
};

var _o = new T.Object3D();
function TRS(x, y, z, rx, ry, rz, sx, sy, sz) {
  _o.position.set(x || 0, y || 0, z || 0);
  _o.rotation.set(rx || 0, ry || 0, rz || 0, 'XYZ');
  _o.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
  _o.updateMatrix();
  return _o.matrix;
}

/* коробка: центр (x,y,z), размеры по осям (lx,ly,lz) */
B.prototype.box = function (x, y, z, lx, ly, lz, col, cls, rx, ry, rz) {
  var g = new T.BoxGeometry(lx, ly, lz);
  g.applyMatrix4(TRS(x, y, z, rx, ry, rz));
  return this.add(g, col, cls);
};
/* коробка по нижнему краю z (удобно для зданий и кузовов) */
B.prototype.box0 = function (x, y, z0, lx, ly, lz, col, cls) {
  return this.box(x, y, z0 + lz / 2, lx, ly, lz, col, cls);
};
/* цилиндр/конус вдоль оси axis ('x'|'y'|'z'), центр в (x,y,z) */
B.prototype.cyl = function (x, y, z, r1, r2, h, col, cls, axis, seg) {
  /* в three ось цилиндра — Y. Модель живёт в Z-up, поэтому по умолчанию ось 'z'. */
  var g = new T.CylinderGeometry(r1, r2, h, seg || 14);
  if (axis === 'x') g.rotateZ(-HALF);        // Y → +X
  else if (axis === 'y') { /* без поворота: Y уже вдоль Y — оси, колёса, торцы стен */ }
  else g.rotateX(HALF);                      // Y → +Z (стойки, трубы, башни)
  g.translate(x, y, z);
  return this.add(g, col, cls);
};
B.prototype.cone = function (x, y, z, r, h, col, cls, axis, seg) {
  var g = new T.ConeGeometry(r, h, seg || 14);
  if (axis === 'x') g.rotateZ(-HALF);
  else if (axis === 'y') { /* Y уже вдоль Y */ }
  else g.rotateX(HALF);
  g.translate(x, y, z);
  return this.add(g, col, cls);
};
/* шар, можно сплющивать по осям */
B.prototype.sph = function (x, y, z, rx, ry, rz, col, cls, seg) {
  var g = new T.SphereGeometry(1, seg || 14, Math.max(6, ((seg || 14) * 0.75) | 0));
  g.applyMatrix4(TRS(x, y, z, 0, 0, 0, rx, ry, rz));
  return this.add(g, col, cls);
};
/* тор (бублик): ось вдоль axis */
B.prototype.tor = function (x, y, z, R, r, col, cls, axis, seg, arc) {
  var g = new T.TorusGeometry(R, r, 8, seg || 18, arc === undefined ? TAU : arc);
  if (axis === 'y') g.rotateX(HALF);
  else if (axis === 'x') g.rotateY(HALF);
  g.translate(x, y, z);
  return this.add(g, col, cls);
};
/* конус/цилиндр между двумя точками — ноги, спицы, тяги, стволы, расчалки */
B.prototype.limb = function (x0, y0, z0, x1, y1, z1, r0, r1, col, cls, seg) {
  var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  var len = Math.hypot(dx, dy, dz) || 1e-4;
  var g = new T.CylinderGeometry(r1, r0, len, seg || 8);
  var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
  var m = new T.Matrix4().compose(new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new T.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return this.add(g, col, cls);
};
/* трубка по точкам — поводья, тросы, поручни, выхлоп, рессоры */
B.prototype.tube = function (pts, r, col, cls, seg, rad) {
  var v = pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
  var cur = new T.CatmullRomCurve3(v);
  var g = new T.TubeGeometry(cur, seg || Math.max(6, pts.length * 4), r, rad || 6, false);
  return this.add(g, col, cls);
};
/* тело вращения: profile = [[радиус, высота], ...], ось вдоль axis */
B.prototype.lathe = function (x, y, z, prof, col, cls, axis, seg) {
  var pts = prof.map(function (p) { return new T.Vector2(p[0], p[1]); });
  var g = new T.LatheGeometry(pts, seg || 16);
  if (axis === 'x') g.rotateZ(-HALF);        // Y → +X
  else if (axis === 'y') { /* без поворота */ }
  else g.rotateX(HALF);                      // Y → +Z (главы, трубы, купола)
  g.translate(x, y, z);
  return this.add(g, col, cls);
};
/* выдавливание плоского контура: pts2d — в плоскости XY, выдавливается по +Z на depth */
B.prototype.ext = function (pts, depth, col, cls, x, y, z, rx, ry, rz, bevel) {
  var s = new T.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  var bev = bevel === undefined ? 0 : bevel;      // фаска выключена: она раздувала контуры и «ломала» тонкие детали
  var g = new T.ExtrudeGeometry(s, {
    depth: depth, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6
  });
  g.applyMatrix4(TRS(x, y, z, rx, ry, rz));
  return this.add(g, col, cls);
};
/* пластина в плоскости XZ (профиль сбоку), толщина по Y — борта, крылья, щиты */
B.prototype.plateXZ = function (pts, thick, col, cls, x, y, z, bevel) {
  /* контур задан как [x,z]; строим в XY, затем кладём: X→X, Y→Z, выдавливание → -Y */
  var g0 = new T.Shape();
  g0.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) g0.lineTo(pts[i][0], pts[i][1]);
  g0.closePath();
  var bev = bevel === undefined ? 0 : bevel;
  var g = new T.ExtrudeGeometry(g0, {
    depth: thick, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6
  });
  /* X,Y контура → X,Z (Y→Z), выдавливание → -Y; затем центрируем по y */
  g.rotateX(HALF);
  g.translate(x, y + thick / 2, z);
  return this.add(g, col, cls);
};
/* пластина в плоскости XY (вид сверху), толщина по Z — крылья, платформы */
B.prototype.plateXY = function (pts, thick, col, cls, x, y, z, bevel) {
  var g0 = new T.Shape();
  g0.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) g0.lineTo(pts[i][0], pts[i][1]);
  g0.closePath();
  var bev = bevel === undefined ? 0 : bevel;
  var g = new T.ExtrudeGeometry(g0, {
    depth: thick, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6
  });
  g.translate(x, y, z - thick / 2);
  return this.add(g, col, cls);
};

/* луковичная глава: плавное расширение от шеи и острое навершие.
   z0 — низ, h — высота, R — наибольший радиус. */
B.prototype.onion = function (x, y, z0, h, R, col, cls, seg) {
  var prof = [[0.50, 0], [0.64, 0.05], [0.80, 0.13], [0.93, 0.23], [1.00, 0.34], [0.99, 0.45], [0.90, 0.56],
              [0.72, 0.67], [0.50, 0.77], [0.30, 0.86], [0.15, 0.93], [0.06, 0.98], [0, 1]];
  return this.lathe(x, y, z0, prof.map(function (p) { return [p[0] * R, p[1] * h]; }), col, cls || 'p', 'z', seg || 20);
};
/* четырёхскатный шатёр на квадратном основании: низ z0, размер w, высота h */
B.prototype.spire4 = function (x, y, z0, w, h, col, cls) {
  var g = new T.ConeGeometry(w / Math.SQRT2, h, 4, 1);
  g.rotateX(HALF);                         // ось конуса Y → Z (вверх)
  g.rotateZ(PI / 4);                       // грани основания параллельны осям X/Y
  g.translate(x, y, z0 + h / 2);           // основание на z0, вершина на z0+h
  return this.add(g, col, cls || 'r');
};
/* восьмигранный шатёр: низ z0, диаметр d, высота h, верхний радиус rt */
B.prototype.spire8 = function (x, y, z0, d, h, col, cls, rt) {
  var r = d / 2, t = rt === undefined ? 0 : rt;
  var prof = t > 0 ? [[r, 0], [t, h]] : [[r, 0], [0, h]];
  var g = new T.LatheGeometry(prof.map(function (p) { return new T.Vector2(p[0], p[1]); }), 8, PI / 8);
  g.rotateX(HALF);                           // ось вращения Y → Z
  g.translate(x, y, z0);
  return this.add(g, col, cls || 'r');
};
/* двускатная призма крыши: конёк вдоль X, низ на z0, длина lx, ширина ly, подъём h */
B.prototype.gable = function (x, y, z0, lx, ly, h, col, cls) {
  return this.plateXZ([[-ly / 2, 0], [0, h], [ly / 2, 0]], lx, col, cls || 'r', x, y, z0);
};
/* четырёхскатная (вальмовая) крыша: основание lx×ly на z0, конёк вдоль X длиной ridge, высота h */
B.prototype.hip = function (x, y, z0, lx, ly, ridge, h, col, cls) {
  var hw = ly / 2, hl = lx / 2, rl = Math.max(0, ridge / 2);
  /* два ската-трапеции и два треугольника, из четырёхугольников */
  var v = [
    /* передний скат (+Y) */ -hl, hw, 0, hl, hw, 0, rl, 0, h, -rl, 0, h,
    /* задний скат (−Y) */ hl, -hw, 0, -hl, -hw, 0, -rl, 0, h, rl, 0, h,
    /* торец +X */ hl, hw, 0, hl, -hw, 0, rl, 0, h, rl, 0, h,
    /* торец −X */ -hl, -hw, 0, -hl, hw, 0, -rl, 0, h, -rl, 0, h
  ];
  var pos = [], i;
  for (i = 0; i < v.length; i += 12) {
    var q = v.slice(i, i + 12);
    pos.push(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8]);
    pos.push(q[0], q[1], q[2], q[6], q[7], q[8], q[9], q[10], q[11]);
  }
  var g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  /* из XY-плоскости (вид сверху) в Z-up: x→x, y→y, h→z уже так и есть */
  g.translate(x, y, z0);
  return this.add(g, col, cls || 'r');
};

/* собрать всё в группу мешей */
B.prototype.done = function (opts) {
  var by = {}, order = ['m', 'p', 't', 'f', 'g', 'e', 'w', 'r', 'd', 'k', 'l'];
  this.L.forEach(function (p) { (by[p.k] || (by[p.k] = [])).push(p); });
  var mats = materials(), group = new T.Group(), tris = 0;
  order.forEach(function (k) {
    var list = by[k];
    if (!list || !list.length) return;
    var n = 0, i;
    for (i = 0; i < list.length; i++) n += list[i].g.attributes.position.count;
    var P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), o = 0;
    for (i = 0; i < list.length; i++) {
      var g = list[i].g, pa = g.attributes.position, na = g.attributes.normal, col = list[i].c;
      for (var j = 0; j < pa.count; j++) {
        P[o] = pa.getX(j); P[o + 1] = pa.getY(j); P[o + 2] = pa.getZ(j);
        N[o] = na.getX(j); N[o + 1] = na.getY(j); N[o + 2] = na.getZ(j);
        C[o] = col[0]; C[o + 1] = col[1]; C[o + 2] = col[2];
        o += 3;
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(P, 3));
    geo.setAttribute('normal', new T.BufferAttribute(N, 3));
    geo.setAttribute('color', new T.BufferAttribute(C, 3));
    geo.computeBoundingSphere();
    var mat = mats[k] || mats.m;
    var mesh = new T.Mesh(geo, mat);
    mesh.castShadow = (k !== 'g' && k !== 'e' && k !== 'l');
    mesh.receiveShadow = (k !== 'g' && k !== 'e');
    mesh.name = 'hd-' + k;
    group.add(mesh);
    tris += n / 3;
  });
  group.userData.tris = Math.round(tris);
  if (opts) for (var q in opts) group.userData[q] = opts[q];
  return group;
};

/* ---------------------------------------------------------------- колёса */
/* Отдельный вращающийся узел: обод + шина/покрышка + спицы + ступица.
   Ось вращения — Y, как требует world3d.js (rotation.y += …). */
function wheelNode(R, width, opt) {
  opt = opt || {};
  var b = new B();
  var spokes = opt.spokes === undefined ? 10 : opt.spokes;
  var rim = opt.rim === undefined ? 0x6b4a2b : opt.rim;
  var tyre = opt.tyre === undefined ? 0x1c1c1c : opt.tyre;
  var hub = opt.hub === undefined ? 0x3a3a3a : opt.hub;
  var wood = !!opt.wood;
  if (wood) {
    /* деревянное колесо: обод-тор, железная шина, деревянные спицы, ступица с втулкой */
    b.tor(0, 0, 0, R - width * 0.28, width * 0.30, rim, 'm', 'y', 22);
    b.tor(0, 0, 0, R, width * 0.14, tyre, 't', 'y', 24);
    for (var i = 0; i < spokes; i++) {
      var a = i / spokes * TAU, ca = Math.cos(a), sa = Math.sin(a);
      b.limb(ca * R * 0.16, 0, sa * R * 0.16, ca * (R - width * 0.34), 0, sa * (R - width * 0.34),
             width * 0.13, width * 0.09, rim, 'm', 6);
    }
    b.cyl(0, 0, 0, R * 0.17, R * 0.17, width * 1.7, hub, 'm', 'y', 12);
    b.cyl(0, 0, 0, R * 0.09, R * 0.09, width * 2.0, tyre, 't', 'y', 10);
  } else {
    /* автомобильное колесо: покрышка с протектором, диск, ступица, болты */
    b.cyl(0, 0, 0, R, R, width, tyre, 'm', 'y', 22);
    b.cyl(0, 0, 0, R * 0.995, R * 0.995, width * 0.55, shade(tyre, 0.72), 'm', 'y', 22);
    b.cyl(0, 0, 0, R * 0.62, R * 0.62, width * 1.04, rim, 'p', 'y', 18);
    b.cyl(0, 0, 0, R * 0.30, R * 0.30, width * 1.16, hub, 't', 'y', 12);
    var n = spokes || 5;
    for (var k = 0; k < n; k++) {
      var a2 = k / n * TAU, c2 = Math.cos(a2), s2 = Math.sin(a2);
      b.box(c2 * R * 0.40, 0, s2 * R * 0.40, R * 0.30, width * 1.06, R * 0.13, shade(rim, 0.82), 't', 0, -a2, 0);
    }
    /* протектор: невысокие грунтозацепы по окружности */
    if (opt.tread) {
      var nt = opt.tread;
      for (var t = 0; t < nt; t++) {
        var a3 = t / nt * TAU;
        b.box(Math.cos(a3) * R * 0.99, 0, Math.sin(a3) * R * 0.99, R * 0.10, width * 0.92, R * 0.07, shade(tyre, 0.85), 'm', 0, -a3, 0);
      }
    }
  }
  var g = b.done();
  g.userData.r = R;
  if (opt.treadLugs) g.traverse(function (o) { if (o.isMesh) o.userData.noBound = 1; });
  return g;
}

/* поставить колесо в группу: x,y,z — центр, side = ±1 (вылет по Y) */
function putWheel(group, list, x, y, z, R, width, opt) {
  var w = wheelNode(R, width, opt);
  w.position.set(x, y, z);
  group.add(w);
  if (list) list.push(w);
  return w;
}

/* ось с рессорами между колёсами */
function axle(b, x, z, halfW, R, col, cls) {
  b.cyl(x, 0, z, R * 0.13, R * 0.13, halfW * 2, col, cls || 't', 'y', 8);
}

/* ---------------------------------------------------------------- мелочи */
/* заклёпки по линии */
function rivets(b, x0, y0, z0, x1, y1, z1, n, r, col) {
  for (var i = 0; i <= n; i++) {
    var t = n ? i / n : 0;
    b.sph(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, r, r, r, col, 't', 6);
  }
}
/* ряд окон вдоль борта: x от x0 до x1, на высоте z, сторона side (±1 по Y) */
function windowRow(b, x0, x1, y, z, n, w, h, colGlass, colFrame, side) {
  for (var i = 0; i < n; i++) {
    var x = x0 + (n === 1 ? 0 : (x1 - x0) * i / (n - 1));
    b.box(x, y, z, w, 0.04, h, colGlass, 'g');
    b.box(x, y - side * 0.01, z + h / 2 + 0.03, w + 0.07, 0.07, 0.06, colFrame, 'm');
    b.box(x, y - side * 0.01, z - h / 2 - 0.03, w + 0.07, 0.07, 0.06, colFrame, 'm');
    b.box(x - w / 2 - 0.03, y - side * 0.01, z, 0.06, 0.07, h + 0.06, colFrame, 'm');
    b.box(x + w / 2 + 0.03, y - side * 0.01, z, 0.06, 0.07, h + 0.06, colFrame, 'm');
  }
}
/* доски: поверхность из n досок вдоль X */
function planks(b, x, y, z, len, wid, n, thick, col, cls) {
  var pw = wid / n;
  for (var i = 0; i < n; i++) {
    var yy = y - wid / 2 + pw * (i + 0.5);
    b.box(x, yy, z, len, pw * 0.94, thick, shade(col, 0.92 + (i % 3) * 0.07), cls || 'm');
  }
}

/* кирпичная кладка: тёмные швы и светлые кирпичи на вертикальной стене вдоль X (side ±1 по Y) */
function brickRows(b, x, y, z0, len, h, side, colA, colB, course, brick) {
  course = course || 0.26; brick = brick || 0.52;
  var rows = Math.floor(h / course), i, j;
  for (i = 0; i < rows; i++) {
    var z = z0 + course * (i + 0.5), off = (i % 2) * brick / 2;
    b.box(x, y, z0 + course * i, len, 0.03, 0.035, colB, 'w');                    // горизонтальный шов
    var n = Math.floor((len - off) / brick);
    for (j = 0; j <= n; j++) {
      var xx = x - len / 2 + off + j * brick;
      if (xx > x + len / 2 - 0.05) continue;
      b.box(xx, y, z, brick * 0.90, 0.05, course * 0.84, shade(colA, 0.90 + ((i * 7 + j * 3) % 5) * 0.05), 'w');
    }
  }
}
/* черепица/дранка: ряды плашек на скате крыши вдоль X (ширина) и Y (длина ската) */
function tiles(b, x, y, z0, lenX, lenY, n, col) {
  for (var i = 0; i < n; i++) {
    b.box(x, y - lenY / 2 + lenY * (i + 0.5) / n, z0, lenX, lenY / n * 0.92, 0.07, shade(col, 0.88 + (i % 3) * 0.07), 'r');
  }
}

function endBrickRows(b, x, y, z0, lenY, h, side, colA, colB, course, brick) {
  course = course || 0.26; brick = brick || 0.52;
  var rows = Math.floor(h / course), i, j;
  for (i = 0; i < rows; i++) {
    var z = z0 + course * (i + 0.5), off = (i % 2) * brick / 2;
    b.box(x, y, z0 + course * i, 0.03, lenY, 0.035, colB, 'w');
    var n = Math.floor((lenY - off) / brick);
    for (j = 0; j <= n; j++) {
      var yy = y - lenY / 2 + off + j * brick;
      if (yy > y + lenY / 2 - 0.05) continue;
      b.box(x, yy, z, 0.05, brick * 0.90, course * 0.84, shade(colA, 0.90 + ((i * 7 + j * 3) % 5) * 0.05), 'w');
    }
  }
}

global.__V3D_HD_CORE__ = {
  B: B, wheelNode: wheelNode, putWheel: putWheel, axle: axle,
  rivets: rivets, windowRow: windowRow, planks: planks, brickRows: brickRows, tiles: tiles, endBrickRows: endBrickRows,
  setLinear: function (v) { LIN = !!v; MATS = null; },
  rgb: rgb, shade: shade, mix: mix, materials: materials, VERSION: VERSION,
  PI: PI, HALF: HALF, TAU: TAU
};

})(typeof window !== 'undefined' ? window : globalThis);

/* ===== part2-transport.js ===== */
/* ============================================================================
   VESTARA · HD 3D-модели, часть 2: лошадь, повозки, карета, поезда, автомобили
   ========================================================================== */
(function (global) {
'use strict';
var T = global.THREE;
if (!T) return;
var C = global.__V3D_HD_CORE__;
var B = C.B, PI = C.PI, HALF = C.HALF, TAU = C.TAU, shade = C.shade, mix = C.mix;
var putWheel = C.putWheel, axle = C.axle, rivets = C.rivets, planks = C.planks, windowRow = C.windowRow;

/* ------------------------------------------------------------------ ЛОШАДЬ */
/* Лошадь смотрит в +X, стоит на z=0, холка ~1.55 м.
   opt: {body, mane, hoof, harness, saddle, rider-none, tail} */
function horse(b, opt) {
  opt = opt || {};
  var coat = opt.body === undefined ? 0x6b4a2f : opt.body;
  var dark = shade(coat, 0.62);
  var mane = opt.mane === undefined ? 0x2e2118 : opt.mane;
  var hoof = 0x1a1512, leather = opt.harness === undefined ? 0x3a2a1c : opt.harness;
  var sock = opt.sock === undefined ? null : opt.sock;

  /* корпус: бочка, грудь, круп, спина */
  b.sph(0.00, 0, 1.24, 0.92, 0.44, 0.47, coat, 'm', 18);        // бочка
  b.sph(0.62, 0, 1.22, 0.46, 0.40, 0.46, coat, 'm', 16);        // грудь
  b.sph(-0.70, 0, 1.28, 0.52, 0.45, 0.50, coat, 'm', 16);       // круп
  b.sph(0.10, 0, 1.50, 0.70, 0.30, 0.22, shade(coat, 0.94), 'm', 14); // спина/поясница
  b.sph(-0.30, 0, 1.05, 0.55, 0.36, 0.22, shade(coat, 0.86), 'm', 12); // подбрюшье

  /* шея — из трёх сужающихся звеньев */
  b.limb(0.72, 0, 1.30, 1.06, 0, 1.72, 0.30, 0.22, coat, 'm', 12);
  b.limb(1.06, 0, 1.72, 1.28, 0, 2.02, 0.22, 0.16, coat, 'm', 12);
  b.sph(0.90, 0, 1.52, 0.30, 0.20, 0.30, coat, 'm', 12);

  /* голова: череп, морда, храп, уши, глаза, ноздри */
  b.sph(1.46, 0, 2.02, 0.26, 0.16, 0.19, coat, 'm', 14);             // череп
  b.limb(1.52, 0, 1.98, 1.86, 0, 1.76, 0.15, 0.10, coat, 'm', 12);    // морда
  b.sph(1.90, 0, 1.72, 0.13, 0.11, 0.12, shade(coat, 0.82), 'm', 12); // храп
  b.sph(1.95, 0, 1.66, 0.07, 0.06, 0.05, dark, 'm', 8);              // губы
  [-1, 1].forEach(function (s) {
    b.cone(1.44, s * 0.10, 2.22, 0.06, 0.20, dark, 'm', 'z', 8);      // уши
    b.sph(1.60, s * 0.12, 2.02, 0.045, 0.03, 0.045, 0x120e0a, 'm', 8); // глаза
    b.sph(1.86, s * 0.06, 1.76, 0.05, 0.04, 0.05, shade(coat, 0.8), 'm', 8); // щёки
    b.sph(1.97, s * 0.05, 1.73, 0.03, 0.025, 0.03, 0x140f0b, 'm', 6); // ноздри
  });

  /* грива: ряд прядей по верху шеи + чёлка */
  for (var i = 0; i < 7; i++) {
    var t = i / 6, x = 0.74 + t * 0.66, z = 1.62 + t * 0.44;
    b.box(x, 0, z + 0.06, 0.20, 0.10, 0.16, shade(mane, 0.9 + (i % 3) * 0.1), 'm', 0, 0, -0.5);
    b.box(x - 0.03, 0, z - 0.02, 0.16, 0.06, 0.20, shade(mane, 0.8), 'm', 0, 0, -0.7);
  }
  b.box(1.36, 0, 2.16, 0.16, 0.10, 0.09, mane, 'm', 0, 0, -0.3);       // чёлка

  /* ноги: по два звена + бабка + копыто */
  var legs = [
    { x: 0.62, y: 0.26, front: 1 }, { x: 0.62, y: -0.26, front: 1 },
    { x: -0.66, y: 0.29, front: 0 }, { x: -0.66, y: -0.29, front: 0 }
  ];
  legs.forEach(function (L) {
    var top = L.front ? 1.12 : 1.18, knee = L.front ? 0.66 : 0.72, fx = L.x + (L.front ? 0.06 : -0.02);
    var c = sock && ((L.y > 0 && sock > 0) || sock === 2) ? 0xe8e0d0 : coat;
    if (L.front) {
      b.limb(fx, L.y, top, fx + 0.04, L.y, knee, 0.15, 0.10, coat, 'm', 10);   // предплечье
      b.limb(fx + 0.04, L.y, knee, fx - 0.01, L.y, 0.22, 0.10, 0.075, c, 'm', 10); // бабка
    } else {
      b.limb(fx, L.y, top, fx - 0.10, L.y, knee, 0.19, 0.11, coat, 'm', 10);  // бедро
      b.limb(fx - 0.10, L.y, knee, fx + 0.06, L.y, 0.22, 0.11, 0.075, c, 'm', 10); // голень
    }
    b.cyl(fx + (L.front ? 0 : 0.02), L.y, 0.10, 0.10, 0.115, 0.20, hoof, 'm', 'z', 10); // копыто
    b.cyl(fx + (L.front ? 0 : 0.02), L.y, 0.21, 0.085, 0.09, 0.04, shade(hoof, 1.6), 'm', 'z', 8);
  });

  /* хвост */
  b.limb(-1.00, 0, 1.42, -1.22, 0, 1.10, 0.11, 0.13, mane, 'm', 8);
  b.limb(-1.22, 0, 1.10, -1.30, 0, 0.60, 0.13, 0.16, shade(mane, 0.9), 'm', 8);
  b.cone(-1.32, 0, 0.48, 0.17, 0.42, shade(mane, 0.8), 'm', 'z', 10);

  /* сбруя */
  if (opt.harnessOn !== false) {
    /* хомут на шее */
    b.tor(0.94, 0, 1.46, 0.34, 0.075, leather, 'm', 'x', 14, PI * 1.25);
    b.tor(0.94, 0, 1.46, 0.34, 0.03, 0x1c1410, 'm', 'x', 14, PI * 1.25);
    /* шлея вокрут корпуса */
    b.tor(0.22, 0, 1.20, 0.47, 0.045, leather, 'm', 'x', 16);
    b.box(0.22, 0, 1.66, 0.14, 0.10, 0.04, leather, 'm');
    /* уздечка: налобный, переносье, щёчные ремни */
    b.tor(1.50, 0, 2.00, 0.17, 0.028, leather, 'm', 'x', 12, PI);
    b.limb(1.44, 0.14, 1.96, 1.44, -0.14, 1.96, 0.025, 0.025, leather, 'm', 6);
    b.limb(1.72, 0.12, 1.84, 1.72, -0.12, 1.84, 0.028, 0.028, leather, 'm', 6);
    [-1, 1].forEach(function (s) {
      b.limb(1.44, s * 0.14, 1.96, 1.74, s * 0.11, 1.82, 0.022, 0.022, leather, 'm', 6);
      b.tor(1.74, s * 0.12, 1.80, 0.045, 0.016, 0xb8b0a0, 't', 'y', 8);   // удила-кольцо
    });
    /* вожжи от удил назад к кучеру (или к седлу) */
    if (opt.reins) {
      [-1, 1].forEach(function (s) {
        b.tube([[1.74, s * 0.13, 1.80], [1.30, s * 0.20, 1.62], [0.55, s * 0.24, 1.52],
                [-0.10, s * 0.26, 1.50]], 0.016, 0x2a1d14, 'm', 12, 5);
      });
    }
    /* постромки — тяги от хомута к оглоблям */
    if (opt.traces) {
      [-1, 1].forEach(function (s) {
        b.limb(0.72, s * 0.30, 1.22, -0.30, s * 0.46, 1.00, 0.022, 0.022, leather, 'm', 6);
        b.limb(0.72, s * 0.30, 1.38, 0.05, s * 0.34, 1.30, 0.022, 0.022, leather, 'm', 6);
      });
    }
    if (opt.saddle) {
      /* седло: потник, сиденье, лука, подпруга, стремена */
      b.box(0.05, 0, 1.62, 0.90, 0.86, 0.07, opt.saddleCloth || 0x8a2f2a, 'f');           // потник
      b.box(0.02, 0, 1.72, 0.62, 0.44, 0.16, 0x4a3324, 'm');                               // сиденье
      b.box(0.30, 0, 1.80, 0.14, 0.30, 0.16, 0x3a281c, 'm');                               // передняя лука
      b.box(-0.28, 0, 1.78, 0.12, 0.34, 0.13, 0x3a281c, 'm');                              // задняя лука
      b.tor(0.02, 0, 1.30, 0.50, 0.035, 0x2e2118, 'm', 'x', 16);                           // подпруга
      [-1, 1].forEach(function (s) {
        b.limb(0.06, s * 0.24, 1.66, 0.06, s * 0.42, 1.22, 0.02, 0.02, 0x2e2118, 'm', 6);
        b.tor(0.06, s * 0.44, 1.16, 0.10, 0.022, 0x9a9a9a, 't', 'y', 10);                  // стремя
      });
      /* подхвостник и нагрудник */
      b.limb(-0.55, 0.28, 1.52, -0.98, 0.12, 1.42, 0.02, 0.02, leather, 'm', 6);
      b.limb(-0.55, -0.28, 1.52, -0.98, -0.12, 1.42, 0.02, 0.02, leather, 'm', 6);
      b.tor(0.72, 0, 1.30, 0.40, 0.04, leather, 'm', 'x', 14, PI);
    }
  }
  return b;
}

/* --------------------------------------------------------- КУЧЕР (фигурка) */
/* Сидит на козлах: ноги вперёд, руки с вожжами. Дорожный костюм эпохи. */
function coachman(b, x, y, z, opt) {
  opt = opt || {};
  var coat = opt.coat === undefined ? 0x24303f : opt.coat;
  var skin = 0xd8a883, hat = opt.hat === undefined ? 0x1d1d22 : opt.hat;
  b.at(x, y, z, 0, 0, 0, function (b) {
    b.box(0, 0, 0.10, 0.34, 0.40, 0.24, coat, 'f');                     // бёдра
    b.box(-0.02, 0, 0.42, 0.30, 0.42, 0.56, coat, 'f');                 // торс
    b.box(-0.10, 0, 0.44, 0.14, 0.36, 0.50, shade(coat, 0.85), 'f');    // спина/полы
    b.sph(0.02, 0, 0.80, 0.14, 0.13, 0.15, skin, 'm', 12);              // голова
    b.sph(0.10, 0, 0.78, 0.05, 0.04, 0.05, shade(skin, 0.9), 'm', 8);  // нос
    b.cyl(0.02, 0, 0.92, 0.15, 0.13, 0.13, hat, 'f', 'z', 12);          // шапка/цилиндр
    b.cyl(0.02, 0, 0.87, 0.19, 0.19, 0.03, shade(hat, 1.3), 'f', 'z', 12); // поля
    [-1, 1].forEach(function (s) {
      b.limb(0.02, s * 0.22, 0.60, 0.28, s * 0.20, 0.40, 0.075, 0.065, coat, 'f', 8);  // руки
      b.sph(0.31, s * 0.19, 0.37, 0.07, 0.06, 0.06, skin, 'm', 8);                    // кисти
      b.limb(0.04, s * 0.16, 0.10, 0.42, s * 0.16, -0.02, 0.10, 0.085, shade(coat, 0.8), 'f', 8); // бёдра ног
      b.limb(0.42, s * 0.16, -0.02, 0.46, s * 0.16, -0.34, 0.08, 0.07, 0x1c1a18, 'm', 8);        // голени
      b.box(0.52, s * 0.16, -0.36, 0.22, 0.12, 0.09, 0x141210, 'm');                              // сапоги
    });
  });
}

/* --------------------------------------------------- КОННАЯ ПОВОЗКА (телега) */
function wagon(opt) {
  opt = opt || {};
  var b = new B();
  var wood = opt.wood === undefined ? 0x8a6238 : opt.wood;
  var woodD = shade(wood, 0.78);
  var woodL = shade(wood, 1.12);
  var cargo = opt.color === undefined ? 0xb9a06a : opt.color;
  var iron = 0x2a2724;
  var wh = [];

  /* рама и дроги */
  b.box(-0.30, 0, 0.86, 2.90, 1.30, 0.16, woodD, 'm');                      // днище-рама
  b.box(-0.30, 0, 0.78, 3.10, 0.12, 0.12, woodD, 'm');                      // продольная балка
  [-1.35, 0.72].forEach(function (x) {
    b.box(x, 0, 0.74, 0.16, 1.46, 0.14, woodD, 'm');                        // поперёчины
  });

  /* кузов: доски пола */
  planks(b, -0.30, 0, 0.95, 2.80, 1.26, 6, 0.07, wood);
  /* передний и задний борта — три доски вeach */
  [[-1.62, 1], [1.02, -1]].forEach(function (p) {
    for (var i = 0; i < 3; i++) {
      b.box(p[0] - p[1] * i * 0.02, 0, 1.05 + i * 0.20, 0.07, 1.30, 0.17,
            shade(wood, 0.95 + i * 0.05), 'm');
    }
  });
  /* боковые борта */
  [-1, 1].forEach(function (s) {
    for (var i = 0; i < 3; i++) {
      b.box(-0.30, s * (0.66 + i * 0.012), 1.05 + i * 0.20, 2.74, 0.07, 0.17,
            shade(wood, 0.92 + i * 0.06), 'm');
    }
    /* стойки бортов */
    [-1.55, -0.55, 0.45, 0.98].forEach(function (x) {
      b.box(x, s * 0.70, 1.18, 0.10, 0.10, 0.78, woodD, 'm');
    });
    /* железные скобы */
    [-1.2, 0.1, 0.8].forEach(function (x) {
      b.box(x, s * 0.735, 1.42, 0.07, 0.03, 0.30, iron, 't');
    });
  });

  /* колёса: задние большие, передние поменьше */
  axle(b, -1.35, 0.62, 0.95, 0.62, iron);
  axle(b, 0.72, 0.50, 0.88, 0.50, iron);
  var g = b.done();
  putWheel(g, wh, -1.35, 0.86, 0.62, 0.62, 0.14, { wood: true, rim: woodD, tyre: iron, spokes: 12, hub: woodL });
  putWheel(g, wh, -1.35, -0.86, 0.62, 0.62, 0.14, { wood: true, rim: woodD, tyre: iron, spokes: 12, hub: woodL });
  putWheel(g, wh, 0.72, 0.80, 0.50, 0.50, 0.12, { wood: true, rim: woodD, tyre: iron, spokes: 10, hub: woodL });
  putWheel(g, wh, 0.72, -0.80, 0.50, 0.50, 0.12, { wood: true, rim: woodD, tyre: iron, spokes: 10, hub: woodL });

  /* передняя поворотная ось с шкворнем */
  var b2 = new B();
  b2.cyl(0.72, 0, 0.86, 0.10, 0.10, 0.34, iron, 't', 'z', 10);
  b2.box(0.72, 0, 0.72, 0.26, 1.30, 0.12, woodD, 'm');

  /* оглобли и дышло */
  [-1, 1].forEach(function (s) {
    b2.limb(0.90, s * 0.44, 0.88, 2.60, s * 0.40, 1.06, 0.075, 0.055, woodL, 'm', 8);   // оглобля
    b2.box(0.98, s * 0.44, 0.90, 0.20, 0.10, 0.14, iron, 't');                            // крепление
    b2.tor(2.30, s * 0.40, 1.03, 0.09, 0.02, iron, 't', 'x', 10);                         // кольцо постромки
  });
  b2.limb(0.95, 0, 0.86, 2.30, 0, 0.94, 0.085, 0.065, woodD, 'm', 8);                     // дышло
  b2.limb(2.30, 0, 0.94, 2.72, 0, 1.30, 0.05, 0.04, iron, 't', 8);                         // валёк

  /* козлы (сиденье возницы) */
  b2.box(0.66, 0, 1.30, 0.52, 1.02, 0.10, woodL, 'm');
  b2.box(0.46, 0, 1.16, 0.12, 1.00, 0.22, woodD, 'm');
  [-1, 1].forEach(function (s) {
    b2.box(0.66, s * 0.44, 1.12, 0.10, 0.10, 0.34, woodD, 'm');
  });

  /* груз */
  var load = opt.load === undefined ? 'mixed' : opt.load;
  if (load !== 'none') {
    if (load === 'mixed' || load === 'sacks') {
      [[-1.20, 0.30, 1.16], [-1.15, -0.30, 1.16], [-0.55, 0.34, 1.16], [-0.50, -0.28, 1.16],
       [-0.95, 0.02, 1.44], [-0.35, 0.02, 1.42]].forEach(function (p, i) {
        b2.sph(p[0], p[1], p[2], 0.34, 0.26, 0.20, shade(cargo, 0.9 + (i % 3) * 0.08), 'f', 12);
        b2.cyl(p[0] + 0.30, p[1], p[2], 0.07, 0.05, 0.10, shade(cargo, 0.7), 'f', 'x', 8);   // горловина мешка
      });
    }
    if (load === 'mixed' || load === 'barrels') {
      b2.cyl(-1.35, -0.05, 1.20, 0.28, 0.28, 0.62, 0x7a5732, 'm', 'z', 14);                // бочка стоя
      b2.cyl(-1.35, -0.05, 1.02, 0.30, 0.30, 0.05, iron, 't', 'z', 14);
      b2.cyl(-1.35, -0.05, 1.40, 0.30, 0.30, 0.05, iron, 't', 'z', 14);
      b2.cyl(-0.15, 0.30, 1.28, 0.26, 0.26, 0.58, 0x6b4a2a, 'm', 'z', 14);
    }
    if (load === 'mixed' || load === 'hay') {
      for (var i = 0; i < 7; i++) {
        b2.sph(-1.25 + (i % 4) * 0.32, -0.32 + ((i / 4) | 0) * 0.34, 1.28 + ((i % 2) * 0.12),
               0.26, 0.22, 0.18, shade(0xc8a548, 0.9 + (i % 3) * 0.08), 'f', 8);
      }
    }
    if (load === 'mixed' || load === 'crates') {
      b2.box(-0.20, -0.28, 1.20, 0.62, 0.50, 0.46, 0x9a7042, 'm');
      b2.box(-0.20, -0.28, 1.44, 0.66, 0.54, 0.05, 0xb08a52, 'm');
      [-1, 1].forEach(function (s) {
        b2.box(-0.20, -0.28 + s * 0.26, 1.20, 0.66, 0.04, 0.50, 0xb08a52, 'm');
      });
      b2.box(0.16, -0.30, 1.16, 0.34, 0.34, 0.38, 0x8a6238, 'm');
    }
    /* верёвка, притягивающая груз */
    b2.tube([[-1.55, 0.72, 1.50], [-1.30, 0, 1.62], [-1.55, -0.72, 1.50]], 0.022, 0x8a7550, 'm', 12, 5);
    b2.tube([[0.35, 0.72, 1.46], [0.10, 0, 1.58], [0.35, -0.72, 1.46]], 0.022, 0x8a7550, 'm', 12, 5);
  }

  /* фонарь на крюке */
  b2.limb(0.98, 0.70, 1.62, 1.10, 0.76, 1.62, 0.02, 0.02, iron, 't', 6);
  b2.box(1.14, 0.78, 1.44, 0.16, 0.16, 0.22, iron, 't');
  b2.box(1.14, 0.78, 1.44, 0.13, 0.13, 0.18, 0xffe6a8, 'g');
  b2.cone(1.14, 0.78, 1.60, 0.11, 0.10, iron, 't', 'z', 8);

  /* лошадь в упряжке */
  if (opt.horse !== false) {
    b2.at(3.60, 0, 0, 0, 0, 0, function (bb) {
      horse(bb, { body: opt.horseColor === undefined ? 0x6b4a2f : opt.horseColor, reins: true, traces: true });
    });
    /* русская дуга — подробность, сразу выдающая телегу */
    b2.tor(2.72, 0, 1.58, 0.46, 0.055, 0x8a6238, 'm', 'y', 16, PI);
    b2.tor(2.72, 0, 1.58, 0.46, 0.02, 0x2a2724, 't', 'y', 16, PI);
    b2.limb(2.72, 0, 2.02, 2.72, 0, 1.70, 0.03, 0.03, iron, 't', 6);
    b2.limb(2.72, 0, 1.70, 3.00, 0, 1.62, 0.03, 0.03, iron, 't', 6);
  }

  /* возница */
  if (opt.driver !== false) coachman(b2, 0.62, 0, 1.34, { coat: opt.coatColor });

  var g2 = b2.done();
  g.add(g2);
  g.userData.wh = wh;
  g.userData.len = 6.0;
  return g;
}

/* ------------------------------------------------------------ ГОРОДСКАЯ КАРЕТА */
/* Ландо 1900-х: закрытый кузов, большие задние колёса, фонари, кучер, лошадь. */
function carriage(opt) {
  opt = opt || {};
  var b = new B();
  var body = opt.color === undefined ? 0x1f2a3a : opt.color;
  var trim = opt.trim === undefined ? 0xd8c9a3 : opt.trim;
  var wood = 0x3a2a1c, iron = 0x1a1a1c, wh = [];

  /* рама и рессоры */
  b.box(-0.20, 0, 0.86, 3.00, 1.24, 0.14, wood, 'm');
  [-1.20, 0.80].forEach(function (x) {
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 3; i++) {
        b.box(x, s * 0.60, 0.92 + i * 0.05, 0.70 - i * 0.14, 0.06, 0.04, iron, 't');
      }
      b.limb(x, s * 0.60, 0.90, x, s * 0.60, 1.16, 0.05, 0.05, iron, 't', 6);
    });
  });
  axle(b, -1.20, 0.72, 1.00, 0.72, iron);
  axle(b, 0.80, 0.54, 0.94, 0.54, iron);

  /* кузов: низ, двери, окна, крыша */
  b.box(-0.30, 0, 1.24, 2.10, 1.36, 0.66, body, 'p');                     // нижняя часть кузова
  b.box(-0.30, 0, 0.94, 2.16, 1.42, 0.12, shade(body, 0.7), 'p');          // поднос
  [-1, 1].forEach(function (s) {
    b.box(-0.30, s * 0.70, 1.30, 1.30, 0.06, 0.72, shade(body, 1.12), 'p');  // дверь
    b.box(-0.30, s * 0.74, 1.30, 0.05, 0.03, 0.66, trim, 'p');               // обводка двери
    b.box(-0.30, s * 0.76, 1.32, 0.16, 0.03, 0.04, trim, 't');               // ручка
    b.box(-0.30, s * 0.72, 1.80, 0.90, 0.05, 0.42, 0xbcd6e0, 'g');           // окно двери
    b.box(-0.30, s * 0.70, 2.04, 0.98, 0.06, 0.07, trim, 'p');
    b.box(-0.30, s * 0.70, 1.56, 0.98, 0.06, 0.07, trim, 'p');
    /* боковое окошко в задней части */
    b.box(-1.16, s * 0.70, 1.80, 0.42, 0.05, 0.40, 0xbcd6e0, 'g');
    b.box(-1.16, s * 0.70, 2.03, 0.50, 0.06, 0.07, trim, 'p');
    b.box(-1.16, s * 0.70, 1.57, 0.50, 0.06, 0.07, trim, 'p');
    /* задняя стойка */
    b.box(-1.42, s * 0.68, 1.72, 0.12, 0.10, 1.10, shade(body, 0.85), 'p');
    /* подножка */
    b.box(-0.30, s * 0.86, 0.86, 0.70, 0.24, 0.06, wood, 'm');
    b.limb(-0.62, s * 0.78, 0.90, -0.62, s * 0.90, 0.86, 0.03, 0.03, iron, 't', 6);
    b.limb(0.02, s * 0.78, 0.90, 0.02, s * 0.90, 0.86, 0.03, 0.03, iron, 't', 6);
    rivets(b, -1.30, s * 0.70, 1.00, 0.70, s * 0.70, 1.00, 12, 0.022, trim);
  });
  /* передняя стенка кузова и окно */
  b.box(0.76, 0, 1.60, 0.10, 1.30, 1.20, shade(body, 0.92), 'p');
  b.box(0.80, 0, 1.86, 0.06, 0.86, 0.48, 0xc8dde6, 'g');
  b.box(0.80, 0, 2.12, 0.07, 0.96, 0.07, trim, 'p');
  b.box(0.80, 0, 1.60, 0.07, 0.96, 0.07, trim, 'p');
  /* задняя стенка */
  b.box(-1.44, 0, 1.58, 0.10, 1.30, 1.16, shade(body, 0.85), 'p');
  b.box(-1.48, 0, 1.86, 0.05, 0.74, 0.42, 0xbcd6e0, 'g');
  /* крыша с закруглением и багажником */
  b.box(-0.34, 0, 2.22, 2.36, 1.44, 0.14, shade(body, 0.8), 'p');
  b.cyl(-0.34, 0, 2.20, 0.72, 0.72, 2.30, shade(body, 0.86), 'p', 'x', 14);
  b.box(-0.40, 0, 2.32, 1.60, 1.00, 0.07, 0x241a12, 'm');                 // багажная решётка
  [-1, 1].forEach(function (s) {
    b.box(-0.40, s * 0.48, 2.42, 1.60, 0.05, 0.05, iron, 't');
  });
  b.box(-1.05, 0.05, 2.46, 0.62, 0.50, 0.30, 0x6b4a2a, 'm');              // чемодан
  b.box(-1.05, 0.05, 2.62, 0.66, 0.54, 0.04, 0x7d5734, 'm');
  b.cyl(-0.35, -0.10, 2.46, 0.20, 0.20, 0.62, 0x8a6238, 'm', 'y', 12);   // свёрнутый плед

  /* козлы кучера */
  b.box(1.00, 0, 1.20, 0.52, 1.16, 0.12, wood, 'm');
  b.box(0.86, 0, 1.02, 0.14, 1.12, 0.26, shade(body, 0.7), 'p');
  b.box(1.00, 0, 1.30, 0.50, 1.10, 0.06, 0x241a12, 'm');                   // подушка
  b.plateXZ([[1.20, 0.98], [1.42, 0.80], [1.42, 1.20], [1.20, 1.34]], 1.16, body, 'p', 0, 0, 0); // щиток ног

  /* фонари */
  [-1, 1].forEach(function (s) {
    b.limb(0.82, s * 0.66, 2.00, 0.98, s * 0.82, 2.06, 0.025, 0.025, iron, 't', 6);
    b.cyl(1.02, s * 0.86, 2.06, 0.10, 0.13, 0.26, iron, 't', 'z', 10);
    b.cyl(1.02, s * 0.86, 2.06, 0.09, 0.11, 0.20, 0xffe6a8, 'g', 'z', 10);
    b.cone(1.02, s * 0.86, 2.24, 0.13, 0.12, iron, 't', 'z', 10);
    b.cyl(1.02, s * 0.86, 1.90, 0.13, 0.13, 0.04, iron, 't', 'z', 10);
  });

  /* оглобли, дышло, лошадь, кучер */
  var g = b.done();
  putWheel(g, wh, -1.20, 0.92, 0.72, 0.72, 0.15, { wood: true, rim: shade(body, 1.3), tyre: iron, spokes: 14, hub: trim });
  putWheel(g, wh, -1.20, -0.92, 0.72, 0.72, 0.15, { wood: true, rim: shade(body, 1.3), tyre: iron, spokes: 14, hub: trim });
  putWheel(g, wh, 0.80, 0.86, 0.54, 0.54, 0.13, { wood: true, rim: shade(body, 1.3), tyre: iron, spokes: 12, hub: trim });
  putWheel(g, wh, 0.80, -0.86, 0.54, 0.54, 0.13, { wood: true, rim: shade(body, 1.3), tyre: iron, spokes: 12, hub: trim });

  var b2 = new B();
  [-1, 1].forEach(function (s) {
    b2.limb(1.30, s * 0.40, 0.92, 2.90, s * 0.34, 1.14, 0.055, 0.04, 0x241a12, 'm', 8);
  });
  b2.limb(1.34, 0, 0.92, 2.70, 0, 1.02, 0.07, 0.055, 0x241a12, 'm', 8);
  b2.at(3.70, 0, 0, 0, 0, 0, function (bb) {
    horse(bb, { body: opt.horseColor === undefined ? 0x3a2a20 : opt.horseColor, reins: true, traces: true, sock: 1 });
  });
  b2.tube([[3.52, -0.48, 1.02], [3.52, -0.38, 1.50], [3.52, 0, 1.76], [3.52, 0.38, 1.50], [3.52, 0.48, 1.02]],
          0.035, 0x241a12, 'm', 16, 6);
  b2.limb(3.40, 0, 1.70, 2.84, 0, 1.10, 0.025, 0.025, 0x241a12, 'm', 6);
  coachman(b2, 1.02, 0, 1.34, { coat: 0x1c2430, hat: 0x14141a });
  var g2 = b2.done();
  g.add(g2);
  g.userData.wh = wh;
  g.userData.len = 6.4;
  return g;
}

/* ----------------------------------------------------- ПАРОВОЗ И ВАГОНЫ (до 1945) */
/* Паровоз с тендером и двумя пассажирскими вагонами. Ось пути — X, ширина колеи 1.5. */
function steamTrain(opt) {
  opt = opt || {};
  var e = opt.era === undefined ? 1 : opt.era;
  var col = opt.color === undefined ? (e <= 2 ? 0x2b2b2f : 0x1e2228) : opt.color;
  var band = opt.band === undefined ? 0x8a2f2a : opt.band;
  var brass = 0xc9a227, steel = 0x53565c, dark = 0x14161a;
  var wh = [];
  var b = new B();

  /* ---------------- локомотив ---------------- */
  var LZ = 1.02;                                   // высота рамы
  b.box(0.20, 0, LZ, 6.60, 1.16, 0.30, dark, 'm'); // рама
  b.box(0.20, 0, LZ - 0.20, 6.20, 1.00, 0.16, shade(dark, 0.8), 'm');
  [-1, 1].forEach(function (s) {
    b.box(0.20, s * 0.60, LZ + 0.02, 6.40, 0.10, 0.34, shade(col, 1.2), 'p');  // буксовые рамы
    rivets(b, -3.00, s * 0.66, LZ - 0.10, 3.40, s * 0.66, LZ - 0.10, 26, 0.022, steel);
  });

  /* котёл с обечайками */
  b.cyl(0.60, 0, 1.95, 0.66, 0.66, 3.90, col, 'p', 'x', 20);
  [-0.90, 0.30, 1.50, 2.35].forEach(function (x) {
    b.cyl(x, 0, 1.95, 0.70, 0.70, 0.10, shade(col, 1.35), 't', 'x', 20);           // обечайки котла
  });
  b.box(-1.55, 0, 1.92, 0.90, 1.42, 1.34, col, 'p');                              // топочная коробка
  b.box(-1.55, 0, 2.60, 0.94, 1.46, 0.10, shade(col, 1.3), 'p');
  b.cyl(2.55, 0, 1.95, 0.70, 0.70, 0.30, steel, 't', 'x', 20);                     // дымовая коробка
  b.cyl(2.72, 0, 1.95, 0.62, 0.62, 0.10, brass, 't', 'x', 20);                     // передняя крышка
  b.cyl(2.78, 0, 1.95, 0.30, 0.30, 0.06, shade(brass, 0.8), 't', 'x', 14);         // номерной знак
  b.box(2.85, 0, 1.60, 0.20, 1.30, 0.90, shade(col, 0.9), 'p');                    // конус

  /* труба, купол, песочница, свисток */
  b.lathe(2.35, 0, 2.55, [[0.34, 0], [0.30, 0.30], [0.26, 0.80], [0.30, 1.05], [0.40, 1.18], [0.40, 1.26], [0.30, 1.26]],
          dark, 'p', 'z', 18);                                                    // труба с раструбом
  b.cyl(2.35, 0, 3.84, 0.31, 0.31, 0.05, 0x0a0a0c, 'm', 'z', 16);
  b.lathe(0.55, 0, 2.58, [[0.42, 0], [0.40, 0.28], [0.30, 0.50], [0.14, 0.60], [0, 0.62]], brass, 't', 'z', 16); // купол
  b.lathe(-0.35, 0, 2.58, [[0.34, 0], [0.32, 0.22], [0.22, 0.40], [0.10, 0.48], [0, 0.50]], col, 'p', 'z', 16);  // песочница
  b.cyl(1.45, 0, 2.74, 0.10, 0.10, 0.34, brass, 't', 'z', 10);                    // свисток
  b.cyl(1.45, 0, 2.94, 0.14, 0.14, 0.10, brass, 't', 'z', 10);

  /* будка машиниста */
  b.box(-2.35, 0, 2.30, 1.60, 2.06, 1.90, col, 'p');                              // будка
  b.box(-2.35, 0, 3.28, 1.86, 2.24, 0.14, shade(dark, 1.2), 'p');                 // крыша
  b.cyl(-2.35, 0, 3.28, 1.05, 1.05, 1.90, shade(dark, 1.1), 'p', 'x', 14);        // выпуклая крыша
  [-1, 1].forEach(function (s) {
    b.box(-2.35, s * 1.05, 2.62, 0.86, 0.06, 0.66, 0xc8dde6, 'g');                // окно будки
    b.box(-2.35, s * 1.07, 2.98, 0.96, 0.07, 0.07, brass, 't');
    b.box(-2.35, s * 1.07, 2.26, 0.96, 0.07, 0.07, brass, 't');
    b.box(-2.35, s * 1.07, 2.62, 0.07, 0.07, 0.78, brass, 't');
    b.box(-2.35, s * 1.06, 1.72, 1.40, 0.06, 0.60, shade(col, 0.8), 'p');        // панель низа
    /* подножки и поручни */
    b.box(-2.10, s * 1.18, 1.16, 0.44, 0.20, 0.06, steel, 't');
    b.box(-2.10, s * 1.18, 0.92, 0.44, 0.20, 0.06, steel, 't');
    b.limb(-2.85, s * 1.10, 1.30, -2.85, s * 1.10, 2.60, 0.03, 0.03, steel, 't', 6);
    b.limb(-1.90, s * 1.10, 1.30, -1.90, s * 1.10, 2.60, 0.03, 0.03, steel, 't', 6);
    /* тендерные поручни вдоль котла */
    b.limb(-1.60, s * 0.74, 2.36, 2.40, s * 0.74, 2.36, 0.03, 0.03, steel, 't', 6);
    for (var i = -1.4; i < 2.4; i += 0.95) b.limb(i, s * 0.74, 2.36, i, s * 0.66, 2.20, 0.022, 0.022, steel, 't', 6);
  });
  b.box(-1.52, 0, 2.62, 0.06, 1.30, 0.70, shade(dark, 1.1), 'p');                 // задняя стенка будки (к котлу)

  /* цилиндры и шатунный механизм */
  [-1, 1].forEach(function (s) {
    b.box(1.70, s * 0.92, 1.20, 0.86, 0.44, 0.62, shade(col, 1.15), 'p');          // паровой цилиндр
    b.cyl(1.24, s * 0.92, 1.20, 0.16, 0.16, 0.20, steel, 't', 'x', 12);
    b.limb(1.20, s * 0.92, 1.20, 0.35, s * 0.92, 1.02, 0.07, 0.06, steel, 't', 8); // шток
    b.box(1.95, s * 0.92, 1.54, 0.60, 0.40, 0.16, brass, 't');                    // крышка золотника
    b.limb(2.20, s * 0.92, 1.54, 2.20, s * 0.92, 2.10, 0.05, 0.05, brass, 't', 8); // труба к котлу
  });

  /* буферы, сцепка, прожектор, песочные трубы, метельник */
  [3.45, -3.05].forEach(function (x, k) {
    b.box(x, 0, LZ - 0.02, 0.18, 1.90, 0.44, shade(band, 1.0), 'p');              // буферный брус
    [-1, 1].forEach(function (s) {
      b.cyl(x + (k ? -0.24 : 0.24), s * 0.66, LZ, 0.22, 0.22, 0.26, steel, 't', 'x', 12);
      b.cyl(x + (k ? -0.38 : 0.38), s * 0.66, LZ, 0.26, 0.26, 0.06, dark, 'm', 'x', 12);
    });
    b.box(x + (k ? -0.22 : 0.22), 0, LZ, 0.36, 0.16, 0.16, dark, 't');             // сцепка
  });
  b.cyl(3.10, 0, 2.72, 0.28, 0.28, 0.34, dark, 'p', 'x', 14);                     // прожектор
  b.cyl(3.28, 0, 2.72, 0.24, 0.24, 0.06, 0xfff0c0, 'e', 'x', 14);
  b.cone(3.02, 0, 2.72, 0.30, 0.10, steel, 't', 'x', 14);
  b.box(3.10, 0, 2.44, 0.10, 0.10, 0.30, dark, 'm');
  [-1, 1].forEach(function (s) {
    b.tube([[2.30, s * 0.34, 2.55], [2.10, s * 0.42, 1.60], [1.90, s * 0.62, 0.95]], 0.035, dark, 't', 8, 6); // песочные трубы
  });
  b.box(3.30, 0, 0.62, 0.30, 1.60, 0.40, shade(dark, 1.1), 'm', 0, 0, 0);           // метельник
  for (var mi = 0; mi < 7; mi++) {
    b.box(3.44, -0.72 + mi * 0.24, 0.44, 0.10, 0.06, 0.44, steel, 't', 0, 0, 0);
  }
  b.cyl(3.20, 0, 1.30, 0.12, 0.12, 0.60, steel, 't', 'y', 10);                    // передняя опора

  /* колёса локомотива */
  var g = b.done();
  var drv = [-1.55, -0.05, 1.45];                                                 // ведущие оси
  drv.forEach(function (x) {
    [-1, 1].forEach(function (s) {
      putWheel(g, wh, x, s * 0.78, 0.78, 0.78, 0.16, { wood: true, rim: band, tyre: steel, spokes: 14, hub: brass });
    });
  });
  [[3.05, 0.44], [-2.95, 0.50]].forEach(function (p) {                              // направляющие и поддерживающие
    [-1, 1].forEach(function (s) {
      putWheel(g, wh, p[0], s * 0.78, p[1], p[1], 0.14, { wood: true, rim: shade(band, 0.9), tyre: steel, spokes: 10, hub: brass });
    });
  });

  /* шатуны — отдельная группа, чтобы было видно механизм */
  var b3 = new B();
  [-1, 1].forEach(function (s) {
    b3.box(-0.05, s * 0.94, 0.78, 3.30, 0.10, 0.16, steel, 't');                 // сцепной шатун
    b3.box(-0.05, s * 0.99, 0.78, 3.20, 0.04, 0.10, shade(steel, 1.3), 't');
    drv.forEach(function (x) { b3.cyl(x, s * 0.96, 0.78, 0.11, 0.11, 0.10, brass, 't', 'y', 10); });
    b3.limb(0.35, s * 0.92, 1.02, -0.05, s * 0.94, 0.78, 0.07, 0.07, steel, 't', 8); // главный шатун
    b3.box(-1.55, s * 0.96, 0.78, 0.24, 0.06, 0.44, dark, 'm');                   // контргруз
    b3.box(1.45, s * 0.96, 0.78, 0.24, 0.06, 0.44, dark, 'm');
  });
  g.add(b3.done());

  /* ---------------- тендер ---------------- */
  var b4 = new B();
  b4.box(-5.05, 0, 1.10, 2.60, 1.90, 0.34, dark, 'm');                            // рама
  b4.box(-5.05, 0, 1.90, 2.40, 1.96, 1.30, col, 'p');                             // ящик
  b4.box(-5.05, 0, 2.58, 2.46, 2.02, 0.10, shade(col, 1.2), 'p');
  [-1, 1].forEach(function (s) {
    b4.box(-5.05, s * 1.00, 1.94, 2.20, 0.06, 1.10, shade(col, 0.9), 'p');
    rivets(b4, -6.10, s * 1.03, 1.42, -4.00, s * 1.03, 1.42, 14, 0.022, steel);
    rivets(b4, -6.10, s * 1.03, 2.46, -4.00, s * 1.03, 2.46, 14, 0.022, steel);
    b4.box(-5.05, s * 1.03, 1.94, 1.60, 0.04, 0.60, shade(col, 1.35), 'p');        // надпись-полоса
    b4.limb(-6.20, s * 0.96, 2.60, -6.20, s * 0.96, 1.30, 0.03, 0.03, steel, 't', 6);
  });
  /* уголь: горка из кусков */
  for (var ci = 0; ci < 26; ci++) {
    var ax = -6.05 + (ci % 7) * 0.33, ay = -0.78 + (((ci / 7) | 0) % 3) * 0.72, az = 2.66 + (ci % 3) * 0.06;
    b4.box(ax, ay, az, 0.26, 0.30, 0.16, shade(0x17181c, 0.7 + (ci % 4) * 0.18), 'm', ci, ci * 2, ci * 3);
  }
  b4.box(-5.05, 0, 1.30, 2.30, 1.80, 0.14, shade(dark, 0.9), 'm');
  /* тендерные колёса */
  var g4 = b4.done();
  [-4.20, -4.95, -5.70].forEach(function (x) {
    [-1, 1].forEach(function (s) {
      putWheel(g4, wh, x, s * 0.78, 0.52, 0.52, 0.14, { wood: true, rim: shade(band, 0.85), tyre: steel, spokes: 10, hub: brass });
    });
  });
  g.add(g4);

  /* ---------------- пассажирские вагоны ---------------- */
  var cars = opt.cars === undefined ? 2 : opt.cars;
  for (var k = 0; k < cars; k++) {
    var cx = -8.6 - k * 7.4;
    var bc = new B();
    var bodyCol = k % 2 ? (opt.carColor2 === undefined ? 0x6b4a2f : opt.carColor2)
                        : (opt.carColor === undefined ? 0x7a2f2a : opt.carColor);
    bc.box(cx, 0, 1.02, 6.90, 1.90, 0.26, dark, 'm');                             // рама
    bc.box(cx, 0, 2.02, 6.70, 2.02, 1.72, bodyCol, 'p');                          // кузов
    bc.cyl(cx, 0, 2.92, 1.02, 1.02, 6.70, shade(dark, 1.15), 'p', 'x', 14);        // крыша
    bc.box(cx, 0, 2.88, 6.72, 2.04, 0.10, shade(dark, 1.0), 'p');
    [-1, 1].forEach(function (s) {
      windowRow(bc, cx - 2.60, cx + 2.60, s * 1.03, 2.32, 6, 0.62, 0.74, 0xc8dde6, brass, s);
      bc.box(cx, s * 1.04, 1.72, 6.60, 0.05, 0.14, shade(bodyCol, 1.4), 'p');     // пояс
      bc.box(cx, s * 1.04, 2.74, 6.60, 0.05, 0.10, brass, 't');                   // карниз
      rivets(bc, cx - 3.20, s * 1.05, 1.42, cx + 3.20, s * 1.05, 1.42, 22, 0.02, steel);
      /* тамбурные двери и подножки */
      [-3.25, 3.25].forEach(function (dx) {
        bc.box(cx + dx, s * 1.02, 2.00, 0.62, 0.06, 1.44, shade(bodyCol, 0.82), 'p');
        bc.box(cx + dx, s * 1.05, 2.30, 0.40, 0.04, 0.52, 0xc8dde6, 'g');
        bc.box(cx + dx, s * 1.16, 1.16, 0.50, 0.24, 0.05, steel, 't');
        bc.box(cx + dx, s * 1.16, 0.90, 0.50, 0.24, 0.05, steel, 't');
        bc.limb(cx + dx - 0.30, s * 1.06, 1.30, cx + dx - 0.30, s * 1.06, 2.50, 0.03, 0.03, brass, 't', 6);
      });
      /* надпись-табличка */
      bc.box(cx, s * 1.045, 1.42, 1.40, 0.03, 0.28, brass, 't');
    });
    bc.box(cx + 3.40, 0, 1.90, 0.14, 1.70, 1.90, shade(dark, 1.1), 'p');           // торцевая стенка
    bc.box(cx - 3.40, 0, 1.90, 0.14, 1.70, 1.90, shade(dark, 1.1), 'p');
    bc.box(cx + 3.48, 0, 1.98, 0.08, 0.70, 1.50, shade(bodyCol, 0.7), 'p');        // дверь тамбура
    bc.box(cx - 3.48, 0, 1.98, 0.08, 0.70, 1.50, shade(bodyCol, 0.7), 'p');
    /* тележки */
    [-2.20, 2.20].forEach(function (dx) {
      bc.box(cx + dx, 0, 0.72, 1.70, 1.60, 0.30, dark, 'm');
      bc.box(cx + dx, 0, 0.98, 1.10, 1.20, 0.28, steel, 't');                      // надрессорная балка
      [-1, 1].forEach(function (s) {
        bc.cyl(cx + dx, s * 0.80, 0.72, 0.16, 0.16, 0.10, steel, 't', 'y', 8);
        for (var lf = 0; lf < 3; lf++) bc.box(cx + dx, s * 0.62, 0.86 + lf * 0.06, 1.10 - lf * 0.2, 0.10, 0.04, steel, 't');
      });
    });
    /* сцепка между вагонами */
    bc.box(cx + 3.60, 0, 1.02, 0.50, 0.20, 0.20, dark, 't');
    var gc = bc.done();
    [-2.20, 2.20].forEach(function (dx) {
      [-0.75, 0.75].forEach(function (ddx) {
        [-1, 1].forEach(function (s) {
          putWheel(gc, wh, cx + dx + ddx, s * 0.78, 0.44, 0.44, 0.13, { wood: false, rim: dark, tyre: steel, spokes: 6, hub: steel });
        });
      });
    });
    g.add(gc);
  }

  /* пар из трубы — отдельный узел, в витрине его можно анимировать */
  var bs = new B();
  bs.lathe(0, 0, 0, [[0.10, 0], [0.34, 0.5], [0.46, 1.1], [0.30, 1.7], [0, 2.0]], 0xf2f2f2, 'g', 'z', 12);
  var steam = bs.done();
  steam.traverse(function (o) { o.userData.noBound = 1; });
  steam.position.set(2.35, 0, 3.84);
  steam.userData.steam = 1;
  g.add(steam);
  g.userData.steam = steam;

  g.userData.wh = wh;
  g.userData.len = 22;
  g.userData.kind = 'steam';
  return g;
}

/* --------------------------------------------------- СОВРЕМЕННЫЙ ЭЛЕКТРОПОЕЗД */
/* Скоростной состав: обтекаемый головной вагон, панорамное остекление, пантограф. */
function modernTrain(opt) {
  opt = opt || {};
  var b = new B();
  var body = opt.color === undefined ? 0xe8ecef : opt.color;
  var band = opt.band === undefined ? 0xb02a2a : opt.band;
  var glass = 0x1e2c38, wh = [];

  /* головной вагон: обтекаемый нос */
  var i;
  /* строим нос как тело вращения, вытянутое по X */
  /* обтекаемый нос: два вложенных тела вращения — кузов и тёмная маска кабины */
  b.lathe(4.50, 0, 1.42, [[1.28, 0], [1.22, 0.55], [1.02, 1.20], [0.66, 1.90], [0.30, 2.55], [0, 3.00]], body, 'p', 'x', 22);
  b.lathe(4.62, 0, 1.42, [[1.22, 0], [1.16, 0.55], [0.96, 1.20], [0.61, 1.90], [0.27, 2.50], [0, 2.86]], 0x22303c, 'p', 'x', 22);
  b.box(1.30, 0, 1.42, 8.20, 2.44, 2.52, body, 'p');                           // короб
  b.box(1.30, 0, 0.24, 8.40, 2.30, 0.36, 0x2a2f36, 'm');                       // юбка
  /* лобовое остекление кабины */
  b.box(4.50, 0, 2.24, 0.30, 1.62, 0.50, glass, 'g', 0, -0.62, 0);   // верхнее стекло, наклонено назад
  b.box(5.02, 0, 1.86, 0.24, 1.40, 0.40, glass, 'g', 0, -0.44, 0);   // нижнее стекло
  /* светотехника */
  [-1, 1].forEach(function (s) {
    b.box(5.16, s * 0.62, 1.16, 0.20, 0.44, 0.28, 0xfff3d0, 'e');
    b.box(5.30, s * 0.20, 1.10, 0.14, 0.20, 0.16, 0xfff3d0, 'e');
    b.box(4.40, s * 1.22, 1.60, 0.40, 0.08, 0.22, 0xff5544, 'e');
  });
  /* полоса и окна */
  [-1, 1].forEach(function (s) {
    b.box(1.20, s * 1.25, 1.32, 8.00, 0.05, 0.34, band, 'p');                  // цветная полоса
    windowRow(b, -2.20, 4.00, s * 1.245, 1.88, 8, 0.62, 0.52, glass, 0x2a2f36, s);
    /* двери */
    [-2.60, 0.60].forEach(function (x) {
      b.box(x, s * 1.26, 1.42, 0.90, 0.05, 1.90, shade(body, 0.9), 'p');
      b.box(x, s * 1.28, 1.42, 0.06, 0.03, 1.90, 0x2a2f36, 'm');
      b.box(x, s * 1.27, 1.86, 0.62, 0.04, 0.60, glass, 'g');
      b.box(x, s * 1.29, 1.10, 0.20, 0.03, 0.06, 0xc0c6cc, 't');
    });
  });
  /* крышевое оборудование и пантограф */
  b.box(0.60, 0, 2.76, 3.40, 1.60, 0.24, 0xb9c0c8, 'p');
  b.box(0.60, 0, 2.92, 2.60, 1.20, 0.14, 0x8f979f, 'p');
  for (i = 0; i < 6; i++) b.box(-0.60 + i * 0.48, 0, 3.00, 0.28, 1.00, 0.06, 0x6a7178, 't');
  /* пантограф */
  b.box(-1.90, 0, 2.80, 1.10, 1.10, 0.16, 0x4a5158, 't');
  b.limb(-2.30, 0.35, 2.86, -1.55, 0.35, 3.60, 0.05, 0.05, 0x4a5158, 't', 6);
  b.limb(-2.30, -0.35, 2.86, -1.55, -0.35, 3.60, 0.05, 0.05, 0x4a5158, 't', 6);
  b.limb(-1.55, 0.35, 3.60, -2.05, 0.35, 4.20, 0.045, 0.045, 0x4a5158, 't', 6);
  b.limb(-1.55, -0.35, 3.60, -2.05, -0.35, 4.20, 0.045, 0.045, 0x4a5158, 't', 6);
  b.box(-2.05, 0, 4.24, 0.26, 1.70, 0.10, 0x2a2f36, 't');                       // полоз
  b.limb(-2.05, -0.80, 4.30, -2.05, 0.80, 4.30, 0.04, 0.04, 0xc0c6cc, 't', 6);
  /* тележки */
  [-2.20, 2.60].forEach(function (x) {
    b.box(x, 0, 0.62, 2.40, 1.90, 0.42, 0x23282e, 'm');
    b.box(x, 0, 0.94, 1.60, 1.30, 0.30, 0x3a4048, 't');
    [-1, 1].forEach(function (s) {
      b.cyl(x, s * 0.86, 0.62, 0.24, 0.24, 0.14, 0x3a4048, 't', 'y', 10);
      b.box(x, s * 0.62, 0.98, 1.20, 0.12, 0.16, 0x8f979f, 't');
    });
  });
  var g = b.done();
  [-2.20, 2.60].forEach(function (x) {
    [-0.80, 0.80].forEach(function (dx) {
      [-1, 1].forEach(function (s) {
        putWheel(g, wh, x + dx, s * 0.78, 0.44, 0.44, 0.14, { wood: false, rim: 0x3a4048, tyre: 0x9aa2aa, hub: 0x2a2f36, spokes: 8 });
      });
    });
  });

  /* второй вагон */
  var b2 = new B();
  var cx = -8.4;
  b2.box(cx, 0, 1.42, 10.60, 2.46, 2.52, body, 'p');
  b2.box(cx, 0, 0.24, 10.70, 2.30, 0.36, 0x2a2f36, 'm');
  b2.cyl(cx, 0, 2.68, 1.22, 1.22, 10.50, shade(body, 1.03), 'p', 'x', 18);
  b2.box(cx, 0, 2.70, 10.60, 2.44, 0.30, body, 'p');
  [-1, 1].forEach(function (s) {
    b2.box(cx, s * 1.25, 1.32, 10.40, 0.05, 0.34, band, 'p');
    windowRow(b2, cx - 4.20, cx + 4.20, s * 1.245, 1.88, 12, 0.62, 0.52, glass, 0x2a2f36, s);
    [-4.90, 4.90].forEach(function (x) {
      b2.box(cx + x, s * 1.26, 1.42, 0.90, 0.05, 1.90, shade(body, 0.9), 'p');
      b2.box(cx + x, s * 1.27, 1.86, 0.62, 0.04, 0.60, glass, 'g');
    });
  });
  b2.box(cx + 5.35, 0, 1.50, 0.24, 2.00, 2.10, 0x1a1e24, 'm');                    // межвагонный переход
  b2.box(cx - 5.35, 0, 1.50, 0.24, 2.00, 2.10, 0x1a1e24, 'm');
  b2.box(cx, 0, 2.88, 4.00, 1.40, 0.20, 0xb9c0c8, 'p');
  [-3.20, 3.20].forEach(function (x) {
    b2.box(cx + x, 0, 0.62, 2.40, 1.90, 0.42, 0x23282e, 'm');
  });
  var g2 = b2.done();
  [-3.20, 3.20].forEach(function (x) {
    [-0.80, 0.80].forEach(function (dx) {
      [-1, 1].forEach(function (s) {
        putWheel(g2, wh, cx + x + dx, s * 0.78, 0.44, 0.44, 0.14, { wood: false, rim: 0x3a4048, tyre: 0x9aa2aa, hub: 0x2a2f36, spokes: 8 });
      });
    });
  });
  g.add(g2);

  g.userData.wh = wh;
  g.userData.len = 18;
  g.userData.kind = 'modern';
  return g;
}

/* ------------------------------------------------------------- АВТОМОБИЛИ */
/* 1930-е: длинный капот, крылья, подножки, запасное колесо, фары-прожекторы. */
function car1936(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x1f3a2c : opt.color;
  var fend = shade(col, 0.82), chrome = 0xd8dce0, black = 0x16181c, glass = 0xbcd6e0;
  var wh = [];

  /* рама и лонжероны */
  b.box(0, 0, 0.52, 4.30, 1.30, 0.14, black, 'm');
  [-1, 1].forEach(function (s) { b.box(0, s * 0.48, 0.44, 4.10, 0.12, 0.16, shade(black, 1.3), 'm'); });
  axle(b, -1.30, 0.40, 0.90, 0.40, black);
  axle(b, 1.30, 0.40, 0.90, 0.40, black);

  /* кузов: салон + багажник + капот */
  b.plateXZ([[-2.05, 0.62], [-2.05, 1.24], [-1.55, 1.44], [0.70, 1.46], [1.00, 1.10], [1.05, 0.62]], 1.46, col, 'p', 0, 0, 0);
  b.box(-1.30, 0, 1.30, 1.40, 1.46, 0.30, shade(col, 1.06), 'p');                 // крыша
  b.box(1.75, 0, 0.94, 1.70, 1.10, 0.66, shade(col, 1.04), 'p');                  // капот
  b.box(1.75, 0, 1.28, 1.72, 1.14, 0.10, shade(col, 1.12), 'p');                 // верх капота
  /* продольная решётка капота */
  [-1, 1].forEach(function (s) {
    for (var i = 0; i < 8; i++) {
      b.box(1.10 + i * 0.17, s * 0.56, 0.94, 0.06, 0.05, 0.44, black, 'm');
    }
  });
  /* решётка радиатора */
  b.box(2.62, 0, 0.96, 0.12, 0.94, 0.72, chrome, 't');
  for (var v = 0; v < 9; v++) b.box(2.68, -0.40 + v * 0.10, 0.96, 0.06, 0.05, 0.62, 0x2a2c30, 'm');
  b.box(2.66, 0, 1.36, 0.10, 0.30, 0.16, chrome, 't');                           // птичка-край радиатора

  /* крылья */
  [-1, 1].forEach(function (s) {
    b.plateXZ([[0.95, 0.60], [1.10, 1.06], [1.70, 1.16], [2.35, 0.98], [2.55, 0.62], [2.40, 0.56], [1.20, 0.52]], 0.42, fend, 'p', 0, s * 0.86, 0);
    b.plateXZ([[-2.35, 0.60], [-2.20, 1.04], [-1.55, 1.14], [-0.95, 0.98], [-0.90, 0.60], [-1.10, 0.54], [-2.20, 0.54]], 0.44, fend, 'p', 0, s * 0.88, 0);
    /* подножка */
    b.box(0.05, s * 0.94, 0.44, 1.70, 0.36, 0.07, black, 'm');
    b.box(0.05, s * 0.94, 0.48, 1.60, 0.30, 0.03, 0x3a3f45, 'm');
    /* двери, окна, ручки */
    b.box(-0.10, s * 0.75, 1.02, 1.30, 0.05, 0.76, shade(col, 1.08), 'p');
    b.box(-0.10, s * 0.78, 1.04, 0.06, 0.03, 0.70, shade(col, 0.7), 'p');
    b.box(-0.10, s * 0.76, 1.52, 1.10, 0.05, 0.44, glass, 'g');
    b.box(-0.72, s * 0.76, 1.52, 0.10, 0.06, 0.50, col, 'p');                    // стойка окна
    b.box(-0.10, s * 0.80, 0.98, 0.22, 0.04, 0.05, chrome, 't');                 // ручка
    /* зеркало */
    b.limb(0.80, s * 0.76, 1.46, 0.86, s * 0.98, 1.56, 0.025, 0.025, chrome, 't', 6);
    b.cyl(0.90, s * 1.02, 1.58, 0.12, 0.12, 0.05, chrome, 't', 'x', 12);
  });
  /* лобовое стекло — наклонное, из двух половинок */
  b.box(0.72, 0, 1.52, 0.07, 1.30, 0.54, glass, 'g', 0, -0.30, 0);   // лобовое, наклонено назад
  b.box(0.70, 0, 1.52, 0.06, 0.07, 0.60, col, 'p', 0, -0.30, 0);     // средняя стойка
  /* заднее стекло и багажник */
  b.box(-1.92, 0, 1.34, 0.06, 1.00, 0.40, glass, 'g', 0, 0.34, 0);   // заднее, наклонено вперёд
  b.box(-2.20, 0, 1.02, 0.30, 1.30, 0.60, shade(col, 0.94), 'p');
  /* запасное колесо на задней стенке */
  b.tor(-2.30, 0, 1.12, 0.40, 0.13, 0x1c1c1c, 'm', 'x', 18);
  b.cyl(-2.30, 0, 1.12, 0.24, 0.24, 0.16, chrome, 't', 'x', 12);
  /* фонари */
  [-1, 1].forEach(function (s) {
    b.cyl(2.42, s * 0.72, 1.14, 0.24, 0.26, 0.26, black, 'p', 'x', 14);            // корпус фары
    b.cyl(2.56, s * 0.72, 1.14, 0.22, 0.22, 0.06, 0xfff0c8, 'e', 'x', 14);          // стекло
    b.tor(2.58, s * 0.72, 1.14, 0.23, 0.03, chrome, 't', 'x', 16);                 // обод
    b.limb(2.30, s * 0.72, 1.00, 2.30, s * 0.66, 0.86, 0.04, 0.04, black, 'm', 6);
    /* задние фонари */
    b.cyl(-2.34, s * 0.66, 0.92, 0.10, 0.10, 0.10, 0xcc2222, 'e', 'x', 10);
    /* подфарники */
    b.cyl(2.30, s * 1.00, 0.80, 0.10, 0.10, 0.10, 0xffcc66, 'e', 'x', 10);
  });
  /* бамперы */
  b.box(2.78, 0, 0.60, 0.12, 1.80, 0.12, chrome, 't');
  b.box(-2.50, 0, 0.58, 0.12, 1.70, 0.12, chrome, 't');
  [-1, 1].forEach(function (s) {
    b.box(2.84, s * 0.62, 0.66, 0.10, 0.10, 0.34, chrome, 't');
    b.box(-2.56, s * 0.60, 0.64, 0.10, 0.10, 0.30, chrome, 't');
  });
  /* номерной знак */
  b.box(2.80, 0, 0.84, 0.04, 0.52, 0.16, 0x101010, 'm');
  /* салон: сиденье, руль */
  b.box(-0.40, 0, 0.92, 0.70, 1.20, 0.26, 0x6b4a2a, 'm');
  b.box(-0.78, 0, 1.20, 0.20, 1.20, 0.52, 0x6b4a2a, 'm');
  b.tor(0.36, 0.34, 1.34, 0.20, 0.03, 0x2a2018, 'm', 'x', 14);
  b.limb(0.36, 0.34, 1.34, 0.66, 0.34, 1.10, 0.03, 0.03, chrome, 't', 6);

  var g = b.done();
  putWheel(g, wh, 1.32, 0.90, 0.42, 0.42, 0.16, { wood: false, rim: 0xb02a2a, tyre: 0x1a1a1a, hub: chrome, spokes: 6 });
  putWheel(g, wh, 1.32, -0.90, 0.42, 0.42, 0.16, { wood: false, rim: 0xb02a2a, tyre: 0x1a1a1a, hub: chrome, spokes: 6 });
  putWheel(g, wh, -1.30, 0.92, 0.42, 0.42, 0.18, { wood: false, rim: 0xb02a2a, tyre: 0x1a1a1a, hub: chrome, spokes: 6 });
  putWheel(g, wh, -1.30, -0.92, 0.42, 0.42, 0.18, { wood: false, rim: 0xb02a2a, tyre: 0x1a1a1a, hub: chrome, spokes: 6 });
  g.userData.wh = wh; g.userData.len = 5.4;
  return g;
}

/* Фургон: закрытый кузов, окна-люки, лестница, запасное колесо, фонарь. */
function van(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x4a5a3a : opt.color;
  var dark = 0x1a1c1e, steel = 0x4a4f55, wood = 0x8a6a44, wh = [], i;
  var upper = opt.upper === undefined ? 0xe6dfce : opt.upper;

  b.box(0, 0, 0.74, 4.60, 1.60, 0.24, dark, 'm');
  axle(b, -1.40, 0.44, 0.90, 0.44, dark);
  axle(b, 1.40, 0.44, 0.90, 0.44, dark);
  /* кабина и капот */
  b.box(1.60, 0, 1.10, 1.50, 1.50, 0.80, col, 'p');                              // капот
  b.box(1.60, 0, 1.52, 1.54, 1.54, 0.08, shade(col, 1.12), 'p');
  b.box(2.38, 0, 1.10, 0.12, 1.36, 0.74, steel, 't');
  for (i = 0; i < 6; i++) b.box(2.44, 0, 0.86 + i * 0.10, 0.05, 1.20, 0.05, 0x22262a, 'm');
  [-1, 1].forEach(function (s) {
    b.plateXZ([[0.90, 0.70], [1.10, 1.30], [1.60, 1.40], [2.20, 1.20], [2.30, 0.70]], 0.36, shade(col, 0.84), 'p', 0, s * 0.92, 0);
    b.cyl(2.26, s * 0.86, 1.30, 0.17, 0.19, 0.20, dark, 'p', 'x', 12);
    b.cyl(2.37, s * 0.86, 1.30, 0.16, 0.16, 0.05, 0xfff0c8, 'e', 'x', 12);
    b.box(0.10, s * 0.94, 0.66, 1.20, 0.26, 0.06, dark, 'm');
  });
  /* кабина */
  b.box(0.30, 0, 1.42, 1.30, 1.72, 1.40, col, 'p');
  b.box(0.30, 0, 2.16, 1.34, 1.76, 0.08, shade(col, 1.1), 'p');
  b.box(0.98, 0, 1.78, 0.08, 1.50, 0.74, 0xc8dde6, 'g', 0, -0.34, 0); // лобовое стекло
  b.box(0.98, 0, 1.78, 0.06, 0.07, 0.80, col, 'p', 0, 0, 0.12);
  [-1, 1].forEach(function (s) {
    b.box(0.30, s * 0.88, 1.80, 0.80, 0.05, 0.60, 0xc8dde6, 'g');
    b.box(0.30, s * 0.89, 1.10, 1.10, 0.04, 0.60, shade(col, 1.06), 'p');
    b.box(0.72, s * 0.92, 1.20, 0.20, 0.04, 0.05, 0xb0b6bc, 't');
    b.limb(0.94, s * 0.88, 1.96, 1.00, s * 1.12, 2.04, 0.025, 0.025, steel, 't', 6);
    b.cyl(1.04, s * 1.16, 2.06, 0.12, 0.12, 0.04, 0xb0b6bc, 't', 'x', 10);
  });
  /* фургон */
  var ux = -1.45, ul = 2.50;
  b.box(ux, 0, 0.92, ul + 0.10, 1.96, 0.26, dark, 'm');
  b.box(ux, 0, 1.62, ul, 1.90, 1.20, col, 'p');                                  // низ фургона
  b.box(ux, 0, 2.62, ul, 1.90, 0.84, upper, 'p');                                 // верх фургона
  b.plateXZ([[-ul / 2 - 0.06, 0], [0, 0.30], [ul / 2 + 0.06, 0]], 1.96, shade(upper, 0.94), 'p', ux, 0, 3.04);
  [-1, 1].forEach(function (s) {
    b.box(ux, s * 0.96, 2.04, ul + 0.04, 0.06, 0.10, shade(col, 0.7), 'p');       // пояс
    b.box(ux, s * 0.97, 2.66, 1.30, 0.05, 0.56, 0xc8dde6, 'g');                   // окно
    b.box(ux, s * 0.99, 2.98, 1.42, 0.06, 0.08, wood, 'm');
    b.box(ux, s * 0.99, 2.34, 1.42, 0.06, 0.08, wood, 'm');
    b.box(ux - 0.34, s * 0.99, 2.66, 0.07, 0.06, 0.64, wood, 'm');
    b.box(ux + 0.34, s * 0.99, 2.66, 0.07, 0.06, 0.64, wood, 'm');
    rivets(b, ux - ul / 2 + 0.1, s * 0.96, 1.14, ux + ul / 2 - 0.1, s * 0.96, 1.14, 10, 0.02, 0xb0b6bc);
    /* надпись-полоса */
    b.box(ux, s * 0.96, 1.62, 1.60, 0.03, 0.50, upper, 'p');
    /* брызговик */
    b.box(1.40, s * 0.90, 0.36, 0.06, 0.34, 0.40, 0x1a1c1e, 'm');
    b.box(-1.40, s * 0.90, 0.36, 0.06, 0.34, 0.40, 0x1a1c1e, 'm');
  });
  /* задние двери, лестница, запасное колесо */
  b.box(ux - ul / 2 - 0.03, 0, 2.00, 0.06, 1.70, 2.00, shade(upper, 0.96), 'p');
  b.box(ux - ul / 2 - 0.06, 0, 2.00, 0.05, 0.07, 2.00, dark, 'm');
  b.box(ux - ul / 2 - 0.07, 0.30, 1.84, 0.04, 0.20, 0.06, steel, 't');
  b.box(ux - ul / 2 - 0.07, -0.30, 1.84, 0.04, 0.20, 0.06, steel, 't');
  [-1, 1].forEach(function (s) {
    b.limb(ux - ul / 2 - 0.10, s * 0.62, 1.10, ux - ul / 2 - 0.10, s * 0.62, 3.00, 0.03, 0.03, steel, 't', 6);
  });
  for (i = 0; i < 6; i++) b.limb(ux - ul / 2 - 0.10, -0.62, 1.30 + i * 0.30, ux - ul / 2 - 0.10, 0.62, 1.30 + i * 0.30, 0.025, 0.025, steel, 't', 6);
  b.tor(ux - ul / 2 - 0.20, 0, 0.92, 0.38, 0.13, 0x16181c, 'm', 'x', 18);
  /* бампер, фонарь */
  b.box(2.56, 0, 0.62, 0.12, 1.70, 0.14, steel, 't');
  b.box(-2.84, 0, 0.66, 0.12, 1.80, 0.14, steel, 't');
  b.cyl(-2.80, 0.70, 1.10, 0.09, 0.09, 0.10, 0xdd2222, 'e', 'x', 10);
  b.cyl(-2.80, -0.70, 1.10, 0.09, 0.09, 0.10, 0xdd2222, 'e', 'x', 10);

  var g = b.done();
  var wopt = opt.wood === false ? { wood: false, rim: shade(col, 0.8), tyre: 0x16181c, hub: steel, spokes: 6, tread: 22, treadLugs: true }
                                : { wood: true, rim: shade(upper, 0.8), tyre: dark, spokes: 10, hub: steel };
  [1.40, -1.40].forEach(function (x) {
    [-1, 1].forEach(function (s) { putWheel(g, wh, x, s * 0.86, 0.44, 0.44, 0.18, wopt); });
  });
  g.userData.wh = wh; g.userData.len = 5.4;
  return g;
}

/* Современный седан: низкий кузов, панорамное остекление, светодиоды, литые диски. */
function carModern(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x2a4d7a : opt.color;
  var glass = 0x14202c, black = 0x15181c, chrome = 0xc8ced4, wh = [];

  b.box(0, 0, 0.34, 4.40, 1.74, 0.28, black, 'm');                               // днище
  b.plateXZ([[-2.16, 0.42], [-2.20, 0.86], [-1.90, 1.06], [-1.00, 1.36], [0.40, 1.38], [1.05, 1.10],
             [1.95, 0.98], [2.22, 0.74], [2.20, 0.42]], 1.72, col, 'p', 0, 0, 0);  // кузов
  b.plateXZ([[-1.55, 0.96], [-1.45, 1.34], [-0.95, 1.40], [0.30, 1.42], [0.92, 1.16], [0.98, 0.98]],
             1.60, glass, 'g', 0, 0, 0);                                            // остекление
  /* стойки и крыша */
  b.box(-0.55, 0, 1.40, 1.60, 1.44, 0.07, shade(col, 1.06), 'p');
  [-1, 1].forEach(function (s) {
    b.box(-0.05, s * 0.80, 1.16, 0.12, 0.06, 0.44, col, 'p', 0, 0, 0.30);         // средняя стойка
    b.box(-1.62, s * 0.78, 1.10, 0.12, 0.06, 0.34, col, 'p', 0, 0, -0.35);        // задняя стойка
    /* двери */
    b.box(-0.20, s * 0.87, 0.82, 1.90, 0.04, 0.66, shade(col, 1.04), 'p');
    b.box(-0.20, s * 0.89, 1.02, 0.26, 0.03, 0.05, chrome, 't');                  // ручка
    b.box(-0.20, s * 0.89, 0.60, 0.26, 0.03, 0.05, chrome, 't');
    /* зеркала */
    b.box(0.86, s * 0.98, 1.10, 0.16, 0.22, 0.12, col, 'p');
    b.box(0.78, s * 0.98, 1.10, 0.06, 0.20, 0.10, 0x9fb6c8, 'g');
    b.box(0.92, s * 0.88, 1.04, 0.10, 0.12, 0.06, black, 'm');
    /* молдинг */
    b.box(-0.10, s * 0.875, 0.52, 3.60, 0.03, 0.07, shade(col, 0.6), 'p');
    /* арки */
    b.tor(1.34, s * 0.86, 0.44, 0.50, 0.07, shade(col, 0.7), 'p', 'y', 16, PI);
    b.tor(-1.34, s * 0.86, 0.44, 0.50, 0.07, shade(col, 0.7), 'p', 'y', 16, PI);
  });
  /* оптика */
  [-1, 1].forEach(function (s) {
    b.box(2.14, s * 0.62, 0.86, 0.16, 0.52, 0.20, 0xf4f8ff, 'e');                 // фара
    b.box(2.18, s * 0.62, 0.72, 0.10, 0.48, 0.06, 0xd8e8ff, 'e');                 // ДХО
    b.box(-2.14, s * 0.62, 0.92, 0.12, 0.56, 0.18, 0xdd2222, 'e');                // фонарь
    b.box(-2.16, s * 0.62, 0.78, 0.08, 0.50, 0.06, 0xff6644, 'e');
  });
  b.box(2.20, 0, 0.62, 0.14, 1.30, 0.34, black, 'm');                             // решётка
  for (var i = 0; i < 5; i++) b.box(2.26, 0, 0.48 + i * 0.07, 0.06, 1.20, 0.03, 0x2a2f36, 't');
  b.box(2.28, 0, 0.86, 0.08, 0.26, 0.14, chrome, 't');                            // эмблема
  b.box(2.16, 0, 0.40, 0.18, 1.66, 0.16, shade(col, 0.8), 'p');                   // бампер
  b.box(-2.18, 0, 0.44, 0.16, 1.66, 0.28, shade(col, 0.8), 'p');
  b.box(2.32, 0, 0.56, 0.04, 0.46, 0.14, 0xf0f0f0, 'm');                           // номер
  b.box(-2.26, 0, 0.66, 0.04, 0.46, 0.14, 0xf0f0f0, 'm');
  b.box(-1.90, 0, 1.10, 0.10, 1.20, 0.14, shade(col, 0.9), 'p');                  // спойлер
  b.limb(-1.30, 0.40, 1.42, -1.50, 0.40, 1.72, 0.012, 0.008, black, 't', 5);     // антенна
  [-1, 1].forEach(function (s) { b.cyl(-2.10, s * 0.50, 0.36, 0.10, 0.10, 0.22, 0x4a5158, 't', 'x', 10); }); // выхлоп

  var g = b.done();
  [1.34, -1.34].forEach(function (x) {
    [-1, 1].forEach(function (s) {
      putWheel(g, wh, x, s * 0.82, 0.44, 0.44, 0.24, { wood: false, rim: 0xc0c6cc, tyre: 0x14161a, hub: 0x2a2f36, spokes: 5, tread: 22, treadLugs: true });
    });
  });
  g.userData.wh = wh; g.userData.len = 4.6;
  return g;
}

/* Грузовик: 1914, 1945 или современный — подробности меняются по эпохе. */
function truck(opt) {
  opt = opt || {};
  var era = opt.era === undefined ? 2 : opt.era;
  var b = new B();
  var col = opt.color === undefined ? (era <= 1 ? 0x4a4a3a : era <= 3 ? 0x3d4a33 : 0x2f5a8a) : opt.color;
  var dark = 0x1a1c1e, steel = 0x4a4f55, wh = [], i;

  b.box(0, 0, 0.78, 5.20, 1.70, 0.26, dark, 'm');                               // рама
  [-1, 1].forEach(function (s) { b.box(0, s * 0.62, 0.62, 4.90, 0.16, 0.20, shade(dark, 1.4), 'm'); });
  axle(b, -1.70, 0.62, 1.05, 0.62, dark);
  axle(b, 1.60, 0.62, 1.05, 0.62, dark);

  /* капот и кабина */
  var hoodLen = era <= 1 ? 1.50 : 1.30;
  b.box(1.90, 0, 1.42, hoodLen, 1.30, 0.86, shade(col, 1.05), 'p');
  b.box(1.90, 0, 1.86, hoodLen + 0.04, 1.34, 0.10, shade(col, 1.14), 'p');
  b.box(2.62, 0, 1.44, 0.14, 1.24, 0.82, steel, 't');                            // решётка
  for (i = 0; i < 7; i++) b.box(2.69, 0, 1.14 + i * 0.10, 0.06, 1.10, 0.05, 0x22262a, 'm');
  /* крылья */
  [-1, 1].forEach(function (s) {
    b.plateXZ([[1.05, 0.90], [1.25, 1.42], [1.95, 1.52], [2.55, 1.24], [2.66, 0.86], [2.46, 0.80], [1.30, 0.76]], 0.50, shade(col, 0.84), 'p', 0, s * 1.02, 0);
    b.cyl(2.60, s * 0.92, 1.52, 0.20, 0.22, 0.22, dark, 'p', 'x', 12);           // фара
    b.cyl(2.72, s * 0.92, 1.52, 0.18, 0.18, 0.05, 0xfff0c8, 'e', 'x', 12);
    b.box(0.20, s * 1.14, 0.92, 1.30, 0.30, 0.07, dark, 'm');                    // подножка
  });
  /* кабина */
  b.box(0.40, 0, 1.66, 1.70, 1.90, 1.30, col, 'p');
  b.box(0.40, 0, 2.34, 1.76, 1.96, 0.12, shade(col, 1.1), 'p');
  b.box(1.26, 0, 1.94, 0.10, 1.62, 0.74, 0xc8dde6, 'g', 0, -0.22, 0);            // лобовое стекло
  b.box(1.26, 0, 1.94, 0.08, 0.08, 0.80, col, 'p', 0, 0, 0.14);
  [-1, 1].forEach(function (s) {
    b.box(0.40, s * 0.98, 1.96, 1.00, 0.06, 0.66, 0xc8dde6, 'g');
    b.box(0.40, s * 1.00, 1.34, 1.50, 0.05, 0.56, shade(col, 1.06), 'p');
    b.box(0.90, s * 1.03, 1.44, 0.22, 0.04, 0.05, 0xb0b6bc, 't');
    b.limb(1.20, s * 0.98, 2.20, 1.26, s * 1.24, 2.28, 0.03, 0.03, steel, 't', 6);
    b.cyl(1.30, s * 1.28, 2.30, 0.14, 0.14, 0.05, 0xb0b6bc, 't', 'x', 10);        // зеркало
  });
  /* кузов */
  var by = era <= 1 ? 0.1 : -0.4;
  b.box(by - 1.90, 0, 1.22, 2.90, 2.10, 0.20, shade(col, 0.9), 'm');              // пол кузова
  [-1, 1].forEach(function (s) {
    b.box(by - 1.90, s * 1.04, 1.62, 2.90, 0.10, 0.70, shade(col, 0.96), 'm');    // борта
    for (i = 0; i < 4; i++) b.box(by - 3.20 + i * 0.90, s * 1.08, 1.62, 0.10, 0.08, 0.76, shade(col, 0.8), 'm');
  });
  b.box(by - 3.30, 0, 1.62, 0.10, 2.10, 0.70, shade(col, 0.96), 'm');              // задний борт
  b.box(by - 0.55, 0, 1.66, 0.10, 2.10, 0.78, shade(col, 0.9), 'm');               // передний борт
  if (opt.canvas !== false) {
    /* тент на дугах */
    for (i = 0; i < 4; i++) {
      var ax2 = by - 3.10 + i * 0.85;
      b.tube([[ax2, -1.04, 1.96], [ax2, -0.60, 2.66], [ax2, 0.60, 2.66], [ax2, 1.04, 1.96]], 0.045, steel, 't', 12, 6);
    }
    b.cyl(by - 1.90, 0, 2.30, 1.06, 1.06, 2.90, opt.canvasColor === undefined ? 0x6b7256 : opt.canvasColor, 'f', 'x', 14);
    b.box(by - 1.90, 0, 2.02, 2.92, 2.14, 0.66, opt.canvasColor === undefined ? 0x6b7256 : opt.canvasColor, 'f');
    b.box(by - 1.90, 0, 2.72, 2.90, 1.10, 0.10, shade(opt.canvasColor === undefined ? 0x6b7256 : opt.canvasColor, 1.1), 'f');
  }
  /* мелочи */
  b.cyl(2.10, 0, 2.02, 0.09, 0.09, 0.90, dark, 't', 'z', 10);                     // выхлопная труба
  b.cyl(2.10, 0, 2.46, 0.07, 0.07, 0.14, 0x0e1012, 'm', 'z', 10);
  b.box(2.80, 0, 0.86, 0.14, 2.00, 0.16, steel, 't');                            // бампер
  b.box(2.88, 0, 0.90, 0.16, 0.30, 0.16, dark, 't');                             // лебёдка
  b.cyl(-3.55, 0, 1.00, 0.10, 0.10, 0.12, 0xdd2222, 'e', 'x', 10);
  b.cyl(1.00, 0, 2.44, 0.10, 0.10, 0.10, 0xffaa33, 'e', 'z', 10);                 // проблесковый маяк (современный)

  var g = b.done();
  var wcol = era <= 1 ? { wood: true, rim: shade(col, 1.2), tyre: dark, spokes: 10, hub: steel }
                     : { wood: false, rim: shade(col, 0.8), tyre: 0x16181c, hub: steel, spokes: 6, tread: 24 };
  [1.60, -1.70].forEach(function (x, k) {
    [-1, 1].forEach(function (s) {
      putWheel(g, wh, x, s * 1.06, 0.62, 0.62, 0.22, wcol);
      if (k === 1 && era >= 2) putWheel(g, wh, x, s * 0.72, 0.62, 0.62, 0.20, wcol);   // сдвоенные задние
    });
  });
  g.userData.wh = wh; g.userData.len = 7.4;
  return g;
}

global.__V3D_HD_TRANSPORT__ = {
  horse: horse, coachman: coachman, wagon: wagon, carriage: carriage,
  steamTrain: steamTrain, modernTrain: modernTrain, van: van,
  car1936: car1936, carModern: carModern, truck: truck
};

})(typeof window !== 'undefined' ? window : globalThis);

/* ===== part3-army.js ===== */
/* ============================================================================
   VESTARA · HD 3D-модели, часть 3а: армия, техника, авиация, ракеты
   ========================================================================== */
(function (global) {
'use strict';
var T = global.THREE;
if (!T) return;
var C = global.__V3D_HD_CORE__;
var B = C.B, PI = C.PI, HALF = C.HALF, TAU = C.TAU, shade = C.shade;
var putWheel = C.putWheel, rivets = C.rivets, windowRow = C.windowRow;
var TR = global.__V3D_HD_TRANSPORT__;
var horse = TR.horse;

/* ================================================================ ПЕХОТИНЕЦ */
/* Фигура 1.78 м, смотрит в +X. era: 1 — 1914, 3 — 1945, 4 — современный. */
function infantry(opt) {
  opt = opt || {};
  var era = opt.era === undefined ? 3 : opt.era;
  var b = new B();
  var skin = 0xd8a883, boot = 0x1a1512, i;

  /* цвета обмундирования по эпохе */
  var uni = opt.color === undefined ? (era <= 1 ? 0x6d6b4e : era <= 3 ? 0x4f5a3c : 0x4a5245) : opt.color;
  var uniD = shade(uni, 0.78), equip = era <= 1 ? 0x6b4a2a : era <= 3 ? 0x3a3128 : 0x2e332c;

  /* ноги */
  [-1, 1].forEach(function (s) {
    var y = s * 0.13;
    b.limb(0, y, 0.90, 0.02, y, 0.48, 0.115, 0.095, uniD, 'f', 10);           // бедро
    b.limb(0.02, y, 0.48, -0.01, y, 0.12, 0.095, 0.08, uniD, 'f', 10);         // голень
    b.box(0.05, y, 0.06, 0.30, 0.14, 0.13, boot, 'm');                          // сапог/ботинок
    b.box(-0.10, y, 0.10, 0.10, 0.13, 0.18, boot, 'm');                         // голенище
    if (era >= 4) {
      b.box(0.10, y, 0.50, 0.10, 0.14, 0.16, 0x23271f, 'm');                     // наколенник
      b.box(0.03, y, 0.30, 0.13, 0.16, 0.24, 0x3a4034, 'f');                     // накладка
    }
  });

  /* туловище */
  b.box(0, 0, 1.22, 0.30, 0.44, 0.66, uni, 'f');                                  // торс
  b.sph(0.02, 0, 1.44, 0.20, 0.24, 0.16, uni, 'f', 12);                           // плечи
  b.box(0.16, 0, 1.30, 0.06, 0.36, 0.44, shade(uni, 1.06), 'f');                  // грудь
  if (era <= 3) {
    /* шинель: подол, ремень, складки */
    b.cyl(0, 0, 0.86, 0.30, 0.34, 0.44, uni, 'f', 'z', 12);
    b.box(0.20, 0, 0.90, 0.05, 0.44, 0.40, shade(uni, 0.9), 'f');
    b.cyl(0, 0, 1.04, 0.30, 0.30, 0.10, 0x2a2018, 'm', 'z', 12);                 // ремень
    b.box(0.28, 0, 1.04, 0.06, 0.12, 0.10, 0xb8a068, 't');                        // пряжка
    [-1, 1].forEach(function (s) {                                                // подсумки
      b.box(0.06, s * 0.26, 1.00, 0.16, 0.12, 0.16, equip, 'm');
      b.box(0.06, s * 0.26, 1.09, 0.17, 0.13, 0.04, shade(equip, 1.2), 'm');
    });
    b.box(-0.22, 0, 1.24, 0.24, 0.34, 0.42, equip, 'm');                         // ранец/сидор
    b.cyl(-0.22, 0, 1.48, 0.11, 0.11, 0.40, shade(equip, 1.15), 'f', 'y', 10);    // скатка
    b.box(-0.22, 0.20, 1.16, 0.18, 0.06, 0.28, shade(equip, 0.85), 'm');          // фляга
    b.box(-0.22, -0.20, 1.10, 0.10, 0.05, 0.30, 0x3a3f36, 'm');                   // лопатка
  } else {
    /* современная экипировка: бронежилет, разгрузка, подсумки */
    b.box(0, 0, 1.24, 0.34, 0.50, 0.56, 0x2f342b, 'f');                           // бронежилет
    b.box(0.18, 0, 1.26, 0.10, 0.44, 0.48, 0x3a4034, 'f');
    b.box(-0.20, 0, 1.26, 0.12, 0.44, 0.48, 0x3a4034, 'f');
    for (i = 0; i < 3; i++) {
      b.box(0.24, -0.14 + i * 0.14, 1.20, 0.10, 0.11, 0.20, 0x424a3c, 'f');       // подсумки разгрузки
      b.box(0.24, -0.14 + i * 0.14, 1.31, 0.11, 0.12, 0.04, 0x2a2f26, 'f');
    }
    b.box(-0.24, 0, 1.30, 0.22, 0.36, 0.46, 0x39402f, 'f');                        // рюкзак
    b.box(-0.24, 0, 1.56, 0.20, 0.30, 0.08, 0x2a2f26, 'f');
    [-1, 1].forEach(function (s) { b.box(0, s * 0.30, 1.00, 0.14, 0.10, 0.22, 0x2f342b, 'f'); }); // набедренные
    b.box(0.10, -0.30, 1.00, 0.10, 0.08, 0.14, 0x1f231c, 'm');                    // кобура
  }

  /* руки */
  [-1, 1].forEach(function (s) {
    b.limb(0.02, s * 0.26, 1.42, 0.06, s * 0.34, 1.14, 0.085, 0.075, uni, 'f', 10); // плечо
    b.limb(0.06, s * 0.34, 1.14, 0.26, s * 0.26, 1.16, 0.07, 0.06, uni, 'f', 10);  // предплечье
    b.sph(0.31, s * 0.24, 1.16, 0.07, 0.06, 0.06, skin, 'm', 8);                   // кисть
    b.box(0.02, s * 0.30, 1.36, 0.14, 0.06, 0.10, shade(uni, 1.15), 'f');          // погон
  });

  /* голова */
  b.cyl(0, 0, 1.56, 0.07, 0.07, 0.12, skin, 'm', 'z', 8);                          // шея
  b.sph(0.01, 0, 1.66, 0.13, 0.12, 0.15, skin, 'm', 14);                            // голова
  b.box(0.14, 0, 1.64, 0.06, 0.05, 0.07, shade(skin, 0.92), 'm');                   // нос
  [-1, 1].forEach(function (s) {
    b.sph(0.10, s * 0.06, 1.70, 0.025, 0.03, 0.025, 0x1a1512, 'm', 6);               // глаза
    b.sph(-0.01, s * 0.13, 1.65, 0.03, 0.03, 0.05, shade(skin, 0.95), 'm', 6);       // уши
  });
  b.box(0.12, 0, 1.58, 0.05, 0.10, 0.04, shade(skin, 0.85), 'm');                   // рот/подбородок

  /* головной убор */
  if (era <= 1) {
    b.cyl(0, 0, 1.79, 0.15, 0.13, 0.13, 0x2f3a52, 'f', 'z', 14);                     // фуражка
    b.cyl(0.06, 0, 1.74, 0.14, 0.14, 0.04, 0x141a26, 'f', 'z', 14);
    b.box(0.16, 0, 1.78, 0.03, 0.10, 0.06, 0xc9a227, 't');                          // кокарда
    b.box(0.10, 0, 1.74, 0.10, 0.26, 0.03, 0x0e1118, 'f');                          // козырёк
  } else if (era <= 3) {
    b.lathe(0, 0, 1.70, [[0.17, 0], [0.16, 0.10], [0.13, 0.19], [0.06, 0.24], [0, 0.25]],
            0x3a4a34, 'p', 'z', 16);                                               // каска
    b.cyl(0, 0, 1.71, 0.18, 0.17, 0.05, 0x2c3a28, 'p', 'z', 16);
    b.box(0.16, 0, 1.69, 0.06, 0.22, 0.04, 0x2c3a28, 'p');                          // козырёк каски
    b.tor(0, 0, 1.64, 0.14, 0.02, 0x1f2a1c, 'm', 'z', 12);                           // ремешок
  } else {
    b.lathe(0, 0, 1.71, [[0.16, 0], [0.15, 0.12], [0.12, 0.20], [0.05, 0.23], [0, 0.24]],
            0x3c4234, 'm', 'z', 16);                                               // современная каска
    b.box(0, 0, 1.76, 0.36, 0.05, 0.05, 0x1f231c, 'm');                             // рельс
    b.box(0.17, 0, 1.72, 0.06, 0.24, 0.10, 0x2a2f26, 'm');                          // крепление ПНВ
    b.box(0.20, 0, 1.68, 0.05, 0.20, 0.10, 0x1a1e18, 'm');                          // очки/маска
    [-1, 1].forEach(function (s) { b.box(-0.02, s * 0.15, 1.66, 0.10, 0.06, 0.12, 0x23271f, 'm'); }); // наушники
    b.limb(-0.02, 0.15, 1.60, 0.14, 0.10, 1.58, 0.012, 0.012, 0x1a1e18, 'm', 5);     // микрофон
    b.box(-0.14, 0, 1.72, 0.14, 0.10, 0.16, 0x2a2f26, 'm');                         // аккумулятор/рация
  }

  /* оружие */
  if (era <= 3) {
    /* винтовка: ложе, ствол, штык, ремень */
    b.box(0.34, 0.22, 1.16, 0.90, 0.07, 0.10, 0x6b4a2a, 'm', 0, 0, 0.10);             // ложе
    b.cyl(0.86, 0.22, 1.20, 0.022, 0.022, 0.70, 0x2a2c30, 't', 'x', 8);              // ствол
    b.box(0.30, 0.22, 1.22, 0.16, 0.05, 0.05, 0x2a2c30, 't');                        // затвор
    b.box(0.20, 0.22, 1.14, 0.30, 0.06, 0.16, 0x5a3f24, 'm');                        // приклад
    if (era <= 1) {
      b.cone(1.32, 0.22, 1.20, 0.025, 0.44, 0xb8bcc0, 't', 'x', 8);                  // штык
    } else {
      b.cyl(0.40, 0.22, 1.02, 0.04, 0.05, 0.22, 0x2a2c30, 't', 'z', 8);              // магазин
      b.box(0.62, 0.22, 1.26, 0.10, 0.04, 0.06, 0x2a2c30, 't');                      // мушка
    }
    b.tube([[0.10, 0.22, 1.10], [0.50, 0.20, 1.02], [0.95, 0.22, 1.16]], 0.014, 0x3a2a1c, 'm', 8, 4); // ремень
  } else {
    /* автомат: ствольная коробка, ствол, магазин, приклад, прицел, ремень */
    b.box(0.42, 0.22, 1.20, 0.52, 0.07, 0.10, 0x23271f, 'm');
    b.box(0.30, 0.22, 1.14, 0.22, 0.06, 0.16, 0x2a2f26, 'm');                        // приклад
    b.cyl(0.80, 0.22, 1.21, 0.020, 0.020, 0.44, 0x16181c, 't', 'x', 8);              // ствол
    b.cyl(1.02, 0.22, 1.21, 0.028, 0.028, 0.10, 0x16181c, 't', 'x', 8);              // ДТК
    b.box(0.52, 0.22, 1.05, 0.10, 0.06, 0.22, 0x16181c, 'm', 0, 0, 0.20);            // магазин
    b.box(0.46, 0.22, 1.29, 0.20, 0.05, 0.07, 0x2a2f26, 'm');                        // прицел
    b.box(0.70, 0.22, 1.28, 0.14, 0.04, 0.05, 0x2a2f26, 'm');                        // цевье
    b.tube([[0.18, 0.20, 1.14], [0.60, 0.18, 1.06], [1.00, 0.22, 1.18]], 0.014, 0x2a2f26, 'm', 8, 4);
  }
  return b.done({ kind: 'infantry', era: era });
}

/* ================================================================= КАВАЛЕРИЯ */
function cavalry(opt) {
  opt = opt || {};
  var b = new B();
  var uni = opt.color === undefined ? 0x4a5236 : opt.color;
  var metal = 0xb8bcc0;

  b.at(0, 0, 0, 0, 0, 0, function (bb) {
    horse(bb, { body: opt.horseColor === undefined ? 0x5a3d28 : opt.horseColor, saddle: true, saddleCloth: opt.clothColor === undefined ? 0x2f3a52 : opt.clothColor, reins: true });
  });

  /* всадник */
  b.at(-0.05, 0, 1.62, 0, 0, 0, function (bb) {
    /* ноги в стременах */
    [-1, 1].forEach(function (s) {
      bb.limb(0.05, s * 0.20, 0.02, 0.22, s * 0.44, -0.30, 0.13, 0.10, shade(uni, 0.8), 'f', 10);
      bb.limb(0.22, s * 0.44, -0.30, 0.10, s * 0.44, -0.76, 0.10, 0.085, 0x1a1512, 'm', 10);
      bb.box(0.18, s * 0.46, -0.82, 0.26, 0.14, 0.12, 0x14120f, 'm');
      bb.box(0.10, s * 0.40, -0.42, 0.12, 0.10, 0.26, metal, 't');                 // шпора
    });
    /* торс */
    bb.box(0, 0, 0.34, 0.32, 0.46, 0.66, uni, 'f');
    bb.sph(0.02, 0, 0.60, 0.20, 0.25, 0.16, uni, 'f', 12);
    bb.cyl(0, 0, 0.06, 0.30, 0.30, 0.10, 0x2a2018, 'm', 'z', 12);                  // пояс
    [-1, 1].forEach(function (s) {
      bb.box(0.02, s * 0.30, 0.52, 0.16, 0.06, 0.12, 0xc9a227, 't');                // погон
      bb.box(0.06, s * 0.26, 0.10, 0.16, 0.12, 0.16, 0x3a2a1c, 'm');               // подсумок
    });
    /* руки: правая с шашкой/пикой, левая с поводьями */
    bb.limb(0.02, 0.28, 0.60, 0.20, 0.40, 0.36, 0.09, 0.075, uni, 'f', 10);
    bb.limb(0.20, 0.40, 0.36, 0.42, 0.32, 0.40, 0.07, 0.06, uni, 'f', 10);
    bb.sph(0.46, 0.30, 0.42, 0.07, 0.06, 0.06, 0xd8a883, 'm', 8);
    bb.limb(0.02, -0.28, 0.60, 0.24, -0.34, 0.44, 0.09, 0.075, uni, 'f', 10);
    bb.limb(0.24, -0.34, 0.44, 0.46, -0.22, 0.52, 0.07, 0.06, uni, 'f', 10);
    bb.sph(0.50, -0.20, 0.54, 0.07, 0.06, 0.06, 0xd8a883, 'm', 8);
    /* шашка: эфес и изогнутый клинок */
    bb.limb(0.46, 0.30, 0.42, 0.66, 0.34, 0.56, 0.035, 0.030, 0x2a2018, 'm', 8);
    bb.box(0.50, 0.30, 0.34, 0.06, 0.20, 0.03, 0xc9a227, 't');
    bb.limb(0.66, 0.34, 0.56, 1.10, 0.44, 1.06, 0.028, 0.022, metal, 't', 8);
    bb.limb(1.10, 0.44, 1.06, 1.42, 0.50, 1.42, 0.022, 0.010, metal, 't', 8);
    /* голова */
    bb.cyl(0, 0, 0.72, 0.07, 0.07, 0.12, 0xd8a883, 'm', 'z', 8);
    bb.sph(0.01, 0, 0.82, 0.13, 0.12, 0.15, 0xd8a883, 'm', 14);
    bb.box(0.14, 0, 0.80, 0.06, 0.05, 0.07, 0xcf9d78, 'm');
    /* каска/кивер с султаном */
    bb.lathe(0, 0, 0.88, [[0.16, 0], [0.15, 0.14], [0.11, 0.22], [0.05, 0.26], [0, 0.27]], 0x2b3348, 'p', 'z', 16);
    bb.cyl(0.02, 0, 0.90, 0.17, 0.16, 0.05, 0x1e2434, 'p', 'z', 16);
    bb.box(0.16, 0, 0.90, 0.10, 0.24, 0.03, 0x0e1118, 'f');
    bb.cone(-0.04, 0, 1.22, 0.07, 0.26, 0xd8c9a3, 'f', 'z', 10);                   // султан
    bb.tor(0, 0, 0.80, 0.14, 0.02, 0x1a1f2c, 'm', 'z', 12);
  });

  /* пика (по желанию) */
  if (opt.lance) {
    b.limb(0.30, 0.34, 2.00, 2.40, 0.34, 3.40, 0.035, 0.028, 0x6b4a2a, 'm', 8);
    b.cone(2.55, 0.34, 3.50, 0.05, 0.30, metal, 't', 'x', 8);
    b.box(1.90, 0.34, 3.14, 0.36, 0.04, 0.24, opt.pennonColor === undefined ? 0xb02a2a : opt.pennonColor, 'f');
  }
  return b.done({ kind: 'cavalry', era: 1 });
}

/* ============================================================== АРТИЛЛЕРИЯ */
/* Полевое орудие: щит, ствол с дульным тормозом, станины, колёса, передковый ящик. */
function artillery(opt) {
  opt = opt || {};
  var era = opt.era === undefined ? 3 : opt.era;
  var b = new B();
  var col = opt.color === undefined ? (era <= 1 ? 0x4a4a42 : 0x3d4a33) : opt.color;
  var steel = 0x2a2c30, wh = [];

  /* щит */
  b.plateXZ([[0.30, 0.66], [0.42, 1.86], [-0.02, 1.94], [-0.12, 1.30], [-0.10, 0.70]], 1.62, shade(col, 1.08), 'p', 0, 0, 0);
  b.box(0.30, 0, 1.94, 0.14, 1.30, 0.06, shade(col, 1.2), 'p');
  b.box(0.26, 0.28, 1.56, 0.06, 0.34, 0.42, 0x1c1e20, 'm');                        // амбразура прицела
  b.box(0.24, -0.30, 1.60, 0.06, 0.30, 0.34, 0x1c1e20, 'm');
  rivets(b, 0.32, -0.78, 0.80, 0.32, -0.78, 1.80, 8, 0.022, steel);
  rivets(b, 0.32, 0.78, 0.80, 0.32, 0.78, 1.80, 8, 0.022, steel);

  /* ствол: казённик, труба, дульный тормоз */
  b.cyl(0.60, 0, 1.42, 0.20, 0.24, 1.10, steel, 't', 'x', 16);                       // казённик
  b.box(0.10, 0, 1.42, 0.30, 0.44, 0.44, shade(steel, 1.3), 't');                     // затвор
  b.cyl(1.90, 0, 1.46, 0.12, 0.16, 1.80, shade(steel, 1.1), 't', 'x', 16);            // ствол
  b.cyl(3.00, 0, 1.50, 0.10, 0.12, 0.70, steel, 't', 'x', 16);
  b.cyl(3.36, 0, 1.51, 0.17, 0.17, 0.30, shade(steel, 1.4), 't', 'x', 14);           // дульный тормоз
  [-1, 1].forEach(function (s) { b.box(3.36, s * 0.17, 1.51, 0.16, 0.06, 0.16, 0x0e1012, 'm'); });
  b.box(1.20, 0, 1.60, 1.20, 0.44, 0.24, shade(col, 0.9), 'p');                       // люлька
  b.cyl(1.20, 0, 1.30, 0.10, 0.10, 0.50, steel, 't', 'y', 10);                       // цапфы
  b.cyl(1.30, 0, 1.74, 0.05, 0.05, 1.30, steel, 't', 'x', 8);                        // противооткатные цилиндры
  b.cyl(1.30, 0.20, 1.74, 0.04, 0.04, 1.20, shade(steel, 1.2), 't', 'x', 8);

  /* лафет: станины, ось, колёса */
  b.box(0.20, 0, 0.98, 1.30, 1.10, 0.30, shade(col, 0.95), 'p');                      // стан
  [-1, 1].forEach(function (s) {
    b.limb(0.00, s * 0.40, 0.92, -2.10, s * 1.02, 0.34, 0.16, 0.11, shade(col, 0.9), 'p', 8); // станина
    b.box(-2.20, s * 1.06, 0.28, 0.30, 0.26, 0.34, steel, 't');                       // сошник
    b.box(-2.24, s * 1.06, 0.10, 0.36, 0.30, 0.10, steel, 't');
    b.box(-1.00, s * 0.72, 0.62, 0.20, 0.16, 0.14, steel, 't');                       // кронштейн
  });
  b.cyl(0.20, 0, 0.72, 0.13, 0.13, 2.30, steel, 't', 'y', 12);                        // ось
  b.box(-1.10, 0, 0.78, 0.26, 1.50, 0.12, shade(col, 0.85), 'p');                     // поперечина станин
  /* прицел и сиденье */
  b.box(0.26, 0.52, 1.50, 0.34, 0.26, 0.28, steel, 't');
  b.cyl(0.44, 0.52, 1.56, 0.07, 0.07, 0.24, 0x9fb6c8, 'g', 'x', 10);
  b.box(-0.40, 0.58, 1.10, 0.36, 0.30, 0.08, shade(col, 0.8), 'p');

  var g = b.done();
  var wopt = era <= 1 ? { wood: true, rim: shade(col, 1.15), tyre: 0x2a2724, spokes: 12, hub: steel }
                       : { wood: false, rim: shade(col, 0.85), tyre: 0x1a1c1e, hub: steel, spokes: 6, tread: 26 };
  putWheel(g, wh, 0.20, 1.16, 0.72, 0.72, 0.20, wopt);
  putWheel(g, wh, 0.20, -1.16, 0.72, 0.72, 0.20, wopt);

  /* передковый ящик и снаряды */
  var b2 = new B();
  if (opt.limber !== false) {
    b2.box(3.90, 0, 0.92, 1.50, 1.30, 0.90, shade(col, 0.98), 'p');
    b2.box(3.90, 0, 1.40, 1.56, 1.36, 0.10, shade(col, 1.12), 'p');
    [-1, 1].forEach(function (s) {
      b2.box(3.90, s * 0.68, 1.00, 1.40, 0.06, 0.74, shade(col, 0.86), 'p');
      rivets(b2, 3.24, s * 0.71, 0.66, 4.56, s * 0.71, 0.66, 8, 0.02, steel);
    });
    b2.box(4.66, 0, 0.92, 0.10, 1.24, 0.84, shade(col, 0.9), 'p');
    b2.cyl(3.20, 0, 0.92, 0.10, 0.10, 1.00, steel, 't', 'y', 10);
    var gl = b2.done();
    putWheel(gl, wh, 3.90, 0.86, 0.62, 0.62, 0.16, wopt);
    putWheel(gl, wh, 3.90, -0.86, 0.62, 0.62, 0.16, wopt);
    g.add(gl);
    var b3 = new B();
    /* дышло передка */
    b3.limb(4.70, 0, 0.86, 6.30, 0, 0.70, 0.09, 0.06, 0x6b4a2a, 'm', 8);
    [-1, 1].forEach(function (s) {
      b3.cyl(2.90, s * 0.50, 1.66, 0.10, 0.10, 0.46, 0x8a7a3a, 't', 'x', 10);          // снаряды в гнезде
      b3.cone(2.66, s * 0.50, 1.66, 0.10, 0.20, 0x5a5f45, 't', 'x', 10);
    });
    g.add(b3.done());
  } else {
    [-1, 1].forEach(function (s) {
      b2.cyl(1.00, s * 1.50, 0.16, 0.11, 0.11, 0.62, 0x8a7a3a, 't', 'z', 10);
      b2.cone(1.00, s * 1.50, 0.56, 0.11, 0.24, 0x5a5f45, 't', 'z', 10);
    });
    g.add(b2.done());
  }
  g.userData.wh = wh; g.userData.len = 6.6;
  return g;
}

/* ==================================================================== ТАНКИ */
/* Гусеничная лента: цепь траков по замкнутой траектории (два круга + две прямые). */
function tracks(b, halfLen, R, y, w, colTrack, colWheel, nLinks) {
  var i, links = nLinks || 46;
  for (i = 0; i < links; i++) {
    var t = i / links, pos, ang;
    var straight = halfLen * 2, arc = PI * R, per = straight * 2 + arc * 2, d = t * per;
    if (d < straight) { pos = [halfLen - d, R * 2]; ang = 0; }
    else if (d < straight + arc) {
      var a = (d - straight) / R;
      pos = [-halfLen - Math.sin(a) * R, R + Math.cos(a) * R]; ang = -a;
    } else if (d < straight * 2 + arc) {
      pos = [-halfLen + (d - straight - arc), 0]; ang = PI;
    } else {
      var a2 = (d - straight * 2 - arc) / R;
      pos = [halfLen + Math.sin(a2) * R, R - Math.cos(a2) * R]; ang = PI - a2;
    }
    b.box(pos[0], y, pos[1], 0.30, w, 0.10, shade(colTrack, 0.82 + (i % 3) * 0.1), 'm', 0, -ang, 0);
    b.box(pos[0], y, pos[1] + 0.06, 0.10, w * 0.86, 0.05, shade(colTrack, 0.6), 'm', 0, -ang, 0);
  }
}

/* Танк 1945 (по мотивам Т-34) и современный основной танк. */
function tank(opt) {
  opt = opt || {};
  var era = opt.era === undefined ? 3 : opt.era;
  var modern = era >= 4;
  var b = new B();
  var col = opt.color === undefined ? (modern ? 0x4a5245 : 0x3d4a33) : opt.color;
  var colD = shade(col, 0.78), trackCol = 0x24262a, steel = 0x35383d, wh = [];
  var HL = modern ? 3.05 : 2.65, TR_R = modern ? 0.44 : 0.42;

  /* корпус: наклонная броня */
  var hullTop = modern ? 1.32 : 1.22;
  b.plateXZ([[-HL - 0.2, 0.52], [-HL - 0.1, hullTop], [HL * 0.55, hullTop + 0.06], [HL + 0.35, 0.78], [HL + 0.30, 0.50]],
             2.10, col, 'p', 0, 0, 0);
  b.box(0, 0, 0.42, HL * 2 + 0.5, 2.10, 0.34, colD, 'm');                            // днище
  /* борта с наклоном и надгусеничные полки */
  [-1, 1].forEach(function (s) {
    b.box(0, s * 1.20, 0.94, HL * 2 + 0.2, 0.44, 0.12, col, 'p');                     // полка
    b.plateXZ([[-HL, 0.60], [-HL, 1.12], [HL, 1.12], [HL + 0.1, 0.62]], 0.22, colD, 'p', 0, s * 1.10, 0);
    /* топливные баки, ящики, запасные траки */
    if (!modern) {
      b.cyl(-0.4, s * 1.42, 1.16, 0.22, 0.22, 1.50, colD, 'p', 'x', 14);
      b.box(-0.4, s * 1.42, 1.40, 1.30, 0.10, 0.10, steel, 't');
      b.box(1.40, s * 1.32, 1.06, 0.70, 0.28, 0.30, colD, 'm');
    } else {
      /* бортовые экраны и динамическая защита */
      for (var i = 0; i < 6; i++) {
        b.box(-HL + 0.5 + i * 0.95, s * 1.32, 0.86, 0.86, 0.10, 0.62, shade(col, 0.92 + (i % 2) * 0.06), 'p');
      }
      for (var j = 0; j < 8; j++) {
        b.box(-HL + 0.3 + j * 0.78, s * 1.18, 1.18, 0.60, 0.16, 0.14, shade(col, 1.05), 'p');
      }
    }
    rivets(b, -HL, s * 1.12, 1.10, HL, s * 1.12, 1.10, 18, 0.026, steel);
  });
  /* нос: наклонный лист, фара, буксирные крюки, запасные траки */
  b.plateXZ([[HL * 0.55, hullTop + 0.06], [HL + 0.35, 0.78], [HL + 0.30, 0.50], [HL * 0.55, 0.60]], 1.90, shade(col, 1.05), 'p', 0, 0, 0);
  [-1, 1].forEach(function (s) {
    b.cyl(HL + 0.20, s * 0.72, 1.02, 0.16, 0.18, 0.16, steel, 't', 'x', 12);            // фара
    b.cyl(HL + 0.30, s * 0.72, 1.02, 0.14, 0.14, 0.04, 0xfff0c8, 'e', 'x', 12);
    b.box(HL + 0.10, s * 0.50, 0.58, 0.24, 0.16, 0.20, steel, 't');                     // крюк
    b.tor(HL + 0.22, s * 0.50, 0.58, 0.10, 0.03, steel, 't', 'y', 10);
  });
  for (var tp = 0; tp < 5; tp++) {
    b.box(HL + 0.24, -0.60 + tp * 0.30, 0.86, 0.10, 0.24, 0.30, trackCol, 'm');         // запасные траки на носу
  }
  /* моторное отделение: жалюзи, выхлоп, бревно */
  b.box(-HL + 0.90, 0, hullTop + 0.12, 1.60, 1.70, 0.10, colD, 'm');
  for (var v = 0; v < 7; v++) b.box(-HL + 0.30 + v * 0.22, 0, hullTop + 0.18, 0.12, 1.50, 0.05, steel, 'm');
  b.cyl(-HL - 0.02, 0.70, 0.96, 0.10, 0.10, 0.50, 0x1a1c1e, 't', 'x', 10);
  if (!modern) {
    b.cyl(-HL - 0.10, 0, 1.30, 0.22, 0.22, 2.00, 0x6b4a2a, 'm', 'y', 12);               // бревно для самовытаскивания
    b.cyl(-HL - 0.10, 0.98, 1.30, 0.20, 0.20, 0.06, 0x8a6238, 'm', 'y', 12);
  }
  /* тросы на борту */
  [-1, 1].forEach(function (s) {
    b.tube([[-HL + 0.3, s * 1.16, 1.10], [-0.5, s * 1.22, 1.04], [HL - 0.4, s * 1.16, 1.02]], 0.035, steel, 't', 12, 6);
  });

  /* башня */
  var tz = hullTop + 0.06, tR = modern ? 1.16 : 1.02, tH = modern ? 0.78 : 0.72;
  b.cyl(0.30, 0, tz + 0.06, tR * 1.02, tR * 1.02, 0.16, colD, 'p', 'z', 18);            // погон
  b.lathe(0.30, 0, tz + 0.10, [[tR, 0], [tR * 0.98, tH * 0.55], [tR * 0.80, tH], [0.02, tH + 0.04]], col, 'p', 'z', 18);
  b.box(0.30, 0, tz + tH + 0.10, tR * 1.10, tR * 1.30, 0.10, shade(col, 1.06), 'p');     // крыша башни
  /* маска пушки */
  b.box(0.30 + tR * 0.92, 0, tz + 0.40, 0.60, 0.90, 0.62, shade(col, 0.92), 'p');
  b.cyl(0.30 + tR * 1.25, 0, tz + 0.42, 0.24, 0.30, 0.40, steel, 't', 'x', 14);
  /* орудие */
  var gunLen = modern ? 4.60 : 3.30;
  var gx = 0.30 + tR * 1.45;
  b.cyl(gx + gunLen * 0.25, 0, tz + 0.42, modern ? 0.13 : 0.11, modern ? 0.16 : 0.13, gunLen * 0.5, steel, 't', 'x', 16);
  b.cyl(gx + gunLen * 0.72, 0, tz + 0.42, modern ? 0.11 : 0.10, modern ? 0.12 : 0.11, gunLen * 0.45, shade(steel, 1.15), 't', 'x', 16);
  if (modern) {
    b.cyl(gx + gunLen * 0.45, 0, tz + 0.42, 0.16, 0.16, gunLen * 0.30, shade(col, 0.9), 'm', 'x', 14); // теплоизоляционный кожух
    b.cyl(gx + gunLen * 0.97, 0, tz + 0.42, 0.13, 0.13, 0.24, 0x1a1c1e, 'm', 'x', 12);
  } else {
    b.cyl(gx + gunLen * 0.98, 0, tz + 0.42, 0.15, 0.13, 0.20, shade(steel, 1.3), 't', 'x', 12);
  }
  /* люки, башенка, приборы */
  b.cyl(0.05, 0.42, tz + tH + 0.14, 0.32, 0.34, 0.16, colD, 'p', 'z', 14);            // командирская башенка
  b.cyl(0.05, 0.42, tz + tH + 0.26, 0.28, 0.28, 0.10, shade(col, 1.1), 'p', 'z', 14);
  b.box(0.05, 0.42, tz + tH + 0.32, 0.14, 0.14, 0.06, steel, 't');
  b.cyl(0.05, -0.44, tz + tH + 0.14, 0.26, 0.28, 0.12, colD, 'p', 'z', 14);           // люк наводчика
  b.box(0.05, -0.44, tz + tH + 0.22, 0.12, 0.30, 0.06, steel, 't');
  [-1, 1].forEach(function (s) {
    b.box(0.90, s * 0.44, tz + tH - 0.06, 0.30, 0.24, 0.20, steel, 't');               // приборы наблюдения
    b.box(0.94, s * 0.44, tz + tH - 0.04, 0.22, 0.18, 0.14, 0x9fb6c8, 'g');
    b.limb(-0.55, s * 0.72, tz + tH - 0.10, 0.50, s * 0.86, tz + tH - 0.10, 0.03, 0.03, steel, 't', 6); // поручень
  });
  if (modern) {
    /* динамическая защита на башне, корзина, прицел, пулемёт */
    for (var d = 0; d < 5; d++) {
      b.box(-0.20 + d * 0.42, 0, tz + tH + 0.10, 0.34, tR * 1.7, 0.12, shade(col, 1.04), 'p', 0, 0, 0);
    }
    [-1, 1].forEach(function (s) {
      for (var d2 = 0; d2 < 4; d2++) {
        b.box(0.30 - d2 * 0.44, s * (tR * 0.92), tz + 0.44, 0.38, 0.18, 0.36, shade(col, 1.08), 'p', 0, 0, s * 0.3);
      }
    });
    b.box(-tR * 1.05, 0, tz + 0.42, 0.30, tR * 1.7, 0.44, colD, 'm');                   // корзина
    for (var r2 = 0; r2 < 5; r2++) b.box(-tR * 1.16, -tR * 0.8 + r2 * tR * 0.4, tz + 0.42, 0.06, 0.06, 0.46, steel, 't');
    b.box(1.00, -0.30, tz + tH + 0.18, 0.36, 0.40, 0.30, steel, 't');                   // прицел наводчика
    b.box(1.14, -0.30, tz + tH + 0.18, 0.14, 0.30, 0.22, 0x1e2c38, 'g');
    b.box(-0.40, 0.40, tz + tH + 0.42, 0.60, 0.10, 0.10, steel, 't');                  // зенитный пулемёт
    b.cyl(-0.80, 0.40, tz + tH + 0.42, 0.035, 0.035, 0.70, 0x1a1c1e, 't', 'x', 8);
  } else {
    b.box(-0.35, 0.50, tz + tH + 0.28, 0.50, 0.10, 0.10, steel, 't');                  // курсовой пулемёт
    b.cyl(-0.70, 0.50, tz + tH + 0.28, 0.03, 0.03, 0.60, 0x1a1c1e, 't', 'x', 8);
    [-1, 1].forEach(function (s) {
      b.cyl(-0.20, s * 0.62, tz + 0.30, 0.14, 0.14, 0.24, steel, 't', 'x', 10);       // дымовые гранатомёты
    });
    b.box(-tR * 0.90, 0, tz + 0.30, 0.36, 0.60, 0.36, colD, 'm');                      // ящик ЗИП на башне
  }
  /* антенна */
  b.limb(-0.70, -0.60, tz + tH, -0.86, -0.66, tz + tH + 1.30, 0.022, 0.010, 0x1a1c1e, 't', 6);

  /* ходовая часть */
  var g = b.done();
  var roadN = modern ? 6 : 5, k;
  [-1, 1].forEach(function (s) {
    var y = s * 1.18;
    var halfLen = HL * 0.86, Rt = TR_R;
    var bt = new B();
    tracks(bt, halfLen, Rt, y, modern ? 0.62 : 0.56, trackCol, col, modern ? 54 : 46);
    g.add(bt.done());
    for (k = 0; k < roadN; k++) {
      var x = -halfLen + 0.35 + k * (halfLen * 2 - 0.70) / (roadN - 1);
      putWheel(g, wh, x, y, Rt + 0.06, Rt * 0.92, 0.30, { wood: false, rim: shade(col, 0.95), tyre: 0x1a1c1e, hub: steel, spokes: modern ? 6 : 8 });
    }
    /* ведущее колесо и ленивец */
    putWheel(g, wh, halfLen + 0.30, y, Rt + 0.14, Rt * 0.80, 0.26, { wood: false, rim: steel, tyre: 0x1a1c1e, hub: steel, spokes: 10 });
    putWheel(g, wh, -halfLen - 0.30, y, Rt + 0.14, Rt * 0.78, 0.26, { wood: false, rim: colD, tyre: 0x1a1c1e, hub: steel, spokes: 8 });
    if (!modern) {
      for (k = 0; k < 3; k++) {
        putWheel(g, wh, -halfLen + 0.8 + k * (halfLen * 1.2 / 2), y, Rt * 2 + 0.34, 0.16, 0.16,
                 { wood: false, rim: colD, tyre: 0x1a1c1e, hub: steel, spokes: 5 });
      }
    }
  });
  g.userData.wh = wh; g.userData.len = 7.2; g.userData.kind = modern ? 'mbt' : 'ww2';
  return g;
}

/* =================================================================== АВИАЦИЯ */
/* Винт: две-три лопасти + кок, вращается вокруг оси X (userData.pr). */
function propeller(len, blades, colBlade, colSpinner) {
  var b = new B();
  b.cone(0.12, 0, 0, 0.22, 0.44, colSpinner, 'p', 'x', 14);
  for (var i = 0; i < blades; i++) {
    var a = i / blades * TAU;
    /* длинная ось лопасти (Z) должна смотреть по радиусу: поворот на a − 90° */
    b.box(0, Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5, 0.06, 0.16, len * 0.94,
          colBlade, 'p', a - HALF, 0, 0);
    b.box(0.02, Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5, 0.03, 0.10, len * 0.80,
          shade(colBlade, 1.6), 'p', a - HALF, 0, 0);
  }
  var g = b.done();
  g.userData.pr = 1;
  return g;
}

/* Биплан 1914: два крыла, стойки, расчалки, открытая кабина, хвостовое оперение. */
function biplane(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x8a7a4a : opt.color;
  var colD = shade(col, 0.8), linen = 0xd9cfae, wood = 0x6b4a2a, steel = 0x3a3d42, wh = [];

  /* фюзеляж: коробчатый, сужающийся к хвосту */
  b.plateXZ([[-3.30, 1.30], [-3.30, 1.74], [-1.00, 1.86], [1.30, 1.86], [1.90, 1.72], [1.95, 1.34], [1.30, 1.16], [-1.00, 1.16]],
             0.86, col, 'p', 0, 0, 0);
  b.box(0.20, 0, 1.10, 3.60, 0.60, 0.16, colD, 'm');                              // низ фюзеляжа
  b.box(1.86, 0, 1.60, 0.30, 0.90, 0.66, steel, 'p');                              // моторный капот
  b.cyl(2.02, 0, 1.60, 0.34, 0.34, 0.24, shade(steel, 1.2), 't', 'x', 14);
  for (var i = 0; i < 6; i++) {                                                   // рёбра капота
    b.box(1.70 + i * 0.11, 0.46, 1.60, 0.05, 0.04, 0.44, 0x1a1c1e, 'm');
    b.box(1.70 + i * 0.11, -0.46, 1.60, 0.05, 0.04, 0.44, 0x1a1c1e, 'm');
  }
  b.cyl(1.30, 0, 2.00, 0.16, 0.16, 0.30, 0x2a2c30, 't', 'z', 10);                  // выхлоп

  /* крылья: верхнее и нижнее, с элеронами */
  var span = 4.60, chord = 1.50;
  [[2.66, 0], [1.06, -0.15]].forEach(function (w, k) {
    var z = w[0], dx = w[1];
    b.plateXY([[dx - chord / 2, -span], [dx + chord / 2, -span], [dx + chord / 2, span], [dx - chord / 2, span]],
               0.16, linen, 'p', 0, 0, z);
    b.box(dx, 0, z + 0.10, chord * 0.96, span * 1.98, 0.06, shade(linen, 1.06), 'p');   // верхняя обшивка
    /* элероны на законцовках */
    [-1, 1].forEach(function (s) {
      b.box(dx - chord * 0.30, s * (span * 0.72), z, chord * 0.44, span * 0.52, 0.10, shade(linen, 0.92), 'p');
    });
    /* лонжероны-нервюры (полосы) */
    for (var r = 0; r < 7; r++) {
      var y = -span + 0.3 + r * (span * 2 - 0.6) / 6;
      b.box(dx, y, z + 0.13, chord * 0.94, 0.05, 0.03, shade(linen, 0.86), 'm');
    }
  });
  /* стойки и расчалки между крыльями */
  [-1, 1].forEach(function (s) {
    [-0.55, 0.55].forEach(function (dx) {
      b.limb(dx, s * 3.10, 2.60, dx, s * 3.10, 1.14, 0.05, 0.05, wood, 'm', 8);      // стойки
      b.limb(dx, s * 1.00, 2.58, dx, s * 1.00, 1.20, 0.05, 0.05, wood, 'm', 8);
    });
    /* расчалки — тонкие тросы крест-накрест */
    b.limb(-0.55, s * 3.10, 2.58, 0.55, s * 3.10, 1.16, 0.016, 0.016, 0x1e2024, 't', 5);
    b.limb(0.55, s * 3.10, 2.58, -0.55, s * 3.10, 1.16, 0.016, 0.016, 0x1e2024, 't', 5);
    b.limb(-0.55, s * 1.00, 2.56, 0.55, s * 3.10, 1.16, 0.014, 0.014, 0x1e2024, 't', 5);
    b.limb(0.55, s * 1.00, 2.56, -0.55, s * 3.10, 1.16, 0.014, 0.014, 0x1e2024, 't', 5);
  });
  /* стойки кабане (центроплан) */
  [-1, 1].forEach(function (s) {
    b.limb(0.50, s * 0.44, 2.56, 0.50, s * 0.42, 1.94, 0.045, 0.045, wood, 'm', 8);
    b.limb(-0.40, s * 0.44, 2.56, -0.40, s * 0.42, 1.94, 0.045, 0.045, wood, 'm', 8);
    b.limb(0.50, s * 0.44, 2.54, -0.40, s * 0.42, 1.96, 0.014, 0.014, 0x1e2024, 't', 5);
  });

  /* кабина: открытая, с пилотом */
  b.box(-0.40, 0, 1.94, 0.90, 0.80, 0.10, 0x2a2018, 'm');
  b.box(-0.86, 0, 2.06, 0.14, 0.76, 0.30, 0x3a2a1c, 'm');                          // спинка
  b.tor(-0.40, 0, 1.98, 0.46, 0.05, 0x2a2018, 'm', 'z', 14);                       // бортик кабины
  /* пилот */
  b.box(-0.44, 0, 2.14, 0.34, 0.44, 0.46, 0x4a3a28, 'f');                           // торс
  b.sph(-0.42, 0, 2.48, 0.15, 0.14, 0.16, 0xd8a883, 'm', 12);                      // голова
  b.sph(-0.42, 0, 2.54, 0.17, 0.16, 0.14, 0x3a2a1c, 'm', 12);                      // шлем
  b.box(-0.30, 0, 2.52, 0.10, 0.24, 0.07, 0x1a1c1e, 'm');                          // очки
  b.box(-0.30, 0, 2.46, 0.06, 0.20, 0.10, 0x9fb6c8, 'g');
  b.tube([[-0.52, 0.10, 2.42], [-0.80, 0.30, 2.36], [-1.10, 0.36, 2.20]], 0.05, 0xb02a2a, 'f', 8, 5); // шарф
  b.limb(-0.30, 0.22, 2.24, 0.10, 0.20, 2.14, 0.07, 0.06, 0x4a3a28, 'f', 8);      // руки
  b.limb(-0.30, -0.22, 2.24, 0.10, -0.20, 2.14, 0.07, 0.06, 0x4a3a28, 'f', 8);
  b.box(0.16, 0, 2.06, 0.16, 0.10, 0.34, 0x2a2018, 'm', 0, 0, -0.3);               // ручка управления
  /* пулемёт */
  b.box(0.90, 0.28, 2.04, 0.60, 0.12, 0.14, 0x23262a, 't');
  b.cyl(1.36, 0.28, 2.04, 0.035, 0.035, 0.52, 0x16181c, 't', 'x', 8);
  b.cyl(1.70, 0.28, 2.04, 0.06, 0.06, 0.14, 0x1a1c1e, 't', 'x', 8);
  b.box(0.72, 0.28, 2.14, 0.30, 0.10, 0.10, 0x2a2c30, 't');                        // диск

  /* хвостовое оперение */
  b.plateXY([[-3.90, -1.40], [-3.10, -1.40], [-3.10, 1.40], [-3.90, 1.40]], 0.10, linen, 'p', 0, 0, 1.56); // стабилизатор
  b.plateXZ([[-3.95, 1.60], [-3.10, 1.60], [-3.30, 2.60], [-3.90, 2.50]], 0.10, linen, 'p', 0, 0, 0);          // киль
  b.box(-3.72, 0, 2.02, 0.10, 0.14, 0.86, shade(col, 0.9), 'p');                    // руль направления
  b.box(-3.55, 0, 1.58, 0.30, 2.60, 0.06, shade(linen, 0.9), 'p');                 // руль высоты

  /* шасси */
  [-1, 1].forEach(function (s) {
    b.limb(1.00, s * 0.50, 1.20, 1.10, s * 1.10, 0.42, 0.05, 0.05, wood, 'm', 8);
    b.limb(0.30, s * 0.44, 1.20, 1.10, s * 1.10, 0.42, 0.05, 0.05, wood, 'm', 8);
    b.limb(1.00, s * 0.50, 1.18, 0.30, s * 0.44, 1.18, 0.04, 0.04, steel, 't', 6);
  });
  b.cyl(1.10, 0, 0.42, 0.06, 0.06, 2.30, steel, 't', 'y', 8);
  b.limb(-3.20, 0, 1.26, -3.40, 0, 0.66, 0.04, 0.04, wood, 'm', 8);                // хвостовая опора
  b.box(-3.46, 0, 0.62, 0.16, 0.12, 0.14, 0x1a1512, 'm');

  /* опознательные знаки — круги на крыльях и бортах */
  [[2.74, 0, 1], [1.14, 0, 1]].forEach(function (w) {
    [-1, 1].forEach(function (s) {
      b.cyl(0.10, s * 3.30, w[0] + 0.14, 0.52, 0.52, 0.02, 0xf2f2f2, 'p', 'z', 16);
      b.cyl(0.10, s * 3.30, w[0] + 0.16, 0.34, 0.34, 0.02, 0xb02a2a, 'p', 'z', 16);
      b.cyl(0.10, s * 3.30, w[0] + 0.18, 0.16, 0.16, 0.02, 0x1f3a6b, 'p', 'z', 14);
    });
  });
  [-1, 1].forEach(function (s) {
    b.cyl(-2.10, s * 0.45, 1.50, 0.30, 0.30, 0.03, 0xf2f2f2, 'p', 'y', 14);
    b.cyl(-2.10, s * 0.47, 1.50, 0.19, 0.19, 0.03, 0xb02a2a, 'p', 'y', 14);
  });

  var g = b.done();
  putWheel(g, wh, 1.10, 1.16, 0.42, 0.42, 0.12, { wood: true, rim: 0x6b4a2a, tyre: 0x1c1c1c, spokes: 10, hub: steel });
  putWheel(g, wh, 1.10, -1.16, 0.42, 0.42, 0.12, { wood: true, rim: 0x6b4a2a, tyre: 0x1c1c1c, spokes: 10, hub: steel });
  var pr = propeller(1.10, 2, 0x3a2a1c, col);
  pr.position.set(2.18, 0, 1.60);
  g.add(pr);
  g.userData.wh = wh; g.userData.pr = pr; g.userData.len = 6.2; g.userData.kind = 'biplane';
  return g;
}

/* Самолёт-истребитель 1945: низкоплан, фонарь, трёхлопастный винт, шасси. */
function fighter(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x4a5a3a : opt.color;
  var colD = shade(col, 0.8), belly = 0x8a9aa8, glass = 0xa8c4d4, steel = 0x2e3136, wh = [];

  /* фюзеляж — гладкое тело вращения, вытянутое по X */
  b.lathe(0.20, 0, 1.70, [[0.60, -3.90], [0.44, -3.20], [0.34, -2.20], [0.44, -0.80], [0.66, 0.60], [0.70, 1.50], [0.62, 2.30], [0.50, 2.80]],
           col, 'p', 'x', 18);
  b.box(0.20, 0, 1.28, 6.40, 0.80, 0.44, belly, 'p');                              // брюхо другого цвета
  b.cyl(2.92, 0, 1.70, 0.54, 0.54, 0.30, shade(col, 1.1), 'p', 'x', 18);            // капот
  b.cyl(3.10, 0, 1.70, 0.40, 0.40, 0.16, steel, 't', 'x', 14);
  /* выхлопные патрубки */
  [-1, 1].forEach(function (s) {
    for (var i = 0; i < 6; i++) {
      b.cyl(1.90 - i * 0.28, s * 0.60, 1.56, 0.06, 0.06, 0.16, 0x1a1c1e, 't', 'x', 8);
    }
    /* пушки в крыле */
    b.cyl(1.10, s * 2.10, 1.42, 0.07, 0.07, 1.40, 0x1a1c1e, 't', 'x', 8);
    b.cyl(1.86, s * 2.10, 1.42, 0.10, 0.10, 0.20, steel, 't', 'x', 8);
  });

  /* крыло — трапеция в плане */
  b.plateXY([[1.50, -4.30], [0.30, -4.30], [-0.90, -1.20], [-0.90, 1.20], [0.30, 4.30], [1.50, 4.30]],
             0.26, col, 'p', 0, 0, 1.44);
  b.plateXY([[1.30, -4.20], [0.40, -4.20], [-0.70, -1.30], [-0.70, 1.30], [0.40, 4.20], [1.30, 4.20]],
             0.10, shade(col, 1.1), 'p', 0, 0, 1.60);                                // верхняя поверхность
  [-1, 1].forEach(function (s) {
    b.box(-0.55, s * 3.10, 1.44, 0.60, 2.10, 0.10, shade(col, 0.86), 'p');        // элерон
    b.box(1.20, s * 2.90, 1.42, 0.36, 1.60, 0.12, shade(col, 0.9), 'p');          // предкрылок
    /* опознавательная звезда — пятиконечная */
    starMark(b, 0.40, s * 3.20, 1.66, 0.62, 0xb02a2a, 0xf2f2f2);
  });
  b.plateXY([[-0.85, -1.10], [-0.85, 1.10], [1.45, 1.60], [1.45, -1.60]], 0.42, colD, 'p', 0, 0, 1.38); // центроплан

  /* фонарь кабины */
  b.plateXZ([[-1.70, 2.14], [-1.10, 2.62], [0.30, 2.66], [0.90, 2.24], [0.80, 2.14]], 0.86, glass, 'g', 0, 0, 0);
  b.box(-0.30, 0, 2.20, 2.30, 0.92, 0.10, col, 'p');                              // рама низа фонаря
  b.box(-1.72, 0, 2.30, 0.12, 0.92, 0.42, colD, 'p');
  b.box(0.92, 0, 2.20, 0.12, 0.92, 0.22, colD, 'p');
  b.box(-0.55, 0, 2.64, 0.10, 0.90, 0.10, colD, 'p');                             // переплёт
  /* пилот в кабине */
  b.sph(-0.70, 0, 2.30, 0.16, 0.15, 0.18, 0xd8a883, 'm', 10);
  b.sph(-0.72, 0, 2.38, 0.18, 0.17, 0.14, 0x3a2a1c, 'm', 10);
  b.box(-0.50, 0, 2.32, 0.10, 0.26, 0.08, 0x1a1c1e, 'm');

  /* хвостовое оперение */
  b.plateXY([[-4.30, -1.70], [-3.10, -1.70], [-3.00, 1.70], [-4.30, 1.70]], 0.14, col, 'p', 0, 0, 1.72);
  b.plateXY([[-4.35, -1.60], [-3.95, -1.60], [-3.95, 1.60], [-4.35, 1.60]], 0.10, shade(col, 0.86), 'p', 0, 0, 1.78);
  b.plateXZ([[-4.40, 1.90], [-3.10, 1.90], [-3.30, 3.20], [-4.10, 3.30], [-4.45, 2.90]], 0.14, col, 'p', 0, 0, 0);
  b.plateXZ([[-4.45, 2.00], [-4.10, 2.00], [-4.15, 3.20], [-4.42, 2.90]], 0.10, shade(col, 0.86), 'p', 0, 0, 0);
  starMark(b, -3.80, 0.10, 2.60, 0.44, 0xb02a2a, 0xf2f2f2, 'y');

  /* шасси */
  [-1, 1].forEach(function (s) {
    b.limb(0.90, s * 1.30, 1.44, 1.10, s * 1.90, 0.52, 0.08, 0.07, steel, 't', 8);
    b.limb(0.30, s * 1.10, 1.42, 1.10, s * 1.90, 0.52, 0.05, 0.05, steel, 't', 6);
    b.box(1.10, s * 1.62, 0.94, 0.14, 0.34, 0.90, colD, 'p');                       // щиток стойки
  });
  b.limb(-3.60, 0, 1.42, -3.85, 0, 0.66, 0.05, 0.04, steel, 't', 6);               // костыль
  b.box(-3.90, 0, 0.62, 0.16, 0.10, 0.16, 0x1a1512, 'm');

  var g = b.done();
  putWheel(g, wh, 1.10, 1.90, 0.46, 0.46, 0.16, { wood: false, rim: 0x3a3d42, tyre: 0x14161a, hub: steel, spokes: 6, tread: 16 });
  putWheel(g, wh, 1.10, -1.90, 0.46, 0.46, 0.16, { wood: false, rim: 0x3a3d42, tyre: 0x14161a, hub: steel, spokes: 6, tread: 16 });
  var pr = propeller(1.60, 3, 0x1e2024, shade(col, 1.1));
  pr.position.set(3.24, 0, 1.70);
  g.add(pr);
  g.userData.wh = wh; g.userData.pr = pr; g.userData.len = 8.0; g.userData.kind = 'fighter';
  return g;
}

/* пятиконечная звезда-опознавательный знак */
function starMark(b, x, y, z, R, colStar, colBg, axis) {
  var pts = [], i;
  for (i = 0; i < 10; i++) {
    var a = -HALF + i * PI / 5, r = (i % 2 ? R * 0.42 : R);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  var disc = [];
  for (i = 0; i < 16; i++) disc.push([Math.cos(i / 16 * TAU) * R * 1.18, Math.sin(i / 16 * TAU) * R * 1.18]);
  if (axis === 'y') {
    b.ext(disc, 0.02, colBg, 'p', x, y, z, HALF, 0, 0, 0);
    b.ext(pts, 0.02, colStar, 'p', x, y + 0.02, z, HALF, 0, 0, 0);
  } else {
    b.ext(disc, 0.02, colBg, 'p', x, y, z, 0, 0, 0, 0);
    b.ext(pts, 0.02, colStar, 'p', x, y, z + 0.02, 0, 0, 0, 0);
  }
}

/* Пассажирский лайнер: длинный фюзеляж, иллюминаторы, двигатели под крылом. */
function airliner(opt) {
  opt = opt || {};
  var b = new B();
  var body = opt.color === undefined ? 0xf0f2f4 : opt.color;
  var band = opt.band === undefined ? 0x1f4f8a : opt.band;
  var glass = 0x16232e, steel = 0x3a4048, wh = [], i;

  b.lathe(0, 0, 2.60, [[0.05, -11.0], [0.70, -10.2], [1.30, -8.4], [1.50, -6.0], [1.52, 3.0], [1.44, 6.0], [1.10, 8.2], [0.50, 9.6], [0.02, 10.2]],
           body, 'p', 'x', 22);
  b.box(0, 0, 1.32, 16.0, 1.60, 0.60, shade(body, 0.94), 'p');                       // низ
  /* полоса и иллюминаторы */
  [-1, 1].forEach(function (s) {
    b.box(0, s * 1.50, 2.20, 15.0, 0.06, 0.34, band, 'p');
    for (i = 0; i < 22; i++) {
      var x = -6.4 + i * 0.66;
      b.box(x, s * 1.52, 2.86, 0.34, 0.05, 0.42, glass, 'g');
    }
    /* двери */
    [-7.2, 6.4].forEach(function (x) {
      b.box(x, s * 1.50, 2.60, 0.90, 0.06, 1.70, shade(body, 0.9), 'p');
      b.box(x, s * 1.53, 2.86, 0.34, 0.04, 0.42, glass, 'g');
    });
  });
  /* остекление кабины пилотов */
  b.box(9.10, 0, 3.20, 1.20, 2.00, 0.66, glass, 'g');
  b.box(9.66, 0, 3.00, 0.50, 1.70, 0.50, glass, 'g');
  /* крыло */
  b.plateXY([[3.20, -14.0], [0.60, -14.0], [-1.80, -2.0], [-1.80, 2.0], [0.60, 14.0], [3.20, 14.0]],
             0.46, body, 'p', 0, 0, 1.94);
  [-1, 1].forEach(function (s) {
    b.plateXY([[3.00, s * 13.6], [0.80, s * 13.6], [-1.50, s * 2.4], [-1.50, s * 2.2], [2.60, s * 2.4]],
               0.16, shade(body, 1.06), 'p', 0, 0, 2.22);
    b.box(-1.20, s * 8.0, 1.94, 1.20, 9.00, 0.16, shade(body, 0.9), 'p');          // закрылки
    b.plateXZ([[0, 0], [0.1, 1.9], [-0.6, 2.1], [-1.0, 0.1]], 0.20, band, 'p', 0.20, s * 13.9, 2.10); // законцовка
    /* двигатель */
    b.limb(1.60, s * 5.20, 2.10, 1.90, s * 5.20, 1.30, 0.36, 0.30, shade(body, 0.92), 'p', 8); // пилон
    b.cyl(2.10, s * 5.20, 1.20, 1.10, 1.00, 3.60, body, 'p', 'x', 18);            // гондола
    b.cyl(3.90, s * 5.20, 1.20, 1.06, 1.06, 0.30, steel, 't', 'x', 18);
    b.cyl(4.02, s * 5.20, 1.20, 0.86, 0.86, 0.14, 0x14161a, 'm', 'x', 18);        // воздухозаборник
    for (i = 0; i < 12; i++) {
      var a = i / 12 * TAU;
      b.box(4.04, s * 5.20 + Math.cos(a) * 0.45, 1.20 + Math.sin(a) * 0.45, 0.06, 0.16, 0.70, 0x4a5158, 't', a, 0, 0);
    }
    b.cyl(4.06, s * 5.20, 1.20, 0.22, 0.22, 0.20, 0x8f979f, 't', 'x', 12);        // кок вентилятора
    b.cyl(0.30, s * 5.20, 1.20, 0.92, 0.70, 0.60, shade(body, 0.8), 'p', 'x', 16);  // сопло
  });
  /* оперение */
  b.plateXY([[-9.60, -5.20], [-7.60, -5.20], [-7.60, 5.20], [-9.60, 5.20]], 0.30, body, 'p', 0, 0, 2.90);
  b.plateXZ([[-10.60, 3.20], [-7.20, 3.20], [-8.60, 7.60], [-10.20, 7.20]], 0.32, band, 'p', 0, 0, 0);
  b.plateXZ([[-10.30, 3.40], [-9.60, 3.40], [-9.90, 7.10], [-10.20, 7.00]], 0.14, shade(band, 0.8), 'p', 0, 0, 0);
  b.box(-10.0, 0, 4.90, 0.20, 0.40, 2.60, body, 'p');                              // руль направления

  var g = b.done();
  /* шасси */
  var bg = new B();
  bg.limb(6.20, 0, 1.60, 6.20, 0, 0.50, 0.14, 0.12, steel, 't', 8);
  bg.limb(-1.20, 1.60, 1.60, -1.20, 2.60, 0.50, 0.16, 0.14, steel, 't', 8);
  bg.limb(-1.20, -1.60, 1.60, -1.20, -2.60, 0.50, 0.16, 0.14, steel, 't', 8);
  bg.limb(-1.20, 0, 1.30, -1.20, 2.00, 0.90, 0.10, 0.10, steel, 't', 6);
  bg.limb(-1.20, 0, 1.30, -1.20, -2.00, 0.90, 0.10, 0.10, steel, 't', 6);
  g.add(bg.done());
  putWheel(g, wh, 6.20, 0.28, 0.44, 0.44, 0.24, { wood: false, rim: steel, tyre: 0x14161a, hub: 0x6a7178, spokes: 6 });
  putWheel(g, wh, 6.20, -0.28, 0.44, 0.44, 0.24, { wood: false, rim: steel, tyre: 0x14161a, hub: 0x6a7178, spokes: 6 });
  [[2.60, 1], [2.60, -1]].forEach(function (p) {
    [-0.30, 0.30].forEach(function (dx) {
      putWheel(g, wh, -1.20 + dx, p[0] * p[1], 0.48, 0.48, 0.28, { wood: false, rim: steel, tyre: 0x14161a, hub: 0x6a7178, spokes: 6 });
    });
  });
  g.userData.wh = wh; g.userData.len = 22; g.userData.kind = 'airliner';
  return g;
}

/* Реактивный истребитель: стреловидное крыло, два киля, сопла, подвески. */
function jetFighter(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x8a9099 : opt.color;
  var colD = shade(col, 0.82), dark = 0x2a2e33, glass = 0x1e2c38;

  /* фюзеляж */
  b.lathe(0, 0, 1.60, [[0.06, -7.2], [0.40, -6.2], [0.72, -4.2], [0.86, -1.6], [0.90, 0.6], [0.72, 2.6], [0.40, 4.0], [0.04, 5.2]],
           col, 'p', 'x', 18);
  b.box(0, 0, 1.10, 8.0, 1.10, 0.50, colD, 'p');                                   // низ
  /* носовой обтекатель РЛС */
  b.lathe(4.4, 0, 1.60, [[0.42, 0], [0.30, 0.7], [0.10, 1.3], [0, 1.5]], shade(col, 0.7), 'p', 'x', 16);
  /* воздухозаборники */
  [-1, 1].forEach(function (s) {
    b.box(2.20, s * 1.00, 1.44, 2.60, 0.80, 0.90, colD, 'p');
    b.box(3.44, s * 1.00, 1.44, 0.16, 0.70, 0.76, 0x0e1012, 'm');
    b.box(3.30, s * 1.00, 1.44, 0.10, 0.60, 0.66, 0x1a1e22, 'm');
  });
  /* фонарь */
  b.plateXZ([[1.20, 2.10], [2.30, 2.34], [3.30, 2.10], [3.20, 1.94], [1.40, 1.94]], 0.86, glass, 'g', 0, 0, 0);
  b.box(2.30, 0, 1.94, 2.00, 0.90, 0.10, col, 'p');
  b.box(2.90, 0, 2.20, 0.12, 0.90, 0.30, colD, 'p');
  /* крыло стреловидное */
  b.plateXY([[1.60, -5.60], [0.30, -5.60], [-2.60, -1.30], [-2.60, 1.30], [0.30, 5.60], [1.60, 5.60]],
             0.28, col, 'p', 0, 0, 1.42);
  [-1, 1].forEach(function (s) {
    b.plateXY([[1.30, s * 5.40], [0.50, s * 5.40], [-2.20, s * 1.60], [-2.20, s * 1.50], [1.10, s * 1.60]],
               0.12, shade(col, 1.08), 'p', 0, 0, 1.58);
    /* подвесные ракеты и пилоны */
    [2.60, 4.20].forEach(function (y) {
      b.box(0.10, s * y, 1.24, 0.90, 0.14, 0.22, colD, 'p');
      b.cyl(0.10, s * y, 0.98, 0.14, 0.14, 2.60, 0xe8ecef, 'p', 'x', 12);
      b.cone(1.50, s * y, 0.98, 0.14, 0.50, 0xdd4422, 'p', 'x', 12);
      b.box(-1.10, s * y, 0.98, 0.36, 0.05, 0.34, 0x3a4048, 't');
      b.box(-1.10, s * y, 0.98, 0.36, 0.34, 0.05, 0x3a4048, 't');
    });
    /* киль — два наклонных */
    b.plateXZ([[-6.20, 1.80], [-3.60, 1.80], [-4.40, 4.60], [-5.60, 4.90], [-6.30, 4.10]], 0.16, col, 'p', 0, s * 1.20, 0);
    b.plateXZ([[-6.30, 2.00], [-5.90, 2.00], [-6.00, 4.40], [-6.28, 3.90]], 0.10, shade(col, 0.86), 'p', 0, s * 1.28, 0);
    /* стабилизатор */
    b.plateXY([[-6.60, s * 3.20], [-5.20, s * 3.20], [-4.40, s * 1.20], [-6.20, s * 1.20]], 0.18, col, 'p', 0, 0, 1.66);
  });
  /* сопла */
  [-1, 1].forEach(function (s) {
    b.lathe(-7.0, s * 0.62, 1.60, [[0.50, 0], [0.44, -0.6], [0.40, -1.2], [0.46, -1.6]], dark, 't', 'x', 14);
    b.cyl(-7.30, s * 0.62, 1.60, 0.44, 0.44, 0.10, 0x14161a, 'm', 'x', 14);
    for (var i = 0; i < 8; i++) {
      var a = i / 8 * TAU;
      b.box(-7.90, s * 0.62 + Math.cos(a) * 0.46, 1.60 + Math.sin(a) * 0.46, 0.30, 0.10, 0.06, 0x4a5158, 't');
    }
  });
  /* ПТБ */
  b.cyl(0.60, 0, 0.94, 0.34, 0.34, 3.40, shade(col, 0.9), 'p', 'x', 14);
  b.cone(2.40, 0, 0.94, 0.34, 0.80, shade(col, 0.9), 'p', 'x', 14);

  return b.done({ len: 13, kind: 'jet' });
}

/* Бомбардировщик 1945: два мотора, остеклённый нос, турель. */
function bomber(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x5a6a48 : opt.color;
  var colD = shade(col, 0.8), glass = 0xa8c4d4, steel = 0x2e3136;

  b.lathe(0, 0, 1.90, [[0.10, -5.6], [0.60, -4.6], [0.96, -2.0], [1.06, 1.0], [1.00, 3.4], [0.70, 4.8], [0.10, 5.4]],
           col, 'p', 'x', 18);
  b.box(0, 0, 1.20, 9.0, 1.30, 0.60, shade(col, 0.9), 'p');
  b.box(5.10, 0, 2.00, 1.30, 1.50, 1.10, glass, 'g');                              // остеклённый нос
  b.box(4.30, 0, 2.40, 1.40, 1.30, 0.70, glass, 'g');                              // кабина
  b.box(4.30, 0, 2.78, 1.50, 1.40, 0.10, colD, 'p');
  /* крыло и мотогондолы */
  b.plateXY([[1.80, -8.60], [0.20, -8.60], [-1.60, -1.20], [-1.60, 1.20], [0.20, 8.60], [1.80, 8.60]],
             0.34, col, 'p', 0, 0, 1.66);
  var g = b.done();
  [-1, 1].forEach(function (s) {
    var bm = new B();
    bm.cyl(1.60, s * 3.20, 1.60, 0.80, 0.72, 3.20, col, 'p', 'x', 16);
    bm.cyl(3.10, s * 3.20, 1.60, 0.72, 0.72, 0.40, steel, 't', 'x', 16);
    bm.box(0.40, s * 3.20, 1.10, 2.40, 0.60, 0.40, colD, 'p');                     // обтекатель шасси
    g.add(bm.done());
    var pr = propeller(1.50, 3, 0x1e2024, shade(col, 1.1));
    pr.position.set(3.36, s * 3.20, 1.60);
    g.add(pr);
    (g.userData.props || (g.userData.props = [])).push(pr);
  });
  var bt = new B();
  /* оперение */
  bt.plateXY([[-6.60, -3.20], [-4.60, -3.20], [-4.60, 3.20], [-6.60, 3.20]], 0.22, col, 'p', 0, 0, 2.10);
  [-1, 1].forEach(function (s) {
    bt.plateXZ([[-6.80, 2.10], [-4.80, 2.10], [-5.20, 4.30], [-6.50, 4.10]], 0.16, col, 'p', 0, s * 3.00, 0);
  });
  /* турель */
  bt.cyl(-2.20, 0, 3.00, 0.60, 0.60, 0.40, steel, 't', 'z', 14);
  bt.sph(-2.20, 0, 3.30, 0.62, 0.62, 0.50, glass, 'g', 12);
  [-1, 1].forEach(function (s) { bt.cyl(-1.50, s * 0.24, 3.34, 0.05, 0.05, 1.30, 0x1a1c1e, 't', 'x', 8); });
  /* шасси */
  [-1, 1].forEach(function (s) {
    bt.limb(0.60, s * 3.20, 1.30, 0.80, s * 3.20, 0.50, 0.12, 0.10, steel, 't', 8);
  });
  g.add(bt.done());
  var wh = [];
  [-1, 1].forEach(function (s) {
    putWheel(g, wh, 0.80, s * 3.20, 0.46, 0.46, 0.20, { wood: false, rim: steel, tyre: 0x14161a, hub: 0x6a7178, spokes: 6 });
  });
  g.userData.wh = wh; g.userData.len = 13; g.userData.kind = 'bomber';
  return g;
}

/* Квадрокоптер: рама, лучи, моторы, винты, камера, огни. */
function drone(opt) {
  opt = opt || {};
  var b = new B();
  var col = opt.color === undefined ? 0x2b3038 : opt.color;
  var dark = 0x16181c, steel = 0x4a5158, i;
  b.box(0, 0, 0, 0.90, 0.90, 0.34, col, 'p');
  b.box(0, 0, 0.20, 0.70, 0.70, 0.12, shade(col, 1.3), 'p');
  b.box(0, 0, -0.20, 0.66, 0.66, 0.10, dark, 'm');
  var arms = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  arms.forEach(function (a) {
    b.limb(a[0] * 0.30, a[1] * 0.30, 0.06, a[0] * 1.30, a[1] * 1.30, 0.16, 0.10, 0.08, shade(col, 1.1), 'p', 8);
    b.cyl(a[0] * 1.34, a[1] * 1.34, 0.24, 0.20, 0.22, 0.30, dark, 't', 'z', 12);      // мотор
    b.cyl(a[0] * 1.34, a[1] * 1.34, 0.42, 0.16, 0.16, 0.06, steel, 't', 'z', 12);
    b.limb(a[0] * 1.34, a[1] * 1.34, -0.02, a[0] * 1.20, a[1] * 1.20, -0.52, 0.05, 0.04, steel, 't', 6); // нога
    b.limb(a[0] * 1.20, a[1] * 1.20, -0.52, a[0] * 0.70, a[1] * 1.20, -0.52, 0.04, 0.04, steel, 't', 6);
  });
  /* камера и подвес */
  b.box(0.52, 0, -0.26, 0.30, 0.36, 0.26, dark, 'p');
  b.cyl(0.72, 0, -0.26, 0.16, 0.16, 0.14, 0x1e2c38, 'g', 'x', 12);
  b.cyl(0.80, 0, -0.26, 0.10, 0.10, 0.06, 0x0e1012, 'm', 'x', 12);
  b.box(0.40, 0, -0.02, 0.20, 0.30, 0.14, steel, 't');
  /* антенны */
  [-1, 1].forEach(function (s) {
    b.limb(-0.42, s * 0.30, 0.16, -0.66, s * 0.42, 0.86, 0.02, 0.01, dark, 't', 5);
  });
  /* огни */
  b.sph(0.34, 0.34, 0.16, 0.10, 0.10, 0.08, 0x22ff66, 'e', 8);
  b.sph(0.34, -0.34, 0.16, 0.10, 0.10, 0.08, 0xff3322, 'e', 8);
  b.sph(-0.34, 0, 0.16, 0.09, 0.09, 0.07, 0xffffff, 'e', 8);
  var g = b.done();
  /* винты — отдельные вращающиеся меши */
  var rots = [];
  arms.forEach(function (a) {
    var bp = new B();
    bp.cyl(0, 0, 0, 0.12, 0.12, 0.10, steel, 't', 'z', 10);
    bp.box(0, 0, 0.03, 1.30, 0.14, 0.03, 0xd8dce0, 'p');
    bp.box(0, 0, 0.03, 0.14, 1.30, 0.03, 0xd8dce0, 'p');
    bp.cyl(0, 0, 0.02, 0.70, 0.70, 0.01, 0xffffff, 'g', 'z', 18);
    var pr = bp.done();
    pr.position.set(a[0] * 1.34, a[1] * 1.34, 0.46);
    g.add(pr); rots.push(pr);
  });
  g.userData.rot = rots; g.userData.len = 3.4; g.userData.kind = 'drone';
  return g;
}

/* Ракета: корпус, обтекатель, стабилизаторы, сопло. */
function missile(opt) {
  opt = opt || {};
  var kind = opt.kind || 'm';
  var b = new B();
  var body = opt.color === undefined ? (kind === 'm' ? 0xe8ecef : 0x4a5158) : opt.color;
  var dark = 0x1e2228, band = opt.band === undefined ? 0xb02a2a : opt.band;
  var L = kind === 'm' ? 7.0 : 3.2, R = kind === 'm' ? 0.42 : 0.22;

  b.cyl(0, 0, 0, R, R, L, body, 'p', 'x', 18);
  b.lathe(L / 2, 0, 0, [[R, 0], [R * 0.92, L * 0.06], [R * 0.62, L * 0.14], [R * 0.28, L * 0.20], [0, L * 0.23]],
           shade(body, 0.9), 'p', 'x', 18);                                          // обтекатель
  b.cyl(-L / 2, 0, 0, R * 0.9, R * 1.05, L * 0.06, dark, 't', 'x', 16);
  b.lathe(-L / 2 - 0.02, 0, 0, [[R * 0.86, 0], [R * 0.70, -L * 0.05], [R * 0.52, -L * 0.10]], dark, 't', 'x', 16); // сопло
  /* пояса и маркировка */
  [0.22, -0.05, -0.28].forEach(function (t) {
    b.cyl(t * L, 0, 0, R * 1.03, R * 1.03, L * 0.035, band, 'p', 'x', 18);
  });
  b.cyl(L * 0.10, 0, 0, R * 1.01, R * 1.01, L * 0.10, shade(body, 0.94), 'p', 'x', 18);
  /* стабилизаторы */
  var finN = 4, i;
  for (i = 0; i < finN; i++) {
    var a = i / finN * TAU + PI / 4;
    var ca = Math.cos(a), sa = Math.sin(a);
    b.push(-L * 0.34, 0, 0, a, 0, 0);
    b.plateXZ([[0, R * 0.7], [L * 0.16, R * 2.3], [-L * 0.06, R * 2.3], [-L * 0.10, R * 0.7]], R * 0.16, shade(body, 0.85), 'p', 0, 0, 0);
    b.pop();
    /* маленькие передние рули */
    b.push(L * 0.24, 0, 0, a, 0, 0);
    b.plateXZ([[0, R * 0.7], [L * 0.05, R * 1.5], [-L * 0.03, R * 1.5], [-L * 0.05, R * 0.7]], R * 0.14, shade(body, 0.9), 'p', 0, 0, 0);
    b.pop();
  }
  /* боевая часть — отдельный цвет */
  b.cyl(L * 0.34, 0, 0, R * 1.02, R * 1.02, L * 0.12, shade(band, 0.9), 'p', 'x', 18);
  if (kind !== 'm') {
    /* крылатая ракета: раскрытые крылья и воздухозаборник */
    [-1, 1].forEach(function (s) {
      b.plateXY([[L * 0.10, s * R], [-L * 0.02, s * R * 5.2], [-L * 0.14, s * R * 5.2], [-L * 0.16, s * R]], R * 0.2, shade(body, 0.9), 'p', 0, 0, 0);
    });
    b.box(-L * 0.20, 0, -R * 1.1, L * 0.16, R * 1.4, R * 0.8, dark, 'm');
  }
  var g = b.done({ len: L, kind: 'missile' });
  /* факел */
  var bf = new B();
  bf.lathe(0, 0, 0, [[R * 0.5, 0], [R * 0.2, -L * 0.10], [0, -L * 0.20]], 0xffa03a, 'e', 'x', 12);
  var flame = bf.done();
  flame.traverse(function (o) { o.userData.noBound = 1; });
  flame.position.set(-L / 2 - 0.30, 0, 0);
  g.add(flame);
  g.userData.fl = [flame];
  return g;
}

global.__V3D_HD_ARMY__ = {
  infantry: infantry, cavalry: cavalry, artillery: artillery, tank: tank,
  biplane: biplane, fighter: fighter, airliner: airliner, jetFighter: jetFighter, bomber: bomber,
  drone: drone, missile: missile,
  propeller: propeller, starMark: starMark
};

})(typeof window !== 'undefined' ? window : globalThis);

/* ===== part5-city.js ===== */
/* ============================================================================
   VESTARA · HD 3D-модели, часть 3б: город — дом, особняк, доходный дом, завод,
   ратуша, церковь, вокзал, современный квартал
   ========================================================================== */
(function (global) {
'use strict';
var T = global.THREE;
if (!T) return;
var C = global.__V3D_HD_CORE__;
var B = C.B, PI = C.PI, HALF = C.HALF, TAU = C.TAU, shade = C.shade;
var brickRows = C.brickRows, tiles = C.tiles, rivets = C.rivets;

function pick(opt, k, def) { return opt && opt[k] !== undefined ? opt[k] : def; }

/* дерево: ствол, ветви и крона из нескольких объёмных комков */
function tree(b, x, y, h, col) {
  col = col || 0x3f6e34;
  var i;
  b.cyl(x, y, h * 0.22, h * 0.035, h * 0.06, h * 0.44, 0x5a4530, 'd', 'z', 8);
  b.limb(x, y, h * 0.40, x + h * 0.14, y + h * 0.08, h * 0.62, h * 0.03, h * 0.015, 0x5a4530, 'd', 6);
  b.limb(x, y, h * 0.42, x - h * 0.13, y - h * 0.07, h * 0.64, h * 0.03, h * 0.015, 0x5a4530, 'd', 6);
  var puffs = [[0, 0, 0.74, 0.30], [0.20, 0.10, 0.64, 0.21], [-0.18, 0.12, 0.66, 0.22], [0.08, -0.20, 0.66, 0.21],
               [-0.12, -0.14, 0.80, 0.19], [0.10, 0.10, 0.90, 0.17], [-0.20, 0.02, 0.52, 0.17], [0.22, -0.10, 0.52, 0.16]];
  for (i = 0; i < puffs.length; i++) {
    var p = puffs[i];
    b.sph(x + p[0] * h, y + p[1] * h, p[2] * h, p[3] * h, p[3] * h * 0.95, p[3] * h * 0.86,
          shade(col, 0.80 + (i % 4) * 0.10), 'f', 10);
  }
}
/* куст */
function bush(b, x, y, s, col) {
  col = col || 0x4a7a3a;
  b.sph(x, y, s * 0.45, s, s * 0.9, s * 0.6, col, 'f', 8);
  b.sph(x + s * 0.6, y + s * 0.3, s * 0.35, s * 0.7, s * 0.7, s * 0.5, shade(col, 0.85), 'f', 8);
  b.sph(x - s * 0.5, y - s * 0.3, s * 0.38, s * 0.7, s * 0.8, s * 0.5, shade(col, 1.1), 'f', 8);
}
/* окно с рамой, переплётом, подоконником и ставнями на стене вдоль X (side ±1 по Y) */
function houseWindow(b, x, y, z, w, h, side, frame, shutter, opt) {
  opt = opt || {};
  var o = side * 0.05;
  b.box(x, y, z, w, 0.10, h, opt.glass === undefined ? 0x9fc0d4 : opt.glass, 'l');
  b.box(x, y + o, z + h / 2 + 0.07, w + 0.24, 0.14, 0.14, frame, 'd');            // верхний наличник
  b.box(x, y + o, z - h / 2 - 0.07, w + 0.24, 0.16, 0.14, frame, 'd');            // подоконник
  b.box(x - w / 2 - 0.07, y + o, z, 0.14, 0.14, h + 0.26, frame, 'd');
  b.box(x + w / 2 + 0.07, y + o, z, 0.14, 0.14, h + 0.26, frame, 'd');
  b.box(x, y + o, z, 0.07, 0.10, h, frame, 'd');                                   // переплёт
  b.box(x, y + o, z + h * 0.12, w, 0.10, 0.07, frame, 'd');
  if (opt.pediment) {
    b.plateXZ([[-w / 2 - 0.2, 0], [0, 0.34], [w / 2 + 0.2, 0]], 0.16, frame, 'd', x, y + o, z + h / 2 + 0.14);
    b.box(x, y + o, z + h / 2 + 0.46, 0.26, 0.16, 0.22, shade(frame, 0.9), 'd');
  }
  if (shutter !== undefined) {
    [-1, 1].forEach(function (s) {
      var sx = x + s * (w / 2 + 0.14 + w * 0.26);
      b.box(sx, y + o * 0.6, z, w * 0.50, 0.07, h + 0.10, shutter, 'd');
      for (var i = 0; i < 4; i++) b.box(sx, y + o * 0.6 + side * 0.04, z - h * 0.36 + i * h * 0.24, w * 0.42, 0.04, 0.05, shade(shutter, 0.75), 'd');
      b.box(sx, y + o * 0.6, z + h * 0.30, w * 0.50, 0.09, 0.08, shade(shutter, 1.15), 'd');
      b.box(sx, y + o * 0.6, z - h * 0.30, w * 0.50, 0.09, 0.08, shade(shutter, 1.15), 'd');
    });
  }
}
/* окно на торцевой стене вдоль Y (side ±1 по X) */
function endWindow(b, x, y, z, w, h, side, frame, glass) {
  var o = side * 0.05;
  b.box(x, y, z, 0.10, w, h, glass === undefined ? 0x9fc0d4 : glass, 'l');
  b.box(x + o, y, z + h / 2 + 0.07, 0.14, w + 0.24, 0.14, frame, 'd');
  b.box(x + o, y, z - h / 2 - 0.07, 0.16, w + 0.24, 0.14, frame, 'd');
  b.box(x + o, y - w / 2 - 0.07, z, 0.14, 0.14, h + 0.26, frame, 'd');
  b.box(x + o, y + w / 2 + 0.07, z, 0.14, 0.14, h + 0.26, frame, 'd');
  b.box(x + o, y, z, 0.10, 0.07, h, frame, 'd');
  b.box(x + o, y, z + h * 0.12, 0.10, w, 0.07, frame, 'd');
}
/* дверь на стене вдоль X (side ±1 по Y) */
function door(b, x, y, z0, w, h, side, col, frame) {
  var o = side * 0.05;
  b.box(x, y, z0 + h / 2, w, 0.12, h, col, 'd');
  b.box(x, y + o, z0 + h / 2, w * 0.72, 0.06, h * 0.84, shade(col, 1.12), 'd');
  b.box(x, y + o, z0 + h * 0.50, w * 0.72, 0.08, 0.07, shade(col, 0.7), 'd');
  b.box(x - w / 2 - 0.09, y + o, z0 + h / 2, 0.16, 0.16, h + 0.2, frame, 'd');
  b.box(x + w / 2 + 0.09, y + o, z0 + h / 2, 0.16, 0.16, h + 0.2, frame, 'd');
  b.box(x, y + o, z0 + h + 0.10, w + 0.34, 0.18, 0.20, frame, 'd');
  b.sph(x + w * 0.32, y + side * 0.14, z0 + h * 0.48, 0.06, 0.04, 0.06, 0xc9a227, 't', 8);
}
/* двускатная крыша: конёк вдоль X */
function gableRoof(b, x, y, z0, lenX, spanY, rise, col, o) {
  o = o || 0.45;
  var half = spanY / 2 + o, run = Math.sqrt(half * half + rise * rise), ang = Math.atan2(rise, half);
  [-1, 1].forEach(function (s) {
    b.box(x, y + s * half / 2, z0 + rise / 2, lenX + o * 2, run, 0.16, col, 'r', -s * ang, 0, 0);
    var n = Math.max(3, Math.round(run / 0.5));
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n;
      b.box(x, y + s * half * t, z0 + rise * (1 - t) + 0.10, lenX + o * 2 - 0.1, run / n * 0.9, 0.07,
            shade(col, 0.86 + (i % 3) * 0.09), 'r', -s * ang, 0, 0);
    }
    b.box(x, y + s * half, z0 - 0.02, lenX + o * 2 + 0.1, 0.10, 0.18, shade(col, 0.6), 'd');   // карнизная доска
    b.limb(x - lenX / 2 - o, y + s * half, z0, x - lenX / 2 - o, y, z0 + rise, 0.09, 0.09, shade(col, 0.7), 'd', 4);
    b.limb(x + lenX / 2 + o, y + s * half, z0, x + lenX / 2 + o, y, z0 + rise, 0.09, 0.09, shade(col, 0.7), 'd', 4);
  });
  b.box(x, y, z0 + rise + 0.10, lenX + o * 2 + 0.1, 0.30, 0.22, shade(col, 0.72), 'r');          // конёк
}
/* кирпичная труба */
function chimney(b, x, y, z0, h, w, col) {
  col = col || 0x9a5b45;
  b.box(x, y, z0 + h / 2, w, w, h, col, 'w');
  brickRows(b, x, y - w / 2 - 0.02, z0, w, h, -1, col, shade(col, 0.7), 0.22, 0.36);
  brickRows(b, x, y + w / 2 + 0.02, z0, w, h, 1, col, shade(col, 0.7), 0.22, 0.36);
  b.box(x, y, z0 + h + 0.08, w + 0.18, w + 0.18, 0.16, shade(col, 0.75), 'k');
  b.cyl(x, y, z0 + h + 0.30, w * 0.28, w * 0.28, 0.34, 0x3a3a3a, 'k', 'z', 10);
}

/* ------------------------------------------------------------- ЖИЛОЙ ДОМ */
/* Деревянный дом-сруб: фундамент, сруб с торцами брёвен, наличники, ставни, крыльцо, забор, огород, дерево. */
function house(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xa87448), roof = pick(opt, 'roof', 0x7a4030);
  var trim = pick(opt, 'trim', 0xf2ead8), shutter = pick(opt, 'shutter', 0x3f6e4a);
  var W = 5.6, D = 4.4, H = 3.1, z0 = 0.36, logs = 11, i;

  /* земля, отмостка, фундамент */
  b.box0(0, 1.0, 0, 15.0, 12.5, 0.08, 0x5f7a42, 'f');                              // двор
  b.box0(0, 3.4, 0.08, 1.5, 5.4, 0.04, 0x9a8a70, 'k');                             // тропинка к калитке
  b.box0(0, 0.2, 0.08, W + 1.0, D + 1.0, 0.08, 0x7a7468, 'k');                      // отмостка
  b.box0(0, 0, 0.10, W + 0.3, D + 0.3, z0 - 0.10, 0x8a8478, 'k');                  // ленточный фундамент
  for (i = 0; i < 7; i++) b.box(-W / 2 + 0.3 + i * (W - 0.6) / 6, D / 2 + 0.17, 0.20, 0.5, 0.06, 0.22, shade(0x8a8478, 0.8 + (i % 3) * 0.1), 'k');
  b.box0(0, 0, z0, W, D, H, wall, 'w');                                            // сруб
  /* брёвна и торцы «в обло» */
  for (i = 0; i < logs; i++) {
    var z = z0 + 0.16 + i * (H - 0.16) / logs, r = (H - 0.16) / logs * 0.48;
    var c = shade(wall, 0.80 + (i % 3) * 0.10);
    b.cyl(0, D / 2, z, r, r, W + 0.5, c, 'w', 'x', 8);
    b.cyl(0, -D / 2, z, r, r, W + 0.5, c, 'w', 'x', 8);
    b.cyl(W / 2, 0, z + r * 0.9, r, r, D + 0.5, shade(wall, 0.74 + (i % 3) * 0.10), 'w', 'y', 8);
    b.cyl(-W / 2, 0, z + r * 0.9, r, r, D + 0.5, shade(wall, 0.74 + (i % 3) * 0.10), 'w', 'y', 8);
  }
  /* фронтоны и крыша */
  b.plateXZ([[-D / 2, 0], [0, 2.05], [D / 2, 0]], 0.14, shade(wall, 0.92), 'w', W / 2 + 0.02, 0, z0 + H + 0.10);
  b.plateXZ([[-D / 2, 0], [0, 2.05], [D / 2, 0]], 0.14, shade(wall, 0.92), 'w', -W / 2 - 0.02, 0, z0 + H + 0.10);
  for (i = 0; i < 6; i++) {                                                         // доски фронтона
    var fz = z0 + H + 0.24 + i * 0.32, fw = D * (1 - (i + 0.4) * 0.32 / 2.05);
    b.box(W / 2 + 0.10, 0, fz, 0.06, fw, 0.26, shade(wall, 0.84 + (i % 2) * 0.1), 'd');
    b.box(-W / 2 - 0.10, 0, fz, 0.06, fw, 0.26, shade(wall, 0.84 + (i % 2) * 0.1), 'd');
  }
  gableRoof(b, 0, 0, z0 + H + 0.10, W, D, 2.05, roof, 0.55);
  b.box(W / 2 + 0.12, 0, z0 + H + 1.00, 0.10, 0.70, 0.70, 0x9fc0d4, 'l');            // слуховое окошко на фронтоне
  b.box(W / 2 + 0.16, 0, z0 + H + 1.42, 0.10, 0.94, 0.12, trim, 'd');
  chimney(b, -1.5, 0.7, z0 + H + 0.6, 2.5, 0.66, 0xa05a42);
  /* окна с наличниками и ставнями */
  [[-1.55, 1], [1.55, 1], [-1.55, -1], [1.55, -1]].forEach(function (w) {
    houseWindow(b, w[0], w[1] * (D / 2 + 0.10), 1.98, 1.00, 1.22, w[1], trim, shutter, { pediment: w[1] > 0 });
  });
  endWindow(b, W / 2 + 0.12, 0, 2.00, 0.90, 1.10, 1, trim);
  /* дверь, крыльцо, козырёк, перила */
  door(b, 0, D / 2 + 0.12, z0 + 0.30, 1.02, 1.94, 1, 0x5a3f28, trim);
  b.box(0, D / 2 + 0.95, z0 + 0.14, 2.30, 1.80, 0.30, 0x8a8478, 'k');
  b.box(0, D / 2 + 2.05, z0 - 0.02, 2.00, 0.50, 0.18, 0x7a7468, 'k');
  b.box(0, D / 2 + 0.95, z0 + 0.33, 2.10, 1.60, 0.08, 0x7a5a3a, 'd');
  b.box(0, D / 2 + 0.90, z0 + 2.52, 2.60, 2.00, 0.12, shade(roof, 1.05), 'r', 0.16, 0, 0);
  [-1, 1].forEach(function (s) {
    b.limb(s * 1.10, D / 2 + 1.75, z0 + 0.32, s * 1.10, D / 2 + 1.75, z0 + 2.40, 0.10, 0.09, trim, 'd', 8);
    b.limb(s * 1.10, D / 2 + 0.10, z0 + 1.18, s * 1.10, D / 2 + 1.75, z0 + 1.18, 0.06, 0.06, trim, 'd', 6);
    for (var k = 0; k < 4; k++) b.box(s * 1.10, D / 2 + 0.35 + k * 0.42, z0 + 0.75, 0.06, 0.06, 0.84, trim, 'd');
    b.sph(s * 1.10, D / 2 + 1.75, z0 + 2.46, 0.13, 0.13, 0.13, trim, 'd', 8);         // балярина
  });
  /* дровяной навес и поленница */
  b.box(-W / 2 - 1.30, -0.4, 1.25, 1.90, 3.00, 0.12, shade(roof, 0.9), 'r', 0, 0.16, 0);
  [-1, 1].forEach(function (s) { b.limb(-W / 2 - 2.10, -0.4 + s * 1.40, 0.1, -W / 2 - 2.10, -0.4 + s * 1.40, 1.10, 0.10, 0.10, 0x6b4a2f, 'd', 6); });
  for (i = 0; i < 12; i++) {
    b.cyl(-W / 2 - 1.9 + (i % 3) * 0.34, -0.4, 0.28 + ((i / 3) | 0) * 0.30, 0.15, 0.15, 1.70, shade(0x8a6a44, 0.85 + (i % 3) * 0.1), 'd', 'y', 7);
  }
  /* колодец с журавлём */
  var wx = 4.6, wy = 3.6;
  b.cyl(wx, wy, 0.50, 0.80, 0.86, 0.80, 0x8a8478, 'k', 'z', 12);
  b.cyl(wx, wy, 0.94, 0.62, 0.62, 0.10, 0x1a1c22, 'l', 'z', 12);
  b.box(wx, wy + 0.98, 1.90, 0.24, 0.24, 3.60, 0x6b4a2f, 'd');
  b.limb(wx, wy + 0.90, 3.40, wx, wy - 1.50, 4.10, 0.08, 0.07, 0x6b4a2f, 'd', 8);
  b.limb(wx, wy - 1.50, 4.10, wx, wy - 1.50, 1.20, 0.02, 0.02, 0x8a7550, 'd', 5);
  b.cyl(wx, wy - 1.50, 1.00, 0.24, 0.20, 0.40, 0x7a5a3a, 'd', 'z', 10);
  /* забор с калиткой */
  for (i = 0; i < 22; i++) {
    var fx = -6.2 + i * 0.60;
    if (Math.abs(fx) < 1.15) continue;
    var fh = 1.50 + ((i * 7) % 3) * 0.05;
    b.box(fx, 6.6, 0.08 + fh / 2, 0.50, 0.10, fh, shade(0x8a6a44, 0.86 + (i % 4) * 0.06), 'd');
    b.box(fx, 6.6, 0.14 + fh, 0.42, 0.10, 0.12, shade(0x6b4a2f, 1.0), 'd', 0, 0, 0.785);
  }
  [-1, 1].forEach(function (s) {
    b.box(s * 6.2, 6.6, 0.95, 0.22, 0.22, 1.90, 0x6b4a2f, 'd');
    b.box(s * 1.15, 6.6, 1.05, 0.24, 0.24, 2.10, 0x6b4a2f, 'd');
    b.box(s * 6.2, 1.2, 0.95, 0.20, 0.20, 1.90, 0x6b4a2f, 'd');
    for (var k = 0; k < 8; k++) b.box(s * 6.2, -3.8 + k * 1.30, 0.80, 0.10, 1.20, 1.44, shade(0x8a6a44, 0.84 + (k % 3) * 0.08), 'd');
  });
  b.box(0, 6.72, 0.55, 12.6, 0.08, 0.14, 0x6b4a2f, 'd');
  b.box(0, 6.72, 1.20, 12.6, 0.08, 0.14, 0x6b4a2f, 'd');
  /* калитка */
  b.box(0, 6.6, 0.95, 2.06, 0.10, 1.80, 0x7a5a3a, 'd');
  b.box(0, 6.66, 0.95, 1.86, 0.05, 1.60, shade(0x8a6a44, 1.08), 'd');
  b.box(0.80, 6.72, 1.00, 0.14, 0.05, 0.08, 0x2a2724, 't');
  /* огород: грядки */
  for (i = 0; i < 4; i++) {
    b.box(-4.3, -3.2 + i * 0.9, 0.16, 2.6, 0.62, 0.16, 0x4a3a2a, 'k');
    for (var g = 0; g < 6; g++) b.sph(-5.3 + g * 0.42, -3.2 + i * 0.9, 0.34, 0.17, 0.17, 0.14, shade(0x5a8a3a, 0.8 + (g % 3) * 0.15), 'f', 6);
  }
  /* деревья, кусты, цветы */
  tree(b, 5.6, -2.6, 5.6, 0x3f6e34);
  tree(b, -5.2, 3.4, 4.4, 0x4a7a3a);
  bush(b, 3.0, 2.6, 0.6); bush(b, -2.9, 2.7, 0.5, 0x5a8a3a); bush(b, 3.3, -3.0, 0.55, 0x4a7a3a);
  for (i = 0; i < 9; i++) b.sph(-2.6 + i * 0.65, D / 2 + 1.55, 0.20, 0.16, 0.16, 0.14, i % 3 === 0 ? 0xe8e0d0 : i % 3 === 1 ? 0xd84a5a : 0xe8c84a, 'f', 6);
  return b.done({ len: 13, kind: 'house' });
}

/* ------------------------------------------------------------- ОСОБНЯК */
/* Каменный дом XIX века: руст, пилястры, мезонин, башенка, балкон, подъезд, палисадник. */
function mansion(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xe2d6bc), roof = pick(opt, 'roof', 0x3f5a66), trim = pick(opt, 'trim', 0xf6f0e2);
  var W = 10.0, D = 7.0, H1 = 4.2, H2 = 3.8, i, j;

  b.box0(0, 0, 0, 17.0, 13.0, 0.10, 0x7d8a5a, 'f');                                // газон
  b.box0(0, 4.9, 0.10, 2.4, 4.0, 0.05, 0xb8b0a0, 'k');                              // дорожка
  b.box0(0, 0, 0.10, W + 1.6, D + 1.6, 0.26, 0xb8b0a0, 'k');                        // крыльцо-цоколь
  b.box0(0, 0, 0.10, W + 0.4, D + 0.4, 0.90, 0x9a9488, 'k');                        // цоколь
  b.box0(0, 0, 1.00, W, D, H1 + H2, wall, 'w');
  /* рустованные углы */
  [-1, 1].forEach(function (sx) {
    [-1, 1].forEach(function (sy) {
      for (i = 0; i < 14; i++) {
        var lw = i % 2 ? 1.10 : 0.70;
        b.box(sx * (W / 2 - lw / 2 + 0.06), sy * (D / 2 - lw / 2 + 0.06), 1.25 + i * 0.56, lw, lw, 0.48, trim, 'k');
      }
    });
  });
  /* карнизы, пояс между этажами, пилястры */
  b.box(0, 0, 1.10, W + 0.30, D + 0.30, 0.22, trim, 'k');
  b.box(0, 0, 1.00 + H1, W + 0.36, D + 0.36, 0.26, trim, 'k');
  b.box(0, 0, 1.00 + H1 + H2 + 0.10, W + 0.60, D + 0.60, 0.30, trim, 'k');
  b.box(0, 0, 1.00 + H1 + H2 + 0.36, W + 0.80, D + 0.80, 0.22, shade(trim, 0.94), 'k');
  for (i = 0; i < 20; i++) {                                                         // зубчики карниза
    var tx = -W / 2 + 0.3 + i * (W - 0.6) / 19;
    b.box(tx, D / 2 + 0.24, 1.00 + H1 + H2 - 0.16, 0.24, 0.24, 0.24, trim, 'k');
    b.box(tx, -D / 2 - 0.24, 1.00 + H1 + H2 - 0.16, 0.24, 0.24, 0.24, trim, 'k');
  }
  [-3.9, -1.3, 1.3, 3.9].forEach(function (px) {                                    // пилястры главного фасада
    b.box(px, D / 2 + 0.10, 1.00 + H1 + H2 / 2, 0.56, 0.20, H2 - 0.30, trim, 'k');
    b.box(px, D / 2 + 0.13, 1.00 + H1 + 0.18, 0.76, 0.26, 0.30, shade(trim, 0.95), 'k');
    b.box(px, D / 2 + 0.13, 1.00 + H1 + H2 - 0.32, 0.76, 0.26, 0.30, shade(trim, 0.95), 'k');
  });
  /* окна двух этажей */
  [-2.6, 0, 2.6].forEach(function (wx2) {
    [-1, 1].forEach(function (s) {
      if (!(s > 0 && wx2 === 0)) houseWindow(b, wx2, s * (D / 2 + 0.03), 1.00 + H1 * 0.52, 1.30, 2.10, s, trim, undefined, { pediment: s > 0 });
      houseWindow(b, wx2 + (wx2 === 0 ? 0 : 0), s * (D / 2 + 0.03), 1.00 + H1 + H2 * 0.50, 1.16, 1.90, s, trim, undefined, { pediment: true });
    });
  });
  [-2.0, 0, 2.0].forEach(function (wy) {
    [-1, 1].forEach(function (s) {
      endWindow(b, s * (W / 2 + 0.03), wy, 1.00 + H1 * 0.52, 1.16, 2.00, s, trim);
      endWindow(b, s * (W / 2 + 0.03), wy, 1.00 + H1 + H2 * 0.50, 1.06, 1.80, s, trim);
    });
  });
  /* главный вход: портик, колонны, фронтон, лестница */
  b.box(0, D / 2 + 1.60, 1.00 + H1 + 0.10, 4.60, 3.20, 0.30, trim, 'k');
  for (i = 0; i < 3; i++) b.box(0, D / 2 + 2.4 - i * 0.45, 0.24 + i * 0.24, 4.20 - i * 0.3, 0.90, 0.24, shade(0xb8b0a0, 1 + i * 0.04), 'k');
  [-1, 1].forEach(function (s) {
    [1.2, 2.0].forEach(function (dx) {
      var cx = s * dx, cy = D / 2 + 2.60;
      b.cyl(cx, cy, 1.90, 0.30, 0.34, 2.90, trim, 'k', 'z', 12);
      b.box(cx, cy, 0.52, 0.80, 0.80, 0.24, trim, 'k');
      b.box(cx, cy, 3.40, 0.82, 0.82, 0.26, trim, 'k');
    });
    b.box(s * 2.25, D / 2 + 1.5, 1.10, 0.30, 2.80, 0.24, trim, 'k');
  });
  b.plateXZ([[-2.60, 0], [0, 1.20], [2.60, 0]], 0.40, trim, 'k', 0, D / 2 + 2.90, 1.00 + H1 + 0.24);
  b.plateXZ([[-2.00, 0], [0, 0.84], [2.00, 0]], 0.16, shade(wall, 0.9), 'w', 0, D / 2 + 3.06, 1.00 + H1 + 0.34);
  door(b, 0, D / 2 + 0.08, 1.00, 1.60, 2.80, 1, 0x3a2a22, trim);
  /* балкон второго этажа над портиком */
  b.box(0, D / 2 + 1.10, 1.00 + H1 + 0.34, 3.00, 2.10, 0.16, trim, 'k');
  for (i = 0; i < 11; i++) b.cyl(-1.4 + i * 0.28, D / 2 + 2.05, 1.00 + H1 + 0.92, 0.07, 0.09, 1.00, trim, 'k', 'z', 8);
  b.box(0, D / 2 + 2.05, 1.00 + H1 + 1.46, 3.10, 0.22, 0.16, trim, 'k');
  /* крыша с балюстрадой, мезонин и башенка */
  b.box(0, 0, 1.00 + H1 + H2 + 0.62, W + 0.2, D + 0.2, 0.30, shade(roof, 1.0), 'r');
  [-1, 1].forEach(function (s) {
    for (i = 0; i < 24; i++) {
      var bx = -W / 2 + 0.1 + i * W / 23;
      b.cyl(bx, s * (D / 2 + 0.28), 1.00 + H1 + H2 + 0.90, 0.07, 0.09, 0.62, trim, 'k', 'z', 8);
    }
    b.box(0, s * (D / 2 + 0.28), 1.00 + H1 + H2 + 1.26, W + 0.8, 0.26, 0.16, trim, 'k');
    for (i = 0; i < 16; i++) b.cyl(s * (W / 2 + 0.28), -D / 2 + 0.1 + i * D / 15, 1.00 + H1 + H2 + 0.90, 0.07, 0.09, 0.62, trim, 'k', 'z', 8);
    b.box(s * (W / 2 + 0.28), 0, 1.00 + H1 + H2 + 1.26, 0.26, D + 0.8, 0.16, trim, 'k');
  });
  var mz = 1.00 + H1 + H2 + 0.70;
  b.box0(-1.2, 0, mz, 4.4, 4.6, 2.6, shade(wall, 1.02), 'w');                         // мезонин
  b.box(-1.2, 0, mz + 2.70, 4.8, 5.0, 0.22, trim, 'k');
  gableRoof(b, -1.2, 0, mz + 2.80, 4.4, 4.6, 1.50, roof, 0.35);
  b.plateXZ([[-2.3, 0], [0, 1.5], [2.3, 0]], 4.4, shade(wall, 1.0), 'w', -1.2, 0, mz + 2.80);
  houseWindow(b, -2.2, 2.32, mz + 1.30, 0.90, 1.40, 1, trim, undefined, { pediment: true });
  houseWindow(b, -0.2, 2.32, mz + 1.30, 0.90, 1.40, 1, trim, undefined, { pediment: true });
  /* башенка со шпилем */
  var tx = 2.6, tz = mz;
  b.box0(tx, 1.4, tz, 2.3, 2.3, 3.4, wall, 'w');
  b.box(tx, 1.4, tz + 3.5, 2.7, 2.7, 0.22, trim, 'k');
  [[0, 1], [0, -1]].forEach(function (d) { houseWindow(b, tx + d[0] * 0, 1.4 + d[1] * 1.17, tz + 1.90, 0.80, 1.30, d[1], trim, undefined, { pediment: true }); });
  endWindow(b, tx + 1.17, 1.4, tz + 1.90, 0.80, 1.30, 1, trim);
  b.spire4(tx, 1.4, tz + 3.6, 3.2, 3.0, roof, 'r');
  b.cone(tx, 1.4, tz + 7.25, 0.22, 1.30, 0xd4af37, 't', 'z', 10);
  chimney(b, -3.6, -2.4, mz, 2.2, 0.8, 0xa05a42);
  /* фонари у входа, палисадник, ограда */
  [-1, 1].forEach(function (s) {
    b.limb(s * 1.30, D / 2 + 0.20, 2.60, s * 1.30, D / 2 + 0.62, 2.60, 0.03, 0.03, 0x1a1a1c, 't', 6);
    b.box(s * 1.30, D / 2 + 0.70, 2.50, 0.26, 0.26, 0.36, 0xffe6a8, 'e');
    b.cone(s * 1.30, D / 2 + 0.70, 2.78, 0.20, 0.16, 0x1a1a1c, 't', 'z', 6);
    bush(b, s * 3.4, D / 2 + 3.6, 0.75, 0x3f6e34);
    tree(b, s * 6.6, -1.4 + s * 1.2, 6.2, 0x3f6e34);
  });
  for (i = 0; i < 22; i++) {
    var fx = -8.0 + i * 0.76;
    if (Math.abs(fx) < 1.6) continue;
    b.box(fx, 6.6, 0.75, 0.05, 0.05, 1.30, 0x1a1a1c, 't');
    b.cone(fx, 6.6, 1.48, 0.07, 0.18, 0x1a1a1c, 't', 'z', 4);
  }
  b.box(0, 6.6, 0.30, 16.2, 0.36, 0.40, 0xb8b0a0, 'k');
  b.box(0, 6.6, 1.30, 16.2, 0.05, 0.06, 0x1a1a1c, 't');
  [-1, 1].forEach(function (s) { b.box(s * 1.6, 6.6, 1.00, 0.60, 0.60, 1.90, 0xb8b0a0, 'k'); b.sph(s * 1.6, 6.6, 2.05, 0.30, 0.30, 0.30, 0xb8b0a0, 'k', 8); });
  /* скамейка и клумба */
  b.box(4.4, 5.4, 0.55, 1.80, 0.60, 0.10, 0x6b4a2f, 'd');
  b.box(4.4, 5.12, 0.90, 1.80, 0.10, 0.60, 0x6b4a2f, 'd');
  [-1, 1].forEach(function (s) { b.box(4.4 + s * 0.8, 5.4, 0.30, 0.12, 0.56, 0.50, 0x1a1a1c, 't'); });
  b.cyl(-4.4, 5.0, 0.22, 1.00, 1.00, 0.30, 0x6a5a4a, 'k', 'z', 14);
  for (j = 0; j < 12; j++) b.sph(-4.4 + Math.cos(j / 12 * TAU) * 0.6, 5.0 + Math.sin(j / 12 * TAU) * 0.6, 0.50, 0.20, 0.20, 0.18, j % 2 ? 0xd84a5a : 0xe8c84a, 'f', 6);
  b.sph(-4.4, 5.0, 0.55, 0.34, 0.34, 0.26, 0xe8e0d0, 'f', 8);
  return b.done({ len: 17, kind: 'mansion' });
}

/* ---------------------------------------------------------- ДОХОДНЫЙ ДОМ */
/* Многоквартирный кирпичный дом: 4 этажа, эркер, подъезды, балконы, арка, вывеска, фонари. */
function apartment(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xb07a62), trim = pick(opt, 'trim', 0xeadfce), roof = pick(opt, 'roof', 0x4a4f58);
  var W = 15.0, D = 10.0, floors = pick(opt, 'floors', 4), FH = 3.5, H = 1.0 + floors * FH, i, f, s;

  b.box0(0, 0, 0, 20.0, 15.0, 0.10, 0x8a8478, 'k');                                // мостовая
  for (i = 0; i < 14; i++) b.box(-9.0 + i * 1.4, 7.0, 0.12, 1.2, 0.30, 0.05, shade(0x8a8478, 0.86 + (i % 3) * 0.07), 'k');
  b.box0(0, 0, 0.10, W + 0.3, D + 0.3, 0.90, 0x6f6a64, 'k');                         // цоколь
  b.box0(0, 0, 1.00, W, D, H - 1.0, wall, 'w');
  brickRows(b, 0, D / 2 + 0.01, 1.0, W, H - 1.0, 1, wall, shade(wall, 0.72), 0.30, 0.62);
  brickRows(b, 0, -D / 2 - 0.01, 1.0, W, H - 1.0, -1, wall, shade(wall, 0.72), 0.30, 0.62);
  /* поэтажные карнизы и главный карниз */
  for (f = 1; f <= floors; f++) {
    b.box(0, 0, 1.00 + f * FH, W + 0.30, D + 0.30, f === floors ? 0.34 : 0.20, trim, 'k');
  }
  b.box(0, 0, H + 0.34, W + 0.80, D + 0.80, 0.30, trim, 'k');
  for (i = 0; i < 28; i++) {
    var tx = -W / 2 + 0.2 + i * (W - 0.4) / 27;
    b.box(tx, D / 2 + 0.26, H + 0.02, 0.26, 0.26, 0.28, trim, 'k');
    b.box(tx, -D / 2 - 0.26, H + 0.02, 0.26, 0.26, 0.28, trim, 'k');
  }
  /* стены-парапеты, крыша, трубы, слуховые окна */
  b.box(0, 0, H + 0.64, W + 0.3, D + 0.3, 0.20, roof, 'r');
  b.box(0, D / 2 - 0.1, H + 1.00, W, 0.3, 0.70, shade(wall, 0.9), 'w');
  b.box(0, -D / 2 + 0.1, H + 1.00, W, 0.3, 0.70, shade(wall, 0.9), 'w');
  b.box(W / 2 - 0.1, 0, H + 1.00, 0.3, D, 0.70, shade(wall, 0.9), 'w');
  b.box(-W / 2 + 0.1, 0, H + 1.00, 0.3, D, 0.70, shade(wall, 0.9), 'w');
  [-4.6, 0, 4.6].forEach(function (cx) { chimney(b, cx, -2.0, H + 0.6, 2.4, 1.0, 0x8a5040); });
  [-3.6, 3.6].forEach(function (dx) {
    b.box(dx, 3.2, H + 1.30, 1.30, 1.60, 1.30, trim, 'k');
    b.gable(dx, 3.2, H + 1.94, 1.80, 1.80, 0.76, roof, 'r');
    b.box(dx, 4.02, H + 1.34, 0.80, 0.06, 0.80, 0x9fc0d4, 'l');
    b.plateXZ([[-0.65, 0], [0, 0.62], [0.65, 0]], 0.06, trim, 'k', dx, 4.02, H + 1.96);
  });
  /* окна */
  var cols = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0];
  for (f = 0; f < floors; f++) {
    var wz = 1.00 + f * FH + FH * 0.52;
    cols.forEach(function (cx, ci) {
      if (f === 0 && (ci === 1 || ci === 4)) return;                                  // здесь подъезды
      if (cx === 0 && false) return;
      houseWindow(b, cx, D / 2 + 0.03, wz, 1.26, 1.96, 1, trim, undefined, { pediment: f === 1 });
      houseWindow(b, cx, -D / 2 - 0.03, wz, 1.26, 1.96, -1, trim);
    });
    [-3.0, 0, 3.0].forEach(function (wy) {
      endWindow(b, W / 2 + 0.03, wy, wz, 1.20, 1.90, 1, trim);
      endWindow(b, -W / 2 - 0.03, wy, wz, 1.20, 1.90, -1, trim);
    });
  }
  /* эркер */
  var bz = 1.00 + 1 * FH;
  b.box0(0, D / 2 + 0.90, bz, 3.0, 1.80, (floors - 1) * FH, shade(wall, 1.05), 'w');
  b.box(0, D / 2 + 0.90, bz - 0.10, 3.3, 2.1, 0.22, trim, 'k');
  b.box(0, D / 2 + 0.90, bz + (floors - 1) * FH + 0.10, 3.5, 2.3, 0.30, trim, 'k');
  for (f = 1; f < floors; f++) {
    var ez = 1.00 + f * FH + FH * 0.52;
    houseWindow(b, -0.70, D / 2 + 1.82, ez, 0.90, 1.96, 1, trim);
    houseWindow(b, 0.70, D / 2 + 1.82, ez, 0.90, 1.96, 1, trim);
    if (f > 1) b.box(0, D / 2 + 0.90, 1.00 + f * FH, 3.2, 2.0, 0.18, trim, 'k');
  }
  /* балконы с кованой решёткой */
  [[-3.6, 1], [3.6, 1], [-3.6, 2], [3.6, 2]].forEach(function (bk) {
    var by = D / 2 + 0.80, bzz = 1.00 + bk[1] * FH + 0.06;
    b.box(bk[0], by, bzz, 2.20, 1.60, 0.18, trim, 'k');
    for (i = 0; i < 9; i++) b.box(bk[0] - 1.0 + i * 0.25, D / 2 + 1.54, bzz + 0.60, 0.04, 0.04, 1.10, 0x1a1a1c, 't');
    b.box(bk[0], D / 2 + 1.54, bzz + 1.18, 2.20, 0.06, 0.08, 0x1a1a1c, 't');
    b.box(bk[0], D / 2 + 1.54, bzz + 0.26, 2.20, 0.05, 0.05, 0x1a1a1c, 't');
    [-1, 1].forEach(function (sd) {
      b.box(bk[0] + sd * 1.06, by, bzz + 1.18, 0.06, 1.50, 0.08, 0x1a1a1c, 't');
      b.box(bk[0] + sd * 1.06, by, bzz + 0.60, 0.04, 1.50, 1.10, 0x1a1a1c, 't');
    });
  });
  /* подъезды: дверь, козырёк, ступени, фонарь */
  [-3.6, 3.6].forEach(function (dx) {
    door(b, dx, D / 2 + 0.08, 1.00, 1.50, 2.50, 1, 0x3f4a3f, trim);
    b.box(dx, D / 2 + 1.00, 3.90, 2.60, 1.90, 0.16, roof, 'r', 0.2, 0, 0);
    b.box(dx, D / 2 + 0.90, 0.42, 2.40, 1.80, 0.32, 0x9a9488, 'k');
    b.box(dx, D / 2 + 2.00, 0.24, 2.40, 0.50, 0.18, 0x8a8478, 'k');
    [-1, 1].forEach(function (sd) {
      b.limb(dx + sd * 1.20, D / 2 + 1.85, 0.60, dx + sd * 1.20, D / 2 + 1.85, 3.60, 0.05, 0.05, 0x1a1a1c, 't', 6);
      b.box(dx + sd * 1.10, D / 2 + 0.20, 3.20, 0.24, 0.24, 0.34, 0xffe6a8, 'e');
    });
    b.box(dx, D / 2 + 0.14, 4.40, 0.90, 0.08, 0.60, 0x1f3a5a, 'p');                 // номер дома
  });
  /* арка во двор */
  b.box(0, D / 2 + 0.06, 2.30, 3.00, 0.14, 2.60, 0x2a2622, 'k');
  b.tor(0, D / 2 + 0.10, 3.60, 1.50, 0.30, trim, 'k', 'y', 18, PI);
  b.box(-1.66, D / 2 + 0.10, 2.30, 0.40, 0.22, 2.60, trim, 'k');
  b.box(1.66, D / 2 + 0.10, 2.30, 0.40, 0.22, 2.60, trim, 'k');
  /* вывеска магазина на первом этаже */
  b.box(-5.9, D / 2 + 0.12, 4.05, 2.60, 0.14, 0.62, 0x1f3a5a, 'p');
  b.box(-5.9, D / 2 + 0.20, 4.05, 2.40, 0.05, 0.44, 0xf2ecd8, 'p');
  b.box(-5.9, D / 2 + 0.16, 2.40, 2.20, 0.10, 2.40, 0x9fc0d4, 'l');                 // витрина
  b.box(-5.9, D / 2 + 0.22, 3.72, 2.50, 0.70, 0.10, 0xb02a2a, 'f', 0.35, 0, 0);      // маркиза
  [-1, 1].forEach(function (sd) { b.limb(-5.9 + sd * 1.2, D / 2 + 0.14, 3.60, -5.9 + sd * 1.2, D / 2 + 0.50, 3.84, 0.03, 0.03, 0x1a1a1c, 't', 6); });
  /* водосточные трубы и уличный фонарь */
  [-1, 1].forEach(function (sd) {
    b.cyl(sd * (W / 2 - 0.3), D / 2 + 0.16, H / 2 + 0.4, 0.10, 0.10, H - 0.4, 0x4a4f55, 't', 'z', 8);
    b.cyl(sd * (W / 2 - 0.3), D / 2 + 0.16, H + 0.5, 0.16, 0.10, 0.4, 0x4a4f55, 't', 'z', 8);
  });
  var lx = -8.6, ly = 6.4;
  b.cyl(lx, ly, 2.40, 0.08, 0.12, 4.60, 0x1a1a1c, 't', 'z', 8);
  b.cyl(lx, ly, 0.20, 0.26, 0.32, 0.30, 0x1a1a1c, 't', 'z', 8);
  b.box(lx, ly, 5.00, 0.40, 0.40, 0.50, 0xffe6a8, 'e');
  b.cone(lx, ly, 5.42, 0.34, 0.34, 0x1a1a1c, 't', 'z', 6);
  /* дерево во дворе-палисаднике и скамейка */
  tree(b, 8.4, 6.0, 4.6, 0x4a7a3a);
  b.box(6.4, 6.4, 0.55, 1.80, 0.56, 0.10, 0x6b4a2f, 'd');
  b.box(6.4, 6.14, 0.90, 1.80, 0.10, 0.60, 0x6b4a2f, 'd');
  [-1, 1].forEach(function (sd) { b.box(6.4 + sd * 0.8, 6.4, 0.30, 0.12, 0.52, 0.50, 0x1a1a1c, 't'); });
  return b.done({ len: 20, kind: 'apartment' });
}

/* -------------------------------------------------------------- ЗАВОД */
/* Кирпичный заводской корпус с трубой, водонапорной башней, конторой, штабелями и вагонеткой. */
function factory(opt) {
  opt = opt || {};
  var b = new B();
  var brick = pick(opt, 'color', 0x9a5a48), roof = pick(opt, 'roof', 0x4a5058);
  var W = 16.0, D = 9.0, H = 6.4, i, w, s;

  b.box0(0, 0, 0, 25.0, 18.0, 0.10, 0x77736a, 'k');
  b.box0(0, 0, 0.10, W + 0.4, D + 0.4, 0.70, 0x6a645c, 'k');
  b.box0(0, 0, 0.80, W, D, H - 0.80, brick, 'w');
  brickRows(b, 0, D / 2 + 0.01, 0.8, W, H - 0.8, 1, brick, shade(brick, 0.7), 0.34, 0.7);
  brickRows(b, 0, -D / 2 - 0.01, 0.8, W, H - 0.8, -1, brick, shade(brick, 0.7), 0.34, 0.7);
  C.endBrickRows(b, W / 2 + 0.01, 0, 0.8, D, H - 0.8, 1, brick, shade(brick, 0.7), 0.34, 0.7);
  C.endBrickRows(b, -W / 2 - 0.01, 0, 0.8, D, H - 0.8, -1, brick, shade(brick, 0.7), 0.34, 0.7);
  b.box(0, 0, H + 0.10, W + 0.5, D + 0.5, 0.30, roof, 'r');
  /* ломаная крыша цеха со световыми фонарями */
  for (i = 0; i < 5; i++) {
    var tx = -W / 2 + 1.6 + i * 3.2;
    b.plateXZ([[-1.5, 0], [1.5, 1.7], [1.5, 0]], D - 0.8, roof, 'r', tx, 0, H + 0.24);
    b.box(tx + 1.44, 0, H + 1.10, 0.10, D - 1.2, 1.50, 0x8fb0c8, 'l');                // стекло фонаря
    for (var k = 0; k < 6; k++) b.box(tx + 1.46, -D / 2 + 1.0 + k * (D - 2.0) / 5, H + 1.10, 0.08, 0.10, 1.50, 0x2a2c30, 't');
    for (k = 0; k < 4; k++) b.box(tx + 1.46, 0, H + 0.45 + k * 0.44, 0.06, D - 1.2, 0.06, 0x2a2c30, 't');
  }
  /* высокие арочные окна */
  for (w = 0; w < 6; w++) {
    var wx = -W / 2 + 1.7 + w * 2.55;
    [-1, 1].forEach(function (sd) {
      b.box(wx, sd * (D / 2 + 0.03), 3.40, 1.70, 0.10, 2.80, 0x8fb0c8, 'l');
      b.tor(wx, sd * (D / 2 + 0.08), 4.80, 0.85, 0.12, 0x2a2c30, 't', 'y', 14, PI);
      b.box(wx, sd * (D / 2 + 0.08), 4.80, 1.70, 0.10, 0.14, 0x2a2c30, 't');
      b.box(wx, sd * (D / 2 + 0.08), 2.00, 1.80, 0.16, 0.18, 0xe6dfce, 'k');
      b.box(wx, sd * (D / 2 + 0.08), 3.40, 0.10, 0.10, 2.80, 0x2a2c30, 't');
      b.box(wx, sd * (D / 2 + 0.08), 3.40, 1.70, 0.10, 0.10, 0x2a2c30, 't');
      b.box(wx - 0.85, sd * (D / 2 + 0.08), 3.40, 0.10, 0.12, 2.80, 0x2a2c30, 't');
      b.box(wx + 0.85, sd * (D / 2 + 0.08), 3.40, 0.10, 0.12, 2.80, 0x2a2c30, 't');
      b.tor(wx, sd * (D / 2 + 0.04), 4.80, 1.02, 0.14, 0xe6dfce, 'k', 'y', 14, PI);    // клинчатый кирпич
    });
  }
  /* торец: ворота и окно */
  [-1, 1].forEach(function (sd) {
    b.box(sd * (W / 2 + 0.05), 0, 2.00, 0.12, 4.40, 4.00, 0x3a2e26, 'd');
    for (i = 0; i < 9; i++) b.box(sd * (W / 2 + 0.10), -2.0 + i * 0.5, 2.00, 0.06, 0.08, 3.90, 0x2a221c, 'd');
    b.box(sd * (W / 2 + 0.10), 0, 2.00, 0.08, 0.14, 4.00, 0x1a1512, 't');
    b.box(sd * (W / 2 + 0.06), 0, 4.20, 0.20, 4.80, 0.30, 0xe6dfce, 'k');
    b.box(sd * (W / 2 + 0.03), 0, 5.50, 0.10, 2.20, 1.20, 0x8fb0c8, 'l');
  });
  /* главный вход, вывеска, часы на фронтоне */
  door(b, 0, D / 2 + 0.08, 0.80, 1.60, 2.60, 1, 0x3a3f45, 0xe6dfce);
  b.box(0, D / 2 + 0.16, 4.40, 4.60, 0.16, 0.90, 0x1f2a3a, 'p');
  b.box(0, D / 2 + 0.25, 4.40, 4.30, 0.05, 0.66, 0xf2ecd8, 'p');
  b.box(0, D / 2 + 0.90, 0.46, 3.00, 1.80, 0.36, 0x8a8478, 'k');
  b.box(0, D / 2 + 0.90, 3.90, 3.00, 1.50, 0.14, roof, 'r', 0.18, 0, 0);
  /* труба — кирпичная, сужающаяся, с поясами и козырьком */
  var cx = W / 2 + 2.8, cy = -2.6, top = 17.0;
  b.lathe(cx, cy, 0, [[1.70, 0], [1.40, 2.5], [1.20, 7.0], [1.02, 12.0], [0.94, 15.0], [1.10, 15.3], [1.10, 15.9], [0.90, 16.0]], shade(brick, 0.92), 'w', 'z', 18);
  b.cyl(cx, cy, 0.50, 2.10, 2.20, 1.00, 0x6a645c, 'k', 'z', 18);
  for (i = 0; i < 5; i++) {
    var hz = 3.0 + i * 2.6, hr = 1.46 - i * 0.10;
    b.cyl(cx, cy, hz, hr + 0.06, hr + 0.06, 0.22, shade(brick, 0.66), 'w', 'z', 18);
  }
  b.cyl(cx, cy, top + 0.20, 0.92, 0.92, 0.10, 0x14161a, 'k', 'z', 16);
  b.cyl(cx, cy, 15.5, 1.30, 1.30, 0.20, 0x2a2c30, 't', 'z', 16);                        // площадка
  for (i = 0; i < 14; i++) {                                                         // лестница на трубу
    var lz = 1.4 + i * 1.0;
    b.limb(cx - 0.2, cy + 1.30 - i * 0.03, lz, cx + 0.2, cy + 1.30 - i * 0.03, lz, 0.025, 0.025, 0x2a2c30, 't', 5);
  }
  b.limb(cx - 0.22, cy + 1.32, 1.0, cx - 0.22, cy + 1.04, 15.0, 0.03, 0.03, 0x2a2c30, 't', 5);
  b.limb(cx + 0.22, cy + 1.32, 1.0, cx + 0.22, cy + 1.04, 15.0, 0.03, 0.03, 0x2a2c30, 't', 5);
  /* дым — полупрозрачные клубы (можно скрыть) */
  for (i = 0; i < 6; i++) {
    var t = i / 5, sz = 1.1 + t * 2.4;
    b.sph(cx - t * 2.6, cy - t * 1.2, top + 1.6 + t * 7.5, sz, sz * 0.9, sz * 0.8, 0xb8bcc0, 'g', 10);
  }
  /* водонапорная башня */
  var wx2 = -W / 2 - 3.2, wy2 = -2.4;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
    b.limb(wx2 + p[0] * 1.5, wy2 + p[1] * 1.5, 0.1, wx2 + p[0] * 1.2, wy2 + p[1] * 1.2, 6.4, 0.16, 0.14, 0x3a3f45, 't', 6);
    b.limb(wx2 + p[0] * 1.45, wy2 + p[1] * 1.45, 0.6, wx2 - p[0] * 1.25, wy2 + p[1] * 1.25, 6.0, 0.06, 0.06, 0x3a3f45, 't', 5);
    b.limb(wx2 + p[0] * 1.45, wy2 + p[1] * 1.45, 0.6, wx2 + p[0] * 1.25, wy2 - p[1] * 1.25, 6.0, 0.06, 0.06, 0x3a3f45, 't', 5);
  });
  b.cyl(wx2, wy2, 8.0, 2.00, 2.00, 3.00, 0x6a7078, 'p', 'z', 18);
  b.cyl(wx2, wy2, 6.4, 2.10, 2.10, 0.22, 0x3a3f45, 't', 'z', 18);
  b.cone(wx2, wy2, 10.2, 2.20, 1.50, 0x8a4030, 'r', 'z', 18);
  b.cyl(wx2, wy2, 2.5, 0.26, 0.26, 5.0, 0x3a3f45, 't', 'z', 8);
  rivets(b, wx2 - 1.98, wy2, 6.8, wx2 - 1.98, wy2, 9.2, 6, 0.05, 0x3a3f45);
  /* контора */
  var ox = -W / 2 - 2.4, oy = 5.6;
  b.box0(ox, oy, 0.1, 5.4, 4.2, 3.2, shade(brick, 1.05), 'w');
  gableRoof(b, ox, oy, 3.3, 5.4, 4.2, 1.5, roof, 0.4);
  [-1, 1].forEach(function (sd) { houseWindow(b, ox + sd * 1.4, oy + 2.13, 1.90, 1.00, 1.30, 1, 0xe6dfce); });
  door(b, ox, oy + 2.13, 0.10, 0.94, 2.10, 1, 0x3a3f45, 0xe6dfce);
  chimney(b, ox + 1.6, oy - 0.6, 3.6, 1.8, 0.6, 0x8a5040);
  /* штабели труб, ящики, бочки, рельсы и вагонетка */
  for (i = 0; i < 4; i++) for (var j = 0; j < 2; j++) {
    b.cyl(W / 2 - 4.2 + j * 0.95, D / 2 + 2.2 + i * 0.0 + j * 0.0, 0.52 + j * 0.84, 0.44, 0.44, 4.6 - j * 0.6, shade(0x3a4048, 0.9 + (i % 2) * 0.15), 't', 'x', 12);
  }
  b.box(W / 2 - 4.0, D / 2 + 2.2, 0.14, 5.4, 1.40, 0.16, 0x6b4a2f, 'd');
  [[-6.0, 6.4, 1.4, 1.2, 1.2], [-4.4, 6.8, 1.1, 1.0, 1.0], [-6.2, 6.5, 1.0, 1.0, 1.0, 1.15]].forEach(function (c) {
    b.box0(c[0], c[1], c[5] || 0.1, c[2], c[3], c[4], shade(0x9a7042, 0.92 + (c[0] % 1) * 0.1), 'd');
    b.box(c[0], c[1] + c[3] / 2 + 0.02, (c[5] || 0.1) + c[4] / 2, c[2] * 0.9, 0.05, c[4] * 0.18, 0x7a5530, 'd');
  });
  for (i = 0; i < 3; i++) {
    b.cyl(2.4 + i * 1.05, 7.0, 0.65, 0.42, 0.42, 1.10, i === 1 ? 0x2f5a3a : 0x3a4a5a, 'p', 'z', 14);
    b.cyl(2.4 + i * 1.05, 7.0, 0.30, 0.45, 0.45, 0.07, 0x2a2c30, 't', 'z', 14);
    b.cyl(2.4 + i * 1.05, 7.0, 1.00, 0.45, 0.45, 0.07, 0x2a2c30, 't', 'z', 14);
  }
  [-1, 1].forEach(function (sd) { b.box(W / 2 + 0.6, D / 2 + 2.0 + sd * 0.5, 0.20, 6.0, 0.08, 0.10, 0x4a4f55, 't'); });
  b.box(W / 2 + 1.6, D / 2 + 2.0, 0.95, 1.70, 1.20, 0.90, 0x3a3f45, 'p', 0, 0, 0);
  b.box(W / 2 + 1.6, D / 2 + 2.0, 1.44, 1.50, 1.00, 0.14, 0x2a2c30, 'm');
  b.cone(W / 2 + 1.5, D / 2 + 2.0, 1.62, 0.5, 0.40, 0x1a1c1e, 'm', 'z', 6);
  [-1, 1].forEach(function (sd) { b.cyl(W / 2 + 1.6 + sd * 0.6, D / 2 + 2.0, 0.44, 0.22, 0.22, 1.3, 0x1a1c1e, 't', 'y', 10); });
  /* прожекторная мачта */
  b.limb(-W / 2 + 0.4, D / 2 + 1.2, 0.1, -W / 2 + 0.4, D / 2 + 1.2, 6.0, 0.12, 0.08, 0x3a3f45, 't', 6);
  b.box(-W / 2 + 0.4, D / 2 + 1.5, 6.1, 0.50, 0.40, 0.40, 0xfff0c8, 'e', 0.4, 0, 0);
  return b.done({ len: 25, kind: 'factory' });
}

/* ----------------------------------------------------------- РАТУША */
/* Ратуша с часовой башней: аркада, часы со стрелками, куранты, шпиль с флагом, площадь с фонарями. */
function tower(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xdccdb0), roof = pick(opt, 'roof', 0x4a6a7a), trim = pick(opt, 'trim', 0xf4eee0);
  var gold = 0xd4af37, W = 13.0, D = 6.4, H = 7.4, i, j;

  b.box0(0, 0, 0, 19.0, 14.0, 0.10, 0xa8a092, 'k');                                // площадь
  var bz = 15.0;
  for (i = 0; i < 18; i++) for (j = 0; j < 12; j++) {
    if ((i + j) % 2) b.box(-8.5 + i, -6.2 + j * 1.05, 0.115, 0.9, 0.9, 0.03, shade(0xa8a092, 0.88 + ((i * 3 + j) % 3) * 0.06), 'k');
  }
  b.box0(0, 0, 0.10, W + 0.4, D + 0.4, 0.80, 0x8a8478, 'k');
  b.box0(0, 0, 0.90, W, D, H - 0.90, wall, 'w');
  /* аркада первого этажа */
  for (i = 0; i < 5; i++) {
    var ax = -W / 2 + 1.3 + i * 2.6;
    b.box(ax, D / 2 + 0.04, 2.20, 1.80, 0.14, 2.60, 0x2e2620, 'k');
    b.tor(ax, D / 2 + 0.10, 3.50, 0.90, 0.22, trim, 'k', 'y', 16, PI);
    b.box(ax - 1.06, D / 2 + 0.10, 2.20, 0.34, 0.24, 2.60, trim, 'k');
    b.box(ax + 1.06, D / 2 + 0.10, 2.20, 0.34, 0.24, 2.60, trim, 'k');
    b.box(ax, D / 2 + 0.10, 3.66, 2.30, 0.24, 0.30, trim, 'k');
  }
  /* второй этаж: окна и пилястры */
  for (i = 0; i < 6; i++) {
    var wx = -W / 2 + 1.15 + i * 2.14;
    if (Math.abs(wx) < 2.1) continue;
    houseWindow(b, wx, D / 2 + 0.03, 5.60, 1.16, 1.90, 1, trim, undefined, { pediment: true });
    houseWindow(b, wx, -D / 2 - 0.03, 5.60, 1.16, 1.90, -1, trim);
    b.box(wx + 1.07, D / 2 + 0.10, 5.30, 0.44, 0.20, 3.60, trim, 'k');
  }
  b.box(0, 0, 4.36, W + 0.4, D + 0.4, 0.26, trim, 'k');
  b.box(0, 0, H, W + 0.7, D + 0.7, 0.34, trim, 'k');
  for (i = 0; i < 24; i++) b.box(-W / 2 + 0.25 + i * (W - 0.5) / 23, D / 2 + 0.26, H - 0.24, 0.22, 0.22, 0.22, trim, 'k');
  gableRoof(b, 0, 0, H + 0.16, W, D, 2.6, roof, 0.5);
  b.plateXZ([[-D / 2, 0], [0, 2.6], [D / 2, 0]], W, shade(wall, 1.02), 'w', 0, 0, H + 0.16);
  [-1, 1].forEach(function (sd) { chimney(b, sd * 4.6, -1.2, H + 1.2, 1.8, 0.8, 0x8a5040); });
  /* главная башня */
  var TW = 4.4, TH = 15.0;
  b.box0(0, D / 2 + 0.4, 0.10, TW + 0.4, TW + 0.4, 0.80, 0x8a8478, 'k');
  b.box0(0, D / 2 + 0.4, 0.90, TW, TW, TH - 0.90, shade(wall, 1.03), 'w');
  [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sy) {
    for (i = 0; i < 16; i++) b.box(sx * (TW / 2 - 0.25), D / 2 + 0.4 + sy * (TW / 2 - 0.25), 1.3 + i * 0.86, i % 2 ? 0.8 : 0.55, i % 2 ? 0.55 : 0.8, 0.74, trim, 'k');
  }); });
  b.box(0, D / 2 + 0.4, 4.40, TW + 0.5, TW + 0.5, 0.26, trim, 'k');
  b.box(0, D / 2 + 0.4, 9.00, TW + 0.5, TW + 0.5, 0.26, trim, 'k');
  door(b, 0, D / 2 + 0.4 + TW / 2 + 0.04, 0.90, 1.70, 2.80, 1, 0x4a3526, trim);
  houseWindow(b, 0, D / 2 + 0.4 + TW / 2 + 0.03, 6.70, 1.20, 2.20, 1, trim, undefined, { pediment: true });
  /* часы на четырёх сторонах */
  [0, HALF, PI, -HALF].forEach(function (a) {
    var fx = Math.sin(a), fy = Math.cos(a), px = fx * (TW / 2 + 0.10), py = D / 2 + 0.4 + fy * (TW / 2 + 0.10), z = 11.9;
    b.cyl(px, py, z, 1.46, 1.46, 0.14, trim, 'k', (fx ? 'y' : 'x'), 24);
    b.cyl(px + fx * 0.06, py + fy * 0.06, z, 1.28, 1.28, 0.10, 0xf6f1e0, 'p', (fx ? 'y' : 'x'), 24);
    b.tor(px + fx * 0.10, py + fy * 0.10, z, 1.30, 0.08, gold, 't', (fx ? 'y' : 'x'), 26);
    /* деления и римские «палочки» */
    for (var k = 0; k < 12; k++) {
      var aa = k / 12 * TAU, rr = 1.04, tx = -Math.cos(a) * Math.sin(aa) * rr, tz = Math.sin(aa) * rr;
      var ox = Math.cos(a) * Math.cos(aa) * rr;
      if (fx) b.box(px + fx * 0.13, py + ox, z + tz, 0.05, 0.10, 0.22, 0x1a1512, 'm');
      else b.box(px + ox, py + fy * 0.13, z + tz, 0.10, 0.05, 0.22, 0x1a1512, 'm');
    }
    /* стрелки: часовая — на X, минутная — на III */
    if (fx) {
      b.box(px + fx * 0.16, py - 0.25, z + 0.30, 0.06, 0.14, 0.76, 0x1a1512, 'm', -0.5 * fx, 0, 0);
      b.box(px + fx * 0.16, py + 0.46, z, 0.06, 1.10, 0.12, 0x1a1512, 'm');
    } else {
      b.box(px - 0.25, py + fy * 0.16, z + 0.30, 0.14, 0.06, 0.76, 0x1a1512, 'm', 0, 0.5 * fy, 0);
      b.box(px + 0.46, py + fy * 0.16, z, 1.10, 0.06, 0.12, 0x1a1512, 'm');
    }
    b.cyl(px + fx * 0.18, py + fy * 0.18, z, 0.14, 0.14, 0.10, gold, 't', (fx ? 'y' : 'x'), 10);
  });
  /* звонница с арками и колоколами */
  var bz = TH;
  b.box(0, D / 2 + 0.4, bz + 0.2, TW + 0.9, TW + 0.9, 0.36, trim, 'k');
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
    var ax = d[0] * (TW / 2 + 0.02), ay = D / 2 + 0.4 + d[1] * (TW / 2 + 0.02);
    if (d[0]) { b.box(ax, D / 2 + 0.4, bz + 1.7, 0.12, 2.3, 2.6, 0x1e1a16, 'k'); b.tor(ax + d[0] * 0.04, D / 2 + 0.4, bz + 3.0, 1.15, 0.18, trim, 'k', 'y', 14, PI); }
    else { b.box(0, ay, bz + 1.7, 2.3, 0.12, 2.6, 0x1e1a16, 'k'); b.tor(0, ay + d[1] * 0.04, bz + 3.0, 1.15, 0.18, trim, 'k', 'x', 14, PI); }
  });
  [[-0.7, 0], [0.7, 0], [0, 0.7], [0, -0.7]].forEach(function (p, k) {
    b.lathe(p[0], D / 2 + 0.4 + p[1], bz + 1.9, [[0.62 - k * 0.06, 0], [0.48, 0.36], [0.34, 0.72], [0.16, 0.96]], 0xb8862c, 't', 'z', 14);
    b.limb(p[0], D / 2 + 0.4 + p[1], bz + 2.9, p[0], D / 2 + 0.4 + p[1], bz + 3.3, 0.04, 0.04, 0x2a2c30, 't', 5);
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
    b.box(p[0] * (TW / 2 - 0.1), D / 2 + 0.4 + p[1] * (TW / 2 - 0.1), bz + 1.9, 0.9, 0.9, 3.2, trim, 'k');
  });
  b.box(0, D / 2 + 0.4, bz + 3.8, TW + 1.0, TW + 1.0, 0.36, trim, 'k');
  for (i = 0; i < 5; i++) b.box(-2.2 + i * 1.1, D / 2 + 0.4 + TW / 2 + 0.42, bz + 4.2, 0.5, 0.3, 0.5, trim, 'k');
  /* высокий шатровый шпиль с фонариком, флюгером и флагом */
  b.spire4(0, D / 2 + 0.4, bz + 4.0, TW + 1.0, 7.4, roof, 'r');
  [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) {
    b.limb(q[0] * (TW / 2 + 0.4), D / 2 + 0.4 + q[1] * (TW / 2 + 0.4), bz + 4.02, 0, D / 2 + 0.4, bz + 11.4, 0.07, 0.04, shade(roof, 0.7), 'r', 4);
  });
  for (i = 0; i < 5; i++) {
    var zz = bz + 4.6 + i * 1.4, ww = 2.5 * (1 - (i + 0.5) * 1.4 / 7.4) * 2;
    b.box(0, D / 2 + 0.4 + ww / 2 + 0.10, zz, 0.10, 0.10, 1.30, gold, 't');
  }
  b.cyl(0, D / 2 + 0.4, bz + 11.9, 0.60, 0.80, 1.10, gold, 't', 'z', 12);
  b.cone(0, D / 2 + 0.4, bz + 13.2, 0.50, 1.60, gold, 't', 'z', 12);
  b.sph(0, D / 2 + 0.4, bz + 14.2, 0.32, 0.32, 0.32, gold, 't', 12);
  b.limb(0, D / 2 + 0.4, bz + 14.4, 0, D / 2 + 0.4, bz + 16.4, 0.05, 0.04, 0x2a2c30, 't', 6);
  b.box(0.95, D / 2 + 0.4, bz + 15.6, 1.90, 0.06, 1.10, pick(opt, 'flagColor', 0xb02a2a), 'f');
  b.box(0.95, D / 2 + 0.4, bz + 15.6, 1.90, 0.07, 0.36, 0xf2ecd8, 'f');
  /* фонари, столбики, колодец-фонтан на площади */
  [-1, 1].forEach(function (s) {
    [-7.2, 7.2].forEach(function (lx) {
      var ly = 5.4;
      b.cyl(lx, ly * s + 0, 2.0, 0.07, 0.11, 3.80, 0x1a1a1c, 't', 'z', 8);
      b.cyl(lx, ly * s, 0.22, 0.26, 0.32, 0.34, 0x1a1a1c, 't', 'z', 8);
      b.box(lx, ly * s, 4.16, 0.40, 0.40, 0.52, 0xffe6a8, 'e');
      b.cone(lx, ly * s, 4.60, 0.34, 0.34, 0x1a1a1c, 't', 'z', 6);
    });
  });
  b.cyl(0, 5.2, 0.45, 1.80, 1.90, 0.60, 0x9a9488, 'k', 'z', 18);
  b.cyl(0, 5.2, 0.78, 1.50, 1.50, 0.08, 0x6a90a8, 'l', 'z', 18);
  b.cyl(0, 5.2, 1.50, 0.30, 0.44, 1.50, 0x9a9488, 'k', 'z', 12);
  b.cyl(0, 5.2, 2.30, 0.90, 0.30, 0.30, 0x9a9488, 'k', 'z', 14);
  b.sph(0, 5.2, 2.66, 0.26, 0.26, 0.30, 0x9a9488, 'k', 10);
  return b.done({ len: 19, kind: 'tower' });
}

/* ------------------------------------------------------------- ЦЕРКОВЬ */
/* Деревянная церковь: сруб, шатровая кровля, луковичные главы с крестами, крыльцо, ограда, колокола. */
function church(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xb08a5a), roof = pick(opt, 'roof', 0x3f6e5a), trim = pick(opt, 'trim', 0xf2ead8);
  var gold = 0xd4af37, W = 6.4, D = 6.4, i, k;

  b.box0(-1.5, 1.0, 0, 19.0, 14.0, 0.10, 0x6f7f4a, 'f');
  b.box0(0, 0, 0.10, W + 1.0, D + 1.0, 0.50, 0x8a8478, 'k');
  b.box0(0, 0, 0.60, W, D, 4.80, wall, 'w');
  for (i = 0; i < 13; i++) {                                                         // брёвна
    var z = 0.78 + i * 0.37, c = shade(wall, 0.80 + (i % 3) * 0.09);
    b.cyl(0, D / 2, z, 0.18, 0.18, W + 0.6, c, 'w', 'x', 8);
    b.cyl(0, -D / 2, z, 0.18, 0.18, W + 0.6, c, 'w', 'x', 8);
    b.cyl(W / 2, 0, z + 0.16, 0.18, 0.18, D + 0.6, c, 'w', 'y', 8);
    b.cyl(-W / 2, 0, z + 0.16, 0.18, 0.18, D + 0.6, c, 'w', 'y', 8);
  }
  /* алтарный приступ */
  b.box0(W / 2 + 1.2, 0, 0.60, 2.4, 4.0, 3.40, shade(wall, 0.95), 'w');
  b.hip(W / 2 + 1.2, 0, 4.0, 2.9, 4.6, 0.3, 1.5, roof, 'r');
  b.box(W / 2 + 2.5, 0, 2.30, 0.10, 1.20, 1.90, trim, 'd');                          // алтарное окно
  b.box(W / 2 + 2.55, 0, 2.30, 0.08, 0.96, 1.66, 0xffe6a8, 'l');
  /* главный восьмерик и шатёр */
  b.cyl(0, 0, 6.20, 3.2, 3.2, 1.00, shade(wall, 0.9), 'w', 'z', 8);                   // подклет-карниз
  b.cyl(0, 0, 8.60, 2.90, 2.90, 4.00, shade(wall, 1.04), 'w', 'z', 8);               // восьмерик
  for (k = 0; k < 8; k++) {
    var a = k / 8 * TAU + PI / 8;
    b.box(Math.cos(a) * 2.72, Math.sin(a) * 2.72, 8.70, 0.14, 0.70, 1.90, trim, 'd', 0, 0, a);
    b.box(Math.cos(a) * 2.78, Math.sin(a) * 2.78, 8.70, 0.10, 0.48, 1.66, 0xffe6a8, 'l', 0, 0, a);
  }
  b.spire8(0, 0, 10.60, 6.70, 6.50, roof, 'r', 0.74);                               // шатёр
  for (k = 0; k < 8; k++) {
    var a2 = k / 8 * TAU;
    b.limb(Math.cos(a2) * 3.38, Math.sin(a2) * 3.38, 10.62, Math.cos(a2) * 0.86, Math.sin(a2) * 0.86, 16.82, 0.09, 0.05, shade(roof, 0.7), 'r', 4);
  }
  /* главная глава: шея, луковица, крест с цепями */
  b.cyl(0, 0, 17.30, 0.72, 0.80, 1.50, trim, 'w', 'z', 12);
  b.onion(0, 0, 18.00, 3.80, 1.95, gold, 'p', 20);
  b.cyl(0, 0, 18.04, 0.96, 0.96, 0.16, shade(gold, 0.7), 'p', 'z', 16);
  cross(b, 0, 0, 21.78, 1.9, gold);
  /* боковые главки на углах сруба */
  [[-1, 1], [-1, -1], [1, 1], [1, -1]].forEach(function (p) {
    var gx = p[0] * 2.5, gy = p[1] * 2.5;
    b.spire4(gx, gy, 5.42, 2.7, 1.90, roof, 'r');
    b.cyl(gx, gy, 7.80, 0.50, 0.56, 1.10, trim, 'w', 'z', 10);
    b.onion(gx, gy, 8.30, 2.50, 1.22, gold, 'p', 16);
    cross(b, gx, gy, 10.8, 1.0, gold);
  });
  /* главный вход: крыльцо с лестницей, дверью и фронтончиком */
  door(b, 0, D / 2 + 0.12, 0.90, 1.50, 2.60, 1, 0x5a3f28, trim);
  for (i = 0; i < 4; i++) b.box(0, D / 2 + 2.6 - i * 0.5, 0.22 + i * 0.22, 3.0 - i * 0.16, 0.60, 0.22, shade(0x8a8478, 1 + i * 0.03), 'k');
  b.box(0, D / 2 + 1.30, 0.90, 3.20, 1.70, 0.24, 0x8a8478, 'k');
  b.box(0, D / 2 + 1.30, 4.00, 3.60, 2.00, 0.14, roof, 'r', 0.16, 0, 0);
  b.plateXZ([[-1.9, 0], [0, 1.10], [1.9, 0]], 0.14, trim, 'd', 0, D / 2 + 2.22, 4.10);
  [-1, 1].forEach(function (s) {
    b.limb(s * 1.40, D / 2 + 2.00, 1.00, s * 1.40, D / 2 + 2.00, 3.96, 0.13, 0.12, trim, 'd', 8);
    b.limb(s * 1.50, D / 2 + 2.70, 0.30, s * 1.50, D / 2 + 1.95, 1.90, 0.07, 0.07, trim, 'd', 6);
    houseWindow(b, s * 2.1, D / 2 + 0.16, 3.10, 0.80, 1.50, 1, trim, undefined, { glass: 0xffe6a8 });
    houseWindow(b, s * 2.1, -D / 2 - 0.16, 3.10, 0.80, 1.50, -1, trim, undefined, { glass: 0xffe6a8 });
  });
  endWindow(b, -W / 2 - 0.16, 0, 3.10, 1.00, 1.60, -1, trim, 0xffe6a8);
  /* шатровая колокольня */
  var bx = -6.4, by = 0;
  b.box0(bx, by, 0.10, 3.4, 3.4, 0.50, 0x8a8478, 'k');
  b.box0(bx, by, 0.60, 2.8, 2.8, 4.60, shade(wall, 0.94), 'w');
  door(b, bx, by + 1.44, 0.80, 1.00, 2.00, 1, 0x5a3f28, trim);
  b.box0(bx, by, 5.20, 3.1, 3.1, 0.30, trim, 'd');
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
    if (d[0]) b.box(bx + d[0] * 1.36, by, 6.70, 0.10, 1.90, 2.70, 0x1e1a16, 'k');
    else b.box(bx, by + d[1] * 1.36, 6.70, 1.90, 0.10, 2.70, 0x1e1a16, 'k');
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { b.box(bx + p[0] * 1.3, by + p[1] * 1.3, 6.75, 0.46, 0.46, 2.80, shade(wall, 1.05), 'w'); });
  b.box(bx, by, 8.26, 3.1, 3.1, 0.26, trim, 'd');
  [[0.3, 0.2, 0.74], [-0.4, -0.3, 0.56], [0.3, -0.4, 0.46]].forEach(function (p) {
    b.lathe(bx + p[0], by + p[1], 6.2, [[p[2], 0], [p[2] * 0.76, 0.4], [p[2] * 0.5, 0.8], [p[2] * 0.24, 1.05]], 0xb8862c, 't', 'z', 14);
    b.limb(bx + p[0], by + p[1], 7.3, bx + p[0], by + p[1], 8.1, 0.04, 0.04, 0x2a2c30, 't', 5);
  });
  b.spire4(bx, by, 8.40, 3.6, 4.90, roof, 'r');
  b.cyl(bx, by, 13.50, 0.40, 0.46, 0.60, trim, 'w', 'z', 10);
  b.onion(bx, by, 13.80, 2.00, 0.92, gold, 'p', 14);
  cross(b, bx, by, 15.8, 1.2, gold);
  /* ограда из жердей, ворота, деревья */
  for (i = 0; i < 22; i++) {
    var fx = -9.5 + i * 0.92;
    if (Math.abs(fx) < 1.7) continue;
    b.cyl(fx, 6.4, 0.90, 0.10, 0.12, 1.70, 0x6b4a2f, 'd', 'z', 6);
  }
  b.box(0, 6.4, 1.50, 21.0, 0.10, 0.12, 0x6b4a2f, 'd');
  b.box(0, 6.4, 0.70, 21.0, 0.10, 0.12, 0x6b4a2f, 'd');
  [-1, 1].forEach(function (s) {
    b.box(s * 1.7, 6.4, 1.40, 0.30, 0.30, 2.70, trim, 'd');
    b.box(s * 1.7, 6.4, 2.86, 0.50, 0.50, 0.24, shade(roof, 1.1), 'r');
    b.box(s * 0.80, 6.4, 1.20, 1.50, 0.08, 2.10, shade(0x8a6a44, 0.95), 'd');
  });
  b.box(0, 6.4, 2.92, 3.9, 0.34, 0.30, roof, 'r');
  tree(b, 6.8, 2.8, 5.2, 0x3f6e34); tree(b, -3.6, -4.4, 4.6, 0x4a7a3a); tree(b, 3.2, -4.6, 5.6, 0x3f6e34);
  bush(b, 4.6, 4.4, 0.6);
  return b.done({ len: 19, kind: 'church' });
}
/* православный восьмиконечный крест */
function cross(b, x, y, z, s, col) {
  b.box(x, y, z + s * 0.5, 0.12 * s, 0.12 * s, s * 1.3, col, 't');
  b.box(x, y, z + s * 1.02, s * 0.62, 0.12 * s, 0.12 * s, col, 't');              // верхняя перекладина
  b.box(x, y, z + s * 0.78, s * 1.0, 0.13 * s, 0.13 * s, col, 't');               // средняя
  b.box(x, y, z + s * 0.34, s * 0.66, 0.12 * s, 0.12 * s, col, 't', 0, 0.5, 0);   // нижняя косая
  b.sph(x, y, z + s * 1.2, 0.10 * s, 0.10 * s, 0.12 * s, col, 't', 8);
}

/* -------------------------------------------------------------- ВОКЗАЛ */
/* Провинциальный вокзал: зал с часами, башня, навес платформы, рельсы, фонари, скамьи, тележки. */
function station(opt) {
  opt = opt || {};
  var b = new B();
  var wall = pick(opt, 'color', 0xd8c6a2), roof = pick(opt, 'roof', 0x7a3a30), trim = pick(opt, 'trim', 0xf4eee0);
  var W = 15.0, D = 6.6, H = 4.8, i;

  b.box0(0, 1.0, 0, 24.0, 17.0, 0.10, 0x8a8478, 'k');
  b.box0(0, -5.2, 0.10, 24.0, 3.4, 0.30, 0x9a9488, 'k');                            // платформа
  b.box(0, -3.62, 0.36, 24.0, 0.24, 0.14, 0xe8e0d0, 'k');                            // белая кромка
  [-1, 1].forEach(function (s) {                                                     // рельсы
    b.box(0, -6.2 + s * 0.72, 0.46, 24.0, 0.10, 0.16, 0x5a5f66, 't');
    b.box(0, -6.2 + s * 0.72, 0.40, 24.0, 0.22, 0.06, 0x3a3f45, 't');
  });
  for (i = 0; i < 40; i++) b.box(-11.8 + i * 0.60, -6.2, 0.38, 0.26, 2.20, 0.08, shade(0x4a3a2a, 0.85 + (i % 3) * 0.1), 'd'); // шпалы
  /* здание */
  b.box0(0, 0, 0.10, W + 0.4, D + 0.4, 0.70, 0x8a8478, 'k');
  b.box0(0, 0, 0.80, W, D, H - 0.80, wall, 'w');
  b.box(0, 0, H, W + 0.6, D + 0.6, 0.30, trim, 'k');
  gableRoof(b, 0, 0, H + 0.14, W, D, 2.4, roof, 0.6);
  b.plateXZ([[-D / 2, 0], [0, 2.4], [D / 2, 0]], 0.16, shade(wall, 1.04), 'w', W / 2 + 0.02, 0, H + 0.14);
  b.plateXZ([[-D / 2, 0], [0, 2.4], [D / 2, 0]], 0.16, shade(wall, 1.04), 'w', -W / 2 - 0.02, 0, H + 0.14);
  /* центральный ризалит с портиком и фронтоном */
  b.box0(0, D / 2 + 0.3, 0.80, 4.6, 0.7, H - 0.5, shade(wall, 1.05), 'w');
  [-1.5, 1.5].forEach(function (cx) {
    b.cyl(cx, D / 2 + 1.5, 2.70, 0.26, 0.30, 3.50, trim, 'k', 'z', 12);
    b.box(cx, D / 2 + 1.5, 0.96, 0.72, 0.72, 0.32, trim, 'k');
    b.box(cx, D / 2 + 1.5, 4.50, 0.72, 0.72, 0.30, trim, 'k');
  });
  b.box(0, D / 2 + 1.2, 4.86, 4.8, 1.9, 0.30, trim, 'k');
  b.plateXZ([[-2.6, 0], [0, 1.30], [2.6, 0]], 0.40, trim, 'k', 0, D / 2 + 2.0, 5.00);
  b.plateXZ([[-2.0, 0], [0, 0.94], [2.0, 0]], 0.16, shade(wall, 0.92), 'w', 0, D / 2 + 2.16, 5.10);
  door(b, 0, D / 2 + 0.68, 0.80, 1.80, 2.80, 1, 0x4a3526, trim);
  b.box(0, D / 2 + 1.7, 0.46, 3.8, 1.4, 0.30, 0x9a9488, 'k');
  b.box(0, D / 2 + 2.6, 0.26, 3.8, 0.6, 0.20, 0x8a8478, 'k');
  b.box(0, D / 2 + 0.78, 4.26, 3.4, 0.10, 0.60, 0x1f3a5a, 'p');                   // табличка «ВОКЗАЛ»
  b.box(0, D / 2 + 0.84, 4.26, 3.1, 0.05, 0.40, 0xf2ecd8, 'p');
  /* башня с часами над центром */
  b.box0(0, 0, H + 1.8, 3.0, 3.0, 3.2, shade(wall, 1.03), 'w');
  b.box(0, 0, H + 5.1, 3.5, 3.5, 0.26, trim, 'k');
  [0, HALF, PI, -HALF].forEach(function (a) {
    var fx = Math.sin(a), fy = Math.cos(a), px = fx * 1.56, py = fy * 1.56, z = H + 3.5;
    b.cyl(px, py, z, 1.02, 1.02, 0.12, trim, 'k', (fx ? 'y' : 'x'), 20);
    b.cyl(px + fx * 0.06, py + fy * 0.06, z, 0.88, 0.88, 0.08, 0xf6f1e0, 'p', (fx ? 'y' : 'x'), 20);
    b.tor(px + fx * 0.09, py + fy * 0.09, z, 0.90, 0.06, 0xc9a227, 't', (fx ? 'y' : 'x'), 22);
    if (fx) b.box(px + fx * 0.13, py + 0.22, z + 0.22, 0.05, 0.10, 0.60, 0x1a1512, 'm', -0.5 * fx, 0, 0);
    else b.box(px + 0.22, py + fy * 0.13, z + 0.22, 0.10, 0.05, 0.60, 0x1a1512, 'm', 0, 0.5 * fy, 0);
    if (fx) b.box(px + fx * 0.13, py + 0.34, z, 0.05, 0.80, 0.10, 0x1a1512, 'm');
    else b.box(px + 0.34, py + fy * 0.13, z, 0.80, 0.05, 0.10, 0x1a1512, 'm');
  });
  b.spire4(0, 0, H + 5.2, 3.7, 4.4, roof, 'r');
  b.sph(0, 0, H + 9.9, 0.26, 0.26, 0.26, 0xd4af37, 't', 10);
  b.limb(0, 0, H + 9.9, 0, 0, H + 11.2, 0.04, 0.03, 0x2a2c30, 't', 5);
  /* окна зала с двух сторон */
  [-5.4, -3.2, 3.2, 5.4].forEach(function (wx) {
    houseWindow(b, wx, D / 2 + 0.03, 2.70, 1.30, 2.30, 1, trim, undefined, { pediment: true });
    houseWindow(b, wx, -D / 2 - 0.03, 2.70, 1.30, 2.30, -1, trim);
  });
  /* навес над платформой */
  b.box(0, -D / 2 - 1.5, 3.70, W + 3.0, 3.2, 0.16, roof, 'r', -0.12, 0, 0);
  for (i = 0; i < 7; i++) {
    var px = -(W + 2.4) / 2 + i * (W + 2.4) / 6;
    b.cyl(px, -D / 2 - 2.8, 2.0, 0.10, 0.13, 3.30, 0x2f4a3a, 'p', 'z', 8);
    b.cyl(px, -D / 2 - 2.8, 0.56, 0.22, 0.26, 0.20, 0x2a2c30, 't', 'z', 8);
    b.limb(px, -D / 2 - 2.8, 3.0, px, -D / 2 - 0.3, 3.55, 0.05, 0.05, 0x2f4a3a, 'p', 6);
    b.limb(px, -D / 2 - 2.8, 3.0, px, -D / 2 - 1.5, 3.62, 0.05, 0.05, 0x2f4a3a, 'p', 6);
  }
  b.box(0, -D / 2 - 2.95, 3.45, W + 3.0, 0.10, 0.34, 0x2f4a3a, 'p');
  /* фонари и часы на платформе */
  [-8.6, 8.6].forEach(function (lx) {
    b.cyl(lx, -4.4, 2.2, 0.08, 0.12, 3.60, 0x1a1a1c, 't', 'z', 8);
    b.box(lx, -4.4, 4.30, 0.40, 0.40, 0.52, 0xffe6a8, 'e');
    b.cone(lx, -4.4, 4.74, 0.34, 0.34, 0x1a1a1c, 't', 'z', 6);
  });
  /* скамьи, чемоданы, багажная тележка */
  [-4.4, 4.4].forEach(function (sx) {
    b.box(sx, -4.6, 0.92, 2.40, 0.56, 0.10, 0x6b4a2f, 'd');
    b.box(sx, -4.86, 1.26, 2.40, 0.10, 0.66, 0x6b4a2f, 'd');
    [-1, 1].forEach(function (sd) { b.box(sx + sd * 1.0, -4.6, 0.70, 0.12, 0.52, 0.50, 0x1a1a1c, 't'); });
  });
  b.box(3.6, -4.0, 0.82, 0.90, 0.50, 0.50, 0x6b4a2f, 'd');
  b.box(2.9, -4.2, 0.72, 0.70, 0.40, 0.34, 0x7a3a30, 'd');
  b.box(-6.4, -4.2, 0.92, 2.00, 1.10, 0.14, 0x3a3f45, 'p');
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { b.cyl(-6.4 + p[0] * 0.7, -4.2 + p[1] * 0.5, 0.66, 0.20, 0.20, 0.12, 0x1a1c1e, 't', 'y', 10); });
  b.box(-6.6, -4.2, 1.32, 1.00, 0.80, 0.70, 0x6b4a2f, 'd');
  b.box(-5.6, -4.3, 1.22, 0.80, 0.70, 0.50, 0x4a5a3a, 'd');
  b.box(-5.6, -4.3, 1.72, 0.70, 0.60, 0.50, 0x7a3a30, 'd');
  b.limb(-5.3, -3.6, 1.00, -4.6, -3.3, 1.50, 0.04, 0.04, 0x3a3f45, 't', 6);
  /* деревья и забор со стороны площади */
  tree(b, -9.4, 4.6, 5.0, 0x3f6e34); tree(b, 9.4, 4.6, 4.6, 0x4a7a3a);
  bush(b, -5.0, 5.0, 0.6); bush(b, 5.0, 5.0, 0.6);
  for (i = 0; i < 18; i++) {
    var fx = -10.5 + i * 1.24;
    if (Math.abs(fx) < 3.4) continue;
    b.box(fx, 6.2, 0.80, 0.10, 0.10, 1.40, 0x2f4a3a, 'p');
  }
  b.box(0, 6.2, 1.40, 22.5, 0.08, 0.08, 0x2f4a3a, 'p');
  b.box(0, 6.2, 0.60, 22.5, 0.08, 0.08, 0x2f4a3a, 'p');
  return b.done({ len: 24, kind: 'station' });
}

/* ------------------------------------------------- СОВРЕМЕННЫЙ КВАРТАЛ */
/* Жилой квартал XXI века: башня со стеклом, малоэтажный корпус, парковка, деревья, фонари, машина. */
function modernBlock(opt) {
  opt = opt || {};
  var b = new B();
  var concrete = pick(opt, 'color', 0xe6e8ea), accent = pick(opt, 'accent', 0x1f4f8a);
  var glass = 0x3f6a8a, glass2 = 0x7fa6bf, i, f, k;

  b.box0(0, 0, 0, 26.0, 20.0, 0.10, 0x6f9a52, 'f');                               // газон
  b.box0(-3.0, 0, 0.10, 18.0, 12.0, 0.16, 0x9aa0a6, 'k');                           // плитка
  /* башня */
  var tx = 4.4, ty = 1.6, TW = 8.0, TD = 8.0, floors = 11, FH = 3.3, TH = floors * FH;
  b.box0(tx, ty, 0.26, TW + 0.6, TD + 0.6, 1.00, 0x5a6068, 'k');                     // стилобат
  b.box0(tx, ty, 1.26, TW, TD, TH, concrete, 'w');
  for (f = 0; f < floors; f++) {
    var z = 1.26 + f * FH + FH / 2;
    [-1, 1].forEach(function (s) {
      for (i = 0; i < 4; i++) {
        var gx = tx - TW / 2 + 1.0 + i * 2.0;
        b.box(gx, ty + s * (TD / 2 + 0.03), z, 1.70, 0.08, 2.30, (i + f) % 3 === 0 ? glass2 : glass, 'l');
      }
      for (i = 0; i < 4; i++) {
        var gy = ty - TD / 2 + 1.0 + i * 2.0;
        b.box(tx + s * (TW / 2 + 0.03), gy, z, 0.08, 1.70, 2.30, (i + f) % 3 === 1 ? glass2 : glass, 'l');
      }
    });
    b.box(tx, ty, 1.26 + (f + 1) * FH, TW + 0.3, TD + 0.3, 0.20, shade(concrete, 0.92), 'w');   // пояс
  }
  /* вертикальные акценты и лоджии */
  [-1, 1].forEach(function (s) {
    b.box(tx + s * (TW / 2 + 0.08), ty + TD / 2 + 0.08, 1.26 + TH / 2, 0.50, 0.30, TH, accent, 'p');
    b.box(tx + TW / 2 + 0.08, ty + s * (TD / 2 - 0.2), 1.26 + TH / 2, 0.30, 0.50, TH, accent, 'p');
  });
  for (f = 1; f < floors; f += 2) {
    b.box(tx - 1.0, ty + TD / 2 + 0.50, 1.26 + f * FH + 0.10, 3.40, 1.00, 0.16, concrete, 'w');
    b.box(tx - 1.0, ty + TD / 2 + 0.98, 1.26 + f * FH + 0.66, 3.40, 0.08, 1.00, glass2, 'l');
  }
  b.box(tx, ty, 1.26 + TH + 0.50, TW + 0.8, TD + 0.8, 1.00, 0x4a5058, 'w');           // технический этаж
  b.box(tx, ty, 1.26 + TH + 1.30, TW - 2.0, TD - 2.0, 0.60, shade(concrete, 0.9), 'w');
  b.limb(tx + 2.4, ty - 2.4, 1.26 + TH + 1.4, tx + 2.4, ty - 2.4, 1.26 + TH + 5.0, 0.06, 0.04, 0x2a2f36, 't', 6);
  /* входная группа башни */
  b.box(tx, ty + TD / 2 + 0.04, 2.20, 3.20, 0.10, 2.80, glass, 'l');
  b.box(tx, ty + TD / 2 + 1.20, 3.90, 4.60, 2.60, 0.20, accent, 'p');
  b.box(tx, ty + TD / 2 + 0.90, 0.60, 4.40, 1.80, 0.50, 0xb8bcc0, 'k');
  b.box(tx, ty + TD / 2 + 0.12, 3.60, 3.40, 0.10, 0.50, accent, 'p');
  /* малоэтажный корпус */
  var lx = -6.4, ly = 1.0, LW = 8.4, LD = 9.0, LF = 3, LH = LF * 3.3;
  b.box0(lx, ly, 0.26, LW + 0.4, LD + 0.4, 0.50, 0x5a6068, 'k');
  b.box0(lx, ly, 0.76, LW, LD, LH, shade(concrete, 0.97), 'w');
  for (f = 0; f < LF; f++) {
    var z2 = 0.76 + f * 3.3 + 1.65;
    [-1, 1].forEach(function (s) {
      for (i = 0; i < 3; i++) {
        b.box(lx - LW / 2 + 1.5 + i * 2.7, ly + s * (LD / 2 + 0.03), z2, 2.10, 0.08, 2.20, (i + f) % 2 ? glass2 : glass, 'l');
      }
      for (i = 0; i < 3; i++) {
        b.box(lx + s * (LW / 2 + 0.03), ly - LD / 2 + 1.6 + i * 2.9, z2, 0.08, 2.20, 2.20, glass, 'l');
      }
    });
    b.box(lx, ly, 0.76 + (f + 1) * 3.3, LW + 0.4, LD + 0.4, 0.24, f === LF - 1 ? accent : shade(concrete, 0.9), 'w');
  }
  /* эксплуатируемая кровля */
  b.box(lx, ly, 0.76 + LH + 0.16, LW - 0.6, LD - 0.6, 0.12, 0x5a6068, 'k');
  b.box(lx + 1.4, ly - 1.0, 0.76 + LH + 0.60, 3.0, 3.0, 0.80, 0x6b4a2f, 'd');        // терраса
  for (k = 0; k < 4; k++) b.box(lx - 2.6 + k * 0.5, ly + 2.6, 0.76 + LH + 0.60, 0.40, 1.60, 0.80, 0x4a5a3a, 'k'); // кашпоны
  b.box(lx, ly + LD / 2 + 0.9, 0.50, 3.6, 1.8, 0.40, 0xb8bcc0, 'k');
  b.box(lx, ly + LD / 2 + 0.04, 2.00, 2.60, 0.10, 2.60, glass, 'l');
  /* парковка с разметкой */
  b.box(3.4, -6.6, 0.12, 16.0, 4.4, 0.12, 0x3a3f45, 'k');
  for (i = 0; i < 8; i++) b.box(-3.4 + i * 2.0, -6.6, 0.19, 0.14, 4.0, 0.03, 0xe8ecef, 'p');
  for (i = 0; i < 8; i++) b.box(-2.4 + i * 2.0, -8.4, 0.26, 1.60, 0.20, 0.14, 0xb8bcc0, 'k'); // бордюр
  /* припаркованная машина */
  var cxm = 1.6, cym = -6.4;
  b.box(cxm, cym, 0.70, 4.20, 1.76, 0.62, 0x2a4d7a, 'p');
  b.box(cxm - 0.30, cym, 1.24, 2.30, 1.60, 0.60, 0x14202c, 'l');
  b.box(cxm - 0.30, cym, 1.56, 1.70, 1.50, 0.10, 0x2a4d7a, 'p');
  b.box(cxm + 2.10, cym + 0.60, 0.84, 0.10, 0.40, 0.18, 0xf4f8ff, 'e');
  b.box(cxm + 2.10, cym - 0.60, 0.84, 0.10, 0.40, 0.18, 0xf4f8ff, 'e');
  b.box(cxm - 2.10, cym + 0.60, 0.84, 0.10, 0.40, 0.18, 0xdd2222, 'e');
  b.box(cxm - 2.10, cym - 0.60, 0.84, 0.10, 0.40, 0.18, 0xdd2222, 'e');
  [[1.3, 1], [1.3, -1], [-1.3, 1], [-1.3, -1]].forEach(function (p) {
    b.cyl(cxm + p[0], cym + p[1] * 0.84, 0.54, 0.34, 0.34, 0.24, 0x14161a, 'm', 'y', 12);
    b.cyl(cxm + p[0], cym + p[1] * 0.96, 0.54, 0.20, 0.20, 0.04, 0xc0c6cc, 't', 'y', 10);
  });
  /* деревья в кашпонах, фонари, велопарковка, скамьи */
  [[-11.4, 6.6, 4.4], [10.6, 6.6, 4.8], [-11.2, -6.4, 4.0], [11.0, -1.0, 4.4]].forEach(function (t) {
    b.cyl(t[0], t[1], 0.40, 1.10, 1.10, 0.50, 0x8a8f96, 'k', 'z', 14);
    tree(b, t[0], t[1], t[2], 0x4a8a3e);
  });
  bush(b, -1.2, 6.6, 0.6, 0x4a8a3e); bush(b, -2.6, 6.6, 0.5, 0x5a9a4a); bush(b, 10.8, -4.4, 0.6, 0x4a8a3e);
  [[-3.0, 6.4], [1.2, 6.4], [-3.0, -3.0], [9.8, -3.0]].forEach(function (l) {
    b.cyl(l[0], l[1], 2.4, 0.08, 0.10, 4.60, 0x2a2f36, 't', 'z', 8);
    b.box(l[0], l[1] + 0.4, 4.70, 0.20, 1.00, 0.14, 0x2a2f36, 't');
    b.box(l[0], l[1] + 0.8, 4.60, 0.40, 0.50, 0.08, 0xfff3d0, 'e');
  });
  [[-1.4, 4.2], [-5.4, -4.4]].forEach(function (sc) {
    b.box(sc[0], sc[1], 0.70, 2.00, 0.50, 0.10, 0x8a6a4a, 'd');
    b.box(sc[0], sc[1] - 0.24, 1.02, 2.00, 0.08, 0.56, 0x8a6a4a, 'd');
    [-1, 1].forEach(function (sd) { b.box(sc[0] + sd * 0.85, sc[1], 0.50, 0.10, 0.46, 0.44, 0x2a2f36, 't'); });
  });
  for (i = 0; i < 4; i++) {                                                          // велопарковка
    var bx = -0.4 + i * 0.8;
    b.tor(bx, 3.0, 0.80, 0.34, 0.04, 0xb8bcc0, 't', 'x', 12, PI);
    b.limb(bx, 3.0 - 0.34, 0.80, bx, 3.0 - 0.34, 0.30, 0.04, 0.04, 0xb8bcc0, 't', 5);
    b.limb(bx, 3.0 + 0.34, 0.80, bx, 3.0 + 0.34, 0.30, 0.04, 0.04, 0xb8bcc0, 't', 5);
  }
  return b.done({ len: 26, kind: 'modern' });
}

global.__V3D_HD_CITY__ = {
  tree: tree, bush: bush, houseWindow: houseWindow, endWindow: endWindow, door: door,
  gableRoof: gableRoof, chimney: chimney, cross: cross,
  house: house, mansion: mansion, apartment: apartment, factory: factory, tower: tower,
  church: church, station: station, modernBlock: modernBlock
};

})(typeof window !== 'undefined' ? window : globalThis);

/* ===== part4-catalog.js ===== */
/* ============================================================================
   VESTARA · HD 3D-модели, часть 4: каталог и совместимый с игрой интерфейс
   ========================================================================== */
(function (global) {
'use strict';
var T = global.THREE;
if (!T) return;
var C = global.__V3D_HD_CORE__, TR = global.__V3D_HD_TRANSPORT__, AR = global.__V3D_HD_ARMY__, CT = global.__V3D_HD_CITY__;
var D = Object.assign;

/* Каталог: id → как построить, к какой категории и эпохе относится.
   era: 1 — 1914, 2 — 1936, 3 — 1945, 4 — 2024. */
var CATALOG = [
  /* ---------- гужевой и городской транспорт ---------- */
  { id: 'wagon',      cat: 'transport', era: 1, ru: 'Конная повозка',      note: 'Телега с грузом, дуга, упряжь, возница',
    make: function (o) { return TR.wagon(o); }, ground: 'dirt' },
  { id: 'carriage',   cat: 'transport', era: 1, ru: 'Городская карета',    note: 'Ландо с кучером, фонарями и багажом',
    make: function (o) { return TR.carriage(o); }, ground: 'dirt' },
  { id: 'car1936',    cat: 'transport', era: 2, ru: 'Автомобиль 1930-х',   note: 'Длинный капот, крылья, запасное колесо',
    make: function (o) { return TR.car1936(o); }, ground: 'road' },
  { id: 'truck1914',  cat: 'transport', era: 1, ru: 'Грузовик 1914',       note: 'Капот, крылья, борта, спицованные колёса',
    make: function (o) { return TR.truck(Object.assign({ era: 1 }, o)); }, ground: 'dirt' },
  { id: 'truck1945',  cat: 'transport', era: 3, ru: 'Грузовик военный',    note: 'Кабина, кузов с тентом, сдвоенные задние колёса',
    make: function (o) { return TR.truck(Object.assign({ era: 3 }, o)); }, ground: 'road' },
  { id: 'carModern',  cat: 'transport', era: 4, ru: 'Современный седан',   note: 'Остекление, светодиоды, литые диски',
    make: function (o) { return TR.carModern(o); }, ground: 'road' },
  { id: 'truckModern',cat: 'transport', era: 4, ru: 'Современный грузовик', note: 'Кабина, тент, двойные колёса',
    make: function (o) { return TR.truck(D({ era: 4, color: 0x2f5a8a, canvasColor: 0x30507a }, o)); }, ground: 'road' },
  { id: 'van1914',    cat: 'transport', era: 1, ru: 'Фургон 1910-х',      note: 'Закрытый кузов с окошками, лестница, запасное колесо',
    make: function (o) { return TR.van(D({ color: 0x3f4a34, upper: 0xd8d2c0 }, o)); }, ground: 'dirt' },
  { id: 'van1945',    cat: 'transport', era: 3, ru: 'Фургон 1940-х',      note: 'Санитарный фургон с красной полосой',
    make: function (o) { return TR.van(D({ color: 0x3d4a33, upper: 0xe6dfce }, o)); }, ground: 'road' },

  /* ---------- железная дорога ---------- */
  { id: 'steamTrain', cat: 'rail', era: 1, ru: 'Паровоз с вагонами',      note: 'Котёл, труба, шатуны, тендер, два вагона, пар',
    make: function (o) { return TR.steamTrain(Object.assign({ era: 1 }, o)); }, ground: 'rail' },
  { id: 'steamTrain1945', cat: 'rail', era: 3, ru: 'Паровоз 1940-х',     note: 'Тот же состав в окраске 1940-х',
    make: function (o) { return TR.steamTrain(D({ era: 3, color: 0x1e2228, band: 0x2f5a3a, carColor: 0x2f4a5a, carColor2: 0x4a3a2a }, o)); }, ground: 'rail' },
  { id: 'modernTrain',cat: 'rail', era: 4, ru: 'Скоростной поезд',      note: 'Обтекаемый нос, панорамное остекление, пантограф',
    make: function (o) { return TR.modernTrain(o); }, ground: 'rail' },

  /* ---------- армия ---------- */
  { id: 'infantry1914', cat: 'army', era: 1, ru: 'Пехотинец 1914',        note: 'Шинель, фуражка, винтовка со штыком, ранец',
    make: function (o) { return AR.infantry(Object.assign({ era: 1 }, o)); }, ground: 'dirt' },
  { id: 'infantry1945', cat: 'army', era: 3, ru: 'Пехотинец 1945',        note: 'Каска, шинель, подсумки, винтовка',
    make: function (o) { return AR.infantry(Object.assign({ era: 3 }, o)); }, ground: 'dirt' },
  { id: 'infantryModern',cat:'army', era: 4, ru: 'Солдат 2024',           note: 'Бронежилет, разгрузка, автомат, каска с рельсом',
    make: function (o) { return AR.infantry(Object.assign({ era: 4 }, o)); }, ground: 'dirt' },
  { id: 'cavalry',      cat: 'army', era: 1, ru: 'Кавалерист',            note: 'Конь с седлом и сбруей, всадник с шашкой',
    make: function (o) { return AR.cavalry(o); }, ground: 'dirt' },
  { id: 'artillery1914',cat: 'army', era: 1, ru: 'Орудие 1914',           note: 'Щит, спицованные колёса, передковый ящик',
    make: function (o) { return AR.artillery(Object.assign({ era: 1 }, o)); }, ground: 'dirt' },
  { id: 'artillery1945',cat: 'army', era: 3, ru: 'Орудие 1945',           note: 'Дульный тормоз, станины, снаряды',
    make: function (o) { return AR.artillery(Object.assign({ era: 3 }, o)); }, ground: 'dirt' },
  { id: 'tank1945',     cat: 'army', era: 3, ru: 'Танк 1945',             note: 'Наклонная броня, гусеницы из траков, башня',
    make: function (o) { return AR.tank(Object.assign({ era: 3 }, o)); }, ground: 'dirt' },
  { id: 'tankModern',   cat: 'army', era: 4, ru: 'Современный танк',      note: 'Динамическая защита, длинное орудие, экраны',
    make: function (o) { return AR.tank(Object.assign({ era: 4 }, o)); }, ground: 'dirt' },

  /* ---------- авиация и ракеты ---------- */
  { id: 'biplane',    cat: 'air', era: 1, ru: 'Биплан 1914',              note: 'Два крыла, стойки и расчалки, открытая кабина',
    make: function (o) { return AR.biplane(o); }, ground: 'air' },
  { id: 'fighter',    cat: 'air', era: 3, ru: 'Истребитель 1945',         note: 'Низкоплан, фонарь, трёхлопастный винт',
    make: function (o) { return AR.fighter(o); }, ground: 'air' },
  { id: 'bomber',     cat: 'air', era: 3, ru: 'Бомбардировщик 1945',      note: 'Два мотора, остеклённый нос, турель',
    make: function (o) { return AR.bomber(o); }, ground: 'air' },
  { id: 'airliner',   cat: 'air', era: 4, ru: 'Пассажирский лайнер',      note: 'Иллюминаторы, двигатели под крылом, шасси',
    make: function (o) { return AR.airliner(o); }, ground: 'air' },
  { id: 'jetFighter', cat: 'air', era: 4, ru: 'Реактивный истребитель',   note: 'Стреловидное крыло, два киля, ракеты',
    make: function (o) { return AR.jetFighter(o); }, ground: 'air' },
  { id: 'drone',      cat: 'air', era: 4, ru: 'Квадрокоптер',              note: 'Рама, четыре винта, камера, огни',
    make: function (o) { return AR.drone(o); }, ground: 'air' },
  { id: 'missile',    cat: 'air', era: 4, ru: 'Ракета',                   note: 'Корпус, стабилизаторы, сопло, факел',
    make: function (o) { return AR.missile(o); }, ground: 'air' },

  /* ---------- город ---------- */
  { id: 'house',   cat: 'city', era: 1, ru: 'Жилой дом (сруб)',          note: 'Брёвна, наличники, ставни, крыльцо, колодец, огород, забор',
    make: function (o) { return CT.house(o); }, ground: 'grass' },
  { id: 'houseBrick', cat: 'city', era: 2, ru: 'Дом (кирпичный)',         note: 'Тот же дом, сложенный из кирпича с тёплой кровлей',
    make: function (o) { return CT.house(D({ color: 0xb07a62, roof: 0x4a5058, shutter: 0x2f4a5a, trim: 0xf2ecd8 }, o)); }, ground: 'grass' },
  { id: 'mansion', cat: 'city', era: 1, ru: 'Особняк',                    note: 'Колонны, портик, мезонин, башенка, палисадник, ограда',
    make: function (o) { return CT.mansion(o); }, ground: 'grass' },
  { id: 'apartment', cat: 'city', era: 2, ru: 'Доходный дом',             note: 'Четыре этажа, эркер, балконы, арка, витрина с маркизой',
    make: function (o) { return CT.apartment(o); }, ground: 'paving' },
  { id: 'church',  cat: 'city', era: 1, ru: 'Церковь',                    note: 'Шатровая кровля, луковичные главы, кресты, колокольня',
    make: function (o) { return CT.church(o); }, ground: 'grass' },
  { id: 'tower',   cat: 'city', era: 1, ru: 'Ратуша с часами',            note: 'Аркада, часы со стрелками, куранты, шпиль с флагом, фонтан',
    make: function (o) { return CT.tower(o); }, ground: 'paving' },
  { id: 'station', cat: 'city', era: 1, ru: 'Вокзал',                      note: 'Зал с часами, башня, навес платформы, рельсы, багажная тележка',
    make: function (o) { return CT.station(o); }, ground: 'paving' },
  { id: 'factory', cat: 'city', era: 2, ru: 'Завод',                      note: 'Кирпичный корпус, труба с дымом, водонапорная башня, контора',
    make: function (o) { return CT.factory(o); }, ground: 'dirt' },
  { id: 'modernBlock', cat: 'city', era: 4, ru: 'Современный квартал',    note: 'Башня со стеклом, малоэтажный корпус, парковка, деревья',
    make: function (o) { return CT.modernBlock(o); }, ground: 'grass' }
];

var BY_ID = {};
CATALOG.forEach(function (m) { BY_ID[m.id] = m; });

var CACHE = {};
/* собрать модель по id (с кэшем — как в vehicles3d.js, чтобы не плодить геометрии) */
function build(id, opts) {
  var key = id + (opts && opts.key ? '|' + opts.key : '');
  if (!opts || !opts.noCache) {
    if (CACHE[key]) return cloneGroup(CACHE[key]);
  }
  var rec = BY_ID[id];
  if (!rec) throw new Error('Неизвестная модель: ' + id);
  var g = rec.make(opts || {});
  g.userData.id = id;
  g.userData.era = rec.era;
  g.userData.ru = rec.ru;
  g.userData.cat = rec.cat;
  if (!opts || !opts.noCache) CACHE[key] = g;
  return cloneGroup(g);
}

/* копия группы с общими геометриями (дёшево) и своими вращающимися узлами */
function cloneGroup(src) {
  var g = src.clone(true);
  /* clone() копирует userData, но ссылки на дочерние объекты теряются — восстанавливаем */
  var wh = [], rot = [], props = [], fl = [], pr = null, steam = null;
  g.traverse(function (o) {
    if (o.userData && o.userData.r !== undefined) wh.push(o);
    if (o.userData && o.userData.prop) props.push(o);
    if (o.userData && o.userData.rotor) rot.push(o);
    if (o.userData && o.userData.flame) fl.push(o);
  });
  if (src.userData.pr) {
    var idx = src.children.indexOf(src.userData.pr);
    if (idx >= 0) pr = g.children[idx];
  }
  if (src.userData.steam) {
    var si = src.children.indexOf(src.userData.steam);
    if (si >= 0) steam = g.children[si];
  }
  if (src.userData.props) {
    props = src.userData.props.map(function (p) { var i = src.children.indexOf(p); return i >= 0 ? g.children[i] : null; }).filter(Boolean);
  }
  if (src.userData.rot) {
    rot = src.userData.rot.map(function (p) { var i = src.children.indexOf(p); return i >= 0 ? g.children[i] : null; }).filter(Boolean);
  }
  if (src.userData.fl) {
    fl = src.userData.fl.map(function (p) { var i = src.children.indexOf(p); return i >= 0 ? g.children[i] : null; }).filter(Boolean);
  }
  g.userData = Object.assign({}, src.userData);
  g.userData.wh = wh;
  g.userData.rot = rot.length ? rot : undefined;
  g.userData.props = props.length ? props : undefined;
  g.userData.fl = fl.length ? fl : undefined;
  if (pr) g.userData.pr = pr;
  if (steam) g.userData.steam = steam;
  return g;
}

/* Список для витрины: id, название, категория, эпоха, описание. */
function list() {
  return CATALOG.map(function (m) {
    return { id: m.id, ru: m.ru, cat: m.cat, era: m.era, note: m.note, ground: m.ground };
  });
}
function categories() {
  return [
    { id: 'transport', ru: 'Транспорт' },
    { id: 'rail', ru: 'Железная дорога' },
    { id: 'army', ru: 'Армия' },
    { id: 'air', ru: 'Авиация и ракеты' },
    { id: 'city', ru: 'Город' }
  ];
}

/* ---------- интерфейс, совместимый с vehicles3d.js (для будущей замены в игре) ---------- */
function car(color, era) { return era >= 4 ? TR.carModern({ color: color }) : TR.car1936({ color: color }); }
function cart(color) { return TR.wagon({ color: color }); }
function train(era, color) { return era >= 4 ? TR.modernTrain({ band: color }) : TR.steamTrain({ era: era, band: color }); }
function plane(era, kind, color) {
  if (era >= 4) return kind === 'c' ? AR.airliner({ band: color }) : AR.jetFighter({ color: color });
  if (era <= 1) return AR.biplane({ color: color });
  return kind === 'b' ? AR.bomber({ color: color }) : AR.fighter({ color: color });
}
function unit(k, color, era) {
  if (k === 'tank') return AR.tank({ color: color, era: era });
  if (k === 'cav') return AR.cavalry({ color: color });
  if (k === 'art') return AR.artillery({ color: color, era: era });
  return AR.infantry({ color: color, era: era });
}
function quad() { return AR.drone({}); }
function missile(kind) { return AR.missile({ kind: kind }); }

/* ---------- обслуживание ---------- */
function clearCache() {
  Object.keys(CACHE).forEach(function (k) {
    CACHE[k].traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    delete CACHE[k];
  });
}
function stats(id) {
  var g = build(id), tris = 0, meshes = 0;
  g.traverse(function (o) { if (o.isMesh) { meshes++; tris += o.geometry.attributes.position.count / 3; } });
  return { id: id, tris: Math.round(tris), meshes: meshes };
}

global.V3D_HD = {
  version: C.VERSION,
  list: list, categories: categories, build: build, stats: stats, clearCache: clearCache,
  catalog: CATALOG,
  /* совместимость с игрой */
  car: car, cart: cart, train: train, plane: plane, unit: unit, quad: quad, missile: missile,
  /* прямые конструкторы */
  raw: { horse: TR.horse, coachman: TR.coachman, wagon: TR.wagon, carriage: TR.carriage,
         steamTrain: TR.steamTrain, modernTrain: TR.modernTrain, car1936: TR.car1936,
         carModern: TR.carModern, truck: TR.truck,
         infantry: AR.infantry, cavalry: AR.cavalry, artillery: AR.artillery, tank: AR.tank,
         biplane: AR.biplane, fighter: AR.fighter, bomber: AR.bomber, airliner: AR.airliner,
         jetFighter: AR.jetFighter, drone: AR.drone, missile: AR.missile,
         van: TR.van,
         house: CT.house, mansion: CT.mansion, apartment: CT.apartment, church: CT.church,
         factory: CT.factory, tower: CT.tower, station: CT.station, modernBlock: CT.modernBlock }
};

})(typeof window !== 'undefined' ? window : globalThis);

/* ===== адаптер V3D ===== */

/* ==========================================================================
   Адаптер: API игры window.V3D → HD-модели.
   Сохраняет сигнатуры старого vehicles3d.js:
     V3D.car(c) · V3D.cart(c) · V3D.train(e,c) · V3D.plane(e,kind,c) · V3D.unit(k,c,e)
   и соглашения world3d.js: userData.wh (колёса, вращение вокруг Y),
   userData.pr (винт, вокруг X). Внешняя группа несёт поворот/масштаб игры,
   внутри — масштаб HD-модели под размеры старых моделей.
   ========================================================================== */
(function () {
  'use strict';
  var T = window.THREE;
  if (!T) { window.V3D = null; return; }
  var H = window.V3D_HD;
  if (!H) { window.V3D = null; return; }

  /* HD-модели крупнее старых — приводим к размерам, которые ждёт мир игры */
  var S = {
    wagon: 0.44, car1936: 0.42, carModern: 0.48, truck1914: 0.42, truckModern: 0.42,
    van1914: 0.44, van1945: 0.44,
    steamTrain: 0.66, modernTrain: 0.80,
    infantry1914: 1, infantry1945: 1, infantryModern: 1,
    cavalry: 0.9, artillery1914: 0.5, artillery1945: 0.5,
    tank1945: 0.6, tankModern: 0.55,
    biplane: 1, fighter: 1, bomber: 1, airliner: 0.5, jetFighter: 0.62
  };

  /* Эпоха — та же формула, что в world3d.js (там era() не глобальная).
     Нужна только V3D.car(): world3d вызывает её без эпохи. */
  function curEra() {
    try {
      var y = parseInt(String(window.G && window.G.date || '').slice(0, 4), 10);
      if (!y) y = ({ '1914': 1914, '1936': 1936, '1945': 1945 })[window.G && window.G.scenario] || 2024;
      return y < 1925 ? 1 : y < 1940 ? 2 : y < 1990 ? 3 : 4;
    } catch (e) { return 4; }
  }

  /* Внешняя группа: world3d пишет rotation/scale/visible/wh/pr сюда.
     inner держит масштаб модели — world3d перезаписывает scale внешней. */
  function wrap(id, opts) {
    opts = opts || {};
    if (opts.key === undefined) opts.key = id;          // кэш каталога по id+key
    var m = H.build(id, opts);
    var outer = new T.Group(), inner = new T.Group();
    inner.scale.setScalar(S[id] || 1);
    inner.add(m);
    outer.add(inner);
    if (m.userData.wh) outer.userData.wh = m.userData.wh;
    if (m.userData.pr) outer.userData.pr = m.userData.pr;
    if (m.userData.props) outer.userData.props = m.userData.props;
    outer.userData.kind = id;
    return outer;
  }

  /* Гражданский транспорт: эпоха из даты игры, цвет — палитра world3d (CC).
     Каждый 4-й цвет (тёмный) — грузовик, чтобы на карте были и грузовики. */
  function car(c) {
    var e = curEra(), id;
    if (e <= 3) id = (c === 0x333333) ? 'truck1914' : 'car1936';
    else id = (c === 0x333333) ? 'truckModern' : 'carModern';
    return wrap(id, { color: c, key: id + '|' + c });
  }

  /* Конная повозка: era===1 — world3d зовёт V3D.cart только в 1914-м */
  function cart(c) { return wrap('wagon', { wood: c, key: 'wagon|' + c }); }

  /* Поезда: e<4 — паровоз (цвет — вагоны, как в старой модели), иначе скоростной (цвет — полоса) */
  function train(e, c) {
    if (e < 4) return wrap('steamTrain', { era: e, carColor: c, key: 'st|' + e + '|' + c });
    return wrap('modernTrain', { band: c, key: 'mt|' + c });
  }

  /* Самолёты: биплан / истребитель / бомбардировщик / лайнер / реактивный */
  function plane(e, kind, c) {
    if (e === 1) return wrap('biplane', { color: c, key: 'bp|' + c });
    if (e < 4) return wrap(kind === 'b' ? 'bomber' : 'fighter', { color: c, key: kind + '|' + c });
    if (kind === 'c') return wrap('airliner', { color: c, key: 'al|' + c });
    return wrap('jetFighter', { color: c, key: 'jf|' + c });
  }

  /* Сухопутные войска: цвет страны — на обмундирование/броню, эпоха — по номеру */
  function unit(k, c, e) {
    var o = { color: c, era: e, key: k + '|' + c + '|' + e };
    if (k === 'inf') return wrap(e <= 2 ? 'infantry1914' : e === 3 ? 'infantry1945' : 'infantryModern', o);
    if (k === 'tank') return wrap(e === 4 ? 'tankModern' : 'tank1945', o);
    if (k === 'cav') return wrap('cavalry', o);
    return wrap(e <= 2 ? 'artillery1914' : 'artillery1945', o);
  }

  window.V3D = { car: car, cart: cart, train: train, plane: plane, unit: unit };
})();
