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

if (failed) {
    console.error(`\n${failed} of ${CASES.length} PGA values outside ±0.5`);
    process.exit(1);
}
console.log(`\nAll ${CASES.length} PGA values within ±0.5; range, distance and validation checks passed.`);
