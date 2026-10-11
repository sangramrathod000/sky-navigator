"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import type { ObstructionResult } from "@/utils/obstructionAnalysis";
import { createPortal } from "react-dom";
import {
  Plane,
  Trash2,
  ArrowUp,
  ArrowDown,
  MapPin,
  Play,
  AlertTriangle,
  X,
  ChevronDown,
  ChevronUp,
  Wind,
  Thermometer,
  Cloud,
  Check,
  RotateCcw,
  Settings,
  Save,
  Pencil,
  Radio,
  Navigation,
  PlusCircle,
  Star,
  Crosshair,
  Loader2,
  Compass,
  Paperclip,
} from "lucide-react";
import { AIRCRAFT, type Aircraft } from "@/lib/weather/aircraft";
import { AVIATION_STATIONS, INDIA_WAYPOINTS, INDIA_HELIPADS } from "@/lib/weather/config";
import { formatHM, destinationPoint } from "@/lib/weather/flightMath";
import type { FpWaypoint, UseFlightPlan } from "@/lib/weather/flightPlan";
import { AttachmentManager } from "./AttachmentManager";
import { attachmentKeys } from "@/lib/weather/attachments";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  fp: UseFlightPlan;
  addPickMode: boolean;
  onTogglePickMode: () => void;
  /** mode = "sim" (replay) or "actual" (live GPS) */
  onStartFlight: (mode: "sim" | "actual") => void;
  onClose: () => void;
  /** Called whenever the active aircraft params change so HUD/Sim stay in sync */
  onAircraftChange?: (params: AircraftParams) => void;
  /** Current GPS position from simulator or real GPS – used for proximity waypoints */
  currentPosition?: { lat: number; lon: number } | null;
  /** When set, auto-open the marker modal pre-filled with these coords (from map click) */
  pendingMarkerCoords?: { lat: number; lon: number; addToRoute?: boolean } | null;
  /** Called after pendingMarkerCoords has been consumed */
  onPendingMarkerConsumed?: () => void;
  /** GPS available as Direct To / route origin */
  hasRouteOrigin?: boolean;
  gpsLocating?: boolean;
  gpsError?: string | null;
  gpsApproximate?: boolean;
  onRequestGps?: () => void;
  customMarkers: CustomMarker[];
  onCustomMarkersChange: (list: CustomMarker[]) => void;
  autoOpenSettings?: boolean;
  onSettingsClosed?: () => void;
  showObstructions?: boolean;
  onToggleObstructions?: () => void;
  highestObstruction?: ObstructionResult | null;
}

interface WindEdit {
  dir: string;
  spd: string;
  temp: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Aircraft param types & constants
// ─────────────────────────────────────────────────────────────────────────────

export interface AircraftParams {
  id: string;
  name: string;
  category: string;
  aircraftSymbol?: "fixed-wing" | "rotary-wing" | "other";
  cruiseKts: number;
  vneKts: number;
  vnoKts: number;
  fuelBurnGph: number;
  fuelCapacityGal: number;
  rangeNm: number;
  serviceCeilingFt: number;
  maxCrosswindKts: number;
  oatLimitHigh?: number;
  oatLimitLow?: number;
  powerSettingPct?: number;
  torquePct?: number;
  nrRpm?: number;
  mgwKg?: number;
  emptyWeightKg?: number;
  usefulLoadKg?: number;
  reserveFuelGal?: number;
  climbRateFpm?: number;
  descentRateFpm?: number;
  notes?: string;
}

const PARAM_FIELDS: {
  key: keyof AircraftParams;
  label: string;
  unit: string;
  type: "text" | "number";
  group: string;
  placeholder?: string;
}[] = [
  {
    key: "name",
    label: "Aircraft Name / Tail",
    unit: "",
    type: "text",
    group: "identity",
    placeholder: "e.g. VT-ABC Bell 407",
  },
  {
    key: "category",
    label: "Category",
    unit: "",
    type: "text",
    group: "identity",
    placeholder: "Helo / SEP / MEP / Jet",
  },
  {
    key: "aircraftSymbol",
    label: "Map Symbol Type",
    unit: "",
    type: "text",
    group: "identity",
  },
  { key: "cruiseKts", label: "Cruise Speed", unit: "kt", type: "number", group: "speeds" },
  { key: "vneKts", label: "Vne", unit: "kt", type: "number", group: "speeds" },
  { key: "vnoKts", label: "Vno", unit: "kt", type: "number", group: "speeds" },
  { key: "maxCrosswindKts", label: "Max X-Wind", unit: "kt", type: "number", group: "speeds" },
  { key: "fuelBurnGph", label: "Fuel Burn (cruise)", unit: "gph", type: "number", group: "fuel" },
  { key: "fuelCapacityGal", label: "Fuel Capacity", unit: "gal", type: "number", group: "fuel" },
  {
    key: "reserveFuelGal",
    label: "Reserve Fuel",
    unit: "gal",
    type: "number",
    group: "fuel",
    placeholder: "45 min equiv",
  },
  { key: "rangeNm", label: "Range (w/ reserve)", unit: "nm", type: "number", group: "fuel" },
  { key: "serviceCeilingFt", label: "Service Ceiling", unit: "ft", type: "number", group: "perf" },
  { key: "climbRateFpm", label: "Climb Rate (MTOW)", unit: "fpm", type: "number", group: "perf" },
  { key: "descentRateFpm", label: "Descent Rate", unit: "fpm", type: "number", group: "perf" },
  { key: "powerSettingPct", label: "Cruise Power", unit: "%", type: "number", group: "perf" },
  { key: "torquePct", label: "Torque (helo)", unit: "%", type: "number", group: "perf" },
  { key: "nrRpm", label: "NR / Rotor RPM (helo)", unit: "rpm", type: "number", group: "perf" },
  { key: "mgwKg", label: "Max Gross Wt", unit: "kg", type: "number", group: "weight" },
  { key: "emptyWeightKg", label: "Empty Weight", unit: "kg", type: "number", group: "weight" },
  { key: "usefulLoadKg", label: "Useful Load", unit: "kg", type: "number", group: "weight" },
  { key: "oatLimitHigh", label: "OAT Max", unit: "°C", type: "number", group: "limits" },
  { key: "oatLimitLow", label: "OAT Min", unit: "°C", type: "number", group: "limits" },
  {
    key: "notes",
    label: "Operator Notes",
    unit: "",
    type: "text",
    group: "notes",
    placeholder: "Fuel type, ATC callsign, special limits…",
  },
];

const PARAM_GROUPS = [
  { id: "identity", label: "Identity" },
  { id: "speeds", label: "Speeds" },
  { id: "fuel", label: "Fuel & Range" },
  { id: "perf", label: "Performance" },
  { id: "weight", label: "Weight" },
  { id: "limits", label: "OAT Limits" },
  { id: "notes", label: "Notes" },
];

function toParams(a: (typeof AIRCRAFT)[0]): AircraftParams {
  return {
    id: a.id,
    name: a.name,
    category: a.category,
    aircraftSymbol: a.category === "Helo" ? "rotary-wing" : "fixed-wing",
    cruiseKts: a.cruiseKts,
    vneKts: a.vneKts,
    vnoKts: a.vneKts - 10,
    fuelBurnGph: a.fuelBurnGph,
    fuelCapacityGal: a.fuelCapacityGal,
    rangeNm: a.rangeNm,
    serviceCeilingFt: a.serviceCeilingFt,
    maxCrosswindKts: a.maxCrosswindKts,
    powerSettingPct: 75,
    climbRateFpm: 800,
    descentRateFpm: 500,
    oatLimitHigh: 50,
    oatLimitLow: -20,
  };
}

const CUSTOM_ID_PREFIX = "custom_";
const LS_KEY = "skyNavigator_customAircraft";
const LS_MARKERS_KEY = "skyNavigator_customMarkers";

const REQUIRED_NUM_KEYS = ["cruiseKts", "fuelBurnGph", "fuelCapacityGal", "rangeNm", "serviceCeilingFt", "maxCrosswindKts", "vneKts"] as const;
const isGoodNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);
// FPS-17: a record is usable only if every required number is finite (cruise/burn must also be > 0)
const hasValidRequired = (p: Partial<AircraftParams> | null | undefined) =>
  !!p && REQUIRED_NUM_KEYS.every((k) => isGoodNum((p as Record<string, unknown>)[k])) && (p.cruiseKts ?? 0) > 0 && (p.fuelBurnGph ?? 0) > 0;
// drop undefined/NaN fields from an override so they can never overwrite a good base value
const cleanOverride = (o: Partial<AircraftParams> | undefined): Partial<AircraftParams> =>
  Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && !(typeof v === "number" && !Number.isFinite(v)))) as Partial<AircraftParams>;

function loadCustomAircraft(): AircraftParams[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    return Array.isArray(raw) ? (raw.filter((r) => hasValidRequired(r) && typeof r.id === "string") as AircraftParams[]) : [];
  } catch {
    return [];
  }
}
function saveCustomAircraft(list: AircraftParams[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn("Could not save aircraft list", e);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom Marker / User Waypoint types
// ─────────────────────────────────────────────────────────────────────────────

export type MarkerKind = "helipad" | "airport" | "fix" | "obstacle" | "custom";

export interface CustomMarker {
  id: string;
  name: string;
  ident: string;
  kind: MarkerKind;
  lat: number;
  lon: number;
  elevFt: number | null; // auto-fetched or pilot-set
  approachDir?: number; // magnetic degrees
  takeoffDir?: number; // magnetic degrees
  surfaceType?: string; // concrete / grass / unpaved
  notes?: string;
  pilotNotes?: string;
  addedAt: number;
  // auto-fetched weather snapshot
  weather?: {
    tempC?: number;
    windDirT?: number;
    windKts?: number;
    visKm?: number;
    desc?: string;
    fetchedAt?: number;
  } | null;
}

function loadCustomMarkers(): CustomMarker[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(LS_MARKERS_KEY) || "[]");
  } catch {
    return [];
  }
}
function saveCustomMarkers(list: CustomMarker[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LS_MARKERS_KEY, JSON.stringify(list));
}

// ─────────────────────────────────────────────────────────────────────────────
// Geo helpers
// ─────────────────────────────────────────────────────────────────────────────

function toRad(d: number) {
  return (d * Math.PI) / 180;
}

function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065;
  const dLat = toRad(lat2 - lat1),
    dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distPointToSegmentNm(
  pLat: number,
  pLon: number,
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  const scale = Math.cos(toRad((aLat + bLat) / 2));
  const px = (pLon - aLon) * scale,
    py = pLat - aLat;
  const dx = (bLon - aLon) * scale,
    dy = bLat - aLat;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
  return haversineNm(pLat, pLon, aLat + t * (bLat - aLat), aLon + t * (bLon - aLon));
}

// ─────────────────────────────────────────────────────────────────────────────
// Route corridor POIs
// ─────────────────────────────────────────────────────────────────────────────

const CORRIDOR_NM = 25;
const PROXIMITY_NM = 10; // near-aircraft radius

type PoiKind = "airport" | "helipad" | "vor" | "fix" | "user";
interface RoutePoi {
  ident: string;
  name: string;
  city?: string;
  lat: number;
  lon: number;
  kind: PoiKind;
  distNm: number;
  markerId?: string; // for user markers
}

