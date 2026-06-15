"use client";
import { useEffect, useState, useRef } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, CircleMarker, Popup, Tooltip, useMapEvents, Polyline } from "react-leaflet";
import { useServerFn } from "@tanstack/react-start";
import { getMetar } from "@/lib/weather/aviation.functions";
import { AlertTriangle, Info, Calendar, Navigation, Compass } from "lucide-react";
import { MapLibreTileLayer } from "./MapLibreTileLayer";
import { getOfflineCache } from "@/lib/offline/routeCache";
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
  cityData?: Array<{ name: string; lat: number; lon: number; temperature: number; windSpeed: number; weatherCode?: number }>;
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
  // NASA GIBS settings
  gibsSatellite?: "terra" | "aqua" | "viirs";
  gibsDate?: string;
  gibsBaseUrl?: string;
  satelliteOpacity?: { vis: number; ir: number; wv: number };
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
function getIcaoHash(icao: string): number {
  let hash = 0;
  for (let i = 0; i < icao.length; i++) {
    hash = (hash << 5) - hash + icao.charCodeAt(i);
  }
  return Math.abs(hash);
}

function generateMockNotams(icao: string, name: string): string[] {
  const hash = getIcaoHash(icao);
  
  const pool = [
    "RUNWAY WIP (WORK IN PROGRESS) NEAR TAXIWAY CHARLIE. TAXI SPEED RESTRICTED TO 10KTS.",
    "BIRD CONCENTRATION IN THE VICINITY OF AIRFIELD. INCREASED FLOCK ACTIVITY REPORTED IN RUNWAY CORRIDORS.",
    "AIRPORT OBSTACLE (MOBILE CRANE) 1.8NM NE OF FIELD. HEIGHT 142FT AGL. NIGHT MARKED.",
    "NAVIGATION AID (VOR/DME) 'IBB' 115.30 MHZ OPERATING IN STANDBY MODE DUE TO ANCILLARY APU MAINTENANCE.",
    "RUNWAY APPROACH LIGHTING SYSTEM (ALS) OUT OF SERVICE DUE TO TRANSISTOR ANCILLARY UPGRADES.",
    "TAXIWAY FOXTROT WIDTH REDUCED TO 15 METERS. WIDEBODY AIRCRAFT EXERCISE TRANSIT CAUTION.",
    "GPS AND GNSS SATELLITE NAVIGATION ADVISORY: EXPECT MINOR SIGNAL DEGRADATION DUE TO SOLAR IONOSPHERIC ACTIVITY.",
    "FUEL REFUELING DELAYS OF UP TO 30 MINUTES EXPECTED DUE TO HYDRANT PUMP VALVE MAINTENANCE.",
    "CAT-II ILS RWY 28 LOCALIZER CALIBRATION IN PROGRESS. EXPECT MINOR INTERCEPTER VECTORING DELAYS.",
    "DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS DUE TO RUNWAY SURFACE RECONSTRUCTION WORKS.",
    "WIND SHEAR ADVISORY: SPEED FLUCTUATIONS AND ROTATING VORTICES DETECTED ON APPROACH TO RUNWAY 09.",
    "OBSTACLE (RADIO TOWER) 2.4NM WEST OF AERODROME. OBSTACLE ELEVATION 320FT AMSL. RED NIGHT FLASHING LIGHT OPERATIVE."
  ];

  // Pick 2 completely unique NOTAMs based on the station's ICAO hash
  const idx1 = hash % pool.length;
  const idx2 = (hash + 3) % pool.length;
  
  return [
    `${icao}: ${pool[idx1]}`,
    `${icao}: ${pool[idx2]}`
  ];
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

  const fetchMetar = useServerFn(getMetar);

  useEffect(() => {
    if (!hovered) return;
    let active = true;
    setLoading(true);

    const loadData = async () => {
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        const cache = getOfflineCache();
        const cachedStation = cache?.stations[a.icao];
        if (cachedStation) {
          setMetar(cachedStation.metar ?? "Cached METAR: Offline");
          setNotams(cachedStation.notams ?? ["Offline: No cached NOTAMs"]);
          setWarnings(cachedStation.warnings ?? ["Offline Mode"]);
          setLoading(false);
          return;
        }
      }

      try {
        const metarData = await fetchMetar({ data: { icao: a.icao } });
        if (!active) return;
        setMetar(metarData?.raw ?? "No METAR reported");

        const notamList = generateMockNotams(a.icao, refData?.name || a.icao);
        const warningList = generateMockWarnings(a.category, metarData?.observation);

        setNotams(notamList);
        setWarnings(warningList);
      } catch (e) {
        console.error("Error loading dblclick data", e);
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
        dblclick: (e) => {
          e.originalEvent.stopPropagation();
          setHovered((v) => !v);
        },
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
            <div className="flex items-center gap-2 shrink-0">
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm border h-fit"
                style={{
                  backgroundColor: catColor + "15",
                  borderColor: catColor + "40",
                  color: catColor,
                }}
              >
                {a.category}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setHovered(false);
                }}
                className="text-muted-foreground hover:text-foreground text-[11px] font-bold p-0.5 cursor-pointer"
                title="Close Popup"
              >
                ✕
              </button>
            </div>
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

function getWeatherEmoji(code: number): string {
  if (code === 0) return "☀️";
  if (code === 1 || code === 2) return "🌤️";
  if (code === 3) return "☁️";
  if (code >= 45 && code <= 48) return "🌫️";
  if (code >= 51 && code <= 55) return "🌧️";
  if (code >= 61 && code <= 65) return "🌧️";
  if (code >= 71 && code <= 75) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}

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
  gibsSatellite,
  gibsDate,
  gibsBaseUrl,
  satelliteOpacity,
}: Props) {
  const styleDef = getMapStyleById(mapStyleId);
  const styleUrl = resolveMapStyleUrl(styleDef, { googleMapsApiKey, maplibreStyleUrl });
  const fallbackStyle = getMapStyleById(DEFAULT_MAP_STYLE_ID);
  const fallbackUrl = resolveMapStyleUrl(fallbackStyle, { googleMapsApiKey, maplibreStyleUrl })!;
  const activeStyle = styleUrl ? styleDef : fallbackStyle;
  const activeUrl = styleUrl ?? fallbackUrl;

  // NASA GIBS WMTS Parameters
  const gibsSat = gibsSatellite ?? "terra";
  
  // Calculate best live date to avoid incomplete/empty swaths
  const getBestLiveDate = () => {
    const now = new Date();
    const utcHours = now.getUTCHours();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const formatDate = (d: Date) => {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    
    // If before 10:00 UTC (3:30 PM IST), today's GIBS swaths for India are not complete.
    // Use yesterday's date to ensure complete coverage.
    return utcHours < 10 ? formatDate(yesterday) : formatDate(now);
  };

  const gibsDt = gibsDate && gibsDate.trim().length > 0 && gibsDate !== "default"
    ? gibsDate
    : getBestLiveDate();
  const gibsEndpoint = gibsBaseUrl && gibsBaseUrl.trim().length > 0 ? gibsBaseUrl.trim() : "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/";
  
  const baseUrlClean = gibsEndpoint.endsWith("/") ? gibsEndpoint : `${gibsEndpoint}/`;

  let visLayerPri = "MODIS_Terra_CorrectedReflectance_TrueColor";
  let visLayerSec = "MODIS_Aqua_CorrectedReflectance_TrueColor";
  
  let irLayerPri = "MODIS_Terra_Brightness_Temp_Band31_Day";
  let irLayerSec = "MODIS_Aqua_Brightness_Temp_Band31_Day";
  
  let wvLayerPri = "MODIS_Terra_Water_Vapor_Near_Infrared";
  let wvLayerSec = "MODIS_Aqua_Water_Vapor_Near_Infrared";
  
  let matrixSet = "GoogleMapsCompatible_Level9";

  if (gibsSat === "aqua") {
    visLayerPri = "MODIS_Aqua_CorrectedReflectance_TrueColor";
    visLayerSec = "MODIS_Terra_CorrectedReflectance_TrueColor";
    
    irLayerPri = "MODIS_Aqua_Brightness_Temp_Band31_Day";
    irLayerSec = "MODIS_Terra_Brightness_Temp_Band31_Day";
    
    wvLayerPri = "MODIS_Aqua_Water_Vapor_Near_Infrared";
    wvLayerSec = "MODIS_Terra_Water_Vapor_Near_Infrared";
  } else if (gibsSat === "viirs") {
    visLayerPri = "VIIRS_SNPP_CorrectedReflectance_TrueColor";
    visLayerSec = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
    
    irLayerPri = "VIIRS_SNPP_Brightness_Temp_BandM15_Day";
    irLayerSec = "MODIS_Aqua_Brightness_Temp_Band31_Day"; // fallback to MODIS Aqua
    
    wvLayerPri = "MODIS_Terra_Water_Vapor_Near_Infrared";
    wvLayerSec = "MODIS_Aqua_Water_Vapor_Near_Infrared";
  }

  const getGibsUrl = (layer: string, isPng: boolean) => {
    const ext = isPng ? "png" : "jpg";
    const endpointUrl = baseUrlClean.includes("gibs.earthdata.nasa.gov")
      ? baseUrlClean.replace("gibs.earthdata.nasa.gov", "gibs-{s}.earthdata.nasa.gov")
      : baseUrlClean;
    return `${endpointUrl}${layer}/default/${gibsDt}/${matrixSet}/{z}/{y}/{x}.${ext}`;
  };

  const visUrlPri = getGibsUrl(visLayerPri, false);
  const visUrlSec = getGibsUrl(visLayerSec, false);
  
  const irUrlPri = getGibsUrl(irLayerPri, false);
  const irUrlSec = getGibsUrl(irLayerSec, false);
  
  const wvUrlPri = getGibsUrl(wvLayerPri, true);
  const wvUrlSec = getGibsUrl(wvLayerSec, true);

  const visOpacity = satelliteOpacity?.vis ?? 0.5;
  const irOpacity = satelliteOpacity?.ir ?? 0.6;
  const wvOpacity = satelliteOpacity?.wv ?? 0.4;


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
    <>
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

        {activeOverlays["gibs-vis"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-vis-sec-${visLayerSec}-${gibsDt}`}
              url={visUrlSec}
              opacity={visOpacity * 0.9}
              zIndex={409}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-vis-pri-${visLayerPri}-${gibsDt}`}
              url={visUrlPri}
              opacity={visOpacity}
              zIndex={410}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
        )}
        {activeOverlays["gibs-ir"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-ir-sec-${irLayerSec}-${gibsDt}`}
              url={irUrlSec}
              opacity={irOpacity * 0.9}
              zIndex={411}
              maxNativeZoom={9}
              maxZoom={12}
              className={activeOverlays["gibs-highlight"] ? "gibs-hazardous-clouds" : "gibs-remove-black"}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-ir-pri-${irLayerPri}-${gibsDt}`}
              url={irUrlPri}
              opacity={irOpacity}
              zIndex={412}
              maxNativeZoom={9}
              maxZoom={12}
              className={activeOverlays["gibs-highlight"] ? "gibs-hazardous-clouds" : "gibs-remove-black"}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
        )}
        {activeOverlays["gibs-wv"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-wv-sec-${wvLayerSec}-${gibsDt}`}
              url={wvUrlSec}
              opacity={wvOpacity * 0.9}
              zIndex={413}
              maxNativeZoom={9}
              maxZoom={12}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-wv-pri-${wvLayerPri}-${gibsDt}`}
              url={wvUrlPri}
              opacity={wvOpacity}
              zIndex={414}
              maxNativeZoom={9}
              maxZoom={12}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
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
          cityData?.map((c) => {
            const temp = Math.round(c.temperature ?? 25);
            const color = interpolateColor(temp, SCALES.temperature);
            const emoji = getWeatherEmoji(c.weatherCode ?? 0);
            
            const icon = L.divIcon({
              html: `
                <div class="flex items-center gap-1.5 bg-slate-950/95 backdrop-blur-sm border rounded-full px-2.5 py-1 shadow-lg hover:scale-110 transition-transform cursor-pointer border-cyan-500/30" style="border-color: ${color}aa">
                  <span class="text-xs shrink-0">${emoji}</span>
                  <span class="text-[10.5px] font-bold font-num shrink-0" style="color: ${color}">${temp}°</span>
                  <span class="text-[9.5px] font-medium text-slate-200 max-w-[55px] truncate shrink-0">${c.name}</span>
                </div>
              `,
              className: "custom-city-marker-div",
              iconSize: [85, 24],
              iconAnchor: [42, 12],
            });

            return (
              <Marker
                key={c.name}
                position={[c.lat, c.lon]}
                icon={icon}
                eventHandlers={{ click: () => onSelect({ lat: c.lat, lon: c.lon }) }}
              >
                <Popup>
                  <div className="font-display text-sm">
                    <div className="font-semibold mb-1">{c.name}</div>
                    <div className="font-num text-xs text-muted-foreground space-y-0.5">
                      <div>🌡️ Temperature: <span className="font-semibold text-foreground font-num">${temp}°C</span></div>
                      <div>💨 Wind: <span className="font-semibold text-foreground font-num">${c.windSpeed?.toFixed(1)} m/s</span></div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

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

      {/* Off-screen SVG filters for processing GIBS satellite layers */}
      <svg style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}>
        {/* Isolates and colorizes high-convective cold cloud tops (CB/TCU) */}
        <filter id="cbtcu-filter" colorInterpolationFilters="sRGB">
          {/* Isolate high luminance (bright white/light grey pixels) which correspond to the coldest temperatures */}
          <feColorMatrix
            type="matrix"
            values="
              0 0 0 0 0.95
              0 0 0 0 0.27
              0 0 0 0 0.27
              1.2 1.2 1.2 0 -2.4
            "
          />
          {/* Glowing blur */}
          <feGaussianBlur stdDeviation="3" result="glowBlur" />
          <feMerge>
            <feMergeNode in="glowBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Removes black/night backgrounds from GIBS JPEG tiles */}
        <filter id="gibs-remove-black-filter" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="
              1 0 0 0 0
              0 1 0 0 0
              0 0 1 0 0
              4 4 4 0 -0.15
            "
          />
        </filter>
      </svg>
    </>
  );
}
