/* VSKINS-models-v3.js — все 55 моделей магазина VESTARA.
 * Подключается ПОСЛЕ VSKINS-winter-decorations.js (тот служит запасным вариантом).
 * API совместим: VSKINS.get(id, opts), list(), categories(), clearCache(), hasModel(id).
 * Three.js r128. Основание модели на y = 0, высота обычно 0.6–2.4 условных единицы.
 */
(function () {
'use strict';

var THREE = window.THREE;
var OLD = window.VSKINS;
if (!THREE) throw new Error('VSKINS-models-v3 requires Three.js r128');
if (!OLD) throw new Error('VSKINS-models-v3 must load after VSKINS-winter-decorations.js');

var MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
var CACHE = Object.create(null);

/* ---------- утилиты ---------- */
function V(x, y, z) { return new THREE.Vector3(x || 0, y || 0, z || 0); }

function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function starShape(R, r, n) {
  var s = new THREE.Shape();
  for (var i = 0; i < n * 2; i++) {
    var a = Math.PI / 2 + i * Math.PI / n, rad = (i % 2) ? r : R;
    var x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath(); return s;
}

// многоугольник по списку [x, y]
function polyShape(pts) {
  var s = new THREE.Shape();
  pts.forEach(function (p, i) { if (i === 0) s.moveTo(p[0], p[1]); else s.lineTo(p[0], p[1]); });
  s.closePath(); return s;
}

// дуга точек в плоскости XZ (для арок) и XY
function arcPts(r, a0, a1, steps, y) {
  var out = [];
  for (var i = 0; i <= steps; i++) {
    var a = a0 + (a1 - a0) * i / steps;
    out.push([Math.cos(a) * r, y || 0, Math.sin(a) * r]);
  }
  return out;
}

/* ---------- сборщик геометрии ---------- */
function Builder() {
  var parts = [];

  function put(g, hex, x, y, z, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    m.compose(V(x, y, z), q, V(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
    g.applyMatrix4(m);
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    var c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  }

  var api = {
    put: put,
    // сфера (можно сплющить/вытянуть через sx, sy, sz)
    s: function (r, hex, x, y, z, sx, sy, sz) { put(new THREE.SphereGeometry(r, 20, 14), hex, x, y, z, 0, 0, 0, sx, sy, sz); },
    // коробка
    bx: function (w, h, d, hex, x, y, z, rx, ry, rz) { put(new THREE.BoxGeometry(w, h, d), hex, x, y, z, rx, ry, rz); },
    // цилиндр
    cy: function (rt, rb, h, hex, x, y, z, rx, ry, rz, seg) { put(new THREE.CylinderGeometry(rt, rb, h, seg || 16), hex, x, y, z, rx, ry, rz); },
    // конус (основание внизу, если центр по y)
    co: function (r, h, hex, x, y, z, rx, ry, rz, seg) { put(new THREE.ConeGeometry(r, h, seg || 14), hex, x, y, z, rx, ry, rz); },
    // тор (кольцо)
    to: function (r, t, hex, x, y, z, rx, ry, rz) { put(new THREE.TorusGeometry(r, t, 8, 20), hex, x, y, z, rx, ry, rz); },
    // тело вращения по профилю [[радиус, высота], ...]
    lat: function (profile, hex, x, y, z, seg) {
      var pts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      put(new THREE.LatheGeometry(pts, seg || 18), hex, x, y, z);
    },
    // трубка по точкам [[x,y,z], ...]
    tu: function (pts, r, hex, seg) {
      var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return V(p[0], p[1], p[2]); }));
      put(new THREE.TubeGeometry(curve, seg || 24, r, 8, false), hex, 0, 0, 0);
    },
    // выдавленная фигура
    ex: function (shape, depth, hex, x, y, z, rx, ry, rz) {
      put(new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 8 }), hex, x, y, z, rx, ry, rz);
    },
    merge: function () {
      var count = 0; parts.forEach(function (g) { count += g.attributes.position.count; });
      var pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), off = 0;
      parts.forEach(function (g) {
        var p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array;
        pos.set(p, off); nor.set(n, off); col.set(c, off); off += p.length; g.dispose();
      });
      var out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingBox(); out.computeBoundingSphere();
      return out;
    }
  };
  return api;
}

/* ---------- палитра ---------- */
var C = {
  RED: 0xc0392b, DRED: 0x8e2a1f, GREEN: 0x1e7a3a, LGREEN: 0x2a8f48, GOLD: 0xf1c40f, DGOLD: 0xc9a227,
  WHITE: 0xf4f8ff, SNOW: 0xffffff, BLACK: 0x222222, DARK: 0x3b2a1e, BROWN: 0x6b4a2b, WOOD: 0x9c6b3c,
  LWOOD: 0xc89a62, ICE: 0xbfe9ff, ICE2: 0x8fd3f2, BLUE: 0x3498db, DBLUE: 0x1f5f8b, STEEL: 0x9aa4ae,
  STONE: 0x8d939a, ORANGE: 0xff7a1a, SKIN: 0xf2c6a0, GLOW: 0xffd27a, FLAME: 0xffb020, WAX: 0xf6f1e0,
  GB: 0xb8793b, ICING: 0xfff7ee, CHOC: 0x4b2a16, PINK: 0xf29bb0, PURPLE: 0x8e5bb5, MUG: 0xe8e4dc,
  CREAM: 0xfffaf0, BERRY: 0xd7263d, MOSS: 0x5f7a3a
};

