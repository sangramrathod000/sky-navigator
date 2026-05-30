import { haversineNm, type Pt } from "./flightMath";
import type { FpWaypoint } from "./flightPlan";

/** Waypoints from current position through the remaining route (for dynamic wind updates). */
export function remainingRouteLegs(pos: Pt, waypoints: FpWaypoint[]): Pt[] {
  if (!waypoints.length) return [{ ...pos }];
  let bestIdx = 0;
  let bestD = Infinity;
  waypoints.forEach((w, i) => {
    const d = haversineNm(pos, w);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  });
  const tail = waypoints.slice(bestIdx);
  const coords = tail.map((w) => ({ lat: w.lat, lon: w.lon }));
  if (haversineNm(pos, coords[0]) < 2) return [{ ...pos }, ...coords.slice(1)];
  return [{ ...pos }, ...coords];
}

export function cbRiskFromStability(cape: number, liftedIndex: number): "low" | "moderate" | "high" {
  if (cape > 2500 || liftedIndex < -4) return "high";
  if (cape > 1000 || liftedIndex < -2) return "moderate";
  return "low";
}
