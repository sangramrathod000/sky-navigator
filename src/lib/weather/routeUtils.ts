import { haversineNm, type Pt } from "./flightMath";
import type { FpWaypoint } from "./flightPlan";

/** Position followed by route targets from the nearest forward route leg. */
export function remainingRouteLegs(pos: Pt, waypoints: FpWaypoint[], minimumLegIndex = 0): {
  points: Pt[];
  startLegIndex: number;
} {
  if (waypoints.length < 2) return { points: [{ ...pos }], startLegIndex: 0 };

  const referenceLat = (pos.lat * Math.PI) / 180;
  const project = (point: Pt) => ({ x: point.lon * Math.cos(referenceLat), y: point.lat });
  const p = project(pos);
  let bestLegIndex = Math.min(minimumLegIndex, waypoints.length - 2);
  let bestDistance = Infinity;

  for (let i = bestLegIndex; i < waypoints.length - 1; i++) {
    const a = project(waypoints[i]);
    const b = project(waypoints[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
    const projected: Pt = {
      lat: waypoints[i].lat + (waypoints[i + 1].lat - waypoints[i].lat) * fraction,
      lon: waypoints[i].lon + (waypoints[i + 1].lon - waypoints[i].lon) * fraction,
    };
    const distance = haversineNm(pos, projected);
    // On a waypoint tie, advance to the next leg instead of pointing back.
    if (distance < bestDistance - 0.01 || Math.abs(distance - bestDistance) <= 0.01) {
      bestDistance = distance;
      bestLegIndex = i;
    }
  }

  return {
    points: [{ ...pos }, ...waypoints.slice(bestLegIndex + 1).map(({ lat, lon }) => ({ lat, lon }))],
    startLegIndex: bestLegIndex,
  };
}

export function cbRiskFromStability(cape: number | null, liftedIndex: number | null): "unknown" | "low" | "moderate" | "high" {
  if (cape == null || liftedIndex == null) return "unknown";
  if (cape > 2500 || liftedIndex < -4) return "high";
  if (cape > 1000 || liftedIndex < -2) return "moderate";
  return "low";
}