/* ---------- модели ---------- */
var M = {};

// ===== Деревья / ёлки =====
M.christmas_tree = function (b) {
  var tiers = [[0.9, 0.9, 0.35], [0.75, 0.8, 0.75], [0.6, 0.7, 1.1], [0.45, 0.6, 1.4], [0.3, 0.5, 1.65]];
  b.cy(0.09, 0.12, 0.4, C.BROWN, 0, 0.2, 0);
  tiers.forEach(function (t, i) { b.co(t[0], t[1], i % 2 ? C.LGREEN : C.GREEN, 0, t[2] + t[1] / 2, 0, 0, 0, 0, 20); });
  var rnd = rng(2026), balls = [C.RED, C.GOLD, C.ICE, C.BLUE];
  for (var k = 0; k < 26; k++) {
    var t = tiers[Math.floor(rnd() * tiers.length)];
    var y = t[2] + t[1] * (0.2 + 0.7 * rnd());
    var R = t[0] * (1 - (y - t[2]) / t[1]) * 0.92, a = rnd() * Math.PI * 2;
    b.s(0.055, balls[k % balls.length], Math.cos(a) * R, y, Math.sin(a) * R);
  }
  b.ex(starShape(0.22, 0.09, 5), 0.05, C.GOLD, 0, 2.2, -0.025);
};

M.wreath = function (b) {
  b.to(0.7, 0.12, C.GREEN, 0, 1.0, 0);
  for (var i = 0; i < 14; i++) {
    var a = i / 14 * Math.PI * 2;
    b.s(0.07, i % 2 ? C.RED : C.BERRY, Math.cos(a) * 0.7, 1.0 + Math.sin(a) * 0.7, 0.1);
  }
  b.s(0.1, C.RED, 0.05, 0.22, 0.16);
  b.s(0.1, C.RED, -0.05, 0.22, 0.16);
  b.tu([[0, 0.25, 0.16], [0.2, 0.05, 0.2], [0.3, -0.15, 0.22]], 0.05, C.RED, 12);
  b.to(0.12, 0.03, C.GOLD, 0, 1.0, 0.15);
};

M.stocking = function (b) {
  b.ex(polyShape([[-0.3, 0], [0.3, 0], [0.3, 0.9], [0.55, 1.0], [0.55, 1.25], [-0.1, 1.25], [-0.3, 0.9]]), 0.15, C.RED, 0, 0, -0.07);
  b.bx(0.66, 0.22, 0.22, C.WHITE, 0.08, 1.18, 0.02);
  b.bx(0.24, 0.1, 0.1, C.WHITE, 0.05, 0.1, 0.1);
  b.s(0.05, C.GOLD, -0.15, 0.75, 0.1);
};

M.holly_branch = function (b) {
  b.tu([[0, 0, 0], [0.5, 0.3, 0], [1.0, 0.5, 0], [1.4, 0.7, 0]], 0.03, C.BROWN, 10);
  var leaves = [[0.3, 0.12, 0.2, 0.6], [0.3, 0.12, -0.2, -0.6], [0.8, 0.38, 0.22, 0.5], [0.8, 0.38, -0.22, -0.5], [1.2, 0.6, 0.2, 0.4], [1.2, 0.6, -0.2, -0.4]];
  leaves.forEach(function (l) { b.bx(0.34, 0.04, 0.16, C.GREEN, l[0], l[1], 0, 0, 0, l[3] + 0.0); });
  b.s(0.06, C.RED, 0.8, 0.42, 0.05); b.s(0.06, C.RED, 0.85, 0.44, -0.04); b.s(0.06, C.RED, 1.2, 0.66, 0.05);
};

M.mistletoe = function (b) {
  b.tu([[0, 0, 0], [0.3, 0.3, 0.05], [0.6, 0.4, 0]], 0.03, C.BROWN, 8);
  b.bx(0.3, 0.05, 0.14, C.MOSS, 0.15, 0.25, 0.1, 0, 0, 0.5);
  b.bx(0.3, 0.05, 0.14, C.MOSS, 0.45, 0.4, -0.05, 0, 0, -0.4);
  [[0.1, 0.35, 0.1], [0.25, 0.42, 0.12], [0.45, 0.5, -0.05], [0.55, 0.45, 0.05], [0.35, 0.3, 0.0]].forEach(function (p) {
    b.s(0.07, C.WHITE, p[0], p[1], p[2]);
  });
};