function collectRoutePois(
  legs: { from: { lat: number; lon: number }; to: { lat: number; lon: number } }[],
  customMarkers: CustomMarker[],
): RoutePoi[] {
  if (legs.length === 0) return [];
  const pois: RoutePoi[] = [];
  const seen = new Set<string>();

  const tryAdd = (
    ident: string,
    name: string,
    lat: number,
    lon: number,
    kind: PoiKind,
    city?: string,
    markerId?: string,
  ) => {
    const key = `${kind}:${ident}:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    if (seen.has(key)) return;
    let minDist = Infinity;
    for (const leg of legs) {
      const d = distPointToSegmentNm(lat, lon, leg.from.lat, leg.from.lon, leg.to.lat, leg.to.lon);
      if (d < minDist) minDist = d;
    }
    if (minDist <= CORRIDOR_NM) {
      seen.add(key);
      pois.push({ ident, name, city, lat, lon, kind, distNm: minDist, markerId });
    }
  };

  AVIATION_STATIONS.forEach((a) => tryAdd(a.icao, a.name, a.lat, a.lon, "airport", a.city));
  INDIA_HELIPADS.forEach((h) => tryAdd(h.name.slice(0, 8).toUpperCase(), h.name, h.lat, h.lon, "helipad", h.city));
  INDIA_WAYPOINTS.forEach((w) => tryAdd(w.ident, w.name, w.lat, w.lon, w.type === "VOR" ? "vor" : "fix"));
  customMarkers.forEach((m) => tryAdd(m.ident, m.name, m.lat, m.lon, "user", undefined, m.id));

  return pois.sort((a, b) => a.distNm - b.distNm);
}

/** Collect all waypoints within PROXIMITY_NM of the aircraft's current position */
function collectProximityPois(
  pos: { lat: number; lon: number } | null | undefined,
  customMarkers: CustomMarker[],
): RoutePoi[] {
  if (!pos) return [];
  const pois: RoutePoi[] = [];
  const seen = new Set<string>();

  const tryAdd = (
    ident: string,
    name: string,
    lat: number,
    lon: number,
    kind: PoiKind,
    city?: string,
    markerId?: string,
  ) => {
    const key = `${kind}:${ident}`;
    if (seen.has(key)) return;
    const d = haversineNm(pos.lat, pos.lon, lat, lon);
    if (d <= PROXIMITY_NM) {
      seen.add(key);
      pois.push({ ident, name, city, lat, lon, kind, distNm: d, markerId });
    }
  };

  AVIATION_STATIONS.forEach((a) => tryAdd(a.icao, a.name, a.lat, a.lon, "airport", a.city));
  INDIA_HELIPADS.forEach((h) => tryAdd(h.name.slice(0, 8).toUpperCase(), h.name, h.lat, h.lon, "helipad", h.city));
  INDIA_WAYPOINTS.forEach((w) => tryAdd(w.ident, w.name, w.lat, w.lon, w.type === "VOR" ? "vor" : "fix"));
  customMarkers.forEach((m) => tryAdd(m.ident, m.name, m.lat, m.lon, "user", undefined, m.id));

  return pois.sort((a, b) => a.distNm - b.distNm);
}

// ─────────────────────────────────────────────────────────────────────────────
// POI kind styling
// ─────────────────────────────────────────────────────────────────────────────

const POI_STYLE: Record<PoiKind, { color: string; bg: string; label: string }> = {
  airport: { color: "#60a5fa", bg: "rgba(96,165,250,0.12)", label: "APT" },
  helipad: { color: "#34d399", bg: "rgba(52,211,153,0.12)", label: "HLP" },
  vor: { color: "#f59e0b", bg: "rgba(245,158,11,0.12)", label: "VOR" },
  fix: { color: "#a78bfa", bg: "rgba(167,139,250,0.12)", label: "FIX" },
  user: { color: "#f472b6", bg: "rgba(244,114,182,0.12)", label: "MRK" },
};

// ─────────────────────────────────────────────────────────────────────────────
// Elevation fetch helper (open-elevation.com — free, no key needed)
// ─────────────────────────────────────────────────────────────────────────────

async function fetchElevationFt(lat: number, lon: number): Promise<number | null> {
  try {
    const res = await fetch(
      `https://api.open-elevation.com/api/v1/lookup?locations=${lat.toFixed(6)},${lon.toFixed(6)}`,
    );
    const data = await res.json();
    const elev = data?.results?.[0]?.elevation;
    return elev != null ? Math.round(elev * 3.28084) : null; // m → ft
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Weather fetch helper (Open-Meteo — free, no key needed)
// ─────────────────────────────────────────────────────────────────────────────

async function fetchMarkerWeather(lat: number, lon: number): Promise<CustomMarker["weather"]> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,visibility,wind_speed_10m,wind_direction_10m,weather_code` +
      `&wind_speed_unit=kn`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const current = data?.current;
    return {
      tempC: current?.temperature_2m,
      windDirT: current?.wind_direction_10m,
      windKts: current?.wind_speed_10m,
      visKm: current?.visibility != null ? current.visibility / 1000 : undefined,
      desc: current?.weather_code != null ? wmoDescription(current.weather_code) : undefined,
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function wmoDescription(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 9) return "Fog";
  if (code <= 19) return "Drizzle";
  if (code <= 29) return "Rain";
  if (code <= 39) return "Snow";
  if (code <= 49) return "Fog";
  if (code <= 59) return "Drizzle";
  if (code <= 69) return "Rain";
  if (code <= 79) return "Snow";
  if (code <= 84) return "Rain showers";
  if (code <= 94) return "Snow showers";
  return "Thunderstorm";
}

// ─────────────────────────────────────────────────────────────────────────────
// Blank marker template
// ─────────────────────────────────────────────────────────────────────────────

function blankMarker(): CustomMarker {
  return {
    id: `marker_${Date.now()}`,
    name: "",
    ident: "",
    kind: "helipad",
    lat: 0,
    lon: 0,
    elevFt: null,
    approachDir: undefined,
    takeoffDir: undefined,
    surfaceType: "concrete",
    notes: "",
    pilotNotes: "",
    addedAt: Date.now(),
    weather: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export default function FlightPlanPanel({
  fp,
  addPickMode,
  onTogglePickMode,
  onStartFlight,
  onClose,
  onAircraftChange,
  currentPosition,
  pendingMarkerCoords,
  onPendingMarkerConsumed,
  hasRouteOrigin = false,
  gpsLocating = false,
  gpsError = null,
  gpsApproximate = false,
  onRequestGps,
  customMarkers,
  onCustomMarkersChange,
  autoOpenSettings,
  onSettingsClosed,
  showObstructions = false,
  onToggleObstructions,
  highestObstruction = null,
}: Props) {
  const [search, setSearch] = useState("");
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});
  const [windEdits, setWindEdits] = useState<Record<number, WindEdit>>({});
  const [poiFilter, setPoiFilter] = useState<PoiKind[]>(["airport", "helipad", "vor", "fix", "user"]);
  const [poiExpanded, setPoiExpanded] = useState(true);
  const [proximityExpanded, setProximityExpanded] = useState(true);

  // Aircraft settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customList, setCustomList] = useState<AircraftParams[]>(() => loadCustomAircraft());
  const [editParams, setEditParams] = useState<AircraftParams | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoOpenSettings) {
      openSettings();
      onSettingsClosed?.();
    }
  }, [autoOpenSettings, onSettingsClosed]);

  // Custom marker modal
  const [markerModalOpen, setMarkerModalOpen] = useState(false);
  const [editMarker, setEditMarker] = useState<CustomMarker | null>(null);
  const [markerElevLoading, setMarkerElevLoading] = useState(false);
  const [markerWeatherLoading, setMarkerWeatherLoading] = useState(false);
  const [markerIsEditing, setMarkerIsEditing] = useState(false); // true = editing existing
  const [addToRouteOnSave, setAddToRouteOnSave] = useState(false);
  const [linkWaypointIdOnSave, setLinkWaypointIdOnSave] = useState<string | null>(null);
  // Inline waypoint rename
  const [renamingWpId, setRenamingWpId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  // Per-waypoint attachment panel expansion
  const [attachmentsOpenId, setAttachmentsOpenId] = useState<string | null>(null);

  // Custom marker reference waypoint mode states
  const [refMode, setRefMode] = useState<"direct" | "reference">("direct");
  const [refSource, setRefSource] = useState<"search" | "route" | "custom">("search");
  const [refSearch, setRefSearch] = useState("");
  const [selectedRefPoint, setSelectedRefPoint] = useState<{ ident: string; name: string; lat: number; lon: number } | null>(null);
  const [customRefLat, setCustomRefLat] = useState("");
  const [customRefLon, setCustomRefLon] = useState("");
  const [refBearing, setRefBearing] = useState("");
  const [refDistance, setRefDistance] = useState("");

  const resetReferenceStates = useCallback(() => {
    setRefMode("direct");
    setRefSource("search");
    setRefSearch("");
    setSelectedRefPoint(null);
    setCustomRefLat("");
    setCustomRefLon("");
    setRefBearing("");
    setRefDistance("");
  }, []);

  const builtInParams = AIRCRAFT.map(toParams);
  const allAircraft = [...builtInParams, ...customList];

  const [paramOverrides, setParamOverrides] = useState<Record<string, Partial<AircraftParams>>>({});

  // ── FIX 1: Aircraft sync — resolve full params every render, not just on mount
  // The bug was that onAircraftChange only received partial overrides.
  // Now we always spread the full resolved params object.
  const activeBase = allAircraft.find((a) => a.id === fp.aircraftId) ?? builtInParams[0];
  const activeParams: AircraftParams = { ...activeBase, ...cleanOverride(paramOverrides[fp.aircraftId]) };

  // ── Sync to localStorage so LiveFlightHUD always reads current aircraft ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem("skyNav_activeAircraftId", fp.aircraftId);
    localStorage.setItem("skyNav_aircraftOverrides", JSON.stringify(paramOverrides));
    localStorage.setItem("skyNavigator_customAircraft", JSON.stringify(customList));
  }, [fp.aircraftId, paramOverrides, customList]);

  const prevAircraftRef = useRef<string>("");
  const prevParamsRef = useRef<string>("");

  useEffect(() => {
    const paramsKey = JSON.stringify(activeParams);
    const idChanged = prevAircraftRef.current !== fp.aircraftId;
    const paramsChanged = prevParamsRef.current !== paramsKey;
    if (idChanged || paramsChanged) {
      prevAircraftRef.current = fp.aircraftId;
      prevParamsRef.current = paramsKey;
      // Always emit the *fully resolved* params object — simulator/HUD get correct data
      onAircraftChange?.(activeParams);
    }
  });

  // Feed the resolved profile into the route calculation engine.
  useEffect(() => {
    fp.setAircraftOverride({
      id: fp.aircraftId,
      name: activeParams.name,
      category: activeParams.category as Aircraft["category"],
      climbFpm: activeParams.climbRateFpm,
      descentFpm: activeParams.descentRateFpm,
      cruiseKts: activeParams.cruiseKts,
      vneKts: activeParams.vneKts,
      vnoKts: activeParams.vnoKts,
      fuelBurnGph: activeParams.fuelBurnGph,
      fuelCapacityGal: activeParams.fuelCapacityGal,
      rangeNm: activeParams.rangeNm,
      serviceCeilingFt: activeParams.serviceCeilingFt,
      maxCrosswindKts: activeParams.maxCrosswindKts,
      icingCapable: false,
      pressurized: false,
    });
  }, [
    fp.setAircraftOverride,
    fp.aircraftId,
    activeParams.id,
    activeParams.name,
    activeParams.category,
    activeParams.climbRateFpm,
    activeParams.descentRateFpm,
    activeParams.cruiseKts,
    activeParams.vneKts,
    activeParams.vnoKts,
    activeParams.fuelBurnGph,
    activeParams.fuelCapacityGal,
    activeParams.rangeNm,
    activeParams.serviceCeilingFt,
    activeParams.maxCrosswindKts,
  ]);

  // ── Auto-open marker modal when map-click coords arrive from WeatherApp ──
  useEffect(() => {
    if (!pendingMarkerCoords) return;
    resetReferenceStates();
    const m = blankMarker();
    m.lat = parseFloat(pendingMarkerCoords.lat.toFixed(6));
    m.lon = parseFloat(pendingMarkerCoords.lon.toFixed(6));
    setEditMarker(m);
    setMarkerIsEditing(false);
    setAddToRouteOnSave(pendingMarkerCoords.addToRoute ?? false);
    setLinkWaypointIdOnSave(null);
    setMarkerModalOpen(true);
    onPendingMarkerConsumed?.();
  }, [pendingMarkerCoords, resetReferenceStates]);

  // Auto-fetch elevation when opening a new marker with coordinates
  useEffect(() => {
    if (!markerModalOpen || !editMarker || markerIsEditing) return;
    if (!editMarker.lat || !editMarker.lon || editMarker.elevFt != null) return;
    let cancelled = false;
    (async () => {
      setMarkerElevLoading(true);
      const ft = await fetchElevationFt(editMarker.lat, editMarker.lon);
      if (!cancelled) {
        setEditMarker((prev) => (prev ? { ...prev, elevFt: ft } : null));
        setMarkerElevLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [markerModalOpen, markerIsEditing, editMarker?.lat, editMarker?.lon]);

  // Auto-calculate coordinates when range & bearing reference parameters change
  useEffect(() => {
    if (refMode !== "reference" || !editMarker) return;

    let baseLat = 0;
    let baseLon = 0;
    let baseValid = false;

    if (refSource === "custom") {
      const latVal = parseFloat(customRefLat);
      const lonVal = parseFloat(customRefLon);
      if (!isNaN(latVal) && !isNaN(lonVal)) {
        baseLat = latVal;
        baseLon = lonVal;
        baseValid = true;
      }
    } else if (selectedRefPoint) {
      baseLat = selectedRefPoint.lat;
      baseLon = selectedRefPoint.lon;
      baseValid = true;
    }

    const bearingVal = parseFloat(refBearing);
    const distanceVal = parseFloat(refDistance);

    if (baseValid && !isNaN(bearingVal) && !isNaN(distanceVal) && distanceVal >= 0) {
      try {
        const dest = destinationPoint({ lat: baseLat, lon: baseLon }, bearingVal, distanceVal);
        const targetLat = parseFloat(dest.lat.toFixed(6));
        const targetLon = parseFloat(dest.lon.toFixed(6));

        if (targetLat !== editMarker.lat || targetLon !== editMarker.lon) {
          setEditMarker((prev) => (prev ? { ...prev, lat: targetLat, lon: targetLon } : null));
        }
      } catch (err) {
        console.error("Geodesic destinationPoint calculation failed:", err);
      }
    }
  }, [refMode, refSource, selectedRefPoint, customRefLat, customRefLon, refBearing, refDistance, editMarker?.lat, editMarker?.lon]);

  // ── Waypoint search ───────────────────────────────────────────────────────
  const q = search.trim().toUpperCase();
  const matches = q
    ? [
        ...AVIATION_STATIONS.filter(
          (a) => a.icao.includes(q) || a.name.toUpperCase().includes(q) || a.city?.toUpperCase().includes(q),
        ).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "airport" as const })),
        ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(q) || w.name.toUpperCase().includes(q)).map((w) => ({
          ident: w.ident,
          name: w.name,
          lat: w.lat,
          lon: w.lon,
          type: w.type === "VOR" ? ("vor" as const) : ("fix" as const),
        })),
        ...INDIA_HELIPADS.filter((h) => h.name.toUpperCase().includes(q) || h.city.toUpperCase().includes(q)).map(
          (h) => ({ ident: "HLP", name: h.name, lat: h.lat, lon: h.lon, type: "helipad" as const }),
        ),
        // Also search user markers
        ...customMarkers
          .filter((m) => m.name.toUpperCase().includes(q) || m.ident.toUpperCase().includes(q))
          .map((m) => ({ ident: m.ident, name: m.name, lat: m.lat, lon: m.lon, type: "fix" as const })),
      ].slice(0, 8)
    : [];

  const { aircraft, totals, legs, waypoints, cruiseAltFt, cruiseLevels } = fp;
  const missingWindCount = legs.filter((leg) => !leg.wind).length;

  // ── Route corridor POIs ───────────────────────────────────────────────────
  const routePois = collectRoutePois(legs, customMarkers);
  const filteredPois = routePois.filter((p) => poiFilter.includes(p.kind));

  // ── FIX 2: Proximity waypoints — waypoints near the aircraft's current position
  const proximityPois = collectProximityPois(currentPosition, customMarkers);

  // ── Wind helpers ──────────────────────────────────────────────────────────
  const applyWindEdit = (i: number) => {
    const e = windEdits[i];
    if (!e) return;
    const dir = parseFloat(e.dir),
      spd = parseFloat(e.spd),
      temp = parseFloat(e.temp);
    if (!Number.isFinite(dir) || dir < 0 || dir > 360 || !Number.isFinite(spd) || spd < 0) return;
    const newWinds: Record<number, { dirFromTrue: number; speedKts: number; tempC?: number; source?: "model" | "manual" }> = {};
    legs.forEach((l, idx) => {
      if (l.wind)
        newWinds[idx] = {
          dirFromTrue: l.wind.dirFromTrue,
          speedKts: l.wind.speedKts,
          ...(l.wind.tempC != null ? { tempC: l.wind.tempC } : {}),
          source: l.wind.source,
        };
    });
    newWinds[i] = {
      dirFromTrue: dir === 360 ? 0 : dir,
      speedKts: spd,
      ...(Number.isFinite(temp) ? { tempC: temp } : {}),
      source: "manual",
    };
    fp.setLegWinds(newWinds);
  };

  const resetWindEdit = (i: number) =>
    setWindEdits((prev) => {
      const n = { ...prev };
      delete n[i];
      return n;
    });

  const setWindField = (i: number, field: keyof WindEdit, value: string, l: (typeof legs)[0]) =>
    setWindEdits((prev) => ({
      ...prev,
      [i]: {
        dir: prev[i]?.dir ?? (l.wind ? String(Math.round(l.wind.dirFromTrue)) : ""),
        spd: prev[i]?.spd ?? (l.wind ? String(Math.round(l.wind.speedKts)) : ""),
        temp: prev[i]?.temp ?? (l.wind?.tempC != null ? String(Math.round(l.wind.tempC)) : ""),
        [field]: value,
      },
    }));

  // ── Aircraft settings helpers ─────────────────────────────────────────────
  const openSettings = () => {
    setEditParams({ ...activeParams });
    setIsAddingNew(false);
    setSettingsOpen(true);
  };
  const openAddNew = () => {
    setEditParams({
      id: `${CUSTOM_ID_PREFIX}${Date.now()}`,
      name: "",
      category: "Helo",
      aircraftSymbol: "rotary-wing",
      cruiseKts: 120,
      vneKts: 150,
      vnoKts: 130,
      fuelBurnGph: 35,
      fuelCapacityGal: 100,
      rangeNm: 200,
      serviceCeilingFt: 10000,
      maxCrosswindKts: 17,
      powerSettingPct: 75,
      climbRateFpm: 800,
      descentRateFpm: 500,
      oatLimitHigh: 50,
      oatLimitLow: -20,
    });
    setIsAddingNew(true);
    setSettingsOpen(true);
  };

  const saveSettings = () => {
    if (!editParams) return;
    // FPS-17: block saving blank/invalid required numbers (they crashed the panel and the plan engine)
    if (!hasValidRequired(editParams)) {
      window.alert("Cannot save: Cruise, Fuel burn, Fuel capacity, Range, Service ceiling, Max crosswind and Vne must all be filled with valid numbers (cruise and burn above 0).");
      return;
    }
    if (isAddingNew) {
      const updated = [...customList, editParams];
      setCustomList(updated);
      saveCustomAircraft(updated);
      fp.setAircraft(editParams.id);
    } else {
      setParamOverrides((prev) => ({ ...prev, [editParams.id]: editParams }));
      if (editParams.id.startsWith(CUSTOM_ID_PREFIX)) {
        const updated = customList.map((c) => (c.id === editParams.id ? editParams : c));
        setCustomList(updated);
        saveCustomAircraft(updated);
      }
    }
    setSettingsOpen(false);
    setEditParams(null);
  };

  const deleteCustom = (id: string) => {
    const updated = customList.filter((c) => c.id !== id);
    setCustomList(updated);
    saveCustomAircraft(updated);
    if (fp.aircraftId === id) fp.setAircraft(AIRCRAFT[0].id);
  };

  const setField = (key: keyof AircraftParams, value: string) => {
    if (!editParams) return;
    const field = PARAM_FIELDS.find((f) => f.key === key);
    setEditParams((p) =>
      p ? { ...p, [key]: field?.type === "number" ? (value === "" ? undefined : parseFloat(value)) : value } : null,
    );
  };

  // Computed modal stats
  const computedEndurance =
    editParams?.fuelCapacityGal && editParams.fuelBurnGph
      ? (editParams.fuelCapacityGal / editParams.fuelBurnGph).toFixed(1)
      : null;
  const computedRange =
    computedEndurance && editParams ? Math.round(parseFloat(computedEndurance) * (editParams.cruiseKts ?? 0)) : null;
  const computedPayload =
    editParams?.mgwKg && editParams.emptyWeightKg ? Math.round(editParams.mgwKg - editParams.emptyWeightKg) : null;
  const computedFuelWeight = editParams?.fuelCapacityGal ? Math.round(editParams.fuelCapacityGal * 2.72) : null;

  // ── Toggle POI filter chip ────────────────────────────────────────────────
  const togglePoiKind = (k: PoiKind) =>
    setPoiFilter((prev) => (prev.includes(k) ? (prev.length > 1 ? prev.filter((x) => x !== k) : prev) : [...prev, k]));

  // ── Custom Marker helpers ─────────────────────────────────────────────────

  const openAddMarker = () => {
    resetReferenceStates();
    const m = blankMarker();
    if (currentPosition) {
      m.lat = parseFloat(currentPosition.lat.toFixed(6));
      m.lon = parseFloat(currentPosition.lon.toFixed(6));
    }
    setEditMarker(m);
    setMarkerIsEditing(false);
    setAddToRouteOnSave(false);
    setLinkWaypointIdOnSave(null);
    setMarkerModalOpen(true);
  };

  const openEditMarker = (m: CustomMarker) => {
    resetReferenceStates();
    setEditMarker({ ...m });
    setMarkerIsEditing(true);
    setAddToRouteOnSave(false);
    setLinkWaypointIdOnSave(null);
    setMarkerModalOpen(true);
  };

  const openEditUserWaypoint = (w: FpWaypoint) => {
    resetReferenceStates();
    const existing = w.markerId ? customMarkers.find((cm) => cm.id === w.markerId) : undefined;
    if (existing) {
      setEditMarker({ ...existing });
      setMarkerIsEditing(true);
    } else {
      const m = blankMarker();
      m.name = w.ident === "USER" && /^User \d+$/.test(w.name) ? "" : w.name;
      m.ident = w.ident === "USER" ? "" : w.ident;
      m.lat = w.lat;
      m.lon = w.lon;
      m.kind = "custom";
      setEditMarker(m);
      setMarkerIsEditing(false);
    }
    setAddToRouteOnSave(false);
    setLinkWaypointIdOnSave(w.id);
    setMarkerModalOpen(true);
  };

  const syncWaypointFromMarker = (marker: CustomMarker, ident: string) => {
    const patch = {
      ident,
      name: marker.name,
      lat: marker.lat,
      lon: marker.lon,
      type: "user" as const,
      markerId: marker.id,
    };
    if (linkWaypointIdOnSave) {
      fp.updateWaypoint(linkWaypointIdOnSave, patch);
      return;
    }
    const linked = fp.waypoints.find((w) => w.markerId === marker.id);
    if (linked) fp.updateWaypoint(linked.id, patch);
  };

  const autoFetchElevation = useCallback(async () => {
    if (!editMarker || !editMarker.lat || !editMarker.lon) return;
    setMarkerElevLoading(true);
    const ft = await fetchElevationFt(editMarker.lat, editMarker.lon);
    setEditMarker((prev) => (prev ? { ...prev, elevFt: ft } : null));
    setMarkerElevLoading(false);
  }, [editMarker?.lat, editMarker?.lon]);

  const autoFetchWeather = useCallback(async () => {
    if (!editMarker || !editMarker.lat || !editMarker.lon) return;
    setMarkerWeatherLoading(true);
    const weather = await fetchMarkerWeather(editMarker.lat, editMarker.lon);
    setEditMarker((prev) => (prev ? { ...prev, weather } : null));
    setMarkerWeatherLoading(false);
  }, [editMarker?.lat, editMarker?.lon]);

  const saveMarker = async () => {
    if (!editMarker || !editMarker.name || !editMarker.lat || !editMarker.lon) return;
    const ident = editMarker.ident.trim() || editMarker.name.slice(0, 6).toUpperCase().replace(/\s+/g, "");
    const toSave = { ...editMarker, ident };

    let updated: CustomMarker[];
    if (markerIsEditing) {
      updated = customMarkers.map((m) => (m.id === toSave.id ? toSave : m));
    } else {
      updated = [...customMarkers, toSave];
    }
    onCustomMarkersChange(updated);
    saveCustomMarkers(updated);

    if (addToRouteOnSave) {
      fp.addWaypoint({
        ident,
        name: toSave.name,
        lat: toSave.lat,
        lon: toSave.lon,
        type: "user",
        markerId: toSave.id,
      });
    } else {
      syncWaypointFromMarker(toSave, ident);
    }

    setMarkerModalOpen(false);
    setEditMarker(null);
    setAddToRouteOnSave(false);
    setLinkWaypointIdOnSave(null);
  };

  const deleteMarker = (id: string) => {
    const updated = customMarkers.filter((m) => m.id !== id);
    onCustomMarkersChange(updated);
    saveCustomMarkers(updated);
  };

  const setMarkerField = <K extends keyof CustomMarker>(key: K, value: CustomMarker[K]) => {
    setEditMarker((prev) => (prev ? { ...prev, [key]: value } : null));
  };

  const MARKER_KIND_LABELS: Record<MarkerKind, string> = {
    helipad: "Helipad",
    airport: "Airstrip / Airport",
    fix: "Reporting Fix",
    obstacle: "Obstacle",
    custom: "Custom Point",
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Aircraft Settings Modal ────────────────────────────────────────── */}
      {settingsOpen &&
        editParams &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div
              ref={modalRef}
              className="relative w-[480px] max-h-[90vh] bg-panel border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/80">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-aviation" />
                  <span className="font-semibold text-sm uppercase tracking-wider">
                    {isAddingNew ? "Add Custom Aircraft" : `Edit: ${activeParams.name}`}
                  </span>
                </div>
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Auto-calc bar */}
              {(computedEndurance || computedRange || computedPayload) && (
                <div className="flex items-center flex-wrap gap-3 px-4 py-2 bg-aviation/10 border-b border-aviation/20 text-[10px] font-num">
                  <span className="text-aviation font-semibold uppercase tracking-wider text-[9px]">
                    Auto-Calculated
                  </span>
                  {computedEndurance && (
                    <span>
                      Endurance <strong>{computedEndurance} hr</strong>
                    </span>
                  )}
                  {computedRange && (
                    <span>
                      Range <strong>{computedRange} nm</strong>
                    </span>
                  )}
                  {computedPayload && (
                    <span>
                      Payload <strong>{computedPayload} kg</strong>
                    </span>
                  )}
                  {computedFuelWeight && (
                    <span>
                      Fuel wt <strong>~{computedFuelWeight} kg</strong>
                    </span>
                  )}
                </div>
              )}

              {/* Fields */}
              <div className="overflow-y-auto flex-1 px-4 py-3 space-y-4 panel-scroll">
                {PARAM_GROUPS.map((grp) => {
                  const fields = PARAM_FIELDS.filter((f) => f.group === grp.id);
                  return (
                    <div key={grp.id}>
                      <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5">
                        {grp.label}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {fields.map((f) => {
                          if (f.key === "aircraftSymbol") {
                            return (
                              <div key={String(f.key)}>
                                <div className="text-[10px] text-muted-foreground mb-0.5">
                                  {f.label}
                                </div>
                                <select
                                  value={editParams.aircraftSymbol ?? "fixed-wing"}
                                  onChange={(e) => setField("aircraftSymbol", e.target.value)}
                                  className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-aviation/60 focus:outline-none transition"
                                >
                                  <option value="fixed-wing">✈ Fixed Wing</option>
                                  <option value="rotary-wing">🚁 Rotary Wing</option>
                                  <option value="other">🧭 Other / Pointer</option>
                                </select>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={String(f.key)}
                              className={f.key === "name" || f.key === "notes" ? "col-span-2" : ""}
                            >
                              <div className="text-[10px] text-muted-foreground mb-0.5">
                                {f.label} {f.unit && <span className="opacity-60">({f.unit})</span>}
                              </div>
                              <div className="relative">
                                <input
                                  type={f.type}
                                  value={
                                    editParams[f.key] !== undefined && editParams[f.key] !== null
                                      ? String(editParams[f.key])
                                      : ""
                                  }
                                  onChange={(e) => setField(f.key, e.target.value)}
                                  placeholder={f.placeholder ?? (f.type === "number" ? "—" : "")}
                                  className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-aviation/60 focus:outline-none transition"
                                />
                                {f.unit && (
                                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-muted-foreground pointer-events-none">
                                    {f.unit}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {editParams.oatLimitHigh !== undefined && (
                  <div className="rounded bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[10px] text-amber-400 flex items-start gap-2">
                    <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                    <span>
                      OAT limits are placeholders. Always verify against your RFM/AFM, especially for hot-and-high ops.
                    </span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-card/80">
                {!isAddingNew && editParams.id.startsWith(CUSTOM_ID_PREFIX) ? (
                  <button
                    onClick={() => {
                      deleteCustom(editParams.id);
                      setSettingsOpen(false);
                    }}
                    className="text-[11px] text-destructive hover:opacity-80 flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete Aircraft
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSettingsOpen(false)}
                    className="h-8 px-3 rounded bg-secondary text-muted-foreground hover:text-foreground text-[11px] transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveSettings}
                    className="h-8 px-4 rounded bg-aviation text-slate-900 font-semibold text-[11px] flex items-center gap-1.5 hover:opacity-90 transition"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isAddingNew ? "Add Aircraft" : "Apply & Recalculate"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* ── Custom Marker Modal ────────────────────────────────────────────── */}
      {markerModalOpen &&
        editMarker &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="relative w-[500px] max-h-[92vh] bg-panel border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/80">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-pink-400" />
                  <span className="font-semibold text-sm uppercase tracking-wider">
                    {markerIsEditing ? "Edit Marker" : "Add Custom Waypoint / Marker"}
                  </span>
                </div>
                <button
                  onClick={() => setMarkerModalOpen(false)}
                  className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 px-4 py-3 space-y-4 panel-scroll">
                {/* Identity */}
                <div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5">
                    Identity
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <div className="text-[10px] text-muted-foreground mb-0.5">Name *</div>
                      <input
                        type="text"
                        value={editMarker.name}
                        onChange={(e) => setMarkerField("name", e.target.value)}
                        placeholder="e.g. Rooftop Helipad AIIMS"
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-pink-400/60 focus:outline-none transition"
                      />
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-0.5">Short Ident (auto if blank)</div>
                      <input
                        type="text"
                        value={editMarker.ident}
                        onChange={(e) => setMarkerField("ident", e.target.value.toUpperCase().slice(0, 6))}
                        placeholder="AIIMS1"
                        className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                      />
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-0.5">Type</div>
                      <select
                        value={editMarker.kind}
                        onChange={(e) => setMarkerField("kind", e.target.value as MarkerKind)}
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-pink-400/60 focus:outline-none transition"
                      >
                        {(Object.keys(MARKER_KIND_LABELS) as MarkerKind[]).map((k) => (
                          <option key={k} value={k}>
                            {MARKER_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Coordinates */}
                <div>
                                    <div className="flex items-center justify-between mb-1.5 border-b border-border pb-0.5">
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                      Coordinates Mode
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setRefMode("direct")}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition ${
                          refMode === "direct"
                            ? "bg-pink-500/10 border-pink-500/35 text-pink-400"
                            : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Direct Coords
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefMode("reference")}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition ${
                          refMode === "reference"
                            ? "bg-pink-500/10 border-pink-500/35 text-pink-400"
                            : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Range & Bearing
                      </button>
                    </div>
                  </div>

                  {refMode === "direct" ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Latitude *</div>
                        <input
                          type="number"
                          step="0.000001"
                          value={editMarker.lat || ""}
                          onChange={(e) => setMarkerField("lat", parseFloat(e.target.value) || 0)}
                          placeholder="28.614540"
                          className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Longitude *</div>
                        <input
                          type="number"
                          step="0.000001"
                          value={editMarker.lon || ""}
                          onChange={(e) => setMarkerField("lon", parseFloat(e.target.value) || 0)}
                          placeholder="77.202900"
                          className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 bg-secondary/15 p-2.5 rounded-lg border border-border/60">
                      {/* Reference Source Toggles */}
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                          Reference Base
                        </span>
                        <div className="flex gap-1">
                          {(["search", "route", "custom"] as const).map((src) => (
                            <button
                              key={src}
                              type="button"
                              onClick={() => {
                                setRefSource(src);
                                setSelectedRefPoint(null);
                                setRefSearch("");
                              }}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition ${
                                refSource === src
                                  ? "bg-pink-500 text-white"
                                  : "bg-secondary text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {src === "search" ? "Db Search" : src === "route" ? "Flight Plan" : "Custom Base"}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Source details input */}
                      {refSource === "search" && (
                        <div className="space-y-1">
                          <div className="text-[10px] text-muted-foreground mb-0.5">Search Reference Airport/Waypoint</div>
                          <div className="relative">
                            <input
                              type="text"
                              value={refSearch}
                              onChange={(e) => setRefSearch(e.target.value)}
                              placeholder="Type ident e.g. VIDP, VIJP, GUR..."
                              className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                            />
                            {selectedRefPoint && (
                              <button
                                type="button"
                                onClick={() => setSelectedRefPoint(null)}
                                className="absolute right-2 top-1.5 text-xs text-destructive hover:underline font-semibold"
                              >
                                Clear
                              </button>
                            )}
                          </div>

                          {/* Reference matches dropdown list */}
                          {!selectedRefPoint && refSearch.trim() && (() => {
                            const sq = refSearch.trim().toUpperCase();
                            const dbMatches = [
                              ...AVIATION_STATIONS.filter(
                                (a) => a.icao.includes(sq) || a.name.toUpperCase().includes(sq)
                              ).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "Airport" })),
                              ...INDIA_WAYPOINTS.filter(
                                (w) => w.ident.includes(sq) || w.name.toUpperCase().includes(sq)
                              ).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon, type: w.type })),
                            ].slice(0, 5);

                            if (dbMatches.length === 0) {
                              return <div className="text-[10px] text-muted-foreground italic mt-1">No stations found</div>;
                            }

                            return (
                              <div className="rounded border border-border bg-popover text-popover-foreground shadow-md max-h-36 overflow-y-auto mt-1 p-1 space-y-0.5">
                                {dbMatches.map((m) => (
                                  <button
                                    key={`Target-${m.ident}-${m.lat}`}
                                    type="button"
                                    onClick={() => {
                                      setSelectedRefPoint(m);
                                      setRefSearch(m.ident);
                                    }}
                                    className="w-full text-left px-2 py-1 hover:bg-accent rounded text-[10px] flex items-center justify-between"
                                  >
                                    <span className="font-semibold">{m.ident} <span className="opacity-65">({m.type})</span></span>
                                    <span className="text-muted-foreground truncate max-w-[180px]">{m.name}</span>
                                  </button>
                                ))}
                              </div>
                            );
                          })()}

                          {selectedRefPoint && (
                            <div className="text-[10.5px] bg-card border border-border/80 p-1.5 rounded flex items-center justify-between text-muted-foreground">
                              <div>
                                <span className="font-semibold text-foreground">{selectedRefPoint.ident}</span> · {selectedRefPoint.name}
                                <div className="text-[9px] font-mono mt-0.5">Base: {selectedRefPoint.lat.toFixed(4)}, {selectedRefPoint.lon.toFixed(4)}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {refSource === "route" && (
                        <div className="space-y-1">
                          <div className="text-[10px] text-muted-foreground mb-0.5">Select Route Waypoint</div>
                          {fp.waypoints.length === 0 ? (
                            <div className="text-[10.5px] text-muted-foreground italic border p-2 text-center rounded">
                              No waypoints in your current flight plan
                            </div>
                          ) : (
                            <select
                              value={selectedRefPoint ? `${selectedRefPoint.ident}-${selectedRefPoint.lat}` : ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  setSelectedRefPoint(null);
                                  return;
                                }
                                const found = fp.waypoints.find(
                                  (w) => `${w.ident}-${w.lat}` === val
                                );
                                if (found) {
                                  setSelectedRefPoint({
                                    ident: found.ident,
                                    name: found.name,
                                    lat: found.lat,
                                    lon: found.lon,
                                  });
                                }
                              }}
                              className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:outline-none transition"
                            >
                              <option value="">-- Choose Route Waypoint --</option>
                              {fp.waypoints.map((w, idx) => (
                                <option key={`${w.ident}-${w.lat}-${idx}`} value={`${w.ident}-${w.lat}`}>
                                  {idx + 1}. {w.ident} ({w.name})
                                </option>
                              ))}
                            </select>
                          )}
                          {selectedRefPoint && (
                            <div className="text-[9.5px] font-mono text-muted-foreground mt-0.5">
                              Base: {selectedRefPoint.lat.toFixed(4)}, {selectedRefPoint.lon.toFixed(4)}
                            </div>
                          )}
                        </div>
                      )}

                      {refSource === "custom" && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] text-muted-foreground font-semibold">Custom Baseline Coordinates</div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <div className="text-[10px] text-muted-foreground mb-0.5">Base Lat</div>
                              <input
                                type="number"
                                step="0.000001"
                                value={customRefLat}
                                onChange={(e) => setCustomRefLat(e.target.value)}
                                placeholder="e.g. 28.5687"
                                className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                              />
                            </div>
                            <div>
                              <div className="text-[10px] text-muted-foreground mb-0.5">Base Lon</div>
                              <input
                                type="number"
                                step="0.000001"
                                value={customRefLon}
                                onChange={(e) => setCustomRefLon(e.target.value)}
                                placeholder="e.g. 77.1006"
                                className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Bearing and distance input */}
                      <div className="grid grid-cols-2 gap-2 border-t border-border/30 pt-2">
                        <div>
                          <div className="text-[10px] text-muted-foreground mb-0.5">Bearing (° True)</div>
                          <input
                            type="number"
                            min="0"
                            max="360"
                            value={refBearing}
                            onChange={(e) => setRefBearing(e.target.value)}
                            placeholder="e.g. 090 (East)"
                            className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                          />
                        </div>
                        <div>
                          <div className="text-[10px] text-muted-foreground mb-0.5">Distance (nm Range)</div>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={refDistance}
                            onChange={(e) => setRefDistance(e.target.value)}
                            placeholder="e.g. 15 nm"
                            className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                          />
                        </div>
                      </div>

                      {/* Auto-calculated coordinates display */}
                      {editMarker.lat && editMarker.lon ? (
                        <div className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-1.5 rounded text-center">
                          🎯 Calculated Coords: Lat: {editMarker.lat.toFixed(6)}, Lon: {editMarker.lon.toFixed(6)}
                        </div>
                      ) : null}
                    </div>
                  )}


                  {/* Elevation row */}
                  <div className="mt-2 flex items-end gap-2">
                    <div className="flex-1">
                      <div className="text-[10px] text-muted-foreground mb-0.5">Elevation (ft AMSL)</div>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editMarker.elevFt ?? ""}
                          onChange={(e) =>
                            setMarkerField("elevFt", e.target.value === "" ? null : parseInt(e.target.value))
                          }
                          placeholder="—"
                          className="flex-1 h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                        />
                        <button
                          onClick={autoFetchElevation}
                          disabled={markerElevLoading || !editMarker.lat || !editMarker.lon}
                          className="h-7 px-2 rounded bg-secondary border border-border text-[10px] hover:border-pink-400/60 hover:text-pink-400 disabled:opacity-40 flex items-center gap-1 transition shrink-0"
                          title="Auto-fetch elevation from open-elevation.com"
                        >
                          {markerElevLoading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Crosshair className="h-3 w-3" />
                          )}
                          Auto
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Helipad / Airfield specifics */}
                {(editMarker.kind === "helipad" || editMarker.kind === "airport") && (
                  <div>
                    <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5">
                      {editMarker.kind === "helipad" ? "Helipad Details" : "Airfield Details"}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Best Approach Dir (°M)</div>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={360}
                            value={editMarker.approachDir ?? ""}
                            onChange={(e) =>
                              setMarkerField(
                                "approachDir",
                                e.target.value === "" ? undefined : parseInt(e.target.value),
                              )
                            }
                            placeholder="e.g. 270"
                            className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                          />
                          <Compass className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Preferred T/O Dir (°M)</div>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={360}
                            value={editMarker.takeoffDir ?? ""}
                            onChange={(e) =>
                              setMarkerField("takeoffDir", e.target.value === "" ? undefined : parseInt(e.target.value))
                            }
                            placeholder="e.g. 090"
                            className="w-full h-7 rounded bg-input border border-border px-2 font-num text-xs focus:border-pink-400/60 focus:outline-none transition"
                          />
                          <Compass className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                        </div>
                      </div>
                      <div className="col-span-2">
                        <div className="text-[10px] text-muted-foreground mb-0.5">Surface Type</div>
                        <select
                          value={editMarker.surfaceType ?? "concrete"}
                          onChange={(e) => setMarkerField("surfaceType", e.target.value)}
                          className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-pink-400/60 focus:outline-none transition"
                        >
                          <option value="concrete">Concrete / Asphalt</option>
                          <option value="grass">Grass / Turf</option>
                          <option value="gravel">Gravel / Dirt</option>
                          <option value="metal">Metal / Elevated</option>
                          <option value="water">Water (floats)</option>
                          <option value="unpaved">Unpaved / Unknown</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Pilot Notes */}
                <div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5">
                    Pilot Notes
                  </div>
                  <textarea
                    value={editMarker.pilotNotes ?? ""}
                    onChange={(e) => setMarkerField("pilotNotes", e.target.value)}
                    placeholder="Obstacles, noise-sensitive area, frequency, special procedures, NOTAMs…"
                    rows={3}
                    className="w-full rounded bg-input border border-border px-2 py-1.5 text-xs focus:border-pink-400/60 focus:outline-none transition resize-none"
                  />
                </div>

                {/* Live Weather */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 border-b border-border pb-0.5">
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                      Weather at Location
                    </span>
                    <button
                      onClick={autoFetchWeather}
                      disabled={markerWeatherLoading || !editMarker.lat || !editMarker.lon}
                      className="text-[10px] px-2 py-0.5 rounded bg-secondary border border-border hover:border-sky-400/60 hover:text-sky-400 disabled:opacity-40 flex items-center gap-1 transition"
                    >
                      {markerWeatherLoading ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : (
                        <Cloud className="h-2.5 w-2.5" />
                      )}
                      Fetch Now
                    </button>
                  </div>
                  {editMarker.weather ? (
                    <div className="grid grid-cols-4 gap-1 font-num text-[10px]">
                      {[
                        ["Temp", editMarker.weather.tempC != null ? `${Math.round(editMarker.weather.tempC)}°C` : "—"],
                        [
                          "Wind",
                          editMarker.weather.windKts != null
                            ? `${editMarker.weather.windDirT ?? "?"}° / ${editMarker.weather.windKts}kt`
                            : "—",
                        ],
                        ["Vis", editMarker.weather.visKm != null ? `${editMarker.weather.visKm.toFixed(1)} km` : "—"],
                        ["Sky", editMarker.weather.desc ?? "—"],
                      ].map(([label, val]) => (
                        <div key={label} className="rounded bg-card border border-border p-1.5 text-center">
                          <div className="text-muted-foreground text-[9px] mb-0.5">{label}</div>
                          <div className="font-semibold text-[10px]">{val}</div>
                        </div>
                      ))}
                      {editMarker.weather.fetchedAt && (
                        <div className="col-span-4 text-[9px] text-muted-foreground text-right">
                          MODEL · fetched {new Date(editMarker.weather.fetchedAt).toLocaleTimeString()} · Open-Meteo
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground italic text-center py-2 border border-dashed border-border rounded">
                      {!editMarker.lat || !editMarker.lon
                        ? "Enter coordinates first, then fetch weather"
                        : `Press "Fetch Now" to load current weather for this point`}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-card/80">
                {markerIsEditing ? (
                  <button
                    onClick={() => {
                      deleteMarker(editMarker.id);
                      setMarkerModalOpen(false);
                    }}
                    className="text-[11px] text-destructive hover:opacity-80 flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete Marker
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setMarkerModalOpen(false)}
                    className="h-8 px-3 rounded bg-secondary text-muted-foreground hover:text-foreground text-[11px] transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveMarker}
                    disabled={!editMarker.name || !editMarker.lat || !editMarker.lon}
                    className="h-8 px-4 rounded bg-pink-500 text-white font-semibold text-[11px] flex items-center gap-1.5 hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {markerIsEditing ? "Save Changes" : addToRouteOnSave ? "Save & Add to Route" : "Add Marker"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* ── Main panel ────────────────────────────────────────────────────── */}
      <aside className="w-[340px] max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:right-0 max-[1099px]:z-[1300] max-[1099px]:w-[min(360px,94vw)] max-[1099px]:shadow-2xl shrink-0 border-l border-border bg-panel backdrop-blur-md p-3 overflow-y-auto panel-scroll relative text-xs">
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-md bg-secondary text-muted-foreground hover:text-foreground z-10"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-2 mb-3">
          <Plane className="h-4 w-4 text-aviation" />
          <h2 className="font-semibold uppercase tracking-widest">Flight Plan</h2>
        </div>

        {!hasRouteOrigin && (
          <div className="mb-3 rounded-lg border border-aviation/40 bg-aviation/10 px-2.5 py-2">
            <div className="text-[10px] text-aviation font-semibold uppercase tracking-wider mb-1">
              GPS required for Direct To
            </div>
            <p className="text-[10px] text-muted-foreground mb-2 leading-relaxed">
              Allow location so routes start from your position. Click the map and use{" "}
              <b>Activate Route</b> on the Direct To panel.
            </p>
            {gpsError && <p className="text-[10px] text-destructive mb-2">{gpsError}</p>}
            <button
              type="button"
              onClick={onRequestGps}
              disabled={gpsLocating}
              className="w-full h-8 rounded-md bg-aviation text-slate-900 text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
            >
              {gpsLocating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              {gpsLocating ? "Getting GPS…" : "Allow GPS"}
            </button>
          </div>
        )}

        {hasRouteOrigin && currentPosition && (
          <div className="mb-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[10px] text-emerald-400 font-num">
            ✓ Route origin: {currentPosition.lat.toFixed(4)}, {currentPosition.lon.toFixed(4)}
            {gpsApproximate && (
              <span className="block text-amber-400/90 mt-0.5 font-sans">
                Approximate network location — enable device GPS for better accuracy.
              </span>
            )}
          </div>
        )}

        {/* ── Aircraft picker ──────────────────────────────────────────────── */}
        <div className="mb-3">
          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Aircraft</label>
          <div className="flex items-center gap-1.5">
            <select
              value={fp.aircraftId}
              onChange={(e) => {
                if (e.target.value === "__add_new__") {
                  openAddNew();
                  return;
                }
                fp.setAircraft(e.target.value);
                // FIX 1: immediately resolve and emit full params when selection changes
                const base = allAircraft.find((a) => a.id === e.target.value) ?? builtInParams[0];
                const resolved: AircraftParams = { ...base, ...(paramOverrides[e.target.value] ?? {}) };
                onAircraftChange?.(resolved);
              }}
              className="flex-1 h-9 rounded-md bg-input border border-border px-2 text-xs"
            >
              <optgroup label="Built-in Aircraft">
                {AIRCRAFT.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.category})
                  </option>
                ))}
              </optgroup>
              {customList.length > 0 && (
                <optgroup label="My Aircraft">
                  {customList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.category})
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="__add_new__">＋ Add my own aircraft…</option>
            </select>
            <button
              onClick={openSettings}
              title="Edit aircraft parameters"
              className="h-9 w-9 shrink-0 flex items-center justify-center rounded-md bg-secondary border border-border hover:border-aviation/60 hover:text-aviation text-muted-foreground transition"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>

          {/* Performance grid */}
          <div className="mt-2 grid grid-cols-3 gap-1 font-num text-[10px]">
            {(
              [
                ["Cruise", `${activeParams.cruiseKts}kt`],
                ["Burn", `${activeParams.fuelBurnGph}gph`],
                ["Range", `${activeParams.rangeNm}nm`],
                ["Ceiling", `${activeParams.serviceCeilingFt?.toLocaleString() ?? "--"}ft`],
                ["XW max", `${activeParams.maxCrosswindKts}kt`],
                ["Vne", `${activeParams.vneKts}kt`],
                ...(activeParams.powerSettingPct ? [["Power", `${activeParams.powerSettingPct}%`]] : []),
                ...(activeParams.torquePct ? [["Torque", `${activeParams.torquePct}%`]] : []),
                ...(activeParams.climbRateFpm ? [["Climb", `${activeParams.climbRateFpm}fpm`]] : []),
              ] as [string, string][]
            ).map(([label, val]) => (
              <div key={label} className="rounded bg-card border border-border p-1.5">
                <div className="text-muted-foreground">{label}</div>
                <div className="font-semibold">{val}</div>
              </div>
            ))}
          </div>

          <button
            onClick={openSettings}
            className="mt-1.5 w-full flex items-center justify-center gap-1 text-[10px] text-muted-foreground hover:text-aviation transition py-0.5"
          >
            <Pencil className="h-2.5 w-2.5" />
            Tap ⚙ to override any parameter for this flight
          </button>
        </div>

        {/* ── Cruise altitude ──────────────────────────────────────────────── */}
        <div className="mb-3">
          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
            Cruise altitude ·{" "}
            <span className="font-num font-semibold text-foreground">{cruiseAltFt.toLocaleString()} ft</span>
          </label>
          <div className="flex flex-wrap gap-1">
            {cruiseLevels.map((ft) => {
              const isSelected = ft === cruiseAltFt;
              const isBelowMsa = highestObstruction ? ft < highestObstruction.safeAltitudeFt : false;
              
              let btnClass = "";
              if (highestObstruction) {
                if (isSelected) {
                  btnClass = isBelowMsa
                    ? "bg-rose-600 text-white border border-rose-500 hover:bg-rose-700 shadow-[0_0_8px_rgba(239,68,68,0.4)] font-bold"
                    : "bg-emerald-600 text-white border border-emerald-500 hover:bg-emerald-700 shadow-[0_0_8px_rgba(16,185,129,0.4)] font-bold";
                } else {
                  btnClass = isBelowMsa
                    ? "bg-rose-950/20 border border-rose-900/40 text-rose-400 hover:bg-rose-900/30 hover:text-rose-200"
                    : "bg-emerald-950/20 border border-emerald-900/40 text-emerald-400 hover:bg-emerald-900/30 hover:text-emerald-200";
                }
              } else {
                btnClass = isSelected
                  ? "bg-primary text-primary-foreground font-bold"
                  : "bg-secondary text-muted-foreground hover:text-foreground";
              }

              return (
                <button
                  key={ft}
                  onClick={() => fp.setCruiseAlt(ft)}
                  className={`px-2 py-1 rounded text-[10px] font-num transition ${btnClass}`}
                  title={isBelowMsa ? `Below Minimum Safe Altitude (${highestObstruction?.safeAltitudeFt.toLocaleString()} ft)` : undefined}
                >
                  {ft >= 1000 ? `${ft / 1000}k` : ft}
                  {isBelowMsa && <span className="ml-1 text-[9px] text-rose-400">⚠️</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Obstruction layer toggle ────────────────────────────────────────── */}
        {onToggleObstructions && (
          <div className="mb-3">
            <label className="flex items-center gap-1.5 cursor-pointer text-[10px] uppercase tracking-wider text-muted-foreground select-none">
              <input
                type="checkbox"
                checked={showObstructions}
                onChange={onToggleObstructions}
                className="rounded bg-secondary border-border text-primary focus:ring-ring h-3 w-3"
              />
              <span>Enable Obstruction Layer (OpenAIP)</span>
            </label>
          </div>
        )}

        {/* ── Route Safety Altitude Analysis ────────────────────────────────── */}
        {highestObstruction && (
          (() => {
            const isUnsafe = cruiseAltFt < highestObstruction.safeAltitudeFt;
            return (
              <div className={`mb-3 rounded-lg border p-3 font-display animate-in fade-in slide-in-from-top-2 duration-200 ${
                isUnsafe 
                  ? "border-rose-500/30 bg-rose-500/5 shadow-[0_0_15px_rgba(239,68,68,0.05)]" 
                  : "border-emerald-500/30 bg-emerald-500/5 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
              }`}>
                <div className={`flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider mb-1.5 ${
                  isUnsafe ? "text-rose-400" : "text-emerald-400"
                }`}>
                  <span>{isUnsafe ? "⚠️" : "🛡️"}</span>
                  <span>{isUnsafe ? "Route Safety Alert" : "Route Safety Clearance"}</span>
                </div>
                
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between border-b border-border/10 pb-1.5">
                    <span className="text-muted-foreground">Highest Obstruction:</span>
                    <span className="font-mono font-semibold text-foreground">
                      {Math.round(highestObstruction.elevationMSLFt).toLocaleString()} FT MSL
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-border/10 pb-1.5">
                    <span className="text-muted-foreground font-semibold">Minimum Safe Altitude (MSA):</span>
                    <span className={`font-mono font-bold ${isUnsafe ? "text-rose-300" : "text-emerald-300"}`}>
                      {highestObstruction.safeAltitudeFt.toLocaleString()} FT MSL
                    </span>
                  </div>
                  <div className="text-[10px] text-muted-foreground leading-normal mt-1.5">
                    Threat: <span className="text-foreground font-medium">{highestObstruction.label}</span> ({highestObstruction.detail})
                  </div>
                </div>

                {isUnsafe ? (
                  <div className="mt-2.5 rounded bg-rose-950/40 border border-rose-500/30 p-2 text-[10px] text-rose-300 leading-normal flex items-start gap-1.5 animate-pulse">
                    <span className="text-xs mt-0.5">⚠️</span>
                    <div>
                      <span className="font-bold text-rose-200">Altitude Warning!</span> Cruise altitude of <span className="font-mono font-bold text-white">{cruiseAltFt.toLocaleString()} FT</span> is below the MSA of <span className="font-mono font-bold text-rose-200">{highestObstruction.safeAltitudeFt.toLocaleString()} FT</span>. Plan a climb to at least <span className="font-mono font-bold text-white">{highestObstruction.safeAltitudeFt.toLocaleString()} FT</span>.
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 rounded bg-emerald-950/20 border border-emerald-500/30 p-2 text-[10px] text-emerald-400 leading-normal flex items-start gap-1.5">
                    <span className="text-xs mt-0.5">✅</span>
                    <div>
                      <span className="font-bold text-emerald-300">Altitude Safe.</span> Cruise altitude of <span className="font-mono font-bold text-white">{cruiseAltFt.toLocaleString()} FT</span> provides safe clearance above the minimum safe altitude of <span className="font-mono font-bold text-emerald-200">{highestObstruction.safeAltitudeFt.toLocaleString()} FT</span>.
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        )}

        {/* ── Waypoint search ──────────────────────────────────────────────── */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Add waypoint</label>
            <div className="flex items-center gap-1">
              {/* NEW: Add custom marker button */}
              <button
                onClick={openAddMarker}
                className="text-[10px] px-2 py-0.5 rounded bg-pink-500/20 border border-pink-400/40 text-pink-400 hover:bg-pink-500/30 transition flex items-center gap-1"
                title="Add a custom waypoint / helipad marker"
              >
                <Star className="h-3 w-3" />
                Mark
              </button>
              <button
                onClick={onTogglePickMode}
                className={`text-[10px] px-2 py-0.5 rounded transition ${addPickMode ? "bg-aviation text-slate-900" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
              >
                <MapPin className="h-3 w-3 inline -mt-0.5 mr-1" />
                {addPickMode ? "Click map…" : "Pick from map"}
              </button>
            </div>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ICAO / name / VOR / marker…"
            className="w-full h-8 rounded-md bg-input border border-border px-2 text-xs"
          />
          {matches.length > 0 && (
            <div className="mt-1 border border-border rounded-md bg-popover max-h-44 overflow-auto panel-scroll">
              {matches.map((m, i) => (
                <button
                  key={`${m.ident}-${i}`}
                  onClick={() => {
                    fp.addWaypoint(m);
                    setSearch("");
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-accent border-b border-border/40 last:border-0"
                >
                  <div className="font-semibold">
                    {m.ident} <span className="text-[10px] uppercase opacity-60">{m.type}</span>
                  </div>
                  <div className="text-[10px] opacity-70 truncate">{m.name}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Waypoints list ───────────────────────────────────────────────── */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Route ({waypoints.length})
            </label>
            {waypoints.length > 0 && (
              <button onClick={fp.clearPlan} className="text-[10px] text-muted-foreground hover:text-destructive">
                Clear all
              </button>
            )}
          </div>
          {waypoints.length === 0 ? (
            <div className="text-[11px] text-muted-foreground italic py-3 text-center border border-dashed border-border rounded">
              No waypoints. Search or pick from map.
            </div>
          ) : (
            <div className="space-y-1">
              {waypoints.map((w, i) => {
                const linkedMarker = w.markerId ? customMarkers.find((cm) => cm.id === w.markerId) : undefined;
                return (
                <div key={w.id} className="rounded bg-card border border-border">
                <div className="flex items-center gap-1 px-2 py-1.5">
                  <span className="w-5 h-5 flex items-center justify-center rounded-full bg-aviation/20 text-aviation text-[10px] font-bold shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    {renamingWpId === w.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              fp.renameWaypoint?.(w.id, renameValue.trim() || w.name);
                              setRenamingWpId(null);
                            }
                            if (e.key === "Escape") setRenamingWpId(null);
                          }}
                          className="flex-1 h-5 rounded bg-input border border-aviation/60 px-1 text-[11px] font-num focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            fp.renameWaypoint?.(w.id, renameValue.trim() || w.name);
                            setRenamingWpId(null);
                          }}
                          className="text-aviation hover:opacity-80"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setRenamingWpId(null)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div
                        className="font-semibold truncate cursor-pointer hover:text-aviation transition"
                        title="Click to quick-rename"
                        onClick={() => {
                          setRenamingWpId(w.id);
                          setRenameValue(w.ident === "USER" ? w.name : w.ident);
                        }}
                      >
                        {linkedMarker?.ident || w.ident}
                        <Pencil className="inline h-2.5 w-2.5 ml-1 opacity-30" />
                      </div>
                    )}
                    <div className="text-[10px] opacity-70 truncate">
                      {linkedMarker?.name || w.name}
                      {linkedMarker?.elevFt != null && (
                        <span className="font-num ml-1">· {linkedMarker.elevFt} ft</span>
                      )}
                    </div>
                  </div>
                  {w.type === "user" && (
                    <button
                      onClick={() => openEditUserWaypoint(w)}
                      className="p-1 text-muted-foreground hover:text-pink-400"
                      title="Edit name, elevation, pilot notes"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setAttachmentsOpenId((cur) => (cur === w.id ? null : w.id))
                    }
                    className={`p-1 transition ${
                      attachmentsOpenId === w.id
                        ? "text-aviation"
                        : "text-muted-foreground hover:text-aviation"
                    }`}
                    title="Plates / photos for this waypoint"
                  >
                    <Paperclip className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => fp.moveWaypoint(w.id, -1)}
                    disabled={i === 0}
                    className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => fp.moveWaypoint(w.id, 1)}
                    disabled={i === waypoints.length - 1}
                    className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => fp.removeWaypoint(w.id)}
                    className="p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                {attachmentsOpenId === w.id && (
                  <div className="border-t border-border/60 px-2 py-2 bg-background/40">
                    <AttachmentManager
                      storageKey={
                        linkedMarker?.ident
                          ? attachmentKeys.waypoint(linkedMarker.ident)
                          : w.ident && w.ident !== "USER"
                            ? attachmentKeys.waypoint(w.ident)
                            : attachmentKeys.waypoint(w.id)
                      }
                      title={`Plates / Photos · ${linkedMarker?.ident || w.ident}`}
                    />
                  </div>
                )}
                </div>
              );
              })}
            </div>
          )}
        </div>

        {/* ── FIX 2: Near Aircraft (10 nm proximity) ──────────────────────── */}
        {currentPosition && (
          <div className="mb-3">
            <button
              onClick={() => setProximityExpanded((v) => !v)}
              className="w-full flex items-center justify-between mb-1.5"
            >
              <div className="flex items-center gap-1.5">
                <Crosshair className="h-3 w-3 text-emerald-400" />
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Near Aircraft</span>
                <span className="text-[10px] font-num text-emerald-400">
                  · {PROXIMITY_NM}nm ({proximityPois.length})
                </span>
              </div>
              {proximityExpanded ? (
                <ChevronUp className="h-3 w-3 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              )}
            </button>
            {proximityExpanded && (
              <>
                {proximityPois.length === 0 ? (
                  <div className="text-[11px] text-muted-foreground italic text-center py-2 border border-dashed border-border rounded">
                    No known waypoints within {PROXIMITY_NM}nm
                  </div>
                ) : (
                  <div className="space-y-1 max-h-48 overflow-y-auto panel-scroll">
                    {proximityPois.map((poi, idx) => {
                      const s = POI_STYLE[poi.kind];
                      return (
                        <div
                          key={`prox-${poi.kind}-${idx}`}
                          className="flex items-center gap-2 rounded border px-2 py-1.5"
                          style={{ borderColor: s.color + "44", background: s.bg }}
                        >
                          <span
                            className="text-[9px] font-bold px-1 py-0.5 rounded shrink-0"
                            style={{ background: s.color + "22", color: s.color }}
                          >
                            {s.label}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-[11px] truncate" style={{ color: s.color }}>
                              {poi.ident !== "HLP" ? poi.ident : poi.name.slice(0, 10)}
                              {poi.ident !== poi.name && (
                                <span className="font-normal text-muted-foreground ml-1 text-[10px]">{poi.name}</span>
                              )}
                            </div>
                            {poi.city && <div className="text-[9px] text-muted-foreground truncate">{poi.city}</div>}
                          </div>
                          <div className="font-num text-[10px] text-muted-foreground shrink-0">
                            {poi.distNm < 1 ? "<1" : Math.round(poi.distNm)}nm
                          </div>
                          {/* Edit user marker */}
                          {poi.kind === "user" && poi.markerId && (
                            <button
                              onClick={() => {
                                const m = customMarkers.find((cm) => cm.id === poi.markerId);
                                if (m) openEditMarker(m);
                              }}
                              className="h-5 w-5 shrink-0 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-pink-400 transition"
                              title="Edit marker"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            onClick={() =>
                              fp.addWaypoint({
                                ident: poi.ident !== "HLP" ? poi.ident : poi.name.slice(0, 6).toUpperCase(),
                                name: poi.name,
                                lat: poi.lat,
                                lon: poi.lon,
                                type: poi.kind === "user" ? "fix" : poi.kind,
                              })
                            }
                            className="h-5 w-5 shrink-0 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition"
                            title="Add to route"
                          >
                            <MapPin className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Route Corridor POIs ─────────────────────────────────────────── */}
        {missingWindCount > 0 && (
          <div className="mb-3 rounded-md border border-severe/50 bg-severe/10 p-2 text-[11px] text-severe">
            NO WIND DATA for {missingWindCount} route segment{missingWindCount === 1 ? "" : "s"}. GS, ETE, and fuel totals assume calm wind and are incomplete; verify winds before flight.
          </div>
        )}
        {legs.length > 0 && (
          <div className="mb-3">
            <button
              onClick={() => setPoiExpanded((v) => !v)}
              className="w-full flex items-center justify-between mb-1.5"
            >
              <div className="flex items-center gap-1.5">
                <Navigation className="h-3 w-3 text-aviation" />
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Route Corridor · {CORRIDOR_NM}nm
                </span>
                <span className="text-[10px] font-num text-aviation">({filteredPois.length})</span>
              </div>
              {poiExpanded ? (
                <ChevronUp className="h-3 w-3 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              )}
            </button>

            {poiExpanded && (
              <>
                {/* Filter chips */}
                <div className="flex gap-1 mb-2 flex-wrap">
                  {(["airport", "helipad", "vor", "fix", "user"] as PoiKind[]).map((k) => {
                    const s = POI_STYLE[k];
                    const active = poiFilter.includes(k);
                    const count = routePois.filter((p) => p.kind === k).length;
                    return (
                      <button
                        key={k}
                        onClick={() => togglePoiKind(k)}
                        style={active ? { background: s.bg, borderColor: s.color, color: s.color } : {}}
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold transition ${active ? "" : "bg-secondary border-border text-muted-foreground"}`}
                      >
                        {s.label} {count}
                      </button>
                    );
                  })}
                </div>

                {/* POI list */}
                {filteredPois.length === 0 ? (
                  <div className="text-[11px] text-muted-foreground italic text-center py-2 border border-dashed border-border rounded">
                    No POIs within {CORRIDOR_NM}nm of route
                  </div>
                ) : (
                  <div className="space-y-1 max-h-64 overflow-y-auto panel-scroll">
                    {filteredPois.map((poi, idx) => {
                      const s = POI_STYLE[poi.kind];
                      return (
                        <div
                          key={`${poi.kind}-${idx}`}
                          className="flex items-center gap-2 rounded border px-2 py-1.5"
                          style={{ borderColor: s.color + "44", background: s.bg }}
                        >
                          <span
                            className="text-[9px] font-bold px-1 py-0.5 rounded shrink-0"
                            style={{ background: s.color + "22", color: s.color }}
                          >
                            {s.label}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-[11px] truncate" style={{ color: s.color }}>
                              {poi.ident !== "HLP" ? poi.ident : poi.name.slice(0, 10)}
                              {poi.ident !== poi.name && (
                                <span className="font-normal text-muted-foreground ml-1 text-[10px] truncate">
                                  {poi.name}
                                </span>
                              )}
                            </div>
                            {poi.city && <div className="text-[9px] text-muted-foreground truncate">{poi.city}</div>}
                          </div>
                          <div className="font-num text-[10px] text-muted-foreground shrink-0">
                            {poi.distNm < 1 ? "<1" : Math.round(poi.distNm)}nm
                          </div>
                          {poi.kind === "user" && poi.markerId && (
                            <button
                              onClick={() => {
                                const m = customMarkers.find((cm) => cm.id === poi.markerId);
                                if (m) openEditMarker(m);
                              }}
                              className="h-5 w-5 shrink-0 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-pink-400 transition"
                              title="Edit marker"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            onClick={() =>
                              fp.addWaypoint({
                                ident: poi.ident !== "HLP" ? poi.ident : poi.name.slice(0, 6).toUpperCase(),
                                name: poi.name,
                                lat: poi.lat,
                                lon: poi.lon,
                                type: poi.kind === "user" ? "fix" : poi.kind,
                              })
                            }
                            className="h-5 w-5 shrink-0 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition"
                            title="Add to route"
                          >
                            <MapPin className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── My Markers (saved custom waypoints) ─────────────────────────── */}
        {customMarkers.length > 0 && (
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Star className="h-3 w-3 text-pink-400" />
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  My Markers ({customMarkers.length})
                </span>
              </div>
              <button
                onClick={openAddMarker}
                className="text-[10px] px-2 py-0.5 rounded bg-pink-500/20 border border-pink-400/40 text-pink-400 hover:bg-pink-500/30 transition flex items-center gap-1"
              >
                <PlusCircle className="h-2.5 w-2.5" />
                Add
              </button>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto panel-scroll">
              {customMarkers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-2 rounded border border-pink-400/20 bg-pink-500/8 px-2 py-1.5"
                >
                  <span className="text-[9px] font-bold px-1 py-0.5 rounded shrink-0 bg-pink-400/20 text-pink-400">
                    {MARKER_KIND_LABELS[m.kind].slice(0, 3).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[11px] text-pink-300 truncate">
                      {m.ident || m.name.slice(0, 6).toUpperCase()}
                    </div>
                    <div className="text-[9px] text-muted-foreground truncate">{m.name}</div>
                  </div>
                  {m.elevFt != null && (
                    <div className="font-num text-[10px] text-muted-foreground shrink-0">{m.elevFt}ft</div>
                  )}
                  <button
                    onClick={() => openEditMarker(m)}
                    className="h-5 w-5 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-pink-400 transition"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() =>
                      fp.addWaypoint({
                        ident: m.ident || m.name.slice(0, 6).toUpperCase(),
                        name: m.name,
                        lat: m.lat,
                        lon: m.lon,
                        type: "fix",
                      })
                    }
                    className="h-5 w-5 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition"
                    title="Add to route"
                  >
                    <MapPin className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Legs ─────────────────────────────────────────────────────────── */}
        {legs.length > 0 && (
          <div className="mb-3">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Legs</div>
            <div className="space-y-1.5">
              {legs.map((l, i) => {
                const isOpen = expandedLegs[i];
                const windEdit = windEdits[i];
                const tempC = (l.wind as any)?.tempC as number | undefined;
                return (
                  <div key={i} className="rounded bg-card border border-border overflow-hidden">
                    <button
                      onClick={() => setExpandedLegs((prev) => ({ ...prev, [i]: !prev[i] }))}
                      className="w-full text-left p-2 font-num hover:bg-secondary/40 transition"
                    >
                      <div className="flex justify-between text-[11px] font-semibold mb-0.5">
                        <span>
                          {l.from.ident} → {l.to.ident}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span>{Math.round(l.distanceNm)} nm</span>
                          {isOpen ? (
                            <ChevronUp className="h-3 w-3 text-muted-foreground" />
                          ) : (
                            <ChevronDown className="h-3 w-3 text-muted-foreground" />
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-1 text-[10px] text-muted-foreground">
                        <div>MC {Math.round(l.magCourse)}°</div>
                        <div>GS {Math.round(l.groundSpeedKts)}kt</div>
                        <div>ETE {formatHM(l.eteHours)}</div>
                <div>Est. {l.fuelGal.toFixed(1)} gal</div>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-border/40 p-2 space-y-2 bg-secondary/10">
                        <div className="grid grid-cols-3 gap-1">
                          <div className="rounded bg-card border border-border p-1.5 text-center">
                            <div className="text-[9px] uppercase text-muted-foreground mb-0.5 flex items-center justify-center gap-0.5">
                              <Thermometer className="h-2.5 w-2.5" />
                              Temp
                            </div>
                            <div className="font-num font-semibold text-[11px]">
                              {tempC !== undefined ? `${Math.round(tempC)}°C` : "NO DATA"}
                            </div>
                            <div className="text-[9px] text-muted-foreground">{cruiseAltFt / 1000}k ft</div>
                          </div>
                          <div className="rounded bg-card border border-border p-1.5 text-center">
                            <div className="text-[9px] uppercase text-muted-foreground mb-0.5 flex items-center justify-center gap-0.5">
                              <Wind className="h-2.5 w-2.5" />
                              HW/XW
                            </div>
                            <div className="font-num font-semibold text-[11px]">
                              {l.wind ? `${Math.round(l.headwindKts)}/${Math.round(l.crosswindKts)}kt` : "—"}
                            </div>
                            <div className="text-[9px] text-muted-foreground">head/cross</div>
                          </div>
                          <div className="rounded bg-card border border-border p-1.5 text-center">
                            <div className="text-[9px] uppercase text-muted-foreground mb-0.5 flex items-center justify-center gap-0.5">
                              <Cloud className="h-2.5 w-2.5" />
                              CB
                            </div>
                            <div className="font-num font-semibold text-[11px] text-muted-foreground">
                              NO DATA
                            </div>
                            <div className="text-[9px] text-muted-foreground">No convection feed</div>
                          </div>
                        </div>

                        {/* Wind override */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[9px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <Wind className="h-2.5 w-2.5" />
                              Winds at {cruiseAltFt.toLocaleString()} ft
                            </span>
                            <button
                              onClick={() => resetWindEdit(i)}
                              className="text-[9px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 transition"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              Reset to auto
                            </button>
                          </div>
                          {l.wind && (
                            <div className="flex items-center gap-2 rounded bg-card/80 border border-border px-2 py-1 font-num text-[11px] mb-1.5">
                              <span className="text-[9px] text-muted-foreground uppercase tracking-wide">
                                {l.wind.source === "manual" ? "MANUAL" : `MODEL${l.wind.fetchedAtUtc ? ` · ${l.wind.fetchedAtUtc.slice(11, 16)}Z` : ""}`}
                              </span>
                              <span className="font-semibold">
                                {Math.round(l.wind.dirFromTrue)}°T / {Math.round(l.wind.speedKts)}kt
                              </span>
                              {tempC !== undefined && (
                                <span className="ml-auto text-muted-foreground">{Math.round(tempC)}°C</span>
                              )}
                            </div>
                          )}
                          {!l.wind && (
                            <div className="text-[9px] text-amber-400 mb-1.5">
                              NO WIND DATA · enter a manual direction and speed to calculate this leg.
                            </div>
                          )}
                          <div className="grid grid-cols-3 gap-1 mb-1.5">
                            {(["dir", "spd", "temp"] as (keyof WindEdit)[]).map((field, fi) => (
                              <div key={field}>
                                <div className="text-[9px] text-muted-foreground mb-0.5">
                                  {["Dir (°T)", "Speed (kt)", "Temp (°C)"][fi]}
                                </div>
                                <input
                                  type="number"
                                  value={
                                    windEdit?.[field] ??
                                    (field === "dir"
                                      ? (l.wind ? String(Math.round(l.wind.dirFromTrue)) : "")
                                      : field === "spd"
                                        ? (l.wind ? String(Math.round(l.wind.speedKts)) : "")
                                        : tempC != null
                                          ? String(Math.round(tempC))
                                          : "")
                                  }
                                  onChange={(e) => setWindField(i, field, e.target.value, l)}
                                  className="w-full h-7 rounded bg-input border border-border px-1.5 text-[11px] font-num"
                                  placeholder={["°T", "kt", "°C (optional)"][fi]}
                                />
                              </div>
                            ))}
                          </div>
                          <button
                            onClick={() => applyWindEdit(i)}
                            disabled={
                              !windEdit?.dir ||
                              !windEdit?.spd ||
                              !Number.isFinite(Number(windEdit.dir)) ||
                              Number(windEdit.dir) < 0 ||
                              Number(windEdit.dir) > 360 ||
                              !Number.isFinite(Number(windEdit.spd)) ||
                              Number(windEdit.spd) < 0
                            }
                            className="w-full h-7 rounded bg-aviation/90 text-slate-900 text-[11px] font-semibold flex items-center justify-center gap-1 hover:opacity-90 transition"
                          >
                            <Check className="h-3 w-3" />
                            Apply — recalculate GS, ETE &amp; fuel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Totals ───────────────────────────────────────────────────────── */}
        {legs.length > 0 && (
          <div className="rounded-lg bg-card border border-border p-3 mb-3 font-num">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Totals</div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <div className="opacity-70">Distance</div>
                <div className="font-semibold text-base">{Math.round(totals.distNm)} nm</div>
              </div>
              <div>
                <div className="opacity-70">ETE</div>
                <div className="font-semibold text-base">{totals.eteLabel}</div>
              </div>
              <div>
                <div className="opacity-70">Estimated trip burn</div>
                <div className="font-semibold">{totals.fuelGal.toFixed(1)} gal</div>
              </div>
              <div className="col-span-2">
                <div className="opacity-70">Fuel status</div>
                <div className="font-semibold text-amber-400">
                  NO DATA · fuel on board, usable fuel and reserve policy are not provided. This is not a fuel sufficiency check.
                </div>
              </div>
            </div>
            {(!totals.altOk || !totals.withinRange || totals.crosswindWarn) && (
              <div className="mt-2 space-y-1">
                {!totals.altOk && (
                  <div className="text-[10px] text-severe flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Cruise alt exceeds service ceiling
                  </div>
                )}
                {!totals.withinRange && (
                  <div className="text-[10px] text-severe flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Trip distance exceeds aircraft range
                  </div>
                )}
                {totals.crosswindWarn && (
                  <div className="text-[10px] text-severe flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Leg crosswind exceeds aircraft limit
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Start flight buttons ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onStartFlight("sim")}
            disabled={legs.length === 0}
            className="h-10 rounded-md bg-aviation text-slate-900 font-semibold text-[11px] flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
            title="Replay the route at simulated speed"
          >
            <Play className="h-3.5 w-3.5" />
            Start Simulation
          </button>
          <button
            onClick={() => onStartFlight("actual")}
            disabled={legs.length === 0 || missingWindCount > 0}
            className="h-10 rounded-md bg-emerald-400 text-slate-900 font-semibold text-[11px] flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
            title="Use this device's GPS to fly the route live"
          >
            <MapPin className="h-3.5 w-3.5" />
            Start Actual Flight
          </button>
        </div>
      </aside>
    </>
  );
}
