import assert from "node:assert/strict";
import {
  normBearing,
  magToTrue,
  arcSweepDeg,
  computeArcPoints,
  arcLengthNm,
  haversineNm,
  initialBearing,
  type Pt,
} from "../src/lib/weather/flightMath.ts";

console.log("--- Starting DME Arc Math Tests ---");

// Assertion 6: Normalisation and magnetic variation
console.log("Checking normBearing & magToTrue...");
assert.equal(normBearing(-10), 350, "normBearing(-10) must be 350");
assert.equal(normBearing(360), 0, "normBearing(360) must be 0");
assert.equal(normBearing(725), 5, "normBearing(725) must be 5");
assert.equal(normBearing(0), 0, "normBearing(0) must be 0");

const testPos: Pt = { lat: 20, lon: 90 };
assert.equal(magToTrue(359, testPos), 1, "magToTrue(359, {lat:20, lon:90}) must equal 1");

// Assertion 3: Sweeps
console.log("Checking arcSweepDeg...");
assert.equal(arcSweepDeg(90, 180, "cw"), 90, "090->180 CW must be 90");
assert.equal(arcSweepDeg(90, 180, "ccw"), 270, "090->180 CCW must be 270");
assert.equal(arcSweepDeg(350, 10, "cw"), 20, "350->010 CW must be 20");
assert.equal(arcSweepDeg(10, 350, "ccw"), 20, "010->350 CCW must be 20");
assert.equal(arcSweepDeg(90, 90, "cw"), 0, "Equal radials CW must be 0");
assert.equal(arcSweepDeg(90, 90, "ccw"), 0, "Equal radials CCW must be 0");

// Test center (Mumbai airport area)
const center: Pt = { lat: 19.0896, lon: 72.8656 };

// Assertion 1 & 2: Distance and endpoint bearings for radii 0.5, 15, 100 nm
console.log("Checking distances & endpoint bearings across radii...");
for (const r of [0.5, 15, 100]) {
  const pts = computeArcPoints(center, r, 90, 180, "cw");
  assert.ok(pts.length >= 2, `Arc must have at least 2 points for r=${r}`);
  assert.ok(pts.length <= 721, `Arc point count must not exceed 721 for r=${r}`);

  for (let i = 0; i < pts.length; i++) {
    const d = haversineNm(center, pts[i]);
    const distDiff = Math.abs(d - r);
    assert.ok(
      distDiff <= 0.01,
      `Point ${i} distance ${d.toFixed(4)} nm differs from radius ${r} by ${distDiff.toFixed(4)} nm (expected <= 0.01)`
    );
  }

  const startBrg = initialBearing(center, pts[0]);
  const startBrgDiff = Math.abs(normBearing(startBrg - 90));
  assert.ok(
    startBrgDiff <= 0.05 || startBrgDiff >= 359.95,
    `Start bearing ${startBrg.toFixed(3)} differs from 90 by ${startBrgDiff.toFixed(3)}° (expected <= 0.05°)`
  );

  const endBrg = initialBearing(center, pts[pts.length - 1]);
  const endBrgDiff = Math.abs(normBearing(endBrg - 180));
  assert.ok(
    endBrgDiff <= 0.05 || endBrgDiff >= 359.95,
    `End bearing ${endBrg.toFixed(3)} differs from 180 by ${endBrgDiff.toFixed(3)}° (expected <= 0.05°)`
  );
}

// Assertion 4: Polyline length within 0.2% of r * sweep
console.log("Checking polyline length accuracy...");
const r15 = 15;
const sweep90 = 90;
const expectedLen = arcLengthNm(r15, sweep90); // 23.56194...
assert.ok(Math.abs(expectedLen - 23.562) < 0.001, `arcLengthNm expected ~23.562, got ${expectedLen}`);

const pts15 = computeArcPoints(center, r15, 90, 180, "cw");
let polylineLen = 0;
for (let i = 0; i < pts15.length - 1; i++) {
  polylineLen += haversineNm(pts15[i], pts15[i + 1]);
}
const lenDiffPct = (Math.abs(polylineLen - expectedLen) / expectedLen) * 100;
console.log(`Expected length: ${expectedLen.toFixed(4)} nm, Polyline length: ${polylineLen.toFixed(4)} nm, Error: ${lenDiffPct.toFixed(4)}%`);
assert.ok(
  lenDiffPct <= 0.2,
  `Polyline length error ${lenDiffPct.toFixed(3)}% must be <= 0.2%`
);

// Assertion 5: Point count is between 2 and 721
console.log("Checking point count bounds...");
const minPts = computeArcPoints(center, 15, 90, 91, "cw");
assert.ok(minPts.length >= 2, `Min sweep points count: ${minPts.length}`);
const maxPts = computeArcPoints(center, 100, 0, 359.9, "cw");
assert.ok(maxPts.length <= 721, `Max sweep points count: ${maxPts.length} must be <= 721`);

// Assertion 7: For CW arcs, successive bearings from center strictly increase (mod 360 relative to start)
console.log("Checking strictly monotonic bearing progression (CW)...");
const cwCases: Array<{ start: number; end: number }> = [
  { start: 90, end: 180 },
  { start: 350, end: 10 },
  { start: 0, end: 270 },
];

for (const { start, end } of cwCases) {
  const arc = computeArcPoints(center, 15, start, end, "cw");
  let prevOffset = -0.00001;

  for (let i = 0; i < arc.length; i++) {
    const rawBrg = initialBearing(center, arc[i]);
    let offset = normBearing(rawBrg - start);
    if (i === 0 && offset > 359.9) offset = 0;
    assert.ok(
      offset > prevOffset,
      `At index ${i} for ${start}->${end} CW: offset ${offset.toFixed(4)} not > prevOffset ${prevOffset.toFixed(4)}`
    );
    prevOffset = offset;
  }
}

console.log("✅ All DME Arc Math assertions passed successfully!");
