(function (global) {
  'use strict';

  var COLORS = {
    Abkhazia: '#1f9e6b',
    'South Ossetia': '#c9623a',
    Transnistria: '#b0457f'
  };
  // Solid border matching the regular country-boundary treatment in VESTARA's map. 
  var BORDER = 'rgba(8, 13, 28, 0.78)';

  function mercatorY(latitude) {
    var lat = Math.max(-84, Math.min(84, Number(latitude)));
    return -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
  }

  function polygonsOf(geometry) {
    if (!geometry) return [];
    if (geometry.type === 'Polygon') return [geometry.coordinates];
    if (geometry.type === 'MultiPolygon') return geometry.coordinates || [];
    return [];
  }

  function drawFeature(context, feature, tile, color, stroke, lineWidth, fill) {
    var geometry = feature && feature.geometry;
    var polygons = polygonsOf(geometry);
    if (!context || !tile || !polygons.length || !Number(tile.S)) return;
    var scale = context.canvas.width / tile.S;
    context.save();
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    for (var p = 0; p < polygons.length; p++) {
      var rings = polygons[p] || [];
      context.beginPath();
      for (var r = 0; r < rings.length; r++) {
        var ring = rings[r] || [];
        if (ring.length < 4) continue;
        for (var i = 0; i < ring.length; i++) {
          var point = ring[i];
          var x = (Number(point[0]) - tile.x0) * scale;
          var y = (mercatorY(point[1]) - tile.z0) * scale;
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
      }
      if (fill) {
        context.fillStyle = color;
        context.globalAlpha = 0.94;
        context.fill('evenodd');
        context.globalAlpha = 1;
      }
      if (stroke) {
        context.strokeStyle = BORDER;
        context.lineWidth = lineWidth;
        context.stroke();
      }
    }
    context.restore();
  }

  function attach3D(map, features) {
    if (!map || !map.ter || typeof map.ter.paint !== 'function' || typeof map.labels !== 'function') return false;
    var state = map.__vestaraSovereignTerritories;
    if (state) {
      state.features = Array.isArray(features) ? features : [];
      map.ter.tv++;
      map.ter.lv++;
      map.labels();
      map.dirty = true;
      map.last = '';
      return true;
    }

    state = { features: Array.isArray(features) ? features : [] };
    map.__vestaraSovereignTerritories = state;

    var terrain = map.ter;
    var originalPaint = terrain.paint;
    terrain.paint = function (tile) {
      var repaintFill = tile && tile.tv !== this.tv;
      var repaintBorder = tile && tile.lv !== this.lv;
      originalPaint.call(this, tile);

      if (!map.st || Number(map.st.year) !== 2024 || !tile) return;
      var zoom = Number(tile.z) || 5;
      var lineWidth = Math.max(0.75, Math.min(2.6, 0.95 + (zoom - 5) * 0.22));

      if (repaintFill && tile.tt && this.a) {
        for (var i = 0; i < state.features.length; i++) {
          var feature = state.features[i];
          var properties = feature && feature.properties || {};
          var name = properties.name;
          drawFeature(this.a, feature, tile, properties.color || COLORS[name] || '#6b8298', false, lineWidth, true);
        }
        tile.tt.needsUpdate = true;
        if (this.r && typeof this.r.initTexture === 'function') this.r.initTexture(tile.tt);
      }

      if (repaintBorder && tile.tl && this.b) {
        for (var j = 0; j < state.features.length; j++) {
          drawFeature(this.b, state.features[j], tile, null, true, lineWidth, false);
        }
        tile.tl.needsUpdate = true;
        if (this.r && typeof this.r.initTexture === 'function') this.r.initTexture(tile.tl);
      }
    };

    var originalLabels = map.labels;
    map.labels = function () {
      originalLabels.call(this);
      if (!this.st || Number(this.st.year) !== 2024 || !this.st.labels) return;
      for (var i = 0; i < state.features.length; i++) {
        var feature = state.features[i];
        var properties = feature && feature.properties || {};
        var coordinates = properties.label_coordinates;
        var label = String(properties.name_ru || properties.name || '');
        if (!label || !Array.isArray(coordinates) || coordinates.length < 2) continue;
        this.lbs.push({
          k: 'cn',
          t: label,
          x: Number(coordinates[0]),
          z: mercatorY(coordinates[1]),
          p: 900000 - i,
          s: 900
        });
        var capital = properties.capital;
        var capitalCoordinates = properties.capital_coordinates;
        if (capital && Array.isArray(capitalCoordinates) && capitalCoordinates.length >= 2) {
          this.lbs.push({
            k: 'ct',
            t: String(capital),
            x: Number(capitalCoordinates[0]),
            z: mercatorY(capitalCoordinates[1]),
            p: 850000 - i,
            s: 900,
            cap: true
          });
        }
      }
      this.lbs.sort(function (a, b) { return b.p - a.p; });
    };

    terrain.tv++;
    terrain.lv++;
    map.labels();
    map.dirty = true;
    map.last = '';
    return true;
  }

  global.VESTARA_SOVEREIGN_TERRITORIES = {
    attach3D: attach3D
  };
})(window);
