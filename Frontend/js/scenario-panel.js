/**
 * scenario-panel.js — the "Earthquake scenario" form at the top of the map side panel.
 *
 * The user sets the epicenter ("Pick on map" or latitude/longitude), magnitude and
 * depth, then presses Calculate. The scenario is checked against the equation's limits
 * (js/pga-model.js), then the map shows:
 *   - the predicted shaking surface (js/intensity-surface.js, layer row "pga")
 *   - the epicenter star (layer row "epicenter")
 * and clicks on the map give predicted shaking for that spot (js/click-calculator.js).
 *
 * Pick mode: while it's on, the next map click sets the epicenter. The other map-click
 * handlers (nearest-fault.js, click-calculator.js) check ScenarioPanel.isPicking() and
 * ignore that click.
 *
 * Loaded after map.js and click-calculator.js.
 */
(function (global) {
    'use strict';
    if (typeof map === 'undefined') return;

    const CALAPAN_EXAMPLE = { lat: '13.4251', lon: '121.0220', magnitude: '7.1', depthKm: '10' };
    const STAR_SVG = '<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" fill="#B4111A" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    const PICK_TEXT = 'Click the map to set the epicenter · Esc to cancel';
    const phone = global.matchMedia('(max-width: 820px)');
    const reducedMotion = global.matchMedia('(prefers-reduced-motion: reduce)');

    const $ = (id) => document.getElementById(id);
    const form = $('scn-form');
    const fields = { lat: $('scn-lat'), lon: $('scn-lon'), magnitude: $('scn-mag'), depthKm: $('scn-depth') };
    const pickBtn = $('scn-pick');
    const errorBox = $('scn-error');
    const statusEl = $('scn-status');
    const toast = $('map-toast');

    let current = null;      // the scenario shown on the map
    let picking = false;
    let surface = null;
    let marker = null;
    let showingErrors = false;

    const fmt = (s) => `Mw ${s.magnitude.toFixed(1)} · ${s.depthKm} km deep · ${s.lat.toFixed(4)}°N, ${s.lon.toFixed(4)}°E`;

    function readForm() {
        const n = (el) => (el.value.trim() === '' || el.validity.badInput) ? NaN : Number(el.value);
        return { lat: n(fields.lat), lon: n(fields.lon), magnitude: n(fields.magnitude), depthKm: n(fields.depthKm) };
    }

    function showErrors(errors) {
        showingErrors = errors.length > 0;
        const bad = new Set(errors.map((e) => e.field));
        Object.entries(fields).forEach(([key, el]) => el.setAttribute('aria-invalid', bad.has(key)));
        errorBox.replaceChildren(...[...new Set(errors.map((e) => e.message))].map((text) => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
        }));
        errorBox.hidden = !showingErrors;
    }

    function updateStatus() {
        if (!current) {
            statusEl.textContent = 'Fill in the earthquake, then press Calculate.';
            return;
        }
        const s = readForm();
        const changed = ['lat', 'lon', 'magnitude', 'depthKm'].some((k) => s[k] !== current[k]);
        statusEl.textContent = 'On the map: ' + fmt(current) + (changed ? ' — press Calculate to update.' : '');
    }

    // ---- Toast on the map (shared with js/map-ui.js) ----
    function showToast(text) {
        toast.textContent = text;
        toast.hidden = false;
    }
    function hideToast(text) {
        if (toast.textContent === text) toast.hidden = true;
    }

    // ---- Pick on map ----
    function setPicking(on) {
        picking = on;
        pickBtn.setAttribute('aria-pressed', on);
        pickBtn.querySelector('span').textContent = on ? 'Click the map…' : 'Pick on map';
        map.getContainer().classList.toggle('is-picking', on);
        if (on) {
            showToast(PICK_TEXT);
            // Phones: the map is above the panel — bring it into view
            if (phone.matches) global.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        } else {
            hideToast(PICK_TEXT);
        }
    }

    pickBtn.addEventListener('click', () => setPicking(!picking));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && picking) setPicking(false);
    });

    map.on('click', (e) => {
        if (!picking) return;
        fields.lat.value = e.latlng.lat.toFixed(4);
        fields.lon.value = e.latlng.lng.toFixed(4);
        // End pick mode after ALL click handlers have seen this click (they skip it while
        // isPicking() is true); Leaflet calls them one after another in the same task.
        setTimeout(() => setPicking(false), 0);

        // Calculate right away if magnitude and depth are filled in; otherwise say what's missing
        const errors = calculate();
        if (errors.length) {
            const epicenterOk = !errors.some((x) => x.field === 'lat' || x.field === 'lon');
            const text = (epicenterOk ? 'Epicenter set. ' : '') + errors[0].message;
            setTimeout(() => {   // after the pick-mode toast is hidden
                showToast(text);
                setTimeout(() => hideToast(text), 6000);
            }, 0);
            if (!phone.matches) fields[errors[0].field].focus({ preventScroll: true });
        }
    });

    // ---- Calculate ----
    function calculate() {
        const s = readForm();
        const errors = PGAModel.validate(s);
        showErrors(errors);
        if (errors.length) return errors;

        const moved = !current || current.lat !== s.lat || current.lon !== s.lon;
        current = s;
        draw(s, moved);
        updateStatus();
        return [];
    }

    function popupHtml(s) {
        return `<div class="map-popup"><h3>Mw ${s.magnitude.toFixed(1)} earthquake</h3>`
            + `<p><strong>Epicenter:</strong> ${s.lat.toFixed(4)}°N, ${s.lon.toFixed(4)}°E</p>`
            + `<p><strong>Depth:</strong> ${s.depthKm} km</p>`
            + '<p>Predicted (theoretical) scenario, not a forecast.</p></div>';
    }

    function draw(s, moved) {
        if (!surface) {
            surface = IntensitySurface.create();
            marker = L.marker([s.lat, s.lon], {
                icon: L.divIcon({ className: 'epicenter-marker', html: STAR_SVG, iconSize: [28, 28], iconAnchor: [14, 14] }),
                alt: 'Epicenter',
                title: 'Epicenter'
            }).bindPopup('');
            surface.setScenario(s);
            LayerPanel.register('pga', surface);
            LayerPanel.register('epicenter', marker);
        }
        surface.setScenario(s);
        marker.setLatLng([s.lat, s.lon]).setPopupContent(popupHtml(s));
        LayerPanel.show('pga');
        LayerPanel.show('epicenter');

        // New epicenter: show the whole 300 km area. Same epicenter, new magnitude or depth:
        // keep the view (e.g. comparing magnitudes for one town).
        if (moved) {
            const bounds = IntensitySurface.rangeBounds(s);
            if (reducedMotion.matches) map.fitBounds(bounds);
            else map.flyToBounds(bounds, { duration: 0.8 });
        }
        if (phone.matches) global.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });

        // An open results card switches to the new scenario
        const open = ResultsCard.currentLatLng();
        if (open && typeof showPredictedShaking === 'function') showPredictedShaking(open);
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        setPicking(false);
        const errors = calculate();
        if (errors.length) fields[errors[0].field].focus();
    });

    $('scn-example').addEventListener('click', () => {
        Object.entries(CALAPAN_EXAMPLE).forEach(([key, value]) => { fields[key].value = value; });
        showErrors([]);
        updateStatus();
    });

    Object.values(fields).forEach((el) => {
        el.addEventListener('input', updateStatus);
        // After a failed Calculate, re-check as fields are corrected
        el.addEventListener('change', () => { if (showingErrors) showErrors(PGAModel.validate(readForm())); });
    });

    updateStatus();

    global.ScenarioPanel = {
        current: () => current,
        isPicking: () => picking
    };
})(window);
