"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import { Pause, Play, RotateCcw, X, EyeOff, AlertTriangle } from "lucide-react";
import { haversineNm, initialBearing, interpolate, formatHM, type Pt } from "@/lib/weather/flightMath";
import type { UseFlightPlan, ComputedLeg } from "@/lib/weather/flightPlan";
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
  /** Controlled from WeatherApp */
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

export default function LiveFlightHUD({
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
  const { legs, aircraft: fpAircraft, cruiseAltFt, totals } = fp;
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

  const [legIdx, setLegIdx] = useState(0);
  const [legFrac, setLegFrac] = useState(0);
  const [running, setRunning] = useState(true);
  const [speedMult, setSpeedMult] = useState(60);
  const lastTickRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      lastTickRef.current = 0;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    const tick = (now: number) => {
      if (!lastTickRef.current) lastTickRef.current = now;
      const dtHours = (((now - lastTickRef.current) / 1000) * speedMult) / 3600;
      lastTickRef.current = now;
      setLegIdx((curIdx) => {
        setLegFrac((curFrac) => {
          let idx = curIdx,
            frac = curFrac,
            remaining = dtHours;
          while (remaining > 0 && idx < legs.length) {
            const leg = legs[idx];
            const left = leg.eteHours * (1 - frac);
            if (remaining < left) {
              frac += remaining / leg.eteHours;
              remaining = 0;
            } else {
              remaining -= left;
              idx++;
              frac = 0;
            }
          }
          if (idx >= legs.length) {
            setRunning(false);
            return 1;
          }
          if (idx !== curIdx) queueMicrotask(() => setLegIdx(idx));
          return frac;
        });
        return curIdx;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [running, speedMult, legs]);

  const safeIdx = Math.min(legIdx, Math.max(0, legs.length - 1));
  const curLeg: ComputedLeg | undefined = legs[safeIdx];
  let pos: Pt | null = null,
    heading = 0,
    distRemainingLeg = 0;
  if (curLeg) {
    pos = interpolate(curLeg.from, curLeg.to, Math.min(1, legFrac));
    heading = initialBearing(pos, curLeg.to);
    distRemainingLeg = curLeg.distanceNm * (1 - legFrac);
  }

  useEffect(() => {
    onPosition(pos, heading, curLeg?.groundSpeedKts ?? aircraft.cruiseKts, cruiseAltFt);
    return () => onPosition(null, 0, 0, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lon, heading, curLeg?.groundSpeedKts, aircraft.cruiseKts, cruiseAltFt]);

  const elapsedH =
    legs.slice(0, safeIdx).reduce((s, l) => s + l.eteHours, 0) + (curLeg ? curLeg.eteHours * legFrac : 0);
  const remainingH = Math.max(0, totals.eteH - elapsedH);
  const fuelUsed = legs.slice(0, safeIdx).reduce((s, l) => s + l.fuelGal, 0) + (curLeg ? curLeg.fuelGal * legFrac : 0);
  const initialFuel = setupVars ? setupVars.fuelOnBoardGal : aircraft.fuelCapacityGal;
  const fuelRemaining = Math.max(0, initialFuel - fuelUsed);
  const oatC = (curLeg?.wind as any)?.tempC ?? 15 - (cruiseAltFt / 1000) * 1.98;

  const reset = () => {
    setLegIdx(0);
    setLegFrac(0);
    setRunning(false);
  };

  const skipLeg = () => {
    if (safeIdx < legs.length - 1) {
      setLegIdx((i) => i + 1);
      setLegFrac(0);
    } else {
      setLegFrac(1);
      setRunning(false);
    }
  };

  // Panel hidden — render nothing (WeatherApp shows the toggle button)
  if (!hudOpen) return null;

  return (
    <aside className="w-[340px] max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:right-0 max-[1099px]:z-[1300] max-[1099px]:w-[min(360px,94vw)] max-[1099px]:shadow-2xl shrink-0 border-l border-border bg-gradient-to-b from-slate-950 to-slate-900 p-3 overflow-y-auto panel-scroll relative text-xs text-cyan-100">
      <div className="mb-2 rounded border-2 border-red-500 bg-red-950 px-2 py-2 text-center text-xs font-bold tracking-widest text-red-100">
        SIMULATION ONLY · NOT GPS · NOT FOR FLIGHT
      </div>
      {/* Header with hide + exit */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-amber-400">●</span>
          <h2 className="font-semibold uppercase tracking-widest text-amber-200">Flight Simulator</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onHudToggle?.()}
            title="Hide panel (sim continues)"
            className="h-7 w-7 flex items-center justify-center rounded-md bg-slate-800 text-cyan-300 hover:text-white"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onExit}
            title="End simulation"
            className="h-7 w-7 flex items-center justify-center rounded-md bg-rose-900/60 text-rose-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {highestObstruction && cruiseAltFt < highestObstruction.safeAltitudeFt && (
        <div className="mb-3 p-2.5 rounded bg-amber-500/10 border border-amber-500/50 text-amber-200 animate-pulse flex items-start gap-2 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <div className="font-bold text-[10px] uppercase tracking-wider text-amber-400">Altitude Alert - Below MSA</div>
            <div className="text-[11px] leading-tight mt-0.5 font-semibold text-white">
              Planned Alt: {cruiseAltFt.toLocaleString()} FT <span className="text-amber-400 font-normal">vs MSA:</span> {highestObstruction.safeAltitudeFt.toLocaleString()} FT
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

      <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3">
        <div className="text-[10px] uppercase tracking-wider text-cyan-400/70">Aircraft</div>
        <div className="font-semibold text-sm">{aircraft.name}</div>
      </div>

      {setupVars && (
        <div className="rounded-lg bg-slate-900/80 border border-cyan-500/40 p-3 mb-3 space-y-1.5 font-mono text-[10.5px]">
          <div className="text-[10px] uppercase font-bold text-cyan-400">Preflight safety status</div>
          <div className="flex justify-between border-b border-cyan-500/10 pb-0.5">
            <span>Takeoff Weight:</span>
            <span className={setupVars.weightAndBalance.weightLimitOk ? "text-cyan-300" : "text-red-400 font-bold"}>
              {Math.round(setupVars.weightAndBalance.takeoffWeightLb)} lbs
            </span>
          </div>
          <div className="flex justify-between border-b border-cyan-500/10 pb-0.5">
            <span>Center of Gravity:</span>
            <span className={setupVars.weightAndBalance.takeoffCgOk ? "text-cyan-300" : "text-red-400 font-bold"}>
              {setupVars.weightAndBalance.takeoffCgIn.toFixed(2)} in
            </span>
          </div>
          <div className="flex justify-between border-b border-cyan-500/10 pb-0.5">
            <span>Density Altitude:</span>
            <span className="text-cyan-300">
              {Math.round(setupVars.environmental.densityAltitudeFt).toLocaleString()} ft
            </span>
          </div>
          <div className="flex justify-between">
            <span>Fuel remaining:</span>
            <span className="text-cyan-300">{fuelRemaining.toFixed(1)} gal</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mb-3 font-num">
        <HudStat label="GS" value={`${Math.round(curLeg?.groundSpeedKts ?? aircraft.cruiseKts)}`} unit="kt" />
        <HudStat label="TAS" value={`${aircraft.cruiseKts}`} unit="kt" />
        <HudStat label="ALT" value={cruiseAltFt.toLocaleString()} unit="ft" />
        <HudStat label="HDG" value={`${Math.round(heading)}°`} />
        <HudStat label="OAT SIM EST" value={`${Math.round(oatC)}°C`} />
        <HudStat label="VS" value="NO DATA" />
      </div>

      {onDirectToPick && (
        <FlightHudRouteControls
          fp={fp}
          onDirectToPick={onDirectToPick}
          onMarkOnMap={onMarkOnMap}
          onSkipLeg={legs.length > 0 ? skipLeg : undefined}
          onResetSim={reset}
          showSimControls
          inFlightDirectToActive={inFlightDirectToActive}
          inFlightMarkActive={inFlightMarkActive}
          showObstructions={showObstructions}
          onToggleObstructions={onToggleObstructions}
        />
      )}

      {curLeg?.wind && (
        <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3 font-num">
          <div className="text-[10px] uppercase tracking-wider text-cyan-400/70 mb-1">
            Wind @ {cruiseAltFt.toLocaleString()}ft
          </div>
          <div className="flex justify-between text-sm">
            <span>
              {Math.round(curLeg.wind.dirFromTrue)}° / {Math.round(curLeg.wind.speedKts)}kt
            </span>
            <span className={curLeg.crosswindKts > aircraft.maxCrosswindKts ? "text-red-400" : ""}>
              XW {Math.round(curLeg.crosswindKts)}kt
            </span>
          </div>
          <div className="text-[10px] text-cyan-400/70 mt-0.5">
            {curLeg.headwindKts >= 0
              ? `Headwind ${Math.round(curLeg.headwindKts)}kt`
              : `Tailwind ${Math.round(-curLeg.headwindKts)}kt`}
          </div>
        </div>
      )}

      <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3 font-num">
        <div className="text-[10px] uppercase tracking-wider text-cyan-400/70 mb-2">Progress</div>
        {curLeg && (
          <>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="font-semibold">{curLeg.from.ident}</span>
              <span className="opacity-70">
                leg {safeIdx + 1}/{legs.length}
              </span>
              <span className="font-semibold">{curLeg.to.ident}</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-2">
              <div className="h-full bg-cyan-400" style={{ width: `${legFrac * 100}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px]">
              <div>
                <span className="opacity-70">Next:</span> {Math.round(distRemainingLeg)}nm
              </div>
              <div>
                <span className="opacity-70">in</span> {formatHM(distRemainingLeg / Math.max(1, curLeg.groundSpeedKts))}
              </div>
            </div>
          </>
        )}
        <div className="mt-2 pt-2 border-t border-cyan-500/20 grid grid-cols-2 gap-1 text-[11px]">
          <div>
            <span className="opacity-70">Elapsed</span>
            <br />
            <b>{formatHM(elapsedH)}</b>
          </div>
          <div>
            <span className="opacity-70">Remaining</span>
            <br />
            <b>{formatHM(remainingH)}</b>
          </div>
          <div>
            <span className="opacity-70">Sim fuel rem · assumes full start</span>
            <br />
            <b>{fuelRemaining.toFixed(1)} gal</b>
          </div>
          <div>
            <span className="opacity-70">Burn</span>
            <br />
            <b>{aircraft.fuelBurnGph} gph</b>
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 font-num">
        <div className="text-[10px] uppercase tracking-wider text-cyan-400/70 mb-2">Simulation</div>
        <div className="flex gap-1.5 mb-2">
          <button
            onClick={() => setRunning((r) => !r)}
            className="flex-1 h-8 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 flex items-center justify-center gap-1 text-[11px]"
          >
            {running ? (
              <>
                <Pause className="h-3 w-3" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                Resume
              </>
            )}
          </button>
          <button
            onClick={reset}
            className="flex-1 h-8 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 flex items-center justify-center gap-1 text-[11px]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
        <label className="text-[10px] opacity-70">Time × {speedMult}</label>
        <input
          type="range"
          min={1}
          max={600}
          step={1}
          value={speedMult}
          onChange={(e) => setSpeedMult(Number(e.target.value))}
          className="w-full accent-cyan-400"
        />
      </div>

      <button
        onClick={onExit}
        className="w-full mt-3 h-9 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        🛑 End Simulation & Return to Plan
      </button>
    </aside>
  );
}

function HudStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-md bg-slate-900/70 border border-cyan-500/30 p-2">
      <div className="text-[10px] uppercase text-cyan-400/70 tracking-wider">{label}</div>
      <div className="text-lg font-bold leading-tight">
        {value}
        <span className="text-[10px] opacity-70 ml-0.5">{unit ?? ""}</span>
      </div>
    </div>
  );
}

void haversineNm;
void initialBearing;
