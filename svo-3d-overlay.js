(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.VestaraSvo3DOverlay = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  var DEFAULTS = {
    simplifyTolerance: 0.012,
    maxEdge: 0.22,
    maxDepth: 4,
    maxTriangles: 30000,
    maxRingPoints: 1400
  };

  function latToMercator(lat) {
    var value = Math.max(-84, Math.min(84, Number(lat)));
    return -Math.log(Math.tan(Math.PI / 4 + value * Math.PI / 360)) * 180 / Math.PI;
  }

  function distanceSquaredToSegment(point, a, b) {
    var dx = b[0] - a[0], dz = b[1] - a[1];
    var length = dx * dx + dz * dz;
    if (length < 1e-18) {
      dx = point[0] - a[0];
      dz = point[1] - a[1];
      return dx * dx + dz * dz;
    }
    var t = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / length;
    t = Math.max(0, Math.min(1, t));
    dx = point[0] - (a[0] + t * (b[0] - a[0]));
    dz = point[1] - (a[1] + t * (b[1] - a[1]));
    return dx * dx + dz * dz;
  }

  function simplifyOpenLine(points, tolerance) {
    if (points.length <= 3) return points.slice();
    var keep = new Uint8Array(points.length);
    var stack = [[0, points.length - 1]];
    var threshold = tolerance * tolerance;
    keep[0] = 1;
    keep[points.length - 1] = 1;

    while (stack.length) {
      var range = stack.pop();
      var first = range[0], last = range[1];
      var best = threshold, bestIndex = -1;
      for (var i = first + 1; i < last; i++) {
        var distance = distanceSquaredToSegment(points[i], points[first], points[last]);
        if (distance > best) {
          best = distance;
          bestIndex = i;
        }
      }
      if (bestIndex !== -1) {
        keep[bestIndex] = 1;
        stack.push([first, bestIndex], [bestIndex, last]);
      }
    }

    var result = [];
    for (var j = 0; j < points.length; j++) if (keep[j]) result.push(points[j]);
    return result;
  }

  function samePoint(a, b) {
    return Math.abs(a[0] - b[0]) < 1e-8 && Math.abs(a[1] - b[1]) < 1e-8;
  }

  function simplifyClosedRing(points, tolerance, maxPoints) {
    if (points.length <= 4) return points.slice();
    var farthest = 1, farthestDistance = -1;
    for (var i = 1; i < points.length; i++) {
      var dx = points[i][0] - points[0][0];
      var dz = points[i][1] - points[0][1];
      var distance = dx * dx + dz * dz;
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = i;
      }
    }

    var firstHalf = simplifyOpenLine(points.slice(0, farthest + 1), tolerance);
    var secondHalf = simplifyOpenLine(points.slice(farthest).concat([points[0]]), tolerance);
    var result = firstHalf.slice(0, -1).concat(secondHalf.slice(0, -1));

    if (result.length < 3) return points.slice();
    if (maxPoints && result.length > maxPoints && tolerance < 0.2) {
      return simplifyClosedRing(points, tolerance * 1.35, maxPoints);
    }
    return result;
  }

  function worldRing(raw, tolerance, maxPoints) {
    if (!Array.isArray(raw)) return [];
    var points = [];
    for (var i = 0; i < raw.length; i++) {
      var point = raw[i];
      if (!Array.isArray(point) || point.length < 2) continue;
      var lon = Number(point[0]), lat = Number(point[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) continue;
      var next = [lon, latToMercator(lat)];
      if (!points.length || !samePoint(points[points.length - 1], next)) points.push(next);
    }
    if (points.length > 2 && samePoint(points[0], points[points.length - 1])) points.pop();
    if (points.length < 3) return [];
    return simplifyClosedRing(points, tolerance, maxPoints);
  }

  function signedArea(points) {
    var area = 0;
    for (var i = 0; i < points.length; i++) {
      var a = points[i], b = points[(i + 1) % points.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    return area * 0.5;
  }

  function cross(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }

  function pointStrictlyInTriangle(point, a, b, c) {
    var ab = cross(a, b, point);
    var bc = cross(b, c, point);
    var ca = cross(c, a, point);
    var epsilon = 1e-10;
    return ab > epsilon && bc > epsilon && ca > epsilon;
  }

  function triangulateRing(points) {
    var count = points.length;
    if (count < 3) return [];
    var order = [];
    for (var i = 0; i < count; i++) order.push(i);
    if (signedArea(points) < 0) order.reverse();

    var triangles = [];
    var guard = 0;
    var guardLimit = count * count + count;
    while (order.length > 3 && guard++ < guardLimit) {
      var earFound = false;
      for (var cursor = 0; cursor < order.length; cursor++) {
        var previous = order[(cursor + order.length - 1) % order.length];
        var current = order[cursor];
        var next = order[(cursor + 1) % order.length];
        var a = points[previous], b = points[current], c = points[next];
        if (cross(a, b, c) <= 1e-10) continue;

        var containsPoint = false;
        for (var candidate = 0; candidate < order.length; candidate++) {
          var testIndex = order[candidate];
          if (testIndex === previous || testIndex === current || testIndex === next) continue;
          if (pointStrictlyInTriangle(points[testIndex], a, b, c)) {
            containsPoint = true;
            break;
          }
        }
        if (containsPoint) continue;

        triangles.push([previous, current, next]);
        order.splice(cursor, 1);
        earFound = true;
        break;
      }

      if (!earFound) {
        var smallest = -1, smallestArea = Infinity;
        for (var k = 0; k < order.length; k++) {
          var p = points[order[(k + order.length - 1) % order.length]];
          var q = points[order[k]];
          var r = points[order[(k + 1) % order.length]];
          var area = Math.abs(cross(p, q, r));
          if (area < smallestArea) {
            smallestArea = area;
            smallest = k;
          }
        }
        if (smallest !== -1 && smallestArea < 1e-8) order.splice(smallest, 1);
        else return [];
      }
    }

    if (order.length === 3 && Math.abs(cross(points[order[0]], points[order[1]], points[order[2]])) > 1e-10) {
      triangles.push([order[0], order[1], order[2]]);
    }
    return triangles;
  }

  function pointInRing(point, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      var crosses = ((a[1] > point[1]) !== (b[1] > point[1])) &&
        (point[0] < (b[0] - a[0]) * (point[1] - a[1]) / ((b[1] - a[1]) || 1e-20) + a[0]);
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function unpackPolygons(entry) {
    if (!entry || typeof entry !== 'object') return [];
    if (entry.type === 'Feature') return unpackPolygons(entry.geometry);
    if (entry.type === 'FeatureCollection') {
      var result = [];
      (entry.features || []).forEach(function (feature) {
        result = result.concat(unpackPolygons(feature));
      });
      return result;
    }
    if (entry.type === 'Polygon') return [entry.coordinates || []];
    if (entry.type === 'MultiPolygon') return entry.coordinates || [];
    return [];
  }

  function buildAreaTopology(geometries, options) {
    var opts = Object.assign({}, DEFAULTS, options || {});
    var vertices = [], indices = [], vertexLookup = new Map(), triangleCount = 0;
    var droppedPolygons = 0;

    function addVertex(point) {
      var key = Math.round(point[0] * 1e6) + ':' + Math.round(point[1] * 1e6);
      if (vertexLookup.has(key)) return vertexLookup.get(key);
      var index = vertices.length;
      vertexLookup.set(key, index);
      vertices.push([point[0], point[1]]);
      return index;
    }

    function midpoint(a, b) {
      return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    }

    function emitTriangle(a, b, c, holes, depth) {
      if (triangleCount >= opts.maxTriangles) return;
      var ab = Math.hypot(a[0] - b[0], a[1] - b[1]);
      var bc = Math.hypot(b[0] - c[0], b[1] - c[1]);
      var ca = Math.hypot(c[0] - a[0], c[1] - a[1]);
      var longest = Math.max(ab, bc, ca);

      if (depth < opts.maxDepth && longest > opts.maxEdge && triangleCount + 4 < opts.maxTriangles) {
        var abMid = midpoint(a, b), bcMid = midpoint(b, c), caMid = midpoint(c, a);
        emitTriangle(a, abMid, caMid, holes, depth + 1);
        emitTriangle(abMid, b, bcMid, holes, depth + 1);
        emitTriangle(caMid, bcMid, c, holes, depth + 1);
        emitTriangle(abMid, bcMid, caMid, holes, depth + 1);
        return;
      }

      if (holes && holes.length) {
        var center = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
        for (var h = 0; h < holes.length; h++) if (pointInRing(center, holes[h])) return;
      }

      indices.push(addVertex(a), addVertex(b), addVertex(c));
      triangleCount++;
    }

    (Array.isArray(geometries) ? geometries : [geometries]).forEach(function (entry) {
      unpackPolygons(entry).forEach(function (polygon) {
        if (!Array.isArray(polygon) || !polygon.length) return;
        var outer = worldRing(polygon[0], opts.simplifyTolerance, opts.maxRingPoints);
        if (outer.length < 3) {
          droppedPolygons++;
          return;
        }
        var holes = polygon.slice(1).map(function (ring) {
          return worldRing(ring, opts.simplifyTolerance, opts.maxRingPoints);
        }).filter(function (ring) { return ring.length >= 3; });
        var triangles = triangulateRing(outer);
        if (!triangles.length) {
          droppedPolygons++;
          return;
        }
        triangles.forEach(function (triangle) {
          emitTriangle(outer[triangle[0]], outer[triangle[1]], outer[triangle[2]], holes, 0);
        });
      });
    });

    return {
      vertices: vertices,
      indices: indices,
      triangleCount: triangleCount,
      droppedPolygons: droppedPolygons
    };
  }

  function buildRibbonTopology(paths, halfWidth) {
    var vertices = [], indices = [];
    var width = Math.max(0.001, Number(halfWidth) || 0.012);
    (Array.isArray(paths) ? paths : []).forEach(function (rawPath) {
      if (!Array.isArray(rawPath) || rawPath.length < 2) return;
      var points = [];
      rawPath.forEach(function (point) {
        if (!Array.isArray(point) || point.length < 2) return;
        var lon = Number(point[0]), lat = Number(point[1]);
        if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return;
        var p = [lon, latToMercator(lat)];
        if (!points.length || !samePoint(points[points.length - 1], p)) points.push(p);
      });
      if (points.length < 2) return;

      var base = vertices.length;
      for (var i = 0; i < points.length; i++) {
        var previous = points[Math.max(0, i - 1)];
        var next = points[Math.min(points.length - 1, i + 1)];
        var dx = next[0] - previous[0], dz = next[1] - previous[1];
        var length = Math.hypot(dx, dz) || 1;
        var offsetX = -dz / length * width;
        var offsetZ = dx / length * width;
        vertices.push([points[i][0] + offsetX, points[i][1] + offsetZ]);
        vertices.push([points[i][0] - offsetX, points[i][1] - offsetZ]);
        if (i > 0) {
          var left0 = base + (i - 1) * 2;
          var right0 = left0 + 1;
          var left1 = base + i * 2;
          var right1 = left1 + 1;
          indices.push(left0, right0, left1, left1, right0, right1);
        }
      }
    });
    return { vertices: vertices, indices: indices, segmentCount: indices.length / 6 };
  }

  var VERTEX_SHADER = [
    'uniform float uExag;',
    'void main() {',
    '  float heightMeters = max(0.0, position.y);',
    '  float vertical = heightMeters / 111320.0 * uExag * cosh(radians(position.z));',
    '  vec3 worldPosition = vec3(position.x, vertical, position.z);',
    '  gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);',
    '}'
  ].join('\n');

  function fragmentShader(color) {
    return [
      'precision highp float;',
      'uniform float uAlpha;',
      'void main() {',
      '  gl_FragColor = vec4(sqrt(vec3(' + color[0] + ',' + color[1] + ',' + color[2] + ')), uAlpha);',
      '}'
    ].join('\n');
  }

  function terrainSampleMesh(map) {
    var children = map && map.ter && map.ter.group && map.ter.group.children;
    if (!children || !children.length) return null;
    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child && child.geometry && child.material && child.geometry.getAttribute &&
          child.geometry.getAttribute('position') && child.material.constructor) return child;
    }
    return null;
  }

  function createMesh(map, sample, topology, color, alpha, renderOrder, heightOffset, name) {
    if (!topology || !topology.vertices.length || !topology.indices.length) return null;
    var geometry = new sample.geometry.constructor();
    var attributeCtor = sample.geometry.getAttribute('position').constructor;
    var positions = new Float32Array(topology.vertices.length * 3);
    for (var i = 0; i < topology.vertices.length; i++) {
      positions[i * 3] = topology.vertices[i][0];
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = topology.vertices[i][1];
    }
    geometry.setAttribute('position', new attributeCtor(positions, 3));
    geometry.setIndex(topology.indices);

    var material = new sample.material.constructor({
      uniforms: {
        uExag: { value: map.u && map.u.uExag ? map.u.uExag.value : 1 },
        uAlpha: { value: alpha }
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: fragmentShader(color),
      transparent: true,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: 2
    });

    var mesh = new sample.constructor(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    map.sc.add(mesh);
    return { mesh: mesh, heightOffset: heightOffset };
  }

  function removeMesh(map, item) {
    if (!item || !item.mesh) return;
    try {
      if (map && map.sc) map.sc.remove(item.mesh);
      if (item.mesh.geometry && item.mesh.geometry.dispose) item.mesh.geometry.dispose();
      if (item.mesh.material && item.mesh.material.dispose) item.mesh.material.dispose();
    } catch (error) {}
  }

  function sampleHeight(map, lon, mercatorLat) {
    var height = 0;
    try {
      if (map.ter && typeof map.ter.surfaceAt === 'function') {
        height = Number(map.ter.surfaceAt(lon, mercatorLat));
      } else if (map.ter && typeof map.ter.heightAt === 'function') {
        height = Number(map.ter.heightAt(lon, mercatorLat));
      }
    } catch (error) {
      height = 0;
    }
    return (Number.isFinite(height) ? Math.max(0, height) : 0);
  }

  function updateMeshHeights(map, item) {
    if (!item || !item.mesh || !item.mesh.geometry) return;
    var attribute = item.mesh.geometry.getAttribute('position');
    if (!attribute || !attribute.array) return;
    var positions = attribute.array;
    for (var i = 0; i < positions.length; i += 3) {
      positions[i + 1] = sampleHeight(map, positions[i], positions[i + 2]) + item.heightOffset;
    }
    attribute.needsUpdate = true;
  }

  function syncExaggeration(map, item) {
    if (!item || !item.mesh || !item.mesh.material || !item.mesh.material.uniforms) return;
    var uniform = item.mesh.material.uniforms.uExag;
    if (uniform && map.u && map.u.uExag) uniform.value = map.u.uExag.value;
  }

  function removeAll(state) {
    removeMesh(state.map, state.fill);
    removeMesh(state.map, state.outerLine);
    removeMesh(state.map, state.frontLine);
    state.fill = state.outerLine = state.frontLine = null;
  }

  function refresh(state) {
    var map = state.map;
    if (!map || !map.ter || !map.sc) return;

    if (state.needsBuild) {
      var sample = terrainSampleMesh(map);
      if (!sample) {
        state.status.waitingForTerrain = true;
        return;
      }

      removeAll(state);
      try {
        state.fill = createMesh(map, sample, state.areaTopology, [0.68, 0.055, 0.05], 0.34, 5, 18, 'VESTARA · SVO territory fill');
        state.outerLine = createMesh(map, sample, state.outerTopology, [0.045, 0.025, 0.03], 0.96, 6, 44, 'VESTARA · SVO frontline shadow');
        state.frontLine = createMesh(map, sample, state.frontTopology, [0.78, 0.075, 0.055], 0.98, 7, 62, 'VESTARA · SVO frontline');
        state.needsBuild = false;
        state.heightVersion = -1;
        state.status.waitingForTerrain = false;
        state.status.areaTriangles = state.areaTopology ? state.areaTopology.triangleCount : 0;
        state.status.frontSegments = state.frontTopology ? state.frontTopology.segmentCount : 0;
        state.status.droppedPolygons = state.areaTopology ? state.areaTopology.droppedPolygons : 0;
      } catch (error) {
        state.status.error = String(error && error.message || error).slice(0, 200);
        state.needsBuild = true;
        return;
      }
    }

    var version = Number(map.ter.heightVer) || 0;
    var heightVersion = version >> 2;
    if (heightVersion !== state.heightVersion) {
      updateMeshHeights(map, state.fill);
      updateMeshHeights(map, state.outerLine);
      updateMeshHeights(map, state.frontLine);
      state.heightVersion = heightVersion;
      state.status.heightVersion = version;
    }

    syncExaggeration(map, state.fill);
    syncExaggeration(map, state.outerLine);
    syncExaggeration(map, state.frontLine);
    state.status.active = !!(state.fill || state.frontLine);
    state.status.waitingForTerrain = false;
  }

  function install(win, map) {
    if (!win || !map || !map.ter || !map.sc) return null;
    var current = win.__vestaraSvo3DState;
    if (current) {
      if (current.map !== map) {
        removeAll(current);
        current.map = map;
        current.needsBuild = true;
        current.heightVersion = -1;
      }
      return current;
    }

    var state = {
      map: map,
      areaTopology: { vertices: [], indices: [], triangleCount: 0 },
      outerTopology: { vertices: [], indices: [], segmentCount: 0 },
      frontTopology: { vertices: [], indices: [], segmentCount: 0 },
      sourceKey: '',
      needsBuild: true,
      heightVersion: -1,
      status: { installed: true, active: false, waitingForTerrain: true },
      timer: 0
    };
    win.__vestaraSvo3DState = state;
    win.__vestaraSvo3DStatus = state.status;

    var pending = win.__vestaraSvoPendingData;
    if (pending) setData(win, map, pending);

    state.timer = win.setInterval(function () {
      try {
        refresh(state);
      } catch (error) {
        state.status.error = String(error && error.message || error).slice(0, 200);
      }
    }, 350);

    refresh(state);
    return state;
  }

  function setData(win, map, data) {
    data = data || {};
    if (!win) return null;
    var state = win.__vestaraSvo3DState;
    if (!state) {
      win.__vestaraSvoPendingData = data;
      return null;
    }
    if (map && state.map !== map) {
      removeAll(state);
      state.map = map;
      state.heightVersion = -1;
    }

    var areas = Array.isArray(data.areas) ? data.areas : [];
    var frontlines = Array.isArray(data.frontlines) ? data.frontlines : [];
    var version = Number(data.version) || 0;
    var phase = Number(data.phase) || 0;
    var year = Number(data.year) || 2024;
    var key = [year, version, phase, areas.length, frontlines.length].join('|');
    if (key === state.sourceKey) return state;

    state.sourceKey = key;
    state.areaTopology = buildAreaTopology(areas);
    state.outerTopology = buildRibbonTopology(frontlines, 0.032);
    state.frontTopology = buildRibbonTopology(frontlines, 0.013);
    state.needsBuild = true;
    state.status.sourceVersion = version;
    state.status.phase = phase;
    state.status.areaPolygons = areas.length;
    state.status.error = '';
    refresh(state);
    return state;
  }

  return {
    latToMercator: latToMercator,
    triangulateRing: triangulateRing,
    buildAreaTopology: buildAreaTopology,
    buildRibbonTopology: buildRibbonTopology,
    install: install,
    setData: setData
  };
});
