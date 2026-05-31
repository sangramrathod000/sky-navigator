"use client";
import { useEffect, useState } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, CircleMarker, Popup, useMapEvents } from "react-leaflet";
import { MapLibreTileLayer } from "./MapLibreTileLayer";
import {
  getMapStyleById,
  resolveMapStyleUrl,
  DEFAULT_MAP_STYLE_ID,
  type ActiveOverlays,
} from "@/lib/weather/mapStyles";

import {
  INDIA_BOUNDS,
  INDIA_CITIES,
  AVIATION_STATIONS,
  COASTAL_POINTS,
  INDIA_WAYPOINTS,
  INDIA_HELIPADS,
} from "@/lib/weather/config";

import { interpolateColor, SCALES, type ScaleKey } from "@/lib/weather/scales";
import type { Mode } from "@/lib/weather/types";
import RouteLayer from "./RouteLayer";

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
  onSelect: (p: { lat: number; lon: number }, pixelEvent?: { clientX: number; clientY: number }) => void;
  cityData?: Array<{ name: string; lat: number; lon: number; temperature: number; windSpeed: number }>;
  airportData?: Array<{ icao: string; name: string; lat: number; lon: number; category: string }>;
  portData?: Array<{ name: string; lat: number; lon: number; beaufort: number; beaufortLabel: string }>;
  mapStyleId?: string;
  googleMapsApiKey?: string;
  maplibreStyleUrl?: string;
  owmApiKey?: string;
  activeOverlays?: ActiveOverlays;
  onRainViewerReady?: (ready: { radar: boolean; satellite: boolean }) => void;
  routeWaypoints?: Array<{ id: string; ident: string; name: string; lat: number; lon: number }>;
  livePosition?: { lat: number; lon: number } | null;
  liveHeading?: number;
  proximityTargets?: Array<{ id: string; ident: string; lat: number; lon: number; kind: string }>;
  onPoiClick?: (id: string) => void;
}

function formatDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemi}`;
}

function ClickHandler({
  onSelect,
}: {
  onSelect: (p: { lat: number; lon: number }, pixelEvent?: { clientX: number; clientY: number }) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(
        { lat: e.latlng.lat, lon: e.latlng.lng },
        { clientX: e.originalEvent.clientX, clientY: e.originalEvent.clientY },
      );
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

const BEAUFORT_COLORS = [
  "#22c55e",
  "#22c55e",
  "#22c55e",
  "#22c55e",
  "#eab308",
  "#eab308",
  "#f97316",
  "#f97316",
  "#ef4444",
  "#ef4444",
  "#a855f7",
  "#a855f7",
  "#a855f7",
];
export default function MapShell({
  mode,
  userLocation,
  selected,
  onSelect,
  cityData,
  airportData,
  portData,
  mapStyleId = DEFAULT_MAP_STYLE_ID,
  googleMapsApiKey,
  maplibreStyleUrl,
  owmApiKey,
  activeOverlays = {},
  onRainViewerReady,
  routeWaypoints,
  livePosition,
  liveHeading,
  proximityTargets,
  onPoiClick,
}: Props) {
  const styleDef = getMapStyleById(mapStyleId);
  const styleUrl = resolveMapStyleUrl(styleDef, { googleMapsApiKey, maplibreStyleUrl });
  const fallbackStyle = getMapStyleById(DEFAULT_MAP_STYLE_ID);
  const fallbackUrl = resolveMapStyleUrl(fallbackStyle, { googleMapsApiKey, maplibreStyleUrl })!;
  const activeStyle = styleUrl ? styleDef : fallbackStyle;
  const activeUrl = styleUrl ?? fallbackUrl;

  const owm = (layer: string) =>
    `https://tile.openweathermap.org/map/${layer}/{z}/{x}/{y}.png?appid=${encodeURIComponent(owmApiKey ?? "")}`;

  const [rvRadarPath, setRvRadarPath] = useState<string | null>(null);
  const [rvSatPath, setRvSatPath] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const r = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        if (!r.ok) return;
        const j = await r.json();
        const radarFrames = j?.radar?.past ?? [];
        const satFrames = j?.satellite?.infrared ?? [];
        if (!cancelled) {
          const radar = radarFrames.length ? radarFrames[radarFrames.length - 1].path : null;
          const sat = satFrames.length ? satFrames[satFrames.length - 1].path : null;
          setRvRadarPath(radar);
          setRvSatPath(sat);
          onRainViewerReady?.({ radar: Boolean(radar), satellite: Boolean(sat) });
        }
      } catch {
        /* ignore */
      }
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [onRainViewerReady]);
  const rvHost = "https://tilecache.rainviewer.com";

  return (
    <MapContainer
      center={[INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLon]}
      zoom={5}
      minZoom={4}
      maxZoom={12}
      maxBounds={[
        [INDIA_BOUNDS.latMin - 5, INDIA_BOUNDS.lonMin - 5],
        [INDIA_BOUNDS.latMax + 5, INDIA_BOUNDS.lonMax + 5],
      ]}
      style={{ height: "100%", width: "100%" }}
      zoomControl={true}
      attributionControl={true}
    >
      {activeStyle.kind === "vector" ? (
        <MapLibreTileLayer key={activeStyle.id} url={activeUrl} attribution={activeStyle.attribution} style={activeUrl} />
      ) : (
        <TileLayer
          key={activeStyle.id}
          url={activeUrl}
          attribution={activeStyle.attribution}
          {...(activeStyle.subdomains ? { subdomains: activeStyle.subdomains } : {})}
        />
      )}

      {activeOverlays.radar && rvRadarPath && (
        <TileLayer
          key={`radar-${rvRadarPath}`}
          url={`${rvHost}${rvRadarPath}/256/{z}/{x}/{y}/2/1_1.png`}
          opacity={0.75}
          zIndex={400}
          attribution="&copy; RainViewer"
        />
      )}
      {activeOverlays.satellite && rvSatPath && (
        <TileLayer
          key={`sat-${rvSatPath}`}
          url={`${rvHost}${rvSatPath}/256/{z}/{x}/{y}/0/0_0.png`}
          opacity={0.6}
          zIndex={401}
          attribution="&copy; RainViewer"
        />
      )}

      {owmApiKey && activeOverlays.wind && (
        <TileLayer url={owm("wind_new")} opacity={0.6} zIndex={402} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.temp && (
        <TileLayer url={owm("temp_new")} opacity={0.6} zIndex={403} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.clouds && (
        <TileLayer url={owm("clouds_new")} opacity={0.6} zIndex={404} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.precip && (
        <TileLayer url={owm("precipitation_new")} opacity={0.7} zIndex={405} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.pressure && (
        <TileLayer url={owm("pressure_new")} opacity={0.5} zIndex={406} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.humidity && (
        <TileLayer url={owm("humidity_new")} opacity={0.55} zIndex={407} attribution="&copy; OpenWeatherMap" />
      )}
      {owmApiKey && activeOverlays.snow && (
        <TileLayer url={owm("snow")} opacity={0.6} zIndex={408} attribution="&copy; OpenWeatherMap" />
      )}

      <ClickHandler onSelect={onSelect} />

      {mode === "ground" &&
        cityData?.map((c) => (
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
                <div className="font-num">
                  {Math.round(c.temperature)}°C · {c.windSpeed?.toFixed(1)} m/s
                </div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {mode === "aviation" &&
        (airportData ?? AVIATION_STATIONS.map((a) => ({ ...a, category: "VFR" }))).map((a: any) => {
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
              eventHandlers={{
                click: () => {
                  onPoiClick?.(`apt:${a.icao}`);
                  onSelect({ lat: a.lat, lon: a.lon });
                },
              }}
            >
              <Popup>
                <div className="font-display text-sm min-w-[180px]">
                  <div className="font-semibold">
                    {a.icao} — {a.name}
                  </div>
                  {ref?.city && <div className="text-xs opacity-70">{ref.city}</div>}
                  <div className="font-num mt-1">
                    Category: <b>{a.category}</b>
                  </div>
                  {a.windSpeed != null && (
                    <div className="font-num text-xs mt-0.5">
                      Wind {Math.round(a.windSpeed)}kt · {Math.round(a.windDirection ?? 0)}°
                    </div>
                  )}
                  {a.visibility != null && (
                    <div className="font-num text-xs">
                      Vis {a.visibility?.toFixed(1)}mi · Ceil {Math.round(a.ceiling ?? 0)}ft
                    </div>
                  )}
                  {ref?.elevation != null && <div className="text-xs mt-1">Elev: {ref.elevation} ft AMSL</div>}
                  {ref?.runways && <div className="text-xs">Runways: {ref.runways.join(", ")}</div>}
                  {ref?.terminals && <div className="text-xs">Terminals: {ref.terminals.join(", ")}</div>}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

      {mode === "aviation" &&
        INDIA_WAYPOINTS.map((w) => (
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
            eventHandlers={{
              click: () => {
                onPoiClick?.(`wp:${w.ident}`);
                onSelect({ lat: w.lat, lon: w.lon });
              },
            }}
          >
            <Popup>
              <div className="font-display text-xs">
                <div className="font-semibold">
                  {w.ident} <span className="opacity-60">({w.type})</span>
                </div>
                <div className="opacity-70">{w.name}</div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {mode === "aviation" &&
        INDIA_HELIPADS.map((h) => (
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
            eventHandlers={{
              click: () => {
                onPoiClick?.(`hp:${h.name}`);
                onSelect({ lat: h.lat, lon: h.lon });
              },
            }}
          >
            <Popup>
              <div className="font-display text-xs">
                <div className="font-semibold">🚁 {h.name}</div>
                <div className="opacity-70">{h.city}</div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {mode === "marine" &&
        (portData ?? COASTAL_POINTS.map((p) => ({ ...p, beaufort: 0, beaufortLabel: "Calm" }))).map((p) => (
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
                <div className="font-num mt-1">
                  Force {p.beaufort} · {p.beaufortLabel}
                </div>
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
            <div className="font-num text-xs">
              {formatDMS(selected.lat, true)}, {formatDMS(selected.lon, false)}
            </div>
          </Popup>
        </Marker>
      )}

      {(routeWaypoints?.length || proximityTargets?.length) && (
        <RouteLayer
          waypoints={routeWaypoints ?? []}
          currentPosition={livePosition ?? null}
          headingDeg={liveHeading ?? 0}
          proximityTargets={proximityTargets}
        />
      )}
    </MapContainer>
  );
}