M.winter_berry_branch = function (b) {
  b.tu([[0, 0, 0], [0.4, 0.5, 0], [0.9, 0.7, 0.1], [1.3, 0.9, 0]], 0.03, C.DARK, 10);
  var rnd = rng(7);
  for (var i = 0; i < 14; i++) {
    var t = 0.25 + rnd() * 0.8;
    b.s(0.06, C.BERRY, t * 1.3, t * 0.9 + (rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.25);
  }
  b.s(0.04, C.SNOW, 0.6, 0.75, 0.05); b.s(0.04, C.SNOW, 1.0, 0.85, 0.05);
};

M.pine_cone = function (b) {
  b.s(0.3, C.BROWN, 0, 0.45, 0, 1, 1.4, 1);
  for (var ring = 0; ring < 3; ring++) {
    var y = 0.25 + ring * 0.2, n = 8 - ring * 2;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + ring * 0.3;
      b.s(0.08, C.DARK, Math.cos(a) * 0.26, y, Math.sin(a) * 0.26, 1, 0.6, 1);
    }
  }
};

M.snowflake = function (b) {
  for (var k = 0; k < 6; k++) {
    var ang = k * Math.PI / 3;
    b.bx(0.08, 0.9, 0.05, C.ICE, 0, 0.6, 0, 0, 0, ang);
    var off = 0.3;
    [-1, 1].forEach(function (sd) {
      var px = Math.sin(ang) * off, py = 0.6 + Math.cos(ang) * off;
      var bx2 = Math.cos(ang) * 0.12 * sd, by2 = -Math.sin(ang) * 0.12 * sd;
      b.bx(0.05, 0.25, 0.04, C.ICE, px + bx2, py + by2, 0, 0, 0, ang + sd * 0.8);
    });
  }
  b.s(0.08, C.SNOW, 0, 0.6, 0.04);
};

M.snowy_pine_stump = function (b) {
  b.cy(0.35, 0.4, 0.5, C.BROWN, 0, 0.25, 0);
  b.cy(0.36, 0.36, 0.03, C.LWOOD, 0, 0.52, 0);
  b.s(0.4, C.SNOW, 0, 0.55, 0, 1, 0.35, 1);
};

M.snowy_rock = function (b) {
  b.s(0.6, C.STONE, 0, 0.3, 0, 1.2, 0.7, 1);
  b.s(0.4, C.SNOW, 0, 0.6, 0, 1.1, 0.35, 1);
};

M.snow_drift = function (b) {
  b.s(0.9, C.SNOW, 0, 0.05, 0, 1, 0.3, 0.7);
  b.s(0.5, C.SNOW, 0.6, 0.02, 0.2, 1, 0.3, 1);
};

/* ===== Украшения и игрушки на ёлку ===== */
M.bauble = function (b) {
  b.cy(0.08, 0.1, 0.12, C.DGOLD, 0, 0.72, 0);
  b.s(0.4, C.RED, 0, 0.36, 0);
  b.to(0.4, 0.025, C.DGOLD, 0, 0.36, 0, Math.PI / 2, 0, 0);
  b.to(0.08, 0.02, C.DGOLD, 0, 0.9, 0);
  b.s(0.07, C.SNOW, -0.14, 0.5, 0.3, 1, 1, 0.3);
};

M.bell = function (b) {
  b.lat([[0, 0.95], [0.12, 0.92], [0.22, 0.82], [0.32, 0.5], [0.42, 0.1], [0.45, 0], [0, 0]], C.GOLD, 0, 0, 0);
  b.to(0.1, 0.03, C.DGOLD, 0, 1.0, 0);
  b.s(0.07, C.DARK, 0, 0.05, 0);
};

M.candy_cane = function (b) {
  var curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.6, 0), V(0, 1.1, 0), V(0.12, 1.35, 0), V(0.35, 1.42, 0), V(0.52, 1.28, 0), V(0.46, 1.08, 0)]);
  var N = 30, P = curve.getSpacedPoints(N);
  for (var i = 0; i < N; i++) {
    var hex = (Math.floor(i / 3) % 2) ? C.RED : C.SNOW;
    b.tu([[P[i].x, P[i].y, P[i].z], [P[i + 1].x, P[i + 1].y, P[i + 1].z]], 0.06, hex, 4);
  }
};

M.gingerbread_man = function (b) {
  b.s(0.22, C.GB, 0, 1.25, 0);
  b.bx(0.42, 0.5, 0.2, C.GB, 0, 0.85, 0);
  b.cy(0.06, 0.06, 0.4, C.GB, 0.3, 0.85, 0, 0, 0, -0.4);
  b.cy(0.06, 0.06, 0.4, C.GB, -0.3, 0.85, 0, 0, 0, 0.4);
  b.cy(0.07, 0.07, 0.4, C.GB, 0.12, 0.3, 0);
  b.cy(0.07, 0.07, 0.4, C.GB, -0.12, 0.3, 0);
  b.s(0.035, C.BLACK, -0.08, 1.28, 0.2); b.s(0.035, C.BLACK, 0.08, 1.28, 0.2);
  [[0, 1.0], [0, 0.8], [0.1, 0.9]].forEach(function (p) { b.s(0.03, C.ICING, p[0], p[1], 0.11); });
};

M.snow_globe = function (b) {
  b.lat([[0, 0], [0.55, 0], [0.6, 0.1], [0.55, 0.2], [0, 0.2]], C.BROWN, 0, 0, 0);
  var dome = [];
  for (var i = 0; i <= 12; i++) { var a = (Math.PI / 2) * i / 12; dome.push([0.5 * Math.cos(a), 0.2 + 0.5 * Math.sin(a)]); }
  b.lat(dome, 0xa8dcff, 0, 0, 0);
  b.co(0.15, 0.3, C.GREEN, 0, 0.35, 0);
  b.s(0.2, C.SNOW, 0, 0.22, 0, 1, 0.25, 1);
  b.cy(0.04, 0.04, 0.05, C.BROWN, 0, 0.73, 0);
};

