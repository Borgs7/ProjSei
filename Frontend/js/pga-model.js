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
 * Here R is the hypocentral distance, sqrt(epicentral² + depth²), with the epicentral
 * distance from the haversine formula. (The paper's R is the shortest distance to the
 * fault rupture; treating the quake as a point is a simplification that gives lower
 * values close to the fault of a large earthquake.)
 *
 * Used for M 5.0–8.0 (the magnitudes the equation was derived from) and up to 300 km
 * from the epicenter. Average ground conditions; no site amplification.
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
        SIGMA_LOG10, SIGMA_FACTOR, MAX_DISTANCE_KM, MAGNITUDE, DEPTH_KM, REGION,
        pga, pgaAt, epicentralKm, predict, validate
    };
});
