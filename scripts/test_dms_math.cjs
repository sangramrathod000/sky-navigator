const assert = require('assert');

// Test DMS math functions directly
function splitDMS(val, isLat) {
  const hemi = isLat
    ? val >= 0 ? "N" : "S"
    : val >= 0 ? "E" : "W";
  const abs = Math.abs(val);
  let deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  let min = Math.floor(minFloat);
  let sec = Math.round((minFloat - min) * 60 * 10) / 10;
  if (sec >= 60) {
    sec = 0;
    min += 1;
  }
  if (min >= 60) {
    min = 0;
    deg += 1;
  }
  return { deg, min, sec, hemi };
}

function dmsToDecimal(deg, min, sec, hemi) {
  const sign = hemi === "S" || hemi === "W" ? -1 : 1;
  const abs = Math.abs(deg) + Math.abs(min) / 60 + Math.abs(sec) / 3600;
  return sign * abs;
}

function formatDMS(val, isLat, includeSecDecimals = true) {
  if (!Number.isFinite(val)) return "—";
  const { deg, min, sec, hemi } = splitDMS(val, isLat);
  const padDeg = isLat ? 2 : 3;
  const degStr = String(deg).padStart(padDeg, "0");
  const minStr = String(min).padStart(2, "0");
  const secStr = includeSecDecimals
    ? sec.toFixed(1).padStart(4, "0")
    : String(Math.round(sec)).padStart(2, "0");
  return `${degStr}°${minStr}′${secStr}″${hemi}`;
}

function toDMSPair(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "—";
  return `${formatDMS(lat, true)} ${formatDMS(lon, false)}`;
}

function parseDMSString(input, isLat) {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const numOnly = Number(trimmed);
  if (!Number.isNaN(numOnly)) {
    return isLat
      ? Math.max(-90, Math.min(90, numOnly))
      : Math.max(-180, Math.min(180, numOnly));
  }

  let hemi = null;
  const hemiMatch = trimmed.match(/[NSEWnsew]/);
  if (hemiMatch) {
    hemi = hemiMatch[0].toUpperCase();
  } else {
    hemi = isLat ? "N" : "E";
  }

  const clean = trimmed
    .replace(/[NSEWnsew]/gi, "")
    .replace(/[°′″'"]/g, " ")
    .trim();

  const parts = clean.split(/[\s:]+/).filter(Boolean).map(Number);
  if (parts.some((p) => Number.isNaN(p))) return null;

  if (parts.length === 3) {
    const [d, m, s] = parts;
    const dec = dmsToDecimal(d, m, s, hemi);
    return isLat ? Math.max(-90, Math.min(90, dec)) : Math.max(-180, Math.min(180, dec));
  }
  if (parts.length === 2) {
    const [d, m] = parts;
    const dec = (hemi === "S" || hemi === "W" ? -1 : 1) * (d + m / 60);
    return isLat ? Math.max(-90, Math.min(90, dec)) : Math.max(-180, Math.min(180, dec));
  }
  return null;
}

console.log("Running DMS Math Tests...");

// Test 1: Mumbai AIIMS Coords from screenshot (19.223051, 72.949081)
const latDms = formatDMS(19.223051, true);
console.log("Lat 19.223051 ->", latDms);
assert.strictEqual(latDms, "19°13′23.0″N");

const lonDms = formatDMS(72.949081, false);
console.log("Lon 72.949081 ->", lonDms);
assert.strictEqual(lonDms, "072°56′56.7″E");

const pair = toDMSPair(19.223051, 72.949081);
console.log("Pair ->", pair);
assert.strictEqual(pair, "19°13′23.0″N 072°56′56.7″E");

// Test 2: Negative coordinates (Southern / Western hemisphere)
const sLat = formatDMS(-33.8688, true);
assert.strictEqual(sLat, "33°52′07.7″S");

const wLon = formatDMS(-122.4194, false);
assert.strictEqual(wLon, "122°25′09.8″W");

// Test 3: Round-trip conversion (DD -> splitDMS -> dmsToDecimal)
const split = splitDMS(19.223051, true);
const decBack = dmsToDecimal(split.deg, split.min, split.sec, split.hemi);
assert.ok(Math.abs(decBack - 19.223051) < 0.0001, "Round trip conversion within tolerance");

// Test 4: Parse DMS strings
const parsed1 = parseDMSString("19°13'23.0\"N", true);
assert.ok(Math.abs(parsed1 - 19.22305) < 0.001);

const parsed2 = parseDMSString("072°56'56.7\"E", false);
assert.ok(Math.abs(parsed2 - 72.94908) < 0.001);

const parsed3 = parseDMSString("19 13 23 N", true);
assert.ok(Math.abs(parsed3 - 19.22305) < 0.001);

const parsedDec = parseDMSString("19.223051", true);
assert.strictEqual(parsedDec, 19.223051);

console.log("All DMS Math Tests PASSED successfully!");
