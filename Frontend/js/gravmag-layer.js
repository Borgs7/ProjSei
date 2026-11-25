/**
 * gravmag-layer.js — gravity & magnetic survey layers (map.html), LIMITED public version.
 *
 * Provisional research data (RWG, UP NIGS). The site only ever loads the limited
 * export data/gravmag_public.geojson (made by Backend/scripts/export_gravmag_public.py):
 * locations rounded to ~1 km, and compiled anomalies as relative levels 1–5 only —
 * no exact station locations and no values. It is a static file, so this works the
 * same offline and on GitHub Pages; it never calls the backend API.
 *
 *   • Two layers, each with its own toggle (OFF by default):
 *       Gravity = circles, Magnetic = squares.
 *   • Field-survey points: white with a navy outline (location only).
 *     Compilation points: filled by level, 1 (low) … 5 (high).
 *   • The file is loaded the first time either layer is switched on.
 *   • Survey points draw above the PGA shading and fault lines, below place names,
 *     the epicenter and popups. Clicking a point opens its popup; clicking anywhere
 *     else still runs the shaking calculator.
 */
(function (global) {
    'use strict';

    const DATA_URL = 'data/gravmag_public.geojson';
    const NAVY = '#002460';
    const NOTICE = 'Provisional research data (RWG, UP NIGS). Locations are approximate (~1 km).';

    // Compilation points: level 1 (low) … 5 (high). Relative only — no values or units.
    const LEVEL_COLOURS = {
        gravity: ['#7FCDBB', '#41B6C4', '#1D91C0', '#225EA8', '#0C2C84'],   // teal → navy (like YlGnBu)
        magnetic: ['#FA9FB5', '#F768A1', '#DD3497', '#AE017E', '#7A0177']   // pink → purple (like RdPu)
    };
    const KIND_LABEL = { gravity: 'Gravity', magnetic: 'Magnetic' };
    const SOURCE_LABEL = { 'field survey': 'Field survey', compilation: 'Compilation' };

    // Two panes so field-survey points are always drawn above compilation points.
    // Both sit above the hazard layers (PGA shading, faults: 400) and below place
    // names (450), markers such as the epicenter (600) and popups (700).
    const PANE = { compilation: ['gravmagCompiled', 420], 'field survey': ['gravmagField', 430] };

    const CIRCLE_RADIUS = 5;
    const SQUARE_SIZE = 9;

    function esc(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function popupHtml(p) {
        const rows = [['Source', SOURCE_LABEL[p.source] || p.source], ['Area', p.area]];
        if (p.source === 'compilation') rows.push(['Anomaly', `Level ${p.level} of 5 (relative)`]);
        else if (p.year) rows.push(['Year', p.year]);
        return `
            <div class="map-popup gm-popup">
                <h3>${esc(KIND_LABEL[p.kind] || p.kind)} survey point</h3>
                <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
                <p class="gm-notice">${esc(NOTICE)}</p>
            </div>`;
    }

    // Square marker for magnetic points (Leaflet has no square vector marker)
    function squareIcon(fill, field) {
        return L.divIcon({
            className: 'gm-sq' + (field ? ' gm-sq-field' : ''),
            html: `<span style="background:${fill}"></span>`,
            iconSize: [SQUARE_SIZE, SQUARE_SIZE]
        });
    }

    function makeMarker(f) {
        const p = f.properties;
        const [lon, lat] = f.geometry.coordinates;
        const field = p.source !== 'compilation';
        const fill = field ? '#fff' : LEVEL_COLOURS[p.kind][p.level - 1];
        const pane = PANE[field ? 'field survey' : 'compilation'][0];

        if (p.kind === 'magnetic') {
            return L.marker([lat, lon], { icon: squareIcon(fill, field), pane, keyboard: false });
        }
        return L.circleMarker([lat, lon], {
            pane,
            radius: CIRCLE_RADIUS,
            color: field ? NAVY : '#fff',
            weight: field ? 1.5 : 1,
            opacity: 1,
            fillColor: fill,
            fillOpacity: 1,
            bubblingMouseEvents: false   // a click opens the popup, not the shaking calculator
        });
    }

    // Legend swatches drawn from the same colours as the map
    function swatch(kind, fill, stroke, width) {
        const shape = kind === 'magnetic'
            ? `<rect x="2.5" y="2.5" width="9" height="9" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
            : `<circle cx="7" cy="7" r="5" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
        return `<svg class="gm-swatch" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${shape}</svg>`;
    }

    function buildLegend() {
        const box = document.getElementById('gravmag-legend-items');
        if (!box) return;
        box.innerHTML = ['gravity', 'magnetic'].map((kind) => `
            <p class="gm-leg-kind">${KIND_LABEL[kind]} (${kind === 'magnetic' ? 'squares' : 'circles'})</p>
            <div class="lk">${swatch(kind, '#fff', NAVY, 1.6)}Field survey station (location only)</div>
            <div class="lk gm-levels">
                <span class="gm-level-swatches">${LEVEL_COLOURS[kind].map((c, i) =>
                    `<span title="Level ${i + 1}">${swatch(kind, c, '#fff', 1)}</span>`).join('')}</span>
                Compiled anomaly: level 1 (low) … level 5 (high)
            </div>`).join('');
    }

    const GravMag = {
        _map: null,
        _groups: null,
        _loading: null,

        init(map) {
            this._map = map;
            Object.values(PANE).forEach(([name, z]) => {
                map.createPane(name);
                map.getPane(name).style.zIndex = z;
            });

            this._groups = { gravity: L.layerGroup(), magnetic: L.layerGroup() };
            // Load the file the first time either layer is switched on
            Object.values(this._groups).forEach((group) => group.on('add', () => this._load()));
            // Always available (a static public file): rows enabled, both OFF
            LayerPanel.register('gravity', this._groups.gravity);
            LayerPanel.register('magnetic', this._groups.magnetic);
            buildLegend();
        },

        _load() {
            if (this._loading) return this._loading;
            this._loading = fetch(DATA_URL)
                .then((response) => {
                    if (!response.ok) throw new Error(`Failed to load ${DATA_URL}: ${response.status}`);
                    return response.json();
                })
                .then((fc) => {
                    // Compilation points first, so field-survey points end up on top within a kind too
                    const ordered = fc.features.slice().sort((a, b) =>
                        Number(a.properties.source !== 'compilation') - Number(b.properties.source !== 'compilation'));
                    for (const f of ordered) {
                        const group = this._groups[f.properties.kind];
                        if (group) group.addLayer(makeMarker(f).bindPopup(popupHtml(f.properties)));
                    }
                    console.log(`✓ Survey points loaded (${fc.features.length})`);
                })
                .catch((error) => {
                    console.warn('Survey layers not loaded:', error.message);
                    Object.entries(this._groups).forEach(([id, group]) => {
                        this._map.removeLayer(group);
                        LayerPanel.fail(id, error.message);
                    });
                });
            return this._loading;
        }
    };

    global.GravMag = GravMag;
    if (typeof map !== 'undefined') GravMag.init(map);
})(window);
