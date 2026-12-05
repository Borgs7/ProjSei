// ============================================
// SEISCANPH - CLICK-TO-CALCULATE PREDICTED SHAKING
// A map click shows the predicted shaking at that spot for the scenario set in the
// panel (js/scenario-panel.js): Fukushima & Tanaka (1990) PGA (js/pga-model.js),
// then MMI with Wald et al. (1999). Calculated in the browser, so it works the same
// with or without the backend.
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
// PGA → MMI (Wald et al. 1999) and the MMI table. Shared with the shaking layer
// (js/intensity-surface.js), the results card and the legend colours.
// ============================================
function pgaToMMI(pga) {
    if (!pga || pga <= 0) return 1;
    const logPga = Math.log10(pga);
    return Math.max(1, Math.min(10, Math.round(
        logPga <= 1.82 ? 2.20 * logPga + 1.00 : 3.66 * logPga - 1.66
    )));
}

function getIntensityDescription(mmi) {
    const d = {
        1:  { level: "I — Not Felt",      color: "#FFFFFF", textColor: "#333",  description: "Not felt except by very few under especially favorable conditions." },
        2:  { level: "II — Weak",          color: "#BFCCFF", textColor: "#333",  description: "Felt only by few persons at rest, especially on upper floors." },
        3:  { level: "III — Weak",         color: "#9FD9FF", textColor: "#333",  description: "Felt quite noticeably indoors. Standing motor cars may rock slightly." },
        4:  { level: "IV — Light",         color: "#7FFFE6", textColor: "#333",  description: "Felt indoors by many, outdoors by few. Dishes and windows disturbed." },
        5:  { level: "V — Moderate",       color: "#7FFF7F", textColor: "#333",  description: "Felt by nearly everyone. Some dishes and windows broken. Unstable objects overturned." },
        6:  { level: "VI — Strong",        color: "#FFFF00", textColor: "#333",  description: "Felt by all. Many frightened. Some heavy furniture moved. Slight structural damage." },
        7:  { level: "VII — Very Strong",  color: "#FFD27F", textColor: "#333",  description: "Most people alarmed. Considerable damage to poorly built structures." },
        8:  { level: "VIII — Severe",      color: "#FFA500", textColor: "white", description: "Considerable damage in ordinary buildings. Fall of chimneys and monuments." },
        9:  { level: "IX — Violent",       color: "#FF7F7F", textColor: "white", description: "Considerable damage in specially designed structures. Ground cracked conspicuously." },
        10: { level: "X — Extreme",        color: "#FF0000", textColor: "white", description: "Most masonry and frame structures destroyed. Ground badly cracked." }
    };
    return d[mmi] || d[5];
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

    const mmi = pgaToMMI(p.pga);
    const info = getIntensityDescription(mmi);
    ResultsCard.showResult(latlng, {
        mmi: mmi,
        intensity_level: info.level,
        description: info.description,
        pga: p.pga,
        pgaLow: p.pgaLow,
        pgaHigh: p.pgaHigh,
        distanceKm: p.epicentralKm
    }, scenario);

    console.log(`[F&T 1990] ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)} → PGA ${p.pga.toFixed(1)} cm/s² | ${info.level}`);
}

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
