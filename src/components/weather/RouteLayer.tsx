"use client";
import { Polyline, CircleMarker, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { sampleLeg, type Pt } from "@/lib/weather/flightMath";

interface Props {
  waypoints: Array<{ id: string; ident: string; name: string; lat: number; lon: number }>;
  currentPosition?: Pt | null;
  headingDeg?: number;
  proximityTargets?: Array<{ id: string; ident: string; lat: number; lon: number; kind: string }>;
  aircraftSymbol?: "fixed-wing" | "rotary-wing" | "other";
  positionMode?: "sim" | "actual";
  /** click on the route line: opens route actions (insert waypoint, edit, clear...) */
  onRouteClick?: (info: { lat: number; lon: number; legIdx: number; clientX: number; clientY: number }) => void;
  /** click on a waypoint circle: opens waypoint actions (edit, remove) */
  onWaypointClick?: (info: { id: string; clientX: number; clientY: number }) => void;
  routeWidth?: number;
  routeColor?: string;
  routeOpacity?: number;
  aircraftSize?: string;
}

const PROX_COLORS: Record<string, string> = {
  airport: "#22d3ee",
  helipad: "#e879f9",
  vor: "#a78bfa",
  fix: "#94a3b8",
};

const AIRCRAFT_SVGS = {
  "fixed-wing": `
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="#22d3ee" style="filter: drop-shadow(0px 0px 4px rgba(34,211,238,0.85));">
      <path d="M21,16V14L13,9V3.5A1.5,1.5 0 0,0 11.5,2A1.5,1.5 0 0,0 10,3.5V9L2,14V16L10,13.5V19L8,20.5V22L11.5,21L15,22V20.5L13,19V13.5L21,16Z" />
    </svg>
  `,
  "rotary-wing": `
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="#34d399" style="filter: drop-shadow(0px 0px 4px rgba(52,211,153,0.85));">
      <path d="M12,5 C10,5 9.5,8 9.5,12 C9.5,16 11,17 11,20 L11,23 L13,23 L13,20 C13,16 14.5,12 14.5,12 C14.5,8 14,5 12,5 Z" />
      <line x1="2" y1="12" x2="22" y2="12" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" />
      <path d="M8,10 L8,15 M16,10 L16,15" stroke="#34d399" stroke-width="1.5" stroke-linecap="round" />
      <line x1="10" y1="23" x2="14" y2="23" stroke="#34d399" stroke-width="2.5" />
    </svg>
  `,
  "other": `
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="#fbbf24" style="filter: drop-shadow(0px 0px 4px rgba(251,191,36,0.85));">
      <path d="M12,2L4.5,20.29L5.21,21L12,18L18.79,21L19.5,20.29L12,2Z" />
    </svg>
  `,
};

export default function RouteLayer({
  waypoints,
  currentPosition,
  headingDeg,
  proximityTargets,
  aircraftSymbol,
  positionMode,
  onRouteClick,
  onWaypointClick,
  routeWidth = 3,
  routeColor = "#22d3ee",
  routeOpacity = 95,
  aircraftSize = "medium",
}: Props) {
  if (waypoints.length < 1 && !proximityTargets?.length) return null;

  const path: [number, number][] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const seg = sampleLeg(waypoints[i], waypoints[i + 1], 24);
    seg.forEach((p, k) => {
      if (i > 0 && k === 0) return;
      path.push([p.lat, p.lon]);
    });
  }

  const symbol = aircraftSymbol ?? "fixed-wing";
  const svgHtml = AIRCRAFT_SVGS[symbol] || AIRCRAFT_SVGS["fixed-wing"];

  let symbolSize = 32;
  if (aircraftSize === "small") symbolSize = 24;
  else if (aircraftSize === "large") symbolSize = 40;
  else if (aircraftSize === "xlarge") symbolSize = 48;

  const planeIcon = currentPosition
    ? L.divIcon({
        className: "leaflet-aircraft-marker",
        iconSize: [symbolSize, symbolSize],
        iconAnchor: [symbolSize / 2, symbolSize / 2],
        html: positionMode === "sim"
          ? `<div style="display:flex;flex-direction:column;align-items:center;gap:1px"><span style="background:#7f1d1d;border:1px solid #f87171;color:#fee2e2;font:bold 9px sans-serif;padding:1px 3px;border-radius:3px">SIM</span><div style="transform:rotate(${headingDeg ?? 0}deg);width:${symbolSize}px;height:${symbolSize}px;filter:grayscale(1) brightness(1.7)">${svgHtml}</div></div>`
          : `<div style="transform: rotate(${headingDeg ?? 0}deg); width: ${symbolSize}px; height: ${symbolSize}px; display: flex; align-items: center; justify-content: center; line-height: 1;">${svgHtml}</div>`,
      })
    : null;

  const opVal = routeOpacity / 100;

  return (
    <>
      {path.length > 1 && (
        <>
          <Polyline positions={path} pathOptions={{ color: "#000", weight: routeWidth + 3, opacity: opVal * 0.5 }} />
          <Polyline positions={path} pathOptions={{ color: routeColor, weight: routeWidth, opacity: opVal, dashArray: "6,4" }} />
        </>
      )}
      {/* Wide invisible hit-line per leg so the route is easy to tap on a touch screen */}
      {onRouteClick &&
        waypoints.slice(0, -1).map((w, i) => {
          const seg = sampleLeg(w, waypoints[i + 1], 24).map((p) => [p.lat, p.lon] as [number, number]);
          return (
            <Polyline
              key={`hit-${w.id}`}
              positions={seg}
              pathOptions={{ color: "#22d3ee", weight: 28, opacity: 0.01, bubblingMouseEvents: false }}
              eventHandlers={{
                click: (e) =>
                  onRouteClick({
                    lat: e.latlng.lat,
                    lon: e.latlng.lng,
                    legIdx: i,
                    clientX: e.originalEvent.clientX,
                    clientY: e.originalEvent.clientY,
                  }),
              }}
            />
          );
        })}
      {waypoints.map((w, i) => (
        <CircleMarker
          key={w.id}
          center={[w.lat, w.lon]}
          radius={10}
          pathOptions={{
            color: i === 0 ? "#22c55e" : i === waypoints.length - 1 ? "#ef4444" : routeColor,
            fillColor: "#0f172a",
            fillOpacity: 0.95,
            weight: 3,
            bubblingMouseEvents: false,
          }}
          eventHandlers={
            onWaypointClick
              ? { click: (e) => onWaypointClick({ id: w.id, clientX: e.originalEvent.clientX, clientY: e.originalEvent.clientY }) }
              : undefined
          }
        >
          {!onWaypointClick && (
          <Popup>
            <div className="font-display text-xs">
              <div className="font-semibold">#{i + 1} · {w.ident}</div>
              <div className="opacity-70">{w.name}</div>
            </div>
          </Popup>
          )}
        </CircleMarker>
      ))}
      {currentPosition && proximityTargets?.map((t) => {
        const color = PROX_COLORS[t.kind] ?? "#22d3ee";
        return (
          <Polyline
            key={`prox-${t.id}`}
            positions={[[currentPosition.lat, currentPosition.lon], [t.lat, t.lon]]}
            pathOptions={{ color, weight: 2, opacity: 0.9, dashArray: "4,6" }}
          />
        );
      })}
      {currentPosition && planeIcon && (
        <Marker position={[currentPosition.lat, currentPosition.lon]} icon={planeIcon}>
          <Popup>{positionMode === "sim" ? "SIMULATED POSITION · NOT GPS" : "GPS aircraft position"}</Popup>
        </Marker>
      )}
    </>
  );
}
