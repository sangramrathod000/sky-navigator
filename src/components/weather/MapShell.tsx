"use client";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, CircleMarker, Popup, useMapEvents, LayersControl } from "react-leaflet";

import { INDIA_BOUNDS, INDIA_CITIES, AVIATION_STATIONS, COASTAL_POINTS, INDIA_WAYPOINTS, INDIA_HELIPADS } from "@/lib/weather/config";

import { interpolateColor, SCALES, type ScaleKey } from "@/lib/weather/scales";
import type { Mode } from "@/lib/weather/types";

// Fix default marker icons (Vite asset URLs)
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface Props {
  mode: Mode;
  userLocation: { lat: number; lon: number } | null;
  selected: { lat: number; lon: number } | null;
  onSelect: (p: { lat: number; lon: number }) => void;
  cityData?: Array<{ name: string; lat: number; lon: number; temperature: number; windSpeed: number }>;
  airportData?: Array<{ icao: string; name: string; lat: number; lon: number; category: string }>;
  portData?: Array<{ name: string; lat: number; lon: number; beaufort: number; beaufortLabel: string }>;
  googleMapsApiKey?: string;
  owmApiKey?: string;
}


function formatDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : (value >= 0 ? "E" : "W");
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemi}`;
}


function ClickHandler({ onSelect }: { onSelect: (p: { lat: number; lon: number }) => void }) {
  useMapEvents({
    click(e) {
      onSelect({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
  });
  return null;
}

const CATEGORY_COLORS: Record<string, string> = {
  VFR: "#22c55e",
  MVFR: "#3b82f6",
  IFR: "#ef4444",
  LIFR: "#a855f7",
};

const BEAUFORT_COLORS = ["#22c55e","#22c55e","#22c55e","#22c55e","#eab308","#eab308","#f97316","#f97316","#ef4444","#ef4444","#a855f7","#a855f7","#a855f7"];

export default function MapShell({ mode, userLocation, selected, onSelect, cityData, airportData, portData, googleMapsApiKey }: Props) {
  const useGoogle = Boolean(googleMapsApiKey);
  return (
    <MapContainer
      center={[INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLon]}
      zoom={5}
      minZoom={4}
      maxZoom={12}
      maxBounds={[[INDIA_BOUNDS.latMin - 5, INDIA_BOUNDS.lonMin - 5], [INDIA_BOUNDS.latMax + 5, INDIA_BOUNDS.lonMax + 5]]}
      style={{ height: "100%", width: "100%" }}
      zoomControl={true}
      attributionControl={true}
    >
      {useGoogle ? (
        <TileLayer
          url={`https://mt{s}.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}&key=${encodeURIComponent(googleMapsApiKey!)}`}
          subdomains={["0", "1", "2", "3"]}
          attribution='&copy; Google &middot; Weather: Open-Meteo'
        />
      ) : (
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; OSM &copy; CARTO &middot; Weather: Open-Meteo'
        />
      )}

      <ClickHandler onSelect={onSelect} />

      {mode === "ground" && cityData?.map((c) => (
        <CircleMarker
          key={c.name}
          center={[c.lat, c.lon]}
          radius={8}
          pathOptions={{
            color: interpolateColor(c.temperature ?? 25, SCALES.temperature),
            fillColor: interpolateColor(c.temperature ?? 25, SCALES.temperature),
            fillOpacity: 0.85,
            weight: 2,
          }}
          eventHandlers={{ click: () => onSelect({ lat: c.lat, lon: c.lon }) }}
        >
          <Popup>
            <div className="font-display text-sm">
              <div className="font-semibold mb-1">{c.name}</div>
              <div className="font-num">{Math.round(c.temperature)}°C · {c.windSpeed?.toFixed(1)} m/s</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {mode === "aviation" && (airportData ?? AVIATION_STATIONS.map(a => ({ ...a, category: "VFR" }))).map((a: any) => {
        const ref = AVIATION_STATIONS.find((s) => s.icao === a.icao);
        return (
          <CircleMarker
            key={a.icao}
            center={[a.lat, a.lon]}
            radius={9}
            pathOptions={{
              color: CATEGORY_COLORS[a.category] ?? "#22c55e",
              fillColor: CATEGORY_COLORS[a.category] ?? "#22c55e",
              fillOpacity: 0.9,
              weight: 2,
            }}
            eventHandlers={{ click: () => onSelect({ lat: a.lat, lon: a.lon }) }}
          >
            <Popup>
              <div className="font-display text-sm min-w-[180px]">
                <div className="font-semibold">{a.icao} — {a.name}</div>
                {ref?.city && <div className="text-xs opacity-70">{ref.city}</div>}
                <div className="font-num mt-1">Category: <b>{a.category}</b></div>
                {a.windSpeed != null && (
                  <div className="font-num text-xs mt-0.5">Wind {Math.round(a.windSpeed)}kt · {Math.round(a.windDirection ?? 0)}°</div>
                )}
                {a.visibility != null && (
                  <div className="font-num text-xs">Vis {a.visibility?.toFixed(1)}mi · Ceil {Math.round(a.ceiling ?? 0)}ft</div>
                )}
                {ref?.elevation != null && <div className="text-xs mt-1">Elev: {ref.elevation} ft AMSL</div>}
                {ref?.runways && <div className="text-xs">Runways: {ref.runways.join(", ")}</div>}
                {ref?.terminals && <div className="text-xs">Terminals: {ref.terminals.join(", ")}</div>}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {mode === "aviation" && INDIA_WAYPOINTS.map((w) => (
        <CircleMarker
          key={`wp-${w.ident}`}
          center={[w.lat, w.lon]}
          radius={5}
          pathOptions={{
            color: w.type === "VOR" ? "#a78bfa" : "#64748b",
            fillColor: w.type === "VOR" ? "#a78bfa" : "transparent",
            fillOpacity: 0.6,
            weight: 2,
            dashArray: w.type === "FIX" ? "2,2" : undefined,
          }}
          eventHandlers={{ click: () => onSelect({ lat: w.lat, lon: w.lon }) }}
        >
          <Popup>
            <div className="font-display text-xs">
              <div className="font-semibold">{w.ident} <span className="opacity-60">({w.type})</span></div>
              <div className="opacity-70">{w.name}</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {mode === "aviation" && INDIA_HELIPADS.map((h) => (
        <CircleMarker
          key={`hp-${h.name}`}
          center={[h.lat, h.lon]}
          radius={6}
          pathOptions={{
            color: "#06b6d4",
            fillColor: "#0e7490",
            fillOpacity: 0.85,
            weight: 2,
          }}
          eventHandlers={{ click: () => onSelect({ lat: h.lat, lon: h.lon }) }}
        >
          <Popup>
            <div className="font-display text-xs">
              <div className="font-semibold">🚁 {h.name}</div>
              <div className="opacity-70">{h.city}</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}


      {mode === "marine" && (portData ?? COASTAL_POINTS.map(p => ({ ...p, beaufort: 0, beaufortLabel: "Calm" }))).map((p) => (
        <CircleMarker
          key={p.name}
          center={[p.lat, p.lon]}
          radius={9}
          pathOptions={{
            color: BEAUFORT_COLORS[p.beaufort] ?? "#22c55e",
            fillColor: BEAUFORT_COLORS[p.beaufort] ?? "#22c55e",
            fillOpacity: 0.9,
            weight: 2,
          }}
          eventHandlers={{ click: () => onSelect({ lat: p.lat, lon: p.lon }) }}
        >
          <Popup>
            <div className="font-display text-sm">
              <div className="font-semibold">{p.name}</div>
              <div className="font-num mt-1">Force {p.beaufort} · {p.beaufortLabel}</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {userLocation && (
        <CircleMarker
          center={[userLocation.lat, userLocation.lon]}
          radius={10}
          pathOptions={{ color: "#06b6d4", fillColor: "#06b6d4", fillOpacity: 0.6, weight: 3 }}
        >
          <Popup>You are here</Popup>
        </CircleMarker>
      )}

      {selected && (
        <Marker position={[selected.lat, selected.lon]}>
          <Popup>
            <div className="font-num text-xs">{formatDMS(selected.lat, true)}, {formatDMS(selected.lon, false)}</div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
