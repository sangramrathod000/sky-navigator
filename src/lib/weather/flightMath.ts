// Pure flight-planning math: distances, bearings, wind triangle, interpolation.

const R_NM = 3440.065; // earth radius in nautical miles

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;
const norm360 = (deg: number) => ((deg % 360) + 360) % 360;

export interface Pt {
  lat: number;
  lon: number;
}

/** Great-circle distance in nautical miles. */
export function haversineNm(a: Pt, b: Pt): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial great-circle bearing (true degrees, 0..360). */
export function initialBearing(a: Pt, b: Pt): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return norm360(toDeg(Math.atan2(y, x)));
}

/** Rough magnetic variation over India (degrees east). Linear interp by lon. */
export function magVariation(p: Pt): number {
  // ~+0° at 70°E, ~+2° at 90°E in 2024 over Indian subcontinent. Good enough for planning.
  return Math.max(-2, Math.min(3, (p.lon - 70) * 0.1));
}

/** Convert true course to magnetic course. */
export function trueToMag(trueDeg: number, p: Pt): number {
  return norm360(trueDeg - magVariation(p));
}

/**
 * Wind triangle: given true course, true airspeed, wind direction (FROM, true)
 * and wind speed, return ground speed and required true heading.
 */
export function windTriangle(
  trueCourse: number,
  tasKts: number,
  windDirFromTrue: number,
  windSpeedKts: number,
): { groundSpeedKts: number; trueHeading: number; headwindKts: number; crosswindKts: number } {
  // Convention: wind direction is FROM. Wind vector blows TOWARD (dir + 180).
  const wca = Math.asin(
    Math.max(
      -1,
      Math.min(
        1,
        (windSpeedKts / Math.max(1, tasKts)) *
          Math.sin(toRad(windDirFromTrue - trueCourse)),
      ),
    ),
  );
  const heading = norm360(trueCourse + toDeg(wca));
  const gs =
    tasKts * Math.cos(wca) -
    windSpeedKts * Math.cos(toRad(windDirFromTrue - trueCourse));
  const headwind = windSpeedKts * Math.cos(toRad(windDirFromTrue - trueCourse));
  const crosswind = windSpeedKts * Math.sin(toRad(windDirFromTrue - trueCourse));
  return {
    groundSpeedKts: Math.max(1, gs),
    trueHeading: heading,
    headwindKts: headwind,
    crosswindKts: Math.abs(crosswind),
  };
}

/** Interpolate along a great-circle path. f in [0,1]. */
export function interpolate(a: Pt, b: Pt, f: number): Pt {
  const d = haversineNm(a, b) / R_NM; // angular distance
  if (d < 1e-6) return { ...a };
  const lat1 = toRad(a.lat);
  const lon1 = toRad(a.lon);
  const lat2 = toRad(b.lat);
  const lon2 = toRad(b.lon);
  const A = Math.sin((1 - f) * d) / Math.sin(d);
  const B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
  const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
  const z = A * Math.sin(lat1) + B * Math.sin(lat2);
  return {
    lat: toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))),
    lon: toDeg(Math.atan2(y, x)),
  };
}

/** Sample a leg as N points (inclusive endpoints). */
export function sampleLeg(a: Pt, b: Pt, n = 32): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) out.push(interpolate(a, b, i / n));
  return out;
}

