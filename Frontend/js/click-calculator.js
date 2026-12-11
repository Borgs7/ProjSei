// ============================================
// SEISCANPH - CLICK-TO-CALCULATE PREDICTED SHAKING
// A map click shows the predicted shaking at that spot for the scenario set in the
// panel (js/scenario-panel.js): Fukushima & Tanaka (1990) PGA, then the PHIVOLCS
// Earthquake Intensity Scale (PEIS) level via the interim Wald et al. (1999) conversion
// (both in js/pga-model.js). Calculated in the browser, so it works the same with or
// without the backend.
// The backend (when running) is still used for the nearest-fault lookup.
// ============================================

const API_BASE = 'http://localhost:8000';
let apiConnected = false;   // read by js/nearest-fault.js

// ============================================
// API CONNECTION CHECK (nearest-fault lookups)
// ============================================
async function checkAPIConnection() {
    const statusEl = document.getElementById('api-status');
    const infoPanel = document.getElementById('map-info');

    try {
        const response = await fetch(`${API_BASE}/health`);
        const data = await response.json();

        if (data.status === 'healthy') {
            apiConnected = true;

            // Update top-bar status (dot + label)
            statusEl.className = 'api-status connected';
            statusEl.querySelector('.status-text').textContent = 'Live data';

            // Update panel data status (Layers tab)
            if (infoPanel) {
                infoPanel.innerHTML = `
                    <span class="status-ok">Connected to PostGIS</span> · nearest faults come from the database.
                    Predicted shaking is calculated in your browser.
                `;
            }
            console.log('✓ API connected');
        } else {
            throw new Error(data.error || 'Unhealthy');
        }
    } catch (error) {
        apiConnected = false;

        statusEl.className = 'api-status disconnected';
        statusEl.querySelector('.status-text').textContent = 'Offline data';

        if (infoPanel) {
            infoPanel.innerHTML = `
                <span class="status-warn">Offline data</span> · nearest faults use the bundled fault map.
                Predicted shaking is calculated in your browser.
            `;
        }
        console.info('API offline. To use live data, run the backend: uvicorn main:app --reload');
    }
}

// ============================================
// PREDICTED SHAKING AT A POINT → results card
// Also called by js/scenario-panel.js when a new scenario is calculated while the
// card is open.
// ============================================
function showPredictedShaking(latlng) {
    // nearest-fault.js may already have opened the card for this same click
    ResultsCard.open(latlng);

    const scenario = window.ScenarioPanel && ScenarioPanel.current();
    if (!scenario) {
        ResultsCard.showMessage(latlng, 'No earthquake set',
            'Set the epicenter, magnitude and depth under "Earthquake scenario" in the panel, then press Calculate.',
            null);
        return;
    }

    const p = PGAModel.predict(scenario, latlng.lat, latlng.lng);
    if (!p.inRange) {
        ResultsCard.showMessage(latlng, 'Outside the equation\'s range (300 km)',
            `Fukushima & Tanaka (1990) is used only up to ${PGAModel.MAX_DISTANCE_KM} km from the epicenter, so there is no prediction for this spot.`,
            p.epicentralKm);
        return;
    }

    const peis = PGAModel.pgaToPEIS(p.pga);
    ResultsCard.showResult(latlng, {
        peis: peis,
        pga: p.pga,
        pgaLow: p.pgaLow,
        pgaHigh: p.pgaHigh,
        distanceKm: p.epicentralKm
    }, scenario);

    console.log(`[F&T 1990] ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)} → PGA ${p.pga.toFixed(1)} cm/s² | PEIS ${peis.numeral} ${peis.name} (approximate)`);
}

// ============================================
// LEGEND: PEIS level names, from the official PHIVOLCS text in js/pga-model.js
// ============================================
(function fillPeisLegend() {
    const list = document.getElementById('peis-legend');
    if (!list) return;
    list.replaceChildren(...PGAModel.PEIS.map((level) => {
        const li = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'peis-sw';
        swatch.style.background = level.color;
        const num = document.createElement('b');
        num.textContent = level.numeral;
        li.append(swatch, num, ' ' + level.name);
        return li;
    }));
})();

// ============================================
// MAIN CLICK HANDLER
// ============================================
if (typeof map === 'undefined') {
    console.error('Map not initialized');
} else {
    checkAPIConnection();
    // NOTE: do NOT call map.off('click') here — it would remove the NearestFault
    // handler registered in map.js. One click is meant to trigger BOTH features.
    map.on('click', (e) => {
        // While "Pick on map" is on, the click sets the epicenter instead (js/scenario-panel.js)
        if (window.ScenarioPanel && ScenarioPanel.isPicking()) return;
        showPredictedShaking(e.latlng);
    });
    console.log('✓ SeiScanPH click calculator ready');
}
