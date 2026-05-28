"use client";
import { Polyline, CircleMarker, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { sampleLeg, type Pt } from "@/lib/weather/flightMath";

interface Props {
  waypoints: Array<{ id: string; ident: string; name: string; lat: number; lon: number }>;
  currentPosition?: Pt | null;
  headingDeg?: number;
}

export default function RouteLayer({ waypoints, currentPosition, headingDeg }: Props) {
  if (waypoints.length < 1) return null;

  // Build a smoothed great-circle polyline
  const path: [number, number][] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const seg = sampleLeg(waypoints[i], waypoints[i + 1], 24);
    seg.forEach((p, k) => {
      if (i > 0 && k === 0) return; // avoid dupes between legs
      path.push([p.lat, p.lon]);
    });
  }

  const planeIcon = currentPosition
    ? L.divIcon({
        className: "",
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        html: `<div style="transform: rotate(${headingDeg ?? 0}deg); font-size: 22px; line-height: 1; filter: drop-shadow(0 0 4px #000);">✈</div>`,
      })
    : null;

  return (
    <>
      {path.length > 1 && (
        <>
          <Polyline positions={path} pathOptions={{ color: "#000", weight: 6, opacity: 0.5 }} />
          <Polyline positions={path} pathOptions={{ color: "#22d3ee", weight: 3, opacity: 0.95, dashArray: "6,4" }} />
        </>
      )}
      {waypoints.map((w, i) => (
        <CircleMarker
          key={w.id}
          center={[w.lat, w.lon]}
          radius={10}
          pathOptions={{
            color: i === 0 ? "#22c55e" : i === waypoints.length - 1 ? "#ef4444" : "#22d3ee",
            fillColor: "#0f172a",
            fillOpacity: 0.95,
            weight: 3,
          }}
        >
          <Popup>
            <div className="font-display text-xs">
              <div className="font-semibold">#{i + 1} · {w.ident}</div>
              <div className="opacity-70">{w.name}</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}
      {currentPosition && planeIcon && (
        <Marker position={[currentPosition.lat, currentPosition.lon]} icon={planeIcon} />
      )}
    </>
  );
}