export function formatHM(hours: number): string {
  if (!isFinite(hours) || hours < 0) return "—";
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m} min`;
}

/** Great-circle destination from start, true bearing, distance (nm). */
export function destinationPoint(from: Pt, bearingTrueDeg: number, distNm: number): Pt {
  const brg = toRad(bearingTrueDeg);
  const lat1 = toRad(from.lat);
  const lon1 = toRad(from.lon);
  const d = distNm / R_NM;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brg) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: toDeg(lat2), lon: toDeg(lon2) };
}

/** Check if point is inside polygon (ray-casting algorithm). */
export function isPointInPolygon(pt: Pt, poly: Pt[]): boolean {
  if (poly.length < 3) return false;
  const x = pt.lon;
  const y = pt.lat;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lon;
    const yi = poly[i].lat;
    const xj = poly[j].lon;
    const yj = poly[j].lat;
    const intersect = ((yi > y) !== (yj > y))
      && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Check if point is inside a circle of radiusNm. */
export function isPointInCircle(pt: Pt, center: Pt, radiusNm: number): boolean {
  const dist = haversineNm(pt, center);
  return dist <= radiusNm;
}

// ─────────────────────────────────────────────────────────────────────────────
// Aviation DMS (Degrees, Minutes, Seconds) coordinate utilities
// ─────────────────────────────────────────────────────────────────────────────

export interface DmsParts {
  deg: number;
  min: number;
  sec: number;
  hemi: "N" | "S" | "E" | "W";
}

/** Split decimal degrees into DMS components. */
export function splitDMS(val: number, isLat: boolean): DmsParts {
  const hemi: "N" | "S" | "E" | "W" = isLat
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

/** Convert DMS components back to decimal degrees. */
export function dmsToDecimal(
  deg: number,
  min: number,
  sec: number,
  hemi: string,
): number {
  const sign = hemi === "S" || hemi === "W" ? -1 : 1;
  const abs = Math.abs(deg) + Math.abs(min) / 60 + Math.abs(sec) / 3600;
  return sign * abs;
}

/** Format decimal degrees as standard aviation DMS string (e.g. 19°13′23.0″N). */
export function formatDMS(
  val: number,
  isLat: boolean,
  includeSecDecimals = true,
): string {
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

/** Format coordinate pair as standard aviation DMS (e.g. 19°13′23.0″N 072°56′56.7″E). */
export function toDMSPair(lat: number, lon: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "—";
  return `${formatDMS(lat, true)} ${formatDMS(lon, false)}`;
}

/**
 * Robustly parse user input string into decimal degrees.
 * Supports:
 * - DMS: 19°13'23.0"N, 19 13 23 N, 19:13:23N, 191323N
 * - DMM: 19°13.38'N
 * - Decimal: 19.223051, -19.223051, 19.223051 N
 */
export function parseDMSString(input: string, isLat: boolean): number | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Direct numeric decimal?
  const numOnly = Number(trimmed);
  if (!Number.isNaN(numOnly)) {
    return isLat
      ? Math.max(-90, Math.min(90, numOnly))
      : Math.max(-180, Math.min(180, numOnly));
  }

  // Detect hemisphere letter if present
  let hemi: string | null = null;
  const hemiMatch = trimmed.match(/[NSEWnsew]/);
  if (hemiMatch) {
    hemi = hemiMatch[0].toUpperCase();
  } else {
    hemi = isLat ? "N" : "E";
  }

  // Strip hemisphere and extra symbols, leaving numbers, dots, spaces, or colons
  const clean = trimmed
    .replace(/[NSEWnsew]/gi, "")
    .replace(/[°′″'"]/g, " ")
    .trim();

  // Try splitting by space or colon
  const parts = clean.split(/[\s:]+/).filter(Boolean).map(Number);
  if (parts.some((p) => Number.isNaN(p))) return null;

  if (parts.length === 3) {
    // deg, min, sec
    const [d, m, s] = parts;
    const dec = dmsToDecimal(d, m, s, hemi);
    return isLat ? Math.max(-90, Math.min(90, dec)) : Math.max(-180, Math.min(180, dec));
  }

  if (parts.length === 2) {
    // deg, min.decimal
    const [d, m] = parts;
    const dec = (hemi === "S" || hemi === "W" ? -1 : 1) * (d + m / 60);
    return isLat ? Math.max(-90, Math.min(90, dec)) : Math.max(-180, Math.min(180, dec));
  }

  if (parts.length === 1) {
    const d = parts[0];
    const dec = (hemi === "S" || hemi === "W" ? -1 : 1) * d;
    return isLat ? Math.max(-90, Math.min(90, dec)) : Math.max(-180, Math.min(180, dec));
  }

  return null;
}

/** Normalize bearing to [0, 360) degrees. */
export function normBearing(x: number): number {
  return ((x % 360) + 360) % 360;
}

/** Convert magnetic bearing to true bearing at given coordinate using local variation. */
export function magToTrue(magDeg: number, p: Pt): number {
  return normBearing(magDeg + magVariation(p));
}

/** Compute angular sweep in degrees for an arc from start to end radial in direction dir. */
export function arcSweepDeg(
  startTrue: number,
  endTrue: number,
  dir: "cw" | "ccw",
): number {
  const diff = dir === "cw" ? endTrue - startTrue : startTrue - endTrue;
  return normBearing(diff);
}

/** Compute polyline vertices along a DME arc from start radial to end radial. */
export function computeArcPoints(
  center: Pt,
  radiusNm: number,
  startTrue: number,
  endTrue: number,
  dir: "cw" | "ccw",
): Pt[] {
  const sweep = arcSweepDeg(startTrue, endTrue, dir);
  if (sweep < 0.0001) {
    const p = destinationPoint(center, startTrue, radiusNm);
    return [
      { lat: Math.round(p.lat * 1e6) / 1e6, lon: Math.round(p.lon * 1e6) / 1e6 },
    ];
  }

  // Step clamp(2*acos(1 - 0.005/radiusNm) in degrees, 0.5, 5)
  const cosArg = Math.max(-1, Math.min(1, 1 - 0.005 / Math.max(0.001, radiusNm)));
  const stepDeg = Math.max(0.5, Math.min(5, toDeg(2 * Math.acos(cosArg))));

  const n = Math.max(1, Math.min(720, Math.ceil(sweep / stepDeg)));
  const pts: Pt[] = [];

  for (let i = 0; i <= n; i++) {
    let brg: number;
    if (i === 0) {
      brg = normBearing(startTrue);
    } else if (i === n) {
      brg = normBearing(endTrue);
    } else {
      const offset = (sweep * i) / n;
      brg = normBearing(dir === "cw" ? startTrue + offset : startTrue - offset);
    }

    const pt = destinationPoint(center, brg, radiusNm);
    pts.push({
      lat: Math.round(pt.lat * 1e6) / 1e6,
      lon: Math.round(pt.lon * 1e6) / 1e6,
    });
  }

  return pts;
}

/** Great-circle arc length in nautical miles for radius and sweep angle. */
export function arcLengthNm(radiusNm: number, sweepDeg: number): number {
  return radiusNm * toRad(sweepDeg);
}


