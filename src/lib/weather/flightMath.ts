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

