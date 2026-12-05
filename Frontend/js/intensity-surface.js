/**
 * intensity-surface.js — the "Shaking intensity" layer on the hazard map (map.html).
 *
 * Draws the predicted shaking for the current scenario in the browser: a grid of
 * 0.03° cells out to 300 km from the epicenter, each coloured by its MMI
 * (Fukushima & Tanaka 1990 PGA from js/pga-model.js → Wald et al. 1999 MMI, with the
 * same colours as the legend and the results card). Nothing is drawn beyond 300 km.
 *
 *   const surface = IntensitySurface.create();      // a Leaflet GridLayer (canvas tiles)
 *   surface.setScenario({ lat, lon, magnitude, depthKm });
 *
 * Needs pgaToMMI() and getIntensityDescription() from js/click-calculator.js
 * (only called when tiles are drawn, i.e. after a scenario is set).
 */
(function (global) {
    'use strict';

    const CELL_DEG = 0.03;

    // 300 km box around the epicenter, plus one cell (Leaflet only creates tiles inside it)
    function rangeBounds(s) {
        const km = PGAModel.MAX_DISTANCE_KM;
        const dLat = km / 111.19 + CELL_DEG;
        const dLon = km / (111.19 * Math.max(0.05, Math.cos(s.lat * Math.PI / 180))) + CELL_DEG;
        return L.latLngBounds([s.lat - dLat, s.lon - dLon], [s.lat + dLat, s.lon + dLon]);
    }

    const Surface = L.GridLayer.extend({
        options: {
            opacity: 0.7,
            zIndex: 10,          // above the base map and bathymetry tiles, below vector layers
            updateWhenZooming: false
        },

        setScenario(scenario) {
            this._scenario = scenario;
            this._colours = {};
            this.options.bounds = scenario ? rangeBounds(scenario) : null;
            this.redraw();
            return this;
        },

        _colour(pga) {
            const mmi = pgaToMMI(pga);
            return this._colours[mmi] || (this._colours[mmi] = getIntensityDescription(mmi).color);
        },

        createTile(coords) {
            const size = this.getTileSize();
            const tile = document.createElement('canvas');
            tile.width = size.x;
            tile.height = size.y;
            const s = this._scenario;
            if (!s) return tile;

            const map = this._map;
            const origin = coords.scaleBy(size);
            const nw = map.unproject(origin, coords.z);
            const se = map.unproject(origin.add(size), coords.z);

            // Grid cells touching both this tile and the 300 km box (cells are aligned to
            // multiples of 0.03°)
            const b = this.options.bounds;
            const i0 = Math.floor(Math.max(nw.lng, b.getWest()) / CELL_DEG);
            const i1 = Math.ceil(Math.min(se.lng, b.getEast()) / CELL_DEG);
            const j0 = Math.floor(Math.max(se.lat, b.getSouth()) / CELL_DEG);
            const j1 = Math.ceil(Math.min(nw.lat, b.getNorth()) / CELL_DEG);
            if (i1 <= i0 || j1 <= j0) return tile;

            // Pixel position of every cell edge, computed once per tile. Neighbouring
            // cells share the same rounded edge, so there are no gaps or overlaps.
            const xs = [], ys = [];
            for (let i = i0; i <= i1; i++) xs.push(Math.round(map.project([0, i * CELL_DEG], coords.z).x - origin.x));
            for (let j = j0; j <= j1; j++) ys.push(Math.round(map.project([j * CELL_DEG, 0], coords.z).y - origin.y));

            const ctx = tile.getContext('2d');
            const maxKm = PGAModel.MAX_DISTANCE_KM;
            for (let j = j0; j < j1; j++) {
                const lat = (j + 0.5) * CELL_DEG;
                const yTop = ys[j + 1 - j0], yBottom = ys[j - j0];
                if (yBottom <= 0 || yTop >= size.y || yBottom === yTop) continue;
                for (let i = i0; i < i1; i++) {
                    const xLeft = xs[i - i0], xRight = xs[i + 1 - i0];
                    if (xRight <= 0 || xLeft >= size.x || xRight === xLeft) continue;
                    const lon = (i + 0.5) * CELL_DEG;
                    const epiKm = PGAModel.epicentralKm(s.lat, s.lon, lat, lon);
                    if (epiKm > maxKm) continue;   // outside the equation's range: transparent
                    ctx.fillStyle = this._colour(PGAModel.pgaAt(s.magnitude, epiKm, s.depthKm).pga);
                    ctx.fillRect(xLeft, yTop, xRight - xLeft, yBottom - yTop);
                }
            }
            return tile;
        }
    });

    global.IntensitySurface = {
        create(options) {
            return new Surface(options);
        },
        rangeBounds
    };
})(window);
