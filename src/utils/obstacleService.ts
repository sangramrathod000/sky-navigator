import type { FpWaypoint } from "@/lib/weather/flightPlan";
import { getApiKeys } from "@/lib/settings/apiKeys";

export interface Obstacle {
  id: string;
  name: string;
  lat: number;
  lng: number;
  elevationMSL: number; // in meters
  heightAGL: number;    // in meters
  type: "natural" | "artificial";
  typeName: string;
}

const TYPE_NAMES: Record<number, string> = {
  0: "Obstacle",
  1: "Chimney",
  2: "Building",
  3: "Wind Turbine",
  4: "Tower",
};

/**
 * Fetches obstacles from OpenAIP within the bounding box of route waypoints (plus a 0.02° buffer).
 * Handles errors silently and returns an empty array on failure.
 */
export async function fetchObstacles(waypoints: FpWaypoint[]): Promise<Obstacle[]> {
  if (waypoints.length === 0) return [];

  const apiKey = getApiKeys().openaipKey || import.meta.env.VITE_OPENAIP_KEY;
  if (!apiKey) {
    console.warn("VITE_OPENAIP_KEY environment variable is not set. Obstacles fetch skipped.");
    return [];
  }

  try {
    // 1. Calculate bounding box of the waypoints
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;

    waypoints.forEach(wp => {
      if (wp.lat < minLat) minLat = wp.lat;
      if (wp.lat > maxLat) maxLat = wp.lat;
      if (wp.lon < minLon) minLon = wp.lon;
      if (wp.lon > maxLon) maxLon = wp.lon;
    });

    // 2. Add 0.02° safety margin buffer
    minLat -= 0.02;
    maxLat += 0.02;
    minLon -= 0.02;
    maxLon += 0.02;

    // West, South, East, North format: minLon,minLat,maxLon,maxLat
    const bboxParam = `${minLon.toFixed(6)},${minLat.toFixed(6)},${maxLon.toFixed(6)},${maxLat.toFixed(6)}`;
    const url = `https://api.core.openaip.net/api/obstacles?bbox=${bboxParam}&apiKey=${apiKey}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "x-openaip-api-key": apiKey,
      },
    });

    if (!response.ok) {
      throw new Error(`OpenAIP HTTP error: ${response.status}`);
    }

    const data = await response.json();
    if (!data || !Array.isArray(data.items)) {
      throw new Error("Invalid response format from OpenAIP obstacles API");
    }

    return data.items.map((item: any) => {
      const id = item._id || Math.random().toString(36).substring(2, 9);
      const lat = item.geometry?.coordinates?.[1] ?? 0;
      const lng = item.geometry?.coordinates?.[0] ?? 0;
      const elevationMSL = item.elevation?.value ?? 0;
      const heightAGL = item.height?.value ?? 0;
      const typeNum = item.type ?? 0;
      const type = typeNum === 0 ? "natural" : "artificial";
      const typeName = TYPE_NAMES[typeNum] || "Obstacle";
      const name = item.name || `${typeName} (${Math.round(elevationMSL * 3.28084)} FT)`;

      return {
        id,
        name,
        lat,
        lng,
        elevationMSL,
        heightAGL,
        type,
        typeName,
      };
    });
  } catch (error) {
    console.error("fetchObstacles error:", error);
    return [];
  }
}