M.toy_train = function (b) {
  b.bx(1.2, 0.5, 0.5, C.RED, 0, 0.45, 0);
  b.bx(0.4, 0.5, 0.5, C.BLUE, -0.4, 0.8, 0);
  b.bx(0.5, 0.06, 0.55, C.BLACK, -0.4, 1.1, 0);
  b.cy(0.18, 0.18, 0.6, C.BLACK, 0.1, 0.8, 0, 0, 0, Math.PI / 2);
  b.cy(0.06, 0.08, 0.25, C.BLACK, 0.3, 1.1, 0);
  [-0.4, 0, 0.4].forEach(function (x) {
    b.cy(0.12, 0.12, 0.08, C.BLACK, x, 0.12, 0.28, Math.PI / 2, 0, 0);
    b.cy(0.12, 0.12, 0.08, C.BLACK, x, 0.12, -0.28, Math.PI / 2, 0, 0);
  });
};

M.rocking_horse = function (b) {
  b.s(0.5, C.LWOOD, 0, 0.9, 0, 1.1, 0.7, 0.5);
  b.cy(0.14, 0.18, 0.45, C.LWOOD, 0.45, 1.05, 0, 0, 0, -0.6);
  b.s(0.2, C.LWOOD, 0.62, 1.28, 0, 1.3, 0.8, 0.8);
  b.cy(0.05, 0.05, 0.5, C.DARK, -0.25, 0.3, 0.18);
  b.cy(0.05, 0.05, 0.5, C.DARK, 0.25, 0.3, 0.18);
  b.tu([[-0.6, 0.0, -0.22], [0, -0.06, -0.22], [0.6, 0.0, -0.22]], 0.05, C.DARK, 12);
  b.tu([[-0.6, 0.0, 0.22], [0, -0.06, 0.22], [0.6, 0.0, 0.22]], 0.05, C.DARK, 12);
};

M.teddy_bear_scarf = function (b) {
  b.s(0.45, C.BROWN, 0, 0.5, 0, 1, 1.1, 0.9);
  b.s(0.35, C.BROWN, 0, 1.15, 0);
  b.s(0.12, C.BROWN, -0.25, 1.45, 0); b.s(0.12, C.BROWN, 0.25, 1.45, 0);
  b.s(0.15, C.LWOOD, 0, 1.05, 0.28);
  b.s(0.14, C.BROWN, -0.4, 0.6, 0.1); b.s(0.14, C.BROWN, 0.4, 0.6, 0.1);
  b.s(0.16, C.BROWN, -0.2, 0.1, 0.2); b.s(0.16, C.BROWN, 0.2, 0.1, 0.2);
  b.to(0.36, 0.08, C.RED, 0, 0.88, 0, Math.PI / 2, 0, 0);
  b.bx(0.14, 0.4, 0.05, C.RED, 0.2, 0.62, 0.36);
};

M.wooden_nutcracker = function (b) {
  b.bx(0.6, 0.25, 0.5, C.DARK, 0, 0.12, 0);
  b.bx(0.5, 0.5, 0.4, C.RED, 0, 0.6, 0);
  b.bx(0.12, 0.5, 0.12, C.RED, 0.35, 0.7, 0);
  b.bx(0.12, 0.5, 0.12, C.RED, -0.35, 0.7, 0);
  b.s(0.2, C.SKIN, 0, 1.1, 0);
  b.bx(0.4, 0.15, 0.4, C.BLACK, 0, 1.3, 0);
  b.bx(0.35, 0.15, 0.1, C.SNOW, 0, 1.02, 0.2);
  b.s(0.03, C.BLACK, -0.07, 1.14, 0.18); b.s(0.03, C.BLACK, 0.07, 1.14, 0.18);
};

M.toy_drum = function (b) {
  b.cy(0.4, 0.4, 0.35, C.RED, 0, 0.45, 0);
  b.cy(0.41, 0.41, 0.08, C.SNOW, 0, 0.45, 0);
  b.to(0.4, 0.02, C.DGOLD, 0, 0.62, 0, Math.PI / 2, 0, 0);
  b.to(0.4, 0.02, C.DGOLD, 0, 0.28, 0, Math.PI / 2, 0, 0);
  b.cy(0.02, 0.02, 0.6, C.LWOOD, -0.2, 1.0, 0.1, 0, 0, 0.5);
  b.cy(0.02, 0.02, 0.6, C.LWOOD, 0.2, 1.0, 0.1, 0, 0, -0.5);
};

