"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import { X, Plane, EyeOff, AlertTriangle } from "lucide-react";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import { GEO_WATCH_STANDARD, geolocationErrorMessage } from "@/lib/geolocation";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";
import FlightHudRouteControls from "./FlightHudRouteControls";
import type { ObstructionResult } from "@/utils/obstructionAnalysis";

interface Props {
  fp: UseFlightPlan;
  /** Full resolved aircraft params from FlightPlanPanel — wins over localStorage */
  aircraftOverride?: {
    name: string;
    cruiseKts: number;
    fuelBurnGph: number;
    fuelCapacityGal: number;
    maxCrosswindKts: number;
  } | null;
  onPosition: (p: Pt | null, headingDeg: number, gsKts: number, altFt: number | null) => void;
  onExit: () => void;
  /** Controlled from WeatherApp — panel visibility */
  hudOpen?: boolean;
  onHudToggle?: () => void;
  onDirectToPick?: () => void;
  onMarkOnMap?: () => void;
  inFlightDirectToActive?: boolean;
  inFlightMarkActive?: boolean;
  insideAreaNames?: string[];
  showObstructions?: boolean;
  onToggleObstructions?: () => void;
  highestObstruction?: ObstructionResult | null;
}

export default function ActualFlightHUD({
  fp,
  aircraftOverride,
  onPosition,
  onExit,
  hudOpen = false,
  onHudToggle,
  onDirectToPick,
  onMarkOnMap,
  inFlightDirectToActive,
  inFlightMarkActive,
  insideAreaNames = [],
  showObstructions,
  onToggleObstructions,
  highestObstruction = null,
}: Props) {
  const { legs, waypoints, aircraft: fpAircraft, cruiseAltFt, totals } = fp;
  // Priority: prop from FlightPlanPanel > localStorage > fp.aircraft
  const aircraft =
    aircraftOverride ??
    (() => {
      if (typeof window === "undefined") return fpAircraft;
      try {
        const id = localStorage.getItem("skyNav_activeAircraftId");
        const customs: any[] = JSON.parse(localStorage.getItem("skyNavigator_customAircraft") || "[]");
        const overrides: Record<string, any> = JSON.parse(localStorage.getItem("skyNav_aircraftOverrides") || "{}");
        const custom = customs.find((c: any) => c.id === id);
        if (custom) return { ...custom, ...(overrides[custom.id] ?? {}) };
        if (id && overrides[id]) return { ...fpAircraft, ...overrides[id] };
      } catch {}
      return fpAircraft;
    })();

  const setupVars = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem("skyNav_flightSetupVariables");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const initialFuel = setupVars ? setupVars.fuelOnBoardGal : aircraft.fuelCapacityGal;
  const currentFuel = Math.max(0, initialFuel - (elapsedSec / 3600) * aircraft.fuelBurnGph);

  const [pos, setPos] = useState<Pt | null>(null);
  const [hdg, setHdg] = useState<number | null>(null);
  const [gsKts, setGsKts] = useState<number | null>(null);
  const [altFt, setAltFt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRef = useRef<{ p: Pt; t: number } | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation not available on this device");
      return;
    }

    const onSuccess = (g: GeolocationPosition) => {
      setError(null);
      const np: Pt = { lat: g.coords.latitude, lon: g.coords.longitude };
      setPos(np);
      if (g.coords.altitude != null) setAltFt(g.coords.altitude * 3.281);
      let speed = g.coords.speed != null ? g.coords.speed * 1.9438 : NaN;
      let heading = g.coords.heading != null && !isNaN(g.coords.heading) ? g.coords.heading : NaN;
      const last = lastRef.current;
      if (last) {
        const dtH = (g.timestamp - last.t) / 3_600_000;
        const dNm = haversineNm(last.p, np);
        if (dtH > 0 && (isNaN(speed) || speed === 0)) speed = dNm / dtH;
        if (isNaN(heading) && dNm > 0.005) heading = initialBearing(last.p, np);
      }
      if (!isNaN(speed)) setGsKts(speed);
      if (!isNaN(heading)) setHdg(heading);
      lastRef.current = { p: np, t: g.timestamp };
    };

    const watchId = navigator.geolocation.watchPosition(
      onSuccess,
      (err) => setError(geolocationErrorMessage(err)),
      GEO_WATCH_STANDARD,
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  useEffect(() => {
    onPosition(pos, hdg ?? 0, gsKts ?? 0, altFt);
    return () => onPosition(null, 0, 0, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lon, hdg, gsKts, altFt]);

  // Nearest upcoming waypoint
  let nextWp = waypoints[0] ?? null;
  let nextDistNm = 0;
  let nextBrg = 0;
  if (pos && waypoints.length) {
    let best = Infinity;
    waypoints.forEach((w) => {
      const d = haversineNm(pos, w);
      if (d < best) {
        best = d;
        nextWp = w;
      }
    });
    if (nextWp) {
      nextDistNm = best;
      nextBrg = initialBearing(pos, nextWp);
    }
  }
  const nextEteH = (gsKts !== null && gsKts > 1) ? nextDistNm / gsKts : NaN;
  const legIdx = Math.max(0, waypoints.findIndex((w) => w === nextWp) - 1);
  const curLeg = legs[legIdx];

  // Panel hidden — render nothing (WeatherApp shows the toggle button)
  if (!hudOpen) return null;

  return (
    <aside className="w-full max-w-[340px] md:w-[340px] md:relative absolute right-0 top-0 bottom-0 z-[600] border-l border-border bg-gradient-to-b from-emerald-950 to-slate-900 p-3 overflow-y-auto panel-scroll text-xs text-emerald-100">
      {/* Header with hide + exit */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Plane className="h-4 w-4 text-emerald-300 animate-pulse" />
          <h2 className="font-semibold uppercase tracking-widest text-emerald-200">Live GPS Flight</h2>
        </div>
        <div className="flex items-center gap-1">
          {/* Hide panel — flight continues */}
          <button
            onClick={() => onHudToggle?.()}
            title="Hide panel (flight continues)"
            className="h-7 w-7 flex items-center justify-center rounded-md bg-slate-800 text-emerald-300 hover:text-white"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
          {/* End flight */}
          <button
            onClick={onExit}
            title="End flight"
            className="h-7 w-7 flex items-center justify-center rounded-md bg-rose-900/60 text-rose-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-900/40 border border-rose-500/40 p-3 mb-3 text-rose-200">{error}</div>
      )}

      {highestObstruction && (altFt !== null ? altFt < highestObstruction.safeAltitudeFt : cruiseAltFt < highestObstruction.safeAltitudeFt) && (
        <div className="mb-3 p-2.5 rounded bg-amber-500/10 border border-amber-500/50 text-amber-200 animate-pulse flex items-start gap-2 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <div className="font-bold text-[10px] uppercase tracking-wider text-amber-400">Altitude Alert - Below MSA</div>
            <div className="text-[11px] leading-tight mt-0.5 font-semibold text-white">
              {altFt !== null ? (
                <>Current Alt: {Math.round(altFt).toLocaleString()} FT</>
              ) : (
                <>Planned Alt: {cruiseAltFt.toLocaleString()} FT</>
              )}{" "}
              <span className="text-amber-400 font-normal">vs MSA:</span> {highestObstruction.safeAltitudeFt.toLocaleString()} FT
            </div>
            <div className="text-[9px] text-amber-300/80 leading-normal mt-1">
              Highest hazard: <span className="font-bold text-white">{highestObstruction.label}</span>
            </div>
          </div>
        </div>
      )}

      {insideAreaNames && insideAreaNames.length > 0 && (
        <div className="mb-3 p-2.5 rounded bg-rose-950/60 border border-rose-500/50 text-rose-200 animate-pulse flex items-start gap-2 shadow-[0_0_15px_rgba(239,68,68,0.15)]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div>
            <div className="font-bold text-[10px] uppercase tracking-wider text-rose-400">Boundary Warning</div>
            <div className="text-[11px] leading-tight mt-0.5 font-semibold text-white">
              Within Area: {insideAreaNames.join(", ")}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3">
        <div className="text-[10px] uppercase tracking-wider text-emerald-400/70">Aircraft</div>
        <div className="font-semibold text-sm">{aircraft.name}</div>
        <div className="text-[10px] opacity-70 mt-0.5">
          Planned cruise {cruiseAltFt.toLocaleString()}ft · TAS {aircraft.cruiseKts}kt
        </div>
      </div>

      {setupVars && (
        <div className="rounded-lg bg-slate-900/80 border border-emerald-500/40 p-3 mb-3 space-y-1.5 font-mono text-[10.5px]">
          <div className="text-[10px] uppercase font-bold text-emerald-400">Preflight safety status</div>
          <div className="flex justify-between border-b border-emerald-500/10 pb-0.5">
            <span>Takeoff Weight:</span>
            <span className={setupVars.weightAndBalance.weightLimitOk ? "text-emerald-300" : "text-red-400 font-bold"}>
              {Math.round(setupVars.weightAndBalance.takeoffWeightLb)} lbs
            </span>
          </div>
          <div className="flex justify-between border-b border-emerald-500/10 pb-0.5">
            <span>Center of Gravity:</span>
            <span className={setupVars.weightAndBalance.takeoffCgOk ? "text-emerald-300" : "text-red-400 font-bold"}>
              {setupVars.weightAndBalance.takeoffCgIn.toFixed(2)} in
            </span>
          </div>
          <div className="flex justify-between border-b border-emerald-500/10 pb-0.5">
            <span>Density Altitude:</span>
            <span className="text-emerald-300">
              {Math.round(setupVars.environmental.densityAltitudeFt).toLocaleString()} ft
            </span>
          </div>
          <div className="flex justify-between">
            <span>Fuel remaining:</span>
            <span className="text-emerald-300">{currentFuel.toFixed(1)} gal</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mb-3 font-num">
        <Stat label="GS" value={gsKts !== null ? `${Math.round(gsKts)}` : "❌"} unit={gsKts !== null ? "kt" : ""} />
        <Stat label="HDG" value={hdg !== null ? `${Math.round(hdg)}°` : "❌"} />
        <Stat label="ALT" value={altFt != null ? Math.round(altFt).toLocaleString() : "❌"} unit={altFt != null ? "ft" : ""} />
        <Stat label="POS" value={pos ? `${pos.lat.toFixed(3)}, ${pos.lon.toFixed(3)}` : "❌"} />
      </div>

      {onDirectToPick && (
        <FlightHudRouteControls
          fp={fp}
          onDirectToPick={onDirectToPick}
          onMarkOnMap={onMarkOnMap}
          inFlightDirectToActive={inFlightDirectToActive}
          inFlightMarkActive={inFlightMarkActive}
          showObstructions={showObstructions}
          onToggleObstructions={onToggleObstructions}
        />
      )}

      {curLeg?.wind && (
        <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3 font-num">
          <div className="text-[10px] uppercase tracking-wider text-emerald-400/70 mb-1">
            Leg Wind @ {cruiseAltFt.toLocaleString()}ft
          </div>
          <div className="flex justify-between text-sm">
            <span>
              {Math.round(curLeg.wind.dirFromTrue)}° / {Math.round(curLeg.wind.speedKts)}kt
            </span>
            <span className={curLeg.crosswindKts > aircraft.maxCrosswindKts ? "text-red-400" : ""}>
              XW {Math.round(curLeg.crosswindKts)}kt
            </span>
          </div>
        </div>
      )}

      {nextWp && pos && (
        <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3 font-num">
          <div className="text-[10px] uppercase tracking-wider text-emerald-400/70 mb-1">Nearest Waypoint</div>
          <div className="font-semibold text-sm mb-1">
            {nextWp.ident} · <span className="opacity-70">{nextWp.name}</span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[11px]">
            <div>
              <span className="opacity-70">Dist</span>
              <br />
              <b>{nextDistNm.toFixed(1)} nm</b>
            </div>
            <div>
              <span className="opacity-70">Brg</span>
              <br />
              <b>{Math.round(nextBrg)}°</b>
            </div>
            <div>
              <span className="opacity-70">ETE</span>
              <br />
              <b>{formatHM(nextEteH)}</b>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 font-num text-[11px]">
        <div className="text-[10px] uppercase tracking-wider text-emerald-400/70 mb-2">Plan totals</div>
        <div className="grid grid-cols-2 gap-1">
          <div>
            <span className="opacity-70">Dist</span> <b>{Math.round(totals.distNm)}nm</b>
          </div>
          <div>
            <span className="opacity-70">ETE</span> <b>{totals.eteLabel}</b>
          </div>
          <div>
            <span className="opacity-70">Fuel</span> <b>{totals.fuelGal.toFixed(1)} gal</b>
          </div>
          <div>
            <span className="opacity-70">Reserve</span> <b>{totals.reserveGal.toFixed(1)} gal</b>
          </div>
        </div>
      </div>

      <button
        onClick={onExit}
        className="w-full mt-3 h-9 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        🛑 End Flight & Return to Plan
      </button>
    </aside>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  const isFail = value === "❌";
  return (
    <div className={`rounded-md bg-slate-900/70 border p-2 transition ${isFail ? "border-rose-500/40 bg-rose-950/10 shadow-[0_0_10px_rgba(239,68,68,0.05)]" : "border-emerald-500/30"}`}>
      <div className={`text-[10px] uppercase tracking-wider ${isFail ? "text-rose-400/80 font-bold" : "text-emerald-400/70"}`}>{label}</div>
      <div className={`text-lg font-bold leading-tight ${isFail ? "text-rose-500" : "text-white"}`}>
        {value}
        <span className="text-[10px] opacity-70 ml-0.5">{unit ?? ""}</span>
      </div>
    </div>
  );
}
