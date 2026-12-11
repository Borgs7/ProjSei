/**
 * pga-model.js — predicted peak ground acceleration (PGA) for a user-set earthquake.
 *
 * Attenuation relation:
 *   Fukushima, Y. & Tanaka, T. (1990). A new attenuation relation for peak horizontal
 *   acceleration of strong earthquake ground motion in Japan.
 *   Bulletin of the Seismological Society of America, 80(4), 757–783.
 *
 *   log10(PGA) = 0.41·M − log10(R + 0.032·10^(0.41·M)) − 0.0034·R + 1.30
 *
 *   PGA in cm/s², M = magnitude, R in km. Standard deviation σ = 0.21 (log10 units),
 *   so ±1σ is PGA ÷ 10^0.21 to PGA × 10^0.21 (about 1.6× lower or higher).
 *
 * M is the moment magnitude (Mw) the user enters, as reported by PHIVOLCS, used directly.
 * The equation was derived with surface-wave magnitude, which is close to Mw for M 5.0–8.0.
 * Average ground conditions only (no rock/soil factors yet).
 *
 * Here R is the hypocentral distance, sqrt(epicentral² + depth²), with the epicentral
 * distance from the haversine formula. (The paper's R is the shortest distance to the
 * fault rupture; treating the quake as a point is a simplification that gives lower
 * values close to the fault of a large earthquake.)
 *
 * Used for M 5.0–8.0 (the magnitudes the equation was derived from) and up to 300 km
 * from the epicenter. Average ground conditions; no site amplification.
 *
 * Intensity is shown on the PHIVOLCS Earthquake Intensity Scale (PEIS) via pgaToPEIS(),
 * an INTERIM conversion (see below).
 *
 * Plain JavaScript, no DOM: map.html uses window.PGAModel, and the Node unit test
 * (tests/pga-model.test.js) uses require().
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.PGAModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SIGMA_LOG10 = 0.21;
    const SIGMA_FACTOR = Math.pow(10, SIGMA_LOG10);   // ≈ 1.62
    const MAX_DISTANCE_KM = 300;                       // from the epicenter
    const MAGNITUDE = { min: 5.0, max: 8.0 };
    const DEPTH_KM = { min: 0, max: 100 };
    // Epicenters must be in or near the Philippines (catches typos such as 12.1 for 121.0)
    const REGION = { latMin: 0, latMax: 25, lonMin: 112, lonMax: 132 };
    const EARTH_RADIUS_KM = 6371;

    /** PGA (cm/s²) for magnitude M at hypocentral distance R (km). */
    function pga(M, R) {
        const log = 0.41 * M - Math.log10(R + 0.032 * Math.pow(10, 0.41 * M)) - 0.0034 * R + 1.30;
        return Math.pow(10, log);
    }

    /** Great-circle (haversine) distance in km between two lat/lon points. */
    function epicentralKm(lat1, lon1, lat2, lon2) {
        const r = Math.PI / 180;
        const dLat = (lat2 - lat1) * r;
        const dLon = (lon2 - lon1) * r;
        const a = Math.sin(dLat / 2) ** 2
                + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
        return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    /** PGA and its ±1σ range for magnitude M, epicentral distance and depth (km). */
    function pgaAt(M, epiKm, depthKm) {
        const R = Math.sqrt(epiKm * epiKm + depthKm * depthKm);
        const value = pga(M, R);
        return { pga: value, pgaLow: value / SIGMA_FACTOR, pgaHigh: value * SIGMA_FACTOR, hypocentralKm: R };
    }

    /**
     * Prediction at (lat, lon) for scenario { lat, lon, magnitude, depthKm }.
     * Beyond MAX_DISTANCE_KM from the epicenter the equation isn't used: inRange is
     * false and the PGA fields are null.
     */
    function predict(scenario, lat, lon) {
        const epiKm = epicentralKm(scenario.lat, scenario.lon, lat, lon);
        if (epiKm > MAX_DISTANCE_KM) {
            return { inRange: false, epicentralKm: epiKm, hypocentralKm: null, pga: null, pgaLow: null, pgaHigh: null };
        }
        return Object.assign({ inRange: true, epicentralKm: epiKm }, pgaAt(scenario.magnitude, epiKm, scenario.depthKm));
    }

    // ---- PHIVOLCS Earthquake Intensity Scale (PEIS), Intensity I–X ----
    // Names and effects are copied exactly from PHIVOLCS (one entry per bullet on the page):
    // https://www.phivolcs.dost.gov.ph/phivolcs-earthquake-intensity-scale/ (retrieved 2026-12-12).
    // Colours are the map's existing intensity ramp, unchanged. PEIS[0] is Intensity I.
    const PEIS = [
        { numeral: "I", name: "Scarcely Perceptible", color: "#FFFFFF", effects: [
            "Perceptible to people under favorable circumstances.",
            "Delicately balanced objects are disturbed slightly.",
            "Still Water in containers oscillates slowly."
        ] },
        { numeral: "II", name: "Slightly Felt", color: "#BFCCFF", effects: [
            "Felt by few individuals at rest indoors.",
            "Hanging objects swing slightly.",
            "Still Water in containers oscillates noticeably."
        ] },
        { numeral: "III", name: "Weak", color: "#9FD9FF", effects: [
            "Felt by many people indoors, especially on upper floors of buildings. Vibration is felt like one passing of a light truck. Dizziness and nausea are experienced by some people.",
            "Hanging objects swing moderately.",
            "Still water in containers oscillates moderately."
        ] },
        { numeral: "IV", name: "Moderately Strong", color: "#7FFFE6", effects: [
            "Felt generally by people indoors and by some people outdoors. Light sleepers are awakened. Vibration is felt like the passing of a heavy truck.",
            "Hanging objects swing considerably. Dinner, plates, glasses, windows, and doors rattle. Floors and walls of wood-framed buildings creak. Standing motor cars may rock slightly.",
            "Liquids in containers are slightly disturbed. Water in containers oscillates strongly.",
            "Rumbling sound may sometimes be heard."
        ] },
        { numeral: "V", name: "Strong", color: "#7FFF7F", effects: [
            "Generally felt by most people indoors and outdoors. Many sleeping people are awakened. Some are frightened, some run outdoors. Strong shaking and rocking felt throughout the building.",
            "Hanging objects swing violently. Dining utensils clatter and clink; some are broken. Small, light, and unstable objects may fall or overturn. Liquids spill from filled open containers. Standing vehicles rock noticeably.",
            "Shaking of leaves and twigs of trees are noticeable."
        ] },
        { numeral: "VI", name: "Very Strong", color: "#FFFF00", effects: [
            "Many people are frightened; many run outdoors. Some people lose their balance. Motorists feel like driving on flat tires.",
            "Heavy objects or furniture move or may be shifted. Small church bells may ring. Wall plaster may crack. Very old or poorly built houses and human-made structures are slightly damaged, though well-built structures are not affected.",
            "Limited rockfalls and rolling boulders occur in hilly to mountainous areas and escarpments. Trees are noticeably shaken."
        ] },
        { numeral: "VII", name: "Destructive", color: "#FFD27F", effects: [
            "Most people are frightened and run outdoors. People find it difficult to stand on upper floors.",
            "Heavy objects and furniture overturn or topple. Big church bells may ring. Old or poorly-built structures suffer considerable damage. Some well-built structures are slightly damaged. Some cracks may appear on dikes, fish ponds, road surface, or concrete hollow block walls.",
            "Limited liquefaction, lateral spreading, and landslides are observed. Trees are shaken strongly. (Liquefaction is a process in which loose, saturated sand loses strength during an earthquake and behaves like a liquid)."
        ] },
        { numeral: "VIII", name: "Very Destructive", color: "#FFA500", effects: [
            "People are panicky. People find it difficult to stand even outdoors.",
            "Many well-built buildings are considerably damaged. Concrete dikes and foundations of bridges are destroyed by ground settling or toppling. Railway tracks are bent or broken.",
            "Tombstones may be displaced, twisted, or overturned. Utility posts, towers, and monuments may tilt or topple. Water and sewer pipes may be bent, twisted or broken.",
            "Liquefaction and lateral spreading cause human-made structures to sink, tilt, or topple. Numerous landslides and rockfalls occur in mountainous and hilly areas. Boulders are thrown out from their positions, particularly near the epicenter. Fissures and faults rupture may be observed. Trees are violently shaken. Water splashes or slops over dikes or banks of rivers."
        ] },
        { numeral: "IX", name: "Devastating", color: "#FF7F7F", effects: [
            "People are forcibly thrown to ground. Many cry and shake with fear.",
            "Most buildings are totally damaged. Bridges and elevated concrete structures are toppled or destroyed.",
            "Numerous utility posts, towers, and monuments are tilted, toppled, or broken. Water sewer pipes are bent, twisted, or broken.",
            "Landslides and liquefaction with lateral spreadings and sandboils are widespread. The ground is distorted into undulations. Trees are shaken very violently, with some toppled or broken. Boulders are commonly thrown out. River water splashes violently on slops over dikes and banks."
        ] },
        { numeral: "X", name: "Completely Devastating", color: "#FF0000", effects: [
            "Practically all human-made structures are destroyed.",
            "Massive landslides and liquefaction, large-scale subsidence and uplift of landforms, and many ground fissures are observed. Changes in river courses and destructive seiches in large lakes occur. Many trees are toppled, broken, and uprooted."
        ] }
    ];

    /**
     * INTERIM PGA → PEIS conversion, to be replaced when the research group provides one.
     * PEIS is based on observed effects and has no official PGA ranges, so the intensity
     * number is estimated with the Wald et al. (1999) PGA → MMI relation (PGA in cm/s²),
     * rounded, kept between I and X (capped at X), and shown as that PEIS level.
     * Returns { intensity: 1–10, numeral, name, effects: [...], color }.
     */
    function pgaToPEIS(pga) {
        let n = 1;
        if (pga > 0) {
            const log = Math.log10(pga);
            n = Math.round(log <= 1.82 ? 2.20 * log + 1.00 : 3.66 * log - 1.66);
        }
        n = Math.max(1, Math.min(10, n));
        return Object.assign({ intensity: n }, PEIS[n - 1]);
    }

    /**
     * Checks a scenario's numbers against the equation's limits.
     * Returns a list of { field, message } (empty when valid). Missing values are NaN/null.
     */
    function validate(s) {
        const errors = [];
        const num = (v) => typeof v === 'number' && isFinite(v);

        if (!num(s.lat) || !num(s.lon)) {
            errors.push({ field: !num(s.lat) ? 'lat' : 'lon',
                message: 'Set the epicenter: use "Pick on map" or type its latitude and longitude.' });
        } else if (s.lat < REGION.latMin || s.lat > REGION.latMax || s.lon < REGION.lonMin || s.lon > REGION.lonMax) {
            errors.push({ field: (s.lat < REGION.latMin || s.lat > REGION.latMax) ? 'lat' : 'lon',
                message: `The epicenter must be in or near the Philippines (latitude ${REGION.latMin}–${REGION.latMax}°N, longitude ${REGION.lonMin}–${REGION.lonMax}°E).` });
        }

        if (!num(s.magnitude)) {
            errors.push({ field: 'magnitude', message: 'Enter a magnitude between 5.0 and 8.0.' });
        } else if (s.magnitude < MAGNITUDE.min || s.magnitude > MAGNITUDE.max) {
            errors.push({ field: 'magnitude', message: 'Magnitude must be 5.0–8.0; the equation was derived from earthquakes in that range.' });
        } else if (Math.abs(s.magnitude * 10 - Math.round(s.magnitude * 10)) > 1e-6) {
            errors.push({ field: 'magnitude', message: 'Enter the magnitude to one decimal place (e.g. 7.1).' });
        }

        if (!num(s.depthKm)) {
            errors.push({ field: 'depthKm', message: 'Enter a depth between 0 and 100 km.' });
        } else if (s.depthKm < DEPTH_KM.min || s.depthKm > DEPTH_KM.max) {
            errors.push({ field: 'depthKm', message: 'Depth must be 0–100 km.' });
        }
        return errors;
    }

    return {
        SIGMA_LOG10, SIGMA_FACTOR, MAX_DISTANCE_KM, MAGNITUDE, DEPTH_KM, REGION, PEIS,
        pga, pgaAt, epicentralKm, predict, validate, pgaToPEIS
    };
});
