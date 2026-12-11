// Unit test for Frontend/js/pga-model.js (Fukushima & Tanaka 1990).
// Run from the repo root:  node tests/pga-model.test.js
'use strict';
const assert = require('assert');
const PGAModel = require('../Frontend/js/pga-model.js');

// M, epicentral km, depth km -> expected PGA (cm/s²), tolerance ±0.5
const CASES = [
    [7.1, 0, 10, 416.7],
    [7.1, 50, 10, 141.5],
    [7.1, 100, 10, 58.5],
    [6.0, 20, 10, 152.9],
    [6.5, 30, 15, 146.8],
    [8.0, 200, 10, 30.3]
];

let failed = 0;
for (const [M, epi, depth, expected] of CASES) {
    const { pga, pgaLow, pgaHigh } = PGAModel.pgaAt(M, epi, depth);
    const ok = Math.abs(pga - expected) <= 0.5;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  M${M.toFixed(1)}  ${String(epi).padStart(3)} km  depth ${depth} km  ->  `
        + `${pga.toFixed(1)} cm/s² (expected ${expected})  ±1σ ${pgaLow.toFixed(1)}–${pgaHigh.toFixed(1)}`);
}

// ±1σ range is PGA / 10^0.21 to PGA × 10^0.21
const r = PGAModel.pgaAt(7.1, 50, 10);
assert.ok(Math.abs(r.pgaHigh / r.pga - Math.pow(10, 0.21)) < 1e-9);
assert.ok(Math.abs(r.pga / r.pgaLow - Math.pow(10, 0.21)) < 1e-9);

// Haversine: 1° of latitude ≈ 111.2 km
assert.ok(Math.abs(PGAModel.epicentralKm(13, 121, 14, 121) - 111.19) < 0.05);

// predict(): in range up to 300 km from the epicenter, not beyond
const scen = { lat: 13.4251, lon: 121.0220, magnitude: 7.1, depthKm: 10 };
assert.strictEqual(PGAModel.predict(scen, 13.4251, 121.0220).inRange, true);
assert.ok(Math.abs(PGAModel.predict(scen, 13.4251, 121.0220).pga - 416.7) <= 0.5);
assert.strictEqual(PGAModel.predict(scen, 13.4251 + 2.6, 121.0220).inRange, true);    // ~289 km
assert.strictEqual(PGAModel.predict(scen, 13.4251 + 2.8, 121.0220).inRange, false);   // ~311 km
assert.strictEqual(PGAModel.predict(scen, 13.4251 + 2.8, 121.0220).pga, null);

// validate(): limits and messages
const fields = (s) => PGAModel.validate(s).map((e) => e.field);
assert.deepStrictEqual(fields(scen), []);
assert.deepStrictEqual(fields({ ...scen, magnitude: 5.0 }), []);
assert.deepStrictEqual(fields({ ...scen, magnitude: 8.0 }), []);
assert.deepStrictEqual(fields({ ...scen, magnitude: 4.9 }), ['magnitude']);
assert.deepStrictEqual(fields({ ...scen, magnitude: 8.1 }), ['magnitude']);
assert.deepStrictEqual(fields({ ...scen, magnitude: 7.15 }), ['magnitude']);
assert.deepStrictEqual(fields({ ...scen, magnitude: NaN }), ['magnitude']);
assert.deepStrictEqual(fields({ ...scen, depthKm: 0 }), []);
assert.deepStrictEqual(fields({ ...scen, depthKm: 100 }), []);
assert.deepStrictEqual(fields({ ...scen, depthKm: -1 }), ['depthKm']);
assert.deepStrictEqual(fields({ ...scen, depthKm: 101 }), ['depthKm']);
assert.deepStrictEqual(fields({ ...scen, lat: NaN }), ['lat']);
assert.deepStrictEqual(fields({ ...scen, lon: 12.1 }), ['lon']);
assert.match(PGAModel.validate({ ...scen, magnitude: 8.5 })[0].message, /5\.0–8\.0; the equation was derived from earthquakes in that range/);

// PEIS: the ten official PHIVOLCS names, in order
assert.deepStrictEqual(PGAModel.PEIS.map((p) => p.numeral + ' ' + p.name), [
    'I Scarcely Perceptible', 'II Slightly Felt', 'III Weak', 'IV Moderately Strong', 'V Strong',
    'VI Very Strong', 'VII Destructive', 'VIII Very Destructive', 'IX Devastating', 'X Completely Devastating'
]);
assert.ok(PGAModel.PEIS.every((p) => p.effects.length >= 1 && /^#[0-9A-F]{6}$/.test(p.color)));

// pgaToPEIS(): interim Wald (1999) conversion, kept between I and X
const peis = (pga) => PGAModel.pgaToPEIS(pga).numeral;
assert.strictEqual(peis(416.7), 'VIII');      // Calapan M7.1 at the epicenter
assert.strictEqual(peis(141.5), 'VI');        // 50 km
assert.strictEqual(peis(58.5), 'V');          // 100 km
assert.strictEqual(peis(30.3), 'IV');         // M8.0 at 200 km
assert.strictEqual(peis(0), 'I');
assert.strictEqual(peis(0.01), 'I');
assert.strictEqual(peis(1e5), 'X');           // capped at X
assert.strictEqual(PGAModel.pgaToPEIS(416.7).name, 'Very Destructive');
assert.strictEqual(PGAModel.pgaToPEIS(416.7).intensity, 8);
for (let pga = 0.1; pga < 5000; pga *= 1.05) {   // never skips back down as PGA rises
    assert.ok(PGAModel.pgaToPEIS(pga * 1.05).intensity >= PGAModel.pgaToPEIS(pga).intensity);
}
console.log('PEIS: 10 official levels; ' + [416.7, 141.5, 58.5, 30.3].map((v) => `${v} cm/s² -> ${peis(v)} ${PGAModel.pgaToPEIS(v).name}`).join(', '));

if (failed) {
    console.error(`\n${failed} of ${CASES.length} PGA values outside ±0.5`);
    process.exit(1);
}
console.log(`\nAll ${CASES.length} PGA values within ±0.5; range, distance, validation and PEIS checks passed.`);
