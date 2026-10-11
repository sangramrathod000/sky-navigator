"use client";

import { CircleMarker, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import type { Obstacle } from "../utils/obstacleService";
import type { ObstructionResult } from "../utils/obstructionAnalysis";
import type { ElevationPoint } from "../utils/elevationService";

interface ObstructionLayerProps {
  showObstructions: boolean;
  highestObstruction: ObstructionResult | null;
  allObstacles: Obstacle[];
  elevationProfile: ElevationPoint[];
}

// Convert meters to feet helper
const mToFt = (m: number) => Math.round(m * 3.28084);

export default function ObstructionLayer({
  showObstructions,
  highestObstruction,
  allObstacles,
}: ObstructionLayerProps) {
  if (!showObstructions) return null;

  // 1. Create a custom divIcon for the pulsing warning marker
  // Utilizing the existing '.marker-pulse' CSS class from src/styles.css
  const warningIcon = L.divIcon({
    className: "highest-obstruction-marker-wrapper",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div class="marker-pulse" style="
        width: 28px;
        height: 28px;
        background-color: #ef4444;
        color: white;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        border: 2px solid white;
        box-shadow: 0 0 12px rgba(239, 68, 68, 0.85);
        cursor: pointer;
      ">
        <span style="font-size: 14px; line-height: 1; margin-top: -1px;">⚠</span>
      </div>
    `,
  });

  return (
    <>
      {/* Render all obstacles as small orange CircleMarkers */}
      {allObstacles.map((obs) => {
        // Skip rendering if this obstacle is the highest obstruction (handled below with pulsing red marker)
        const isHighest =
          highestObstruction &&
          highestObstruction.type === "obstacle" &&
          Math.abs(highestObstruction.lat - obs.lat) < 0.0001 &&
          Math.abs(highestObstruction.lng - obs.lng) < 0.0001;

        if (isHighest) return null;

        const mslFt = mToFt(obs.elevationMSL);
        const aglFt = mToFt(obs.heightAGL);

        return (
          <CircleMarker
            key={`obstacle-${obs.id}`}
            center={[obs.lat, obs.lng]}
            radius={6}
            pathOptions={{
              color: "#f97316", // orange-500
              fillColor: "#ffedd5", // orange-100
              fillOpacity: 0.8,
              weight: 2,
            }}
          >
            <Popup>
              <div className="font-display text-xs p-1">
                <div className="font-semibold text-orange-400 text-sm mb-1">{obs.name}</div>
                <div className="space-y-1 font-mono text-[10px]">
                  <div>
                    <span className="opacity-70">Type:</span> {obs.typeName}
                  </div>
                  <div>
                    <span className="opacity-70">MSL Elev:</span> {mslFt} FT ({obs.elevationMSL.toFixed(1)} M)
                  </div>
                  <div>
                    <span className="opacity-70">AGL Height:</span> {aglFt} FT ({obs.heightAGL.toFixed(1)} M)
                  </div>
                  <div>
                    <span className="opacity-70">Coords:</span> {obs.lat.toFixed(5)}°, {obs.lng.toFixed(5)}°
                  </div>
                </div>
                <div className="mt-2 pt-1 border-t border-border/40 text-[9px] text-muted-foreground text-right">
                  Aeronautical data: <a href="https://www.openaip.net" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">openAIP</a>
                </div>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {/* Render the single highest obstruction as a pulsing warning badge */}
      {highestObstruction && (
        <Marker position={[highestObstruction.lat, highestObstruction.lng]} icon={warningIcon}>
          <Popup>
            <div className="font-display text-xs p-1">
              <div className="flex items-center gap-1.5 font-bold text-red-500 text-sm mb-1">
                <span>⚠</span>
                <span>HIGHEST OBSTRUCTION</span>
              </div>
              <div className="font-semibold text-white mb-2">{highestObstruction.label}</div>
              <div className="space-y-1 font-mono text-[10px]">
                <div>
                  <span className="opacity-70">Type:</span> {highestObstruction.detail}
                </div>
                <div>
                  <span className="opacity-70">MSL Elev:</span> {mToFt(highestObstruction.elevationMSL)} FT ({highestObstruction.elevationMSL.toFixed(1)} M)
                </div>
                {highestObstruction.type === "obstacle" && (
                  <div>
                    <span className="opacity-70">AGL Height:</span> {mToFt(highestObstruction.heightAGL)} FT ({highestObstruction.heightAGL.toFixed(1)} M)
                  </div>
                )}
                <div>
                  <span className="opacity-70">Coords:</span> {highestObstruction.lat.toFixed(5)}°, {highestObstruction.lng.toFixed(5)}°
                </div>
              </div>
              <div className="mt-2 pt-1 border-t border-border/40 text-[9px] text-muted-foreground text-right">
                {highestObstruction.type === "obstacle" ? (
                  <>
                    Aeronautical data: <a href="https://www.openaip.net" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">openAIP</a>
                  </>
                ) : (
                  <>Terrain data: Open-Elevation</>
                )}
              </div>
            </div>
          </Popup>
        </Marker>
      )}
    </>
  );
}
