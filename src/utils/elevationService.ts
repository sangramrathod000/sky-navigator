import { haversineNm } from "@/lib/weather/flightMath";
import type { FpWaypoint } from "@/lib/weather/flightPlan";

export interface ElevationPoint {
  lat: number;
  lng: number;
  elevation: number; // in meters
}

/**
 * Interpolates up to maxSamples points along the route legs proportionally
 * to stay within lightweight limits.
 */
export function sampleRoute(waypoints: FpWaypoint[], maxSamples: number = 40): { lat: number; lng: number }[] {
  if (waypoints.length === 0) return [];
  if (waypoints.length === 1) return [{ lat: waypoints[0].lat, lng: waypoints[0].lon }];

  // 1. Calculate cumulative distance along waypoints
  const dists: number[] = [0];
  let totalDist = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = haversineNm(waypoints[i], waypoints[i + 1]);
    totalDist += d;
    dists.push(totalDist);
  }

  if (totalDist === 0) {
    return [{ lat: waypoints[0].lat, lng: waypoints[0].lon }];
  }

  const samples: { lat: number; lng: number }[] = [];
  const step = totalDist / (maxSamples - 1);

  for (let s = 0; s < maxSamples; s++) {
    const targetDist = s * step;

    // Find the leg where targetDist falls
    let legIdx = 0;
    while (legIdx < waypoints.length - 2 && dists[legIdx + 1] < targetDist) {
      legIdx++;
    }

    const fromWp = waypoints[legIdx];
    const toWp = waypoints[legIdx + 1];
    const legStartDist = dists[legIdx];
    const legEndDist = dists[legIdx + 1];
    const legLen = legEndDist - legStartDist;

    let t = 0;
    if (legLen > 0) {
      t = (targetDist - legStartDist) / legLen;
    }

    // Linear interpolation
    const lat = fromWp.lat + t * (toWp.lat - fromWp.lat);
    const lng = fromWp.lon + t * (toWp.lon - fromWp.lon);
    samples.push({ lat, lng });
  }

  return samples;
}

/**
 * Fetches terrain elevation profile along the active route.
 * Handles errors silently and returns an empty array on failure.
 */
export async function fetchElevationProfile(waypoints: FpWaypoint[]): Promise<ElevationPoint[]> {
  if (waypoints.length < 2) return [];

  try {
    const sampled = sampleRoute(waypoints, 40);
    const locations = sampled.map(p => ({
      latitude: p.lat,
      longitude: p.lng
    }));

    const response = await fetch("https://api.open-elevation.com/api/v1/lookup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ locations })
    });

    if (!response.ok) {
      throw new Error(`Open-Elevation HTTP error: ${response.status}`);
    }

    const data = await response.json();
    if (!data || !Array.isArray(data.results)) {
      throw new Error("Invalid response format from Open-Elevation");
    }

    return data.results.map((res: { latitude: number; longitude: number; elevation: number }) => ({
      lat: res.latitude,
      lng: res.longitude,
      elevation: res.elevation
    }));
  } catch (error) {
    console.error("fetchElevationProfile error:", error);
    return [];
  }
}
