/**
 * gravmag-layer.js — provisional gravity & magnetic survey layers (map.html).
 *
 * Unpublished research data (RWG, UP NIGS). It is served ONLY by the local API
 * (Backend/routers/gravmag.py) and is never stored in this repo or in Frontend/:
 * no data, coordinates or value ranges live in this file — everything, including
 * the legend's colour-scale limits, comes from the API at runtime.
 *
 *   • click-calculator.js runs the API health check and fires 'seiscan:api-status'.
 *   • Connected: the "Geophysical surveys" panel section and legend entry appear,
 *     with two layers (Gravity, Magnetic) OFF by default.
 *   • Not connected (offline / GitHub Pages): both stay hidden — no disabled toggles.
 *   • The first time either layer is switched on, /api/gravmag is fetched once.
 */
(function (global) {
    'use strict';

    const NOTICE = 'Provisional — unpublished research data (RWG, UP NIGS). Not for distribution.';
    const NAVY = '#002460';

    // Compiled anomaly values: units not confirmed yet, so no units anywhere
    const VALUE_LABEL = {
        gravity: 'Bouguer anomaly (compiled)',
        magnetic: 'Magnetic anomaly (compiled)'
    };
    const KIND_TITLE = {
        'gravity field': 'Gravity field station',
        'magnetic field': 'Magnetic field station',
        'gravity compiled': 'Gravity · compiled point',
        'magnetic compiled': 'Magnetic · compiled point'
    };
    // Separate scales: gravity sequential (viridis); magnetic diverging, white = 0
    const RAMPS = {
        gravity: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'],
        magnetic: ['#2166ac', '#67a9cf', '#f7f7f7', '#ef8a62', '#b2182b']
    };

    // ---- Helpers ----
    function esc(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function quantile(sorted, q) {
        const i = (sorted.length - 1) * q;
        const lo = Math.floor(i);
        const hi = Math.ceil(i);
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
    }

    function mixHex(a, b, t) {
        const pa = parseInt(a.slice(1), 16);
        const pb = parseInt(b.slice(1), 16);
        const ch = (shift) => Math.round(((pa >> shift) & 255) + ((((pb >> shift) & 255) - ((pa >> shift) & 255)) * t));
        return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
    }

    function rampColour(colours, t) {
        const n = colours.length - 1;
        const i = Math.min(n - 1, Math.floor(t * n));
        return mixHex(colours[i], colours[i + 1], t * n - i);
    }

    // Colour scale from the data itself: clipped at the 2nd–98th percentile so a few
    // outliers don't wash out the rest; diverging ramps are centred on 0.
    function makeScale(values, colours, diverging) {
        if (!values.length) return null;
        const sorted = values.slice().sort((a, b) => a - b);
        let min = quantile(sorted, 0.02);
        let max = quantile(sorted, 0.98);
        const centred = diverging && min < 0 && max > 0;
        if (centred) {
            const limit = Math.max(-min, max);
            min = -limit;
            max = limit;
        }
        const span = max - min || 1;
        return {
            min, max, centred, colours,
            colour: (v) => rampColour(colours, (Math.min(max, Math.max(min, v)) - min) / span)
        };
    }

    function formatValue(v) {
        return Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1);
    }

    function formatDate(iso) {
        const d = new Date(iso + 'T00:00:00');
        return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function popupHtml(p, type) {
        const rows = [['Survey area', p.survey_area]];
        if (p.survey_date) rows.push(['Date', formatDate(p.survey_date)]);
        if (p.station_label) rows.push(['Station', p.station_label]);
        if (p.elevation_m != null) rows.push(['Elevation', `${p.elevation_m} m`]);
        if (p.value != null) rows.push([VALUE_LABEL[type], p.value]);
        return `
            <div class="map-popup gm-popup">
                <h3>${esc(KIND_TITLE[p.kind] || p.kind)}</h3>
                <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
                <p class="gm-notice">${esc(NOTICE)}</p>
            </div>`;
    }

    // ---- Layer ----
    const GravMag = {
        _map: null,
        _apiBase: null,
        _groups: null,
        _loading: null,

        init(map) {
            this._map = map;
            this._groups = { gravity: L.layerGroup(), magnetic: L.layerGroup() };
            // The first time either layer is switched on, load the data (once)
            Object.values(this._groups).forEach((group) => group.on('add', () => this._load()));
            document.addEventListener('seiscan:api-status', (e) => this._onStatus(e.detail));
        },

        _onStatus({ connected, apiBase }) {
            if (!connected) return;   // offline / GitHub Pages: the section stays hidden
            this._apiBase = apiBase;
            this._setVisible(true);
            LayerPanel.register('gravity', this._groups.gravity);     // both OFF by default
            LayerPanel.register('magnetic', this._groups.magnetic);
        },

        _setVisible(on) {
            ['gravmag-group', 'gravmag-legend'].forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.hidden = !on;
            });
        },

        _load() {
            if (this._loading) return this._loading;
            this._loading = fetch(`${this._apiBase}/api/gravmag`, { cache: 'no-store' })
                .then((response) => {
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    return response.json();
                })
                .then((fc) => this._draw(fc))
                .catch((error) => {
                    // e.g. API up but survey tables missing: hide the section, don't leave dead toggles
                    console.warn('Gravity/magnetic layers unavailable:', error.message);
                    Object.entries(this._groups).forEach(([id, group]) => {
                        this._map.removeLayer(group);
                        LayerPanel.fail(id);
                    });
                    this._setVisible(false);
                });
            return this._loading;
        },

        _draw(fc) {
            const scales = {};
            for (const type of ['gravity', 'magnetic']) {
                const values = fc.features
                    .filter((f) => f.properties.kind === `${type} compiled`)
                    .map((f) => f.properties.value);
                scales[type] = makeScale(values, RAMPS[type], type === 'magnetic');
            }

            // Compiled points first, so field stations are drawn on top
            const ordered = fc.features.slice().sort((a, b) =>
                Number(a.properties.kind.endsWith('field')) - Number(b.properties.kind.endsWith('field')));

            for (const f of ordered) {
                const p = f.properties;
                const type = p.kind.startsWith('gravity') ? 'gravity' : 'magnetic';
                const [lon, lat] = f.geometry.coordinates;
                const latlng = L.latLng(lat, lon);
                let marker;

                if (p.kind.endsWith('compiled')) {
                    marker = L.circleMarker(latlng, {
                        radius: 4, weight: 0.8, color: '#333', opacity: 0.6,
                        fillColor: scales[type] ? scales[type].colour(p.value) : '#999', fillOpacity: 0.9,
                        bubblingMouseEvents: false   // a click opens the popup, not the intensity calculator
                    });
                } else if (type === 'gravity') {
                    // Field stations: neutral, navy outline, no value colouring. Gravity = circle
                    marker = L.circleMarker(latlng, {
                        radius: 4.5, weight: 1.5, color: NAVY, fillColor: '#fff', fillOpacity: 0.95,
                        bubblingMouseEvents: false
                    });
                } else {
                    // Magnetic = square
                    marker = L.marker(latlng, {
                        icon: L.divIcon({ className: 'gm-square', iconSize: [9, 9] }),
                        pane: 'overlayPane',
                        keyboard: false
                    });
                }
                marker.bindPopup(popupHtml(p, type));
                this._groups[type].addLayer(marker);
            }
            this._legend(scales);
        },

        // Fill the legend's colour bars and limits from the loaded data
        _legend(scales) {
            for (const type of ['gravity', 'magnetic']) {
                const s = scales[type];
                const bar = document.getElementById(`gm-${type}-ramp`);
                const labels = document.getElementById(`gm-${type}-range`);
                if (!s || !bar || !labels) continue;
                bar.style.background = `linear-gradient(90deg, ${s.colours.join(', ')})`;
                const parts = [`≤ ${formatValue(s.min)}`];
                if (s.centred) parts.push('0');
                parts.push(`≥ ${formatValue(s.max)}`);
                labels.replaceChildren(...parts.map((text) => {
                    const span = document.createElement('span');
                    span.textContent = text;
                    return span;
                }));
            }
        }
    };

    global.GravMag = GravMag;
    if (typeof map !== 'undefined') GravMag.init(map);
})(window);