M.toy_soldier = function (b) {
  b.bx(0.14, 0.3, 0.16, C.BLACK, -0.08, 0.15, 0);
  b.bx(0.14, 0.3, 0.16, C.BLACK, 0.08, 0.15, 0);
  b.bx(0.36, 0.55, 0.25, C.RED, 0, 0.6, 0);
  b.bx(0.38, 0.06, 0.27, C.GOLD, 0, 0.38, 0);
  b.s(0.16, C.SKIN, 0, 1.0, 0);
  b.cy(0.12, 0.14, 0.3, C.BLACK, 0, 1.2, 0);
  b.cy(0.2, 0.2, 0.04, C.BLACK, 0, 1.06, 0);
  b.s(0.03, C.GOLD, 0, 0.7, 0.14);
};

M.music_box = function (b) {
  b.bx(1.0, 0.5, 0.7, C.WOOD, 0, 0.25, 0);
  b.bx(1.0, 0.08, 0.7, C.LWOOD, 0, 0.55, -0.35, -0.4, 0, 0);
  b.cy(0.05, 0.05, 0.25, C.GOLD, 0.45, 0.6, 0.1, Math.PI / 2, 0, 0);
  b.s(0.08, C.RED, 0, 0.7, 0);
};

M.wooden_crate = function (b) {
  b.bx(1.0, 0.8, 0.8, C.WOOD, 0, 0.4, 0);
  b.bx(1.02, 0.06, 0.82, C.DARK, 0, 0.78, 0);
  b.bx(1.02, 0.06, 0.82, C.DARK, 0, 0.02, 0);
  b.bx(1.02, 0.06, 0.82, C.DARK, 0, 0.4, 0);
};

M.wrapped_log = function (b) {
  b.cy(0.25, 0.25, 1.6, C.BROWN, 0, 0.25, 0, 0, 0, Math.PI / 2, 20);
  b.bx(0.08, 0.52, 0.52, C.RED, 0.3, 0.25, 0);
  b.bx(0.08, 0.52, 0.52, C.RED, -0.3, 0.25, 0);
  b.s(0.08, C.GOLD, 0.8, 0.55, 0.0, 1, 1, 1);
  b.to(0.12, 0.03, C.GOLD, 0.8, 0.55, 0.0);
};

M.firewood_stack = function (b) {
  for (var r = 0; r < 3; r++) {
    for (var c = 0; c < 4; c++) {
      var x = (c - 1.5) * 0.26 + (r % 2) * 0.13;
      b.cy(0.12, 0.12, 0.9, (r + c) % 2 ? C.BROWN : C.WOOD, x, 0.12 + r * 0.2, 0, 0, 0, Math.PI / 2, 14);
    }
  }
};

M.lantern_handheld = function (b) {
  var DK = C.DARK;
  b.cy(0.22, 0.22, 0.6, C.GLOW, 0, 0.45, 0, 0, 0, 0, 16);
  [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]].forEach(function (p) {
    b.cy(0.025, 0.025, 0.66, DK, p[0], 0.45, p[1]);
  });
  b.co(0.3, 0.2, DK, 0, 0.9, 0, 0, 0, 0, 4);
  b.to(0.22, 0.03, DK, 0, 1.2, 0, Math.PI / 2, 0, 0);
  b.s(0.07, C.FLAME, 0, 0.45, 0);
};

M.ice_lantern = function (b) {
  b.lat([[0, 0], [0.3, 0], [0.34, 0.1], [0.3, 0.5], [0.2, 0.8], [0, 0.9]], C.ICE, 0, 0, 0, 8);
  b.cy(0.06, 0.06, 0.3, C.WAX, 0, 0.3, 0);
  b.co(0.05, 0.12, C.FLAME, 0, 0.5, 0);
};

M.ice_sculpture = function (b) {
  b.lat([[0, 0], [0.55, 0], [0.6, 0.4], [0.4, 1.0], [0.2, 1.5], [0, 1.9]], C.ICE, 0, 0, 0, 6);
  b.co(0.12, 0.5, C.ICE2, 0.35, 0.6, 0.2, 0.3, 0, -0.5);
  b.co(0.1, 0.4, C.ICE2, -0.35, 0.5, -0.1, -0.3, 0, 0.5);
};

M.ice_castle_tower = function (b) {
  b.cy(0.5, 0.55, 2.0, C.ICE, 0, 1.0, 0, 0, 0, 0, 16);
  b.co(0.6, 0.9, C.BLUE, 0, 2.45, 0, 0, 0, 0, 16);
  for (var i = 0; i < 8; i++) {
    var a = i / 8 * Math.PI * 2;
    b.bx(0.18, 0.2, 0.18, C.ICE, Math.cos(a) * 0.5, 2.1, Math.sin(a) * 0.5);
  }
  b.bx(0.14, 0.4, 0.05, C.DBLUE, 0, 1.1, 0.55);
};

M.ice_arch = function (b) {
  b.tu(arcPts(0.8, Math.PI, 0, 12, 0.0).map(function (p) { return [p[0], 0.8 + Math.abs(p[2]) * 0.3, p[2]]; }), 0.15, C.ICE, 24);
  b.cy(0.16, 0.16, 0.6, C.ICE, -0.8, 0.3, 0);
  b.cy(0.16, 0.16, 0.6, C.ICE, 0.8, 0.3, 0);
};

