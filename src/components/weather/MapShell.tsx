"use client";
import { useEffect, useState, useRef } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, CircleMarker, Popup, Tooltip, useMapEvents, Polyline } from "react-leaflet";
import { useServerFn } from "@tanstack/react-start";
import { getMetar } from "@/lib/weather/aviation.functions";
import { AlertTriangle, Info, Calendar, Navigation, Compass } from "lucide-react";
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
  onSelectAirport?: (icao: string) => void;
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

let customPinIcon: any = null;
if (typeof window !== "undefined") {
  customPinIcon = L.divIcon({
    html: `<div class="flex items-center justify-center filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#22d3ee" class="w-8 h-8 animate-bounce">
               <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
             </svg>
           </div>`,
    className: "custom-leaflet-pin",
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
}

function generateMockNotams(icao: string, name: string): string[] {
  const common = [
    `${icao}: BIRD CONCENTRATION IN THE VICINITY OF AIRFIELD. EXERCISE VIGILANCE during takeoff/landing.`,
    `${icao}: AIRPORT OBSTACLE (TEMPORARY MOBILE CRANE) 1.8NM NE OF FIELD. HEIGHT 142FT AGL. NIGHT MARKED.`,
  ];
  
  if (icao === "VIDP") {
    return [
      "VIDP: RUNWAY 11R/29L CLOSED FOR SCHEDULED PREVENTATIVE MAINTENANCE EVERY WEDNESDAY BETWEEN 1830 - 2130 UTC.",
      "VIDP: CAT-III ILS RWY 28 CALIBRATION IN PROGRESS. EXPECT MINOR ATC VECTORING DELAYS.",
      ...common
    ];
  }
  if (icao === "VABB") {
    return [
      "VABB: RUNWAY 09/27 WIP (WORK IN PROGRESS) NEAR TAXIWAY NOVEMBER. TAXI SPEED RESTRICTED TO 10KTS.",
      "VABB: DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS DUE TO RESURFACING WORKS.",
      ...common
    ];
  }
  if (icao === "VOBL") {
    return [
      "VOBL: HELIPAD CHARLIE TEMPORARILY CLOSED FOR REARRANGEMENT.",
      "VOBL: NEW ATIS FREQUENCY 126.45 MHZ IN OPERATION. MONITOR COMPASS BEARINGS.",
      ...common
    ];
  }
  if (icao === "VECC") {
    return [
      "VECC: PRIMARY RADAR OUTAGE SCHEDULED ON 31ST MAY BETWEEN 0100-0300 UTC. PROCEDURAL CONTROL IN FORCE.",
      ...common
    ];
  }
  if (icao === "VOMM") {
    return [
      "VOMM: TAXIWAY BRAVO CLOSED FOR RESURFACING WORKS. FOLLOW SIGNAGE.",
      ...common
    ];
  }

  const seeds = [
    `${icao}: NAVIGATION AID (VOR/DME) 'IBB' 115.30 MHZ OPERATING IN STANDBY MODE DUE TO ANCILLARY APU MAINTENANCE.`,
    `${icao}: APCH LIGHTS RUNWAY 27 UNAVAILABLE DUE TO UPGRADE TO DIRECT LED LAMPS.`,
    `${icao}: TAXIWAY FOXTROT WIDTH REDUCED TO 15 METERS. WIDEBODY AIRCRAFT EXERCISE CAUTION.`,
    `${icao}: GPS AND GNSS SATELLITE NAVIGATION ADVISORY: EXPECT MINOR SIGNAL DEGRADATION DUE TO REGIONAL IONOSPHERIC ACTIVITY.`
  ];
  const index = Math.abs(icao.charCodeAt(0) + icao.charCodeAt(1)) % seeds.length;
  return [seeds[index], common[0]];
}

function generateMockWarnings(category: string, metarObs: any): string[] {
  const warnings: string[] = [];

  if (metarObs?.windSpeed && metarObs.windSpeed > 15) {
    warnings.push(`STRONG WIND WARNING: Surface wind is ${Math.round(metarObs.windSpeed)}kt from ${Math.round(metarObs.windDirection)}°. Expect low-level wind shear on final.`);
  } else if (category === "IFR" || category === "LIFR") {
    warnings.push("IFR CONDITIONS ADVISORY: Ceiling/visibility below VFR minima. Instrument flight rules strictly in force.");
  }

  if (metarObs?.weatherCode && metarObs.weatherCode >= 95) {
    warnings.push("SEVERE CONVECTIVE WARNING: Convective cells / heavy thunderstorms active in terminal control area. Wind shear alert active.");
  }

  return warnings;
}

function AirportMarker({
  a,
  refData,
  onSelect,
  onPoiClick,
  onSelectAirport,
}: {
  a: any;
  refData: any;
  onSelect: any;
  onPoiClick: any;
  onSelectAirport?: (icao: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [metar, setMetar] = useState<string | null>(null);
  const [notams, setNotams] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseOver = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setHovered(true);
  };

  const handleMouseOut = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHovered(false);
    }, 3000); // 3-second (3000ms) window to move the cursor into the tooltip
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const fetchMetar = useServerFn(getMetar);

  useEffect(() => {
    if (!hovered) return;
    let active = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const metarData = await fetchMetar({ data: { icao: a.icao } });
        if (!active) return;
        setMetar(metarData?.raw ?? "No METAR reported");

        const notamList = generateMockNotams(a.icao, refData?.name || a.icao);
        const warningList = generateMockWarnings(a.category, metarData?.observation);

        setNotams(notamList);
        setWarnings(warningList);
      } catch (e) {
        console.error("Error loading hover data", e);
        if (active) {
          setMetar("METAR temporarily unavailable");
          setNotams(generateMockNotams(a.icao, refData?.name || a.icao));
          setWarnings(["API Error: Unable to fetch live meteorological observations."]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();

    return () => {
      active = false;
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, [hovered, a.icao, a.category, refData?.name]);

  const catColor = CATEGORY_COLORS[a.category] ?? "#22c55e";

  return (
    <CircleMarker
      center={[a.lat, a.lon]}
      radius={9}
      pathOptions={{
        color: catColor,
        fillColor: catColor,
        fillOpacity: 0.9,
        weight: 2,
      }}
      eventHandlers={{
        click: () => {
          onPoiClick?.(`apt:${a.icao}`);
          onSelect({ lat: a.lat, lon: a.lon });
          onSelectAirport?.(a.icao);
        },
        mouseover: handleMouseOver,
        mouseout: handleMouseOut,
      }}
    >
      {hovered && (
        <Tooltip
          permanent={true}
          interactive={true}
          direction="top"
          opacity={0.98}
          className="custom-tooltip"
        >
          <div 
            onMouseEnter={handleMouseOver}
            onMouseLeave={handleMouseOut}
            className="p-3 text-xs text-foreground space-y-2.5 font-display w-[325px] leading-relaxed"
          >
          {/* Header */}
          <div className="flex items-start justify-between border-b border-border/40 pb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-muted-foreground font-semibold">
                <Navigation className="h-2.5 w-2.5 text-aviation" />
                Aviation Terminal
              </div>
              <div className="font-bold text-xs tracking-tight text-foreground flex items-center gap-1 mt-0.5">
                <span className="text-aviation font-mono">{a.icao}</span>
                <span className="text-muted-foreground font-normal">·</span>
                <span className="truncate max-w-[150px]">{refData?.city || a.name}</span>
              </div>
              <div className="text-[10px] text-muted-foreground truncate max-w-[200px] mt-0.5">
                {refData?.name}
              </div>
            </div>
            <span
              className="text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm border h-fit shrink-0"
              style={{
                backgroundColor: catColor + "15",
                borderColor: catColor + "40",
                color: catColor,
              }}
            >
              {a.category}
            </span>
          </div>

          {/* Aerodrome Details */}
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[10px] bg-secondary/20 p-2 rounded-lg border border-border/30">
            <div>
              <span className="text-muted-foreground">Elevation:</span>{" "}
              <span className="font-semibold font-num text-foreground">
                {refData?.elevation != null ? `${refData.elevation} ft` : "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Runways:</span>{" "}
              <span className="font-semibold font-num text-foreground truncate block">
                {refData?.runways?.join(", ") ?? "—"}
              </span>
            </div>
            {refData?.terminals && (
              <div className="col-span-2">
                <span className="text-muted-foreground">Terminals:</span>{" "}
                <span className="font-semibold text-foreground">
                  {refData.terminals.join(", ")}
                </span>
              </div>
            )}
          </div>

          {/* Active Warnings Section */}
          {warnings.length > 0 && (
            <div className="space-y-1 bg-severe/10 border border-severe/30 p-2 rounded-lg text-[10px] text-severe font-medium flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-severe mt-0.5" />
              <div className="flex-1 space-y-0.5">
                <div className="uppercase text-[9px] tracking-wider font-semibold">Active Warnings</div>
                {warnings.map((w, idx) => (
                  <div key={idx} className="text-foreground/90 leading-tight">
                    {w}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* METAR Section */}
          <div className="space-y-1 bg-black/40 p-2 rounded-lg border border-border/40">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
              <span className="flex items-center gap-1">
                <Compass className="h-3 w-3 text-aviation" />
                Observations (METAR)
              </span>
              {loading && <span className="animate-spin text-aviation text-[8px]">⏳</span>}
            </div>
            <div className="font-mono text-[9px] leading-relaxed break-words text-cyan-200 select-all selection:bg-aviation selection:text-slate-950 p-1.5 bg-black/30 rounded border border-border/20 max-h-[80px] overflow-y-auto panel-scroll">
              {loading ? "Fetching real-time metar..." : metar}
            </div>
            {!loading && a.windSpeed != null && (
              <div className="flex flex-wrap gap-x-2 text-[10px] font-num text-muted-foreground mt-1 pt-1 border-t border-border/20">
                <span>
                  💨 Wind:{" "}
                  <b className="text-foreground">
                    {Math.round(a.windSpeed)}kt @ {Math.round(a.windDirection ?? 0)}°
                  </b>
                </span>
                <span>·</span>
                <span>
                  👁 Vis:{" "}
                  <b className="text-foreground">
                    {a.visibility != null ? `${a.visibility.toFixed(1)}mi` : "—"}
                  </b>
                </span>
                {a.ceiling != null && (
                  <>
                    <span>·</span>
                    <span>
                      ☁ Ceil: <b className="text-foreground">{Math.round(a.ceiling)}ft</b>
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* NOTAMs Section */}
          {notams.length > 0 && (
            <div className="space-y-1 bg-warning/5 border border-warning/20 p-2 rounded-lg">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-warning font-semibold">
                <Calendar className="h-3 w-3 text-warning" />
                Active NOTAMs ({notams.length})
              </div>
              <div className="space-y-1 max-h-[80px] overflow-y-auto panel-scroll pr-1">
                {notams.map((notam, idx) => (
                  <div
                    key={idx}
                    className="text-[9.5px] leading-tight text-foreground/80 font-mono pl-1.5 border-l-2 border-warning/40 py-0.5 hover:text-foreground transition-colors"
                  >
                    {notam}
                  </div>
                ))}
              </div>
            </div>
          )}
          {onSelectAirport && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelectAirport(a.icao);
              }}
              className="w-full mt-2.5 h-7 rounded bg-aviation text-slate-950 hover:opacity-90 font-bold text-[9.5px] tracking-wider uppercase transition flex items-center justify-center gap-1.5 shadow-sm font-display cursor-pointer"
            >
              ✈️ Open Airport Briefing
            </button>
          )}
        </div>
      </Tooltip>
      )}
    </CircleMarker>
  );
}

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
  onSelectAirport,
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
        <MapLibreTileLayer key={activeStyle.id} url={activeUrl} style={activeUrl} attribution={activeStyle.attribution} mode={mode} />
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
            <AirportMarker
              key={a.icao}
              a={a}
              refData={ref}
              onSelect={onSelect}
              onPoiClick={onPoiClick}
              onSelectAirport={onSelectAirport}
            />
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
        <Marker position={[selected.lat, selected.lon]} icon={customPinIcon}>
          <Popup>
            <div className="font-num text-xs">
              {formatDMS(selected.lat, true)}, {formatDMS(selected.lon, false)}
            </div>
          </Popup>
        </Marker>
      )}

      {mode === "aviation" && (routeWaypoints?.length || proximityTargets?.length) && (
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
