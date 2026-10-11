import type { ElevationPoint } from "./elevationService";
import type { Obstacle } from "./obstacleService";

export interface ObstructionResult {
  lat: number;
  lng: number;
  elevationMSL: number; // in meters
  heightAGL: number;    // in meters
  type: "terrain" | "obstacle";
  label: string;
  detail: string;
  elevationMSLFt: number; // in feet
  safeAltitudeFt: number;  // in feet (minimum safe altitude)
}

/**
 * Compares highest terrain elevation vs highest obstacle top (elevationMSL) along the route.
 * Returns the highest overall obstruction, calculates the Minimum Safe Altitude (MSA),
 * or returns null if no profile or obstacles exist.
 */
export function analyzeObstructions(
  elevationProfile: ElevationPoint[],
  obstacles: Obstacle[]
): ObstructionResult | null {
  let highestTerrain: ElevationPoint | null = null;
  let highestObstacle: Obstacle | null = null;

  // 1. Find highest terrain point
  if (elevationProfile.length > 0) {
    highestTerrain = elevationProfile.reduce(
      (max, p) => (p.elevation > max.elevation ? p : max),
      elevationProfile[0]
    );
  }

  // 2. Find highest obstacle
  if (obstacles.length > 0) {
    highestObstacle = obstacles.reduce(
      (max, o) => (o.elevationMSL > max.elevationMSL ? o : max),
      obstacles[0]
    );
  }

  // 3. Handle cases where one or both are empty
  if (!highestTerrain && !highestObstacle) {
    return null;
  }

  let result: Omit<ObstructionResult, "elevationMSLFt" | "safeAltitudeFt"> | null = null;

  if (highestObstacle && (!highestTerrain || highestObstacle.elevationMSL >= highestTerrain.elevation)) {
    result = {
      lat: highestObstacle.lat,
      lng: highestObstacle.lng,
      elevationMSL: highestObstacle.elevationMSL,
      heightAGL: highestObstacle.heightAGL,
      type: "obstacle",
      label: highestObstacle.name,
      detail: highestObstacle.typeName,
    };
  } else if (highestTerrain) {
    result = {
      lat: highestTerrain.lat,
      lng: highestTerrain.lng,
      elevationMSL: highestTerrain.elevation,
      heightAGL: 0,
      type: "terrain",
      label: "Highest Terrain Peak",
      detail: "Terrain Elevation",
    };
  }

  if (result) {
    const elevationMSLFt = result.elevationMSL * 3.28084;
    // Standard aviation buffer: 2000 ft in mountainous areas (elevation >= 5000 ft), 1000 ft otherwise
    const buffer = elevationMSLFt >= 5000 ? 2000 : 1000;
    const safeAltitudeFt = Math.ceil((elevationMSLFt + buffer) / 100) * 100;

    return {
      ...result,
      elevationMSLFt,
      safeAltitudeFt,
    };
  }

  return null;
}