M.ice_crystal_cluster = function (b) {
  var rnd = rng(11);
  for (var i = 0; i < 7; i++) {
    var h = 0.5 + rnd() * 0.9, r = 0.12 + rnd() * 0.08;
    var x = (rnd() - 0.5) * 0.7, z = (rnd() - 0.5) * 0.7;
    b.co(r, h, i % 2 ? C.ICE : C.ICE2, x, h / 2, z, (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4, 6);
  }
};

M.ice_bucket = function (b) {
  b.cy(0.5, 0.42, 0.7, C.STEEL, 0, 0.35, 0, 0, 0, 0, 20);
  b.to(0.48, 0.03, C.DARK, 0, 0.62, 0, Math.PI / 2, 0, 0);
  b.bx(0.25, 0.25, 0.25, C.ICE, -0.15, 0.9, 0.1, 0.2, 0.3, 0);
  b.bx(0.25, 0.25, 0.25, C.ICE, 0.18, 0.85, -0.05, 0.1, 0.5, 0.1);
  b.bx(0.22, 0.22, 0.22, C.ICE2, 0.0, 1.05, 0.12, 0.3, 0.1, 0.2);
};

M.frozen_fountain = function (b) {
  b.lat([[0, 0], [0.9, 0], [0.95, 0.15], [0.8, 0.25], [0, 0.25]], C.STONE, 0, 0, 0, 24);
  b.lat([[0, 0], [0.15, 0], [0.12, 0.6], [0.2, 0.7], [0, 0.9]], C.STONE, 0, 0.25, 0, 16);
  b.s(0.2, C.ICE, 0, 1.1, 0);
  b.to(0.7, 0.03, C.ICE, 0, 0.35, 0, Math.PI / 2, 0, 0);
};

/* ===== Фонари и свет ===== */
M.street_lamp = function (b) {
  b.lat([[0, 0], [0.2, 0], [0.18, 0.1], [0.08, 0.2], [0.05, 0.3]], C.DARK, 0, 0, 0, 16);
  b.cy(0.05, 0.05, 1.8, C.DARK, 0, 1.2, 0);
  b.lat([[0, 0], [0.18, 0], [0.22, 0.12], [0.2, 0.3], [0, 0.35]], C.DARK, 0, 2.1, 0, 12);
  b.s(0.14, C.GLOW, 0, 2.2, 0);
  b.co(0.25, 0.2, C.DARK, 0, 2.5, 0, 0, 0, 0, 4);
};

M.christmas_candle = function (b) {
  b.cy(0.08, 0.08, 0.8, C.WAX, 0, 0.4, 0, 0, 0, 0, 16);
  b.cy(0.01, 0.01, 0.06, C.BLACK, 0, 0.83, 0);
  b.co(0.05, 0.16, C.FLAME, 0, 0.9, 0);
  b.s(0.04, C.GLOW, 0, 0.88, 0);
};

M.candle_holder = function (b) {
  b.lat([[0, 0], [0.35, 0], [0.4, 0.05], [0.22, 0.15], [0.1, 0.3], [0.08, 0.5], [0.14, 0.55], [0.1, 0.6], [0, 0.6]], C.DGOLD, 0, 0, 0);
  b.cy(0.07, 0.07, 0.45, C.WAX, 0, 0.825, 0);
  b.cy(0.012, 0.012, 0.05, C.BLACK, 0, 1.08, 0);
  b.co(0.05, 0.16, C.FLAME, 0, 1.16, 0);
};

M.light_garland = function (b) {
  var pts = [], bulbs = [];
  for (var i = 0; i <= 12; i++) {
    var x = -1.2 + i * 0.2, y = 1.0 + 0.2 * Math.sin(i * 0.9);
    pts.push([x, y, 0]);
  }
  b.tu(pts, 0.03, C.GREEN, 40);
  var cols = [C.RED, C.GOLD, C.BLUE, C.ICE];
  for (var j = 0; j < pts.length; j += 2) {
    b.s(0.05, cols[(j / 2) % cols.length], pts[j][0], pts[j][1] - 0.06, 0.02);
  }
};

M.sleigh_sack = function (b) {
  b.bx(1.6, 0.3, 0.8, C.RED, 0, 0.45, 0);
  b.bx(1.8, 0.06, 0.1, C.DARK, 0, 0.12, 0.45);
  b.bx(1.8, 0.06, 0.1, C.DARK, 0, 0.12, -0.45);
  b.tu([[0.9, 0.1, 0.45], [1.05, 0.3, 0.45], [1.1, 0.5, 0.4]], 0.05, C.DARK, 8);
  b.lat([[0, 0], [0.25, 0.1], [0.4, 0.35], [0.35, 0.7], [0.15, 0.8], [0, 0.82]], 0x8b6b3d, 0.2, 0.6, 0);
  b.to(0.14, 0.03, C.GOLD, 0.2, 1.3, 0, Math.PI / 2, 0, 0);
};

M.gift_box = function (b) {
  b.bx(0.8, 0.8, 0.8, C.RED, 0, 0.4, 0);
  b.bx(0.12, 0.82, 0.84, C.GOLD, 0, 0.4, 0);
  b.bx(0.84, 0.82, 0.12, C.GOLD, 0, 0.4, 0);
  b.s(0.14, C.GOLD, -0.14, 0.9, 0, 1.2, 0.7, 0.5);
  b.s(0.14, C.GOLD, 0.14, 0.9, 0, 1.2, 0.7, 0.5);
  b.s(0.05, C.GOLD, 0, 0.88, 0);
};

M.star_topper = function (b) {
  b.cy(0.06, 0.1, 0.2, C.GOLD, 0, 0.1, 0);
  b.ex(starShape(0.45, 0.2, 5), 0.08, C.GOLD, 0, 0.5, -0.04);
};

M.christmas_market_stall = function (b) {
  b.bx(1.6, 0.9, 0.7, C.WOOD, 0, 0.45, 0);
  b.bx(1.7, 0.08, 0.8, C.LWOOD, 0, 0.94, 0);
  for (var i = 0; i < 8; i++) {
    var x = -0.8 + i * 0.2;
    b.bx(0.2, 0.06, 1.0, i % 2 ? C.WHITE : C.RED, x, 1.8, 0.1);
  }
  b.cy(0.04, 0.04, 1.8, C.DARK, -0.8, 0.9, -0.35);
  b.cy(0.04, 0.04, 1.8, C.DARK, 0.8, 0.9, -0.35);
  [-0.4, 0, 0.4].forEach(function (x, k) { b.s(0.09, [C.RED, C.GOLD, C.BLUE][k], x, 1.05, 0.2); });
};

M.snow_bench = function (b) {
  b.bx(1.4, 0.1, 0.4, C.WOOD, 0, 0.5, 0);
  b.bx(1.4, 0.4, 0.08, C.WOOD, 0, 0.8, -0.2);
  b.bx(0.1, 0.5, 0.4, C.DARK, -0.6, 0.25, 0);
  b.bx(0.1, 0.5, 0.4, C.DARK, 0.6, 0.25, 0);
  b.s(0.3, C.SNOW, -0.4, 0.58, 0, 1, 0.3, 1);
  b.s(0.3, C.SNOW, 0.4, 0.58, 0, 1, 0.3, 1);
};

M.snow_fence = function (b) {
  [-0.9, -0.3, 0.3, 0.9].forEach(function (x) {
    b.bx(0.08, 1.1, 0.08, C.WOOD, x, 0.55, 0);
    b.s(0.12, C.SNOW, x, 1.1, 0, 1, 0.4, 1);
  });
  b.bx(2.0, 0.12, 0.04, C.LWOOD, 0, 0.5, 0);
  b.bx(2.0, 0.12, 0.04, C.LWOOD, 0, 0.9, 0);
};

M.winter_mailbox = function (b) {
  b.bx(0.08, 1.0, 0.08, C.WOOD, 0, 0.5, 0);
  b.bx(0.4, 0.3, 0.5, C.BLUE, 0, 1.15, 0);
  b.cy(0.2, 0.2, 0.5, C.BLUE, 0, 1.3, 0, 0, 0, Math.PI / 2, 14);
  b.bx(0.1, 0.1, 0.05, C.RED, 0.22, 1.2, 0);
};

M.winter_bird_feeder = function (b) {
  b.cy(0.04, 0.04, 1.2, C.WOOD, 0, 0.6, 0);
  b.lat([[0, 0], [0.35, 0], [0.38, 0.04], [0, 0.04]], C.LWOOD, 0, 1.2, 0);
  b.co(0.45, 0.25, C.RED, 0, 1.42, 0, 0, 0, 0, 4);
  b.s(0.05, C.BLUE, 0.15, 1.28, 0.1);
};

M.birdhouse_snow = function (b) {
  b.bx(0.6, 0.6, 0.6, C.WOOD, 0, 0.3, 0);
  b.bx(0.75, 0.08, 0.75, C.RED, 0, 0.66, 0);
  b.s(0.4, C.SNOW, 0, 0.8, 0, 1, 0.2, 1);
  b.bx(0.14, 0.14, 0.05, C.DARK, 0, 0.42, 0.31);
};

M.hot_cocoa_mug = function (b) {
  b.lat([[0, 0], [0.3, 0], [0.34, 0.05], [0.36, 0.4], [0.36, 0.55], [0, 0.55]], C.MUG, 0, 0, 0, 16);
  b.cy(0.34, 0.34, 0.03, C.CHOC, 0, 0.54, 0, 0, 0, 0, 16);
  b.s(0.2, C.CREAM, 0, 0.62, 0, 1, 0.6, 1);
  b.to(0.15, 0.04, C.MUG, 0.42, 0.3, 0, 0, 0, 0);
};

M.skates = function (b) {
  [-0.25, 0.25].forEach(function (x) {
    b.bx(0.18, 0.2, 0.42, C.WHITE, x, 0.22, 0);
    b.bx(0.06, 0.04, 0.6, C.STEEL, x, 0.04, 0);
  });
};

M.ski_pair = function (b) {
  [-0.2, 0.2].forEach(function (x) {
    b.bx(0.14, 2.0, 0.03, C.DBLUE, x, 1.0, 0.015);
    b.bx(0.12, 0.2, 0.06, C.BLACK, x, 1.0, 0.05);
  });
  b.cy(0.012, 0.012, 1.2, C.STEEL, -0.5, 0.6, 0.1, 0, 0, 0.2);
  b.cy(0.012, 0.012, 1.2, C.STEEL, 0.5, 0.6, 0.1, 0, 0, -0.2);
};

M.snowshoes = function (b) {
  [-0.5, 0.5].forEach(function (x) {
    b.cy(0.5, 0.5, 0.05, C.LWOOD, x, 0.03, 0, 0, 0, 0, 20);
    b.bx(0.06, 0.06, 1.0, C.WOOD, x, 0.07, 0);
  });
};

M.sled = function (b) {
  b.bx(1.0, 0.08, 0.5, C.WOOD, 0, 0.28, 0);
  b.bx(1.1, 0.04, 0.06, C.DARK, 0, 0.08, 0.24);
  b.bx(1.1, 0.04, 0.06, C.DARK, 0, 0.08, -0.24);
  b.tu([[0.5, 0.08, 0.24], [0.6, 0.2, 0.24], [0.6, 0.3, 0.25]], 0.03, C.DARK, 8);
  b.tu([[0.5, 0.08, -0.24], [0.6, 0.2, -0.24], [0.6, 0.3, -0.25]], 0.03, C.DARK, 8);
  b.bx(0.06, 0.35, 0.5, C.WOOD, -0.5, 0.5, 0);
};

M.snow_shovel = function (b) {
  b.cy(0.03, 0.03, 1.2, C.WOOD, 0, 0.6, 0);
  b.bx(0.5, 0.03, 0.45, C.STEEL, 0, 0.02, 0.22);
  b.cy(0.05, 0.05, 0.15, C.DARK, 0, 1.25, 0);
};


M.snowman = function (b) {
  b.s(0.5, C.SNOW, 0, 0.5, 0);
  b.s(0.36, C.SNOW, 0, 1.2, 0);
  b.s(0.26, C.SNOW, 0, 1.7, 0);
  b.cy(0.2, 0.2, 0.3, C.BLACK, 0, 1.98, 0);
  b.cy(0.32, 0.32, 0.05, C.BLACK, 0, 1.83, 0);
  b.co(0.05, 0.3, C.ORANGE, 0, 1.7, 0.33, Math.PI / 2, 0, 0);
  b.s(0.03, C.BLACK, -0.09, 1.76, 0.23); b.s(0.03, C.BLACK, 0.09, 1.76, 0.23);
  b.s(0.04, C.BLACK, 0, 1.32, 0.36); b.s(0.04, C.BLACK, 0, 1.12, 0.37);
  b.to(0.27, 0.06, C.BERRY, 0, 1.5, 0, Math.PI / 2, 0, 0);
  b.cy(0.025, 0.025, 0.6, C.BROWN, 0.62, 1.35, 0, 0, 0, -0.9);
  b.cy(0.025, 0.025, 0.6, C.BROWN, -0.62, 1.35, 0, 0, 0, 0.9);
};

M.gingerbread_house = function (b) {
  b.bx(1.4, 0.9, 1.2, C.GB, 0, 0.45, 0);
  b.ex(polyShape([[-0.95, 0], [0.95, 0], [0, 0.75]]), 1.5, C.CHOC, 0, 0.9, -0.75);
  b.bx(0.12, 0.9, 1.5, C.ICING, -0.6, 0.45, 0, 0, 0, 0.5);
  b.bx(0.12, 0.9, 1.5, C.ICING, 0.6, 0.45, 0, 0, 0, -0.5);
  b.bx(0.3, 0.5, 0.05, C.CHOC, 0, 0.25, 0.61);
  b.bx(0.2, 0.2, 0.05, C.ICE, -0.35, 0.6, 0.61);
  b.bx(0.2, 0.2, 0.05, C.ICE, 0.35, 0.6, 0.61);
  [[-0.5, 0.15], [0.5, 0.15], [0, 0.85]].forEach(function (p) { b.s(0.05, C.RED, p[0], p[1], 0.62); });
};

/* ===== Сборка и совместимость с VSKINS ===== */
var IDS = {};
(OLD.list() || []).forEach(function (x) { IDS[x.id] = true; });

var builtCount = 0;
function build(id) {
  var b = Builder();
  M[id](b);
  builtCount++;
  return b.merge();
}

window.VSKINS = {
  get: function (id, opts) {
    if (!M[id] || typeof M[id] !== 'function') return OLD.get(id, opts);
    opts = opts || {};
    var scale = opts.scale === undefined ? 1 : Number(opts.scale);
    var rot = opts.rotationY === undefined ? 0 : Number(opts.rotationY);
    var key = id + '|' + scale + ':' + rot;
    if (!CACHE[key]) {
      var mesh = new THREE.Mesh(build(id), MAT);
      mesh.name = id;
      mesh.scale.setScalar(scale);
      mesh.rotation.y = rot;
      mesh.userData.vskinsId = id;
      CACHE[key] = mesh;
    }
    return CACHE[key].clone();
  },
  list: function () { return OLD.list(); },
  categories: function () { return OLD.categories(); },
  clearCache: function () {
    OLD.clearCache();
    Object.keys(CACHE).forEach(function (k) { CACHE[k].geometry.dispose(); delete CACHE[k]; });
  },
  hasModel: function (id) { return !!(M[id] && typeof M[id] === 'function'); }
};
})();
