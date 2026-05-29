"use client";
import { useState, useRef, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { AIRCRAFT } from "@/lib/weather/aircraft";
import { AVIATION_STATIONS, INDIA_WAYPOINTS, INDIA_HELIPADS } from "@/lib/weather/config";
import { formatHM } from "@/lib/weather/flightMath";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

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
}

function cbRisk(tempC: number | undefined): "low" | "moderate" | "high" {
  if (tempC === undefined) return "low";
  if (tempC > 5) return "high";
  if (tempC > -5) return "moderate";
  return "low";
}
const CB_COLOR = { low: "#22c55e", moderate: "#eab308", high: "#ef4444" };
const CB_LABEL = { low: "Low CB", moderate: "Monitor CB", high: "CB likely" };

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

function loadCustomAircraft(): AircraftParams[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
}
function saveCustomAircraft(list: AircraftParams[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

// ─────────────────────────────────────────────────────────────────────────────
// Geo helpers — point-to-segment distance in nm
// ─────────────────────────────────────────────────────────────────────────────

function toRad(d: number) {
  return (d * Math.PI) / 180;
}

function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065; // nm
  const dLat = toRad(lat2 - lat1),
    dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Minimum distance from point P to segment AB in nm */
function distPointToSegmentNm(
  pLat: number,
  pLon: number,
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  // Project in simple Mercator (good enough for <500nm)
  const scale = Math.cos(toRad((aLat + bLat) / 2));
  const px = (pLon - aLon) * scale,
    py = pLat - aLat;
  const dx = (bLon - aLon) * scale,
    dy = bLat - aLat;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
  const closestLat = aLat + t * (bLat - aLat);
  const closestLon = aLon + t * (bLon - aLon);
  return haversineNm(pLat, pLon, closestLat, closestLon);
}

// ─────────────────────────────────────────────────────────────────────────────
// Route corridor POI collection
// ─────────────────────────────────────────────────────────────────────────────

const CORRIDOR_NM = 25; // show POIs within this nm of any leg

type PoiKind = "airport" | "helipad" | "vor" | "fix";
interface RoutePoi {
  ident: string;
  name: string;
  city?: string;
  lat: number;
  lon: number;
  kind: PoiKind;
  distNm: number; // min distance to any leg
}

function collectRoutePois(
  legs: { from: { lat: number; lon: number }; to: { lat: number; lon: number } }[],
): RoutePoi[] {
  if (legs.length === 0) return [];

  const pois: RoutePoi[] = [];
  const seen = new Set<string>();

  const tryAdd = (ident: string, name: string, lat: number, lon: number, kind: PoiKind, city?: string) => {
    const key = `${kind}:${ident}:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    if (seen.has(key)) return;
    let minDist = Infinity;
    for (const leg of legs) {
      const d = distPointToSegmentNm(lat, lon, leg.from.lat, leg.from.lon, leg.to.lat, leg.to.lon);
      if (d < minDist) minDist = d;
    }
    if (minDist <= CORRIDOR_NM) {
      seen.add(key);
      pois.push({ ident, name, city, lat, lon, kind, distNm: minDist });
    }
  };

  AVIATION_STATIONS.forEach((a) => tryAdd(a.icao, a.name, a.lat, a.lon, "airport", a.city));
  INDIA_HELIPADS.forEach((h) => tryAdd(h.name.slice(0, 8).toUpperCase(), h.name, h.lat, h.lon, "helipad", h.city));
  INDIA_WAYPOINTS.forEach((w) => tryAdd(w.ident, w.name, w.lat, w.lon, w.type === "VOR" ? "vor" : "fix"));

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
};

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
}: Props) {
  const [search, setSearch] = useState("");
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});
  const [windEdits, setWindEdits] = useState<Record<number, WindEdit>>({});
  const [poiFilter, setPoiFilter] = useState<PoiKind[]>(["airport", "helipad", "vor", "fix"]);
  const [poiExpanded, setPoiExpanded] = useState(true);

  // Aircraft settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customList, setCustomList] = useState<AircraftParams[]>(() => loadCustomAircraft());
  const [editParams, setEditParams] = useState<AircraftParams | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  const builtInParams = AIRCRAFT.map(toParams);
  const allAircraft = [...builtInParams, ...customList];

  const [paramOverrides, setParamOverrides] = useState<Record<string, Partial<AircraftParams>>>({});
  const activeBase = allAircraft.find((a) => a.id === fp.aircraftId) ?? builtInParams[0];
  const activeParams: AircraftParams = { ...activeBase, ...(paramOverrides[fp.aircraftId] ?? {}) };

  // ── FIX 1: Notify parent whenever active aircraft params change ──────────
  useEffect(() => {
    onAircraftChange?.(activeParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fp.aircraftId, JSON.stringify(paramOverrides[fp.aircraftId] ?? {})]);

  // Push perf overrides into fp calculation engine
  useEffect(() => {
    (fp as any).setAircraftOverride?.({
      cruiseKts: activeParams.cruiseKts,
      fuelBurnGph: activeParams.fuelBurnGph,
      fuelCapacityGal: activeParams.fuelCapacityGal,
      rangeNm: activeParams.rangeNm,
      serviceCeilingFt: activeParams.serviceCeilingFt,
      maxCrosswindKts: activeParams.maxCrosswindKts,
      vneKts: activeParams.vneKts,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeParams.cruiseKts, activeParams.fuelBurnGph, fp.aircraftId]);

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
      ].slice(0, 8)
    : [];

  const { aircraft, totals, legs, waypoints, cruiseAltFt, cruiseLevels } = fp;

  // ── FIX 2: Route corridor POIs ───────────────────────────────────────────
  const routePois = collectRoutePois(legs);
  const filteredPois = routePois.filter((p) => poiFilter.includes(p.kind));

  // ── Wind helpers ──────────────────────────────────────────────────────────
  const applyWindEdit = (i: number) => {
    const e = windEdits[i];
    if (!e) return;
    const dir = parseFloat(e.dir),
      spd = parseFloat(e.spd),
      temp = parseFloat(e.temp);
    if (isNaN(dir) || isNaN(spd)) return;
    const newWinds: Record<number, { dirFromTrue: number; speedKts: number; tempC: number }> = {};
    legs.forEach((l, idx) => {
      if (l.wind)
        newWinds[idx] = {
          dirFromTrue: l.wind.dirFromTrue,
          speedKts: l.wind.speedKts,
          tempC: (l.wind as any).tempC ?? 15,
        };
    });
    newWinds[i] = {
      dirFromTrue: dir,
      speedKts: spd,
      tempC: isNaN(temp) ? ((legs[i]?.wind as any)?.tempC ?? 15) : temp,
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
        dir: prev[i]?.dir ?? String(Math.round(l.wind?.dirFromTrue ?? 0)),
        spd: prev[i]?.spd ?? String(Math.round(l.wind?.speedKts ?? 0)),
        temp: prev[i]?.temp ?? String(Math.round((l.wind as any)?.tempC ?? 15)),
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

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Aircraft Settings Modal (portal) ─────────────────────────────── */}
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
                        {fields.map((f) => (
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
                        ))}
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

      {/* ── Main panel ────────────────────────────────────────────────────── */}
      <aside className="w-[340px] shrink-0 border-l border-border bg-panel backdrop-blur-md p-3 overflow-y-auto panel-scroll relative text-xs">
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
                ["Ceiling", `${activeParams.serviceCeilingFt.toLocaleString()}ft`],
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
            {cruiseLevels.map((ft) => (
              <button
                key={ft}
                onClick={() => fp.setCruiseAlt(ft)}
                className={`px-2 py-1 rounded text-[10px] font-num transition ${ft === cruiseAltFt ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
              >
                {ft >= 1000 ? `${ft / 1000}k` : ft}
              </button>
            ))}
          </div>
        </div>

        {/* ── Waypoint search ──────────────────────────────────────────────── */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Add waypoint</label>
            <button
              onClick={onTogglePickMode}
              className={`text-[10px] px-2 py-0.5 rounded transition ${addPickMode ? "bg-aviation text-slate-900" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
            >
              <MapPin className="h-3 w-3 inline -mt-0.5 mr-1" />
              {addPickMode ? "Click map…" : "Pick from map"}
            </button>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ICAO / name / VOR…"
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
              {waypoints.map((w, i) => (
                <div key={w.id} className="flex items-center gap-1 rounded bg-card border border-border px-2 py-1.5">
                  <span className="w-5 h-5 flex items-center justify-center rounded-full bg-aviation/20 text-aviation text-[10px] font-bold shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{w.ident}</div>
                    <div className="text-[10px] opacity-70 truncate">{w.name}</div>
                  </div>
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
              ))}
            </div>
          )}
        </div>

        {/* ── Route Corridor POIs ─────────────────────────────────────────── */}
        {legs.length > 0 && (
          <div className="mb-3">
            {/* Section header */}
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
                  {(["airport", "helipad", "vor", "fix"] as PoiKind[]).map((k) => {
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
                          {/* Kind badge */}
                          <span
                            className="text-[9px] font-bold px-1 py-0.5 rounded shrink-0"
                            style={{ background: s.color + "22", color: s.color }}
                          >
                            {s.label}
                          </span>
                          {/* Name & city */}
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
                          {/* Distance */}
                          <div className="font-num text-[10px] text-muted-foreground shrink-0">
                            {poi.distNm < 1 ? "<1" : Math.round(poi.distNm)}nm
                          </div>
                          {/* Quick-add to route */}
                          <button
                            onClick={() =>
                              fp.addWaypoint({
                                ident: poi.ident !== "HLP" ? poi.ident : poi.name.slice(0, 6).toUpperCase(),
                                name: poi.name,
                                lat: poi.lat,
                                lon: poi.lon,
                                type: poi.kind,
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

        {/* ── Legs ─────────────────────────────────────────────────────────── */}
        {legs.length > 0 && (
          <div className="mb-3">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Legs</div>
            <div className="space-y-1.5">
              {legs.map((l, i) => {
                const isOpen = expandedLegs[i];
                const windEdit = windEdits[i];
                const tempC = (l.wind as any)?.tempC as number | undefined;
                const risk = cbRisk(tempC);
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
                        <div>{l.fuelGal.toFixed(1)} gal</div>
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
                              {tempC !== undefined ? `${Math.round(tempC)}°C` : "—"}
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
                          <div
                            className="rounded border p-1.5 text-center"
                            style={{ borderColor: CB_COLOR[risk] + "66", background: CB_COLOR[risk] + "14" }}
                          >
                            <div className="text-[9px] uppercase text-muted-foreground mb-0.5 flex items-center justify-center gap-0.5">
                              <Cloud className="h-2.5 w-2.5" />
                              CB
                            </div>
                            <div className="font-num font-semibold text-[11px]" style={{ color: CB_COLOR[risk] }}>
                              {CB_LABEL[risk]}
                            </div>
                            <div className="text-[9px] text-muted-foreground">
                              {tempC !== undefined ? `ISA ${Math.round(tempC)}°C` : ""}
                            </div>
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
                              <span className="text-[9px] text-muted-foreground uppercase tracking-wide">Auto</span>
                              <span className="font-semibold">
                                {Math.round(l.wind.dirFromTrue)}°T / {Math.round(l.wind.speedKts)}kt
                              </span>
                              {tempC !== undefined && (
                                <span className="ml-auto text-muted-foreground">{Math.round(tempC)}°C</span>
                              )}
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
                                    (l.wind
                                      ? String(
                                          Math.round(
                                            field === "dir"
                                              ? l.wind.dirFromTrue
                                              : field === "spd"
                                                ? l.wind.speedKts
                                                : (tempC ?? 15),
                                          ),
                                        )
                                      : "")
                                  }
                                  onChange={(e) => setWindField(i, field, e.target.value, l)}
                                  className="w-full h-7 rounded bg-input border border-border px-1.5 text-[11px] font-num"
                                  placeholder={["270", "15", "15"][fi]}
                                />
                              </div>
                            ))}
                          </div>
                          <button
                            onClick={() => applyWindEdit(i)}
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
                <div className="opacity-70">Trip fuel</div>
                <div className="font-semibold">{totals.fuelGal.toFixed(1)} gal</div>
              </div>
              <div>
                <div className="opacity-70">+ Reserve</div>
                <div className="font-semibold">{totals.reserveGal.toFixed(1)} gal</div>
              </div>
              <div className="col-span-2">
                <div className="opacity-70">Fuel required</div>
                <div className={`font-semibold ${totals.fuelOk ? "text-india-green" : "text-severe"}`}>
                  {totals.fuelRequired.toFixed(1)} / {activeParams.fuelCapacityGal} gal{" "}
                  {totals.fuelOk ? "✓" : "⚠ over capacity"}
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
            disabled={legs.length === 0}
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
