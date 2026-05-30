"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, X, Wind, ChevronRight, Eye, EyeOff } from "lucide-react";
import { haversineNm, initialBearing, interpolate, formatHM, type Pt } from "@/lib/weather/flightMath";
import type { UseFlightPlan, ComputedLeg } from "@/lib/weather/flightPlan";
import type { Aircraft } from "@/lib/weather/aircraft";

interface Props {
  fp: UseFlightPlan;
  onPosition: (p: Pt | null, headingDeg: number) => void;
  onExit: () => void;
}

export default function LiveFlightHUD({ fp, onPosition, onExit }: Props) {
  const { legs, aircraft: fpAircraft, cruiseAltFt, totals } = fp;
  // Read selected aircraft from localStorage (written by FlightPlanPanel on every selection change)
  const aircraft = (() => {
    if (typeof window === "undefined") return fpAircraft;
    try {
      const id = localStorage.getItem("skyNav_activeAircraftId");
      const customs: any[] = JSON.parse(localStorage.getItem("skyNavigator_customAircraft") || "[]");
      const overrides: Record<string, any> = JSON.parse(localStorage.getItem("skyNav_aircraftOverrides") || "{}");
      // check custom list first
      const custom = customs.find((c: any) => c.id === id);
      if (custom) return { ...custom, ...(overrides[custom.id] ?? {}) };
      // fallback to fpAircraft with overrides applied
      if (id && overrides[id]) return { ...fpAircraft, ...overrides[id] };
    } catch {}
    return fpAircraft;
  })();
  const [legIdx, setLegIdx] = useState(0);
  const [legFrac, setLegFrac] = useState(0); // 0..1 along current leg
  const [panelOpen, setPanelOpen] = useState(false);
  const [wxCollapsed, setWxCollapsed] = useState(false);
  const [liveWx, setLiveWx] = useState<{
    dir: number;
    spd: number;
    gust: number;
    tempC: number;
    desc: string;
    fetchedAt: number;
  } | null>(null);
  const [wxLoading, setWxLoading] = useState(false);
  const [running, setRunning] = useState(true);
  const [speedMult, setSpeedMult] = useState(60); // simulated time multiplier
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
      const dtSec = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      // simulated hours elapsed this frame
      const dtHours = (dtSec * speedMult) / 3600;
      setLegIdx((curIdx) => {
        setLegFrac((curFrac) => {
          let idx = curIdx;
          let frac = curFrac;
          let remaining = dtHours;
          while (remaining > 0 && idx < legs.length) {
            const leg = legs[idx];
            const legHoursLeft = leg.eteHours * (1 - frac);
            if (remaining < legHoursLeft) {
              frac += remaining / leg.eteHours;
              remaining = 0;
            } else {
              remaining -= legHoursLeft;
              idx += 1;
              frac = 0;
            }
          }
          if (idx >= legs.length) {
            // flight complete
            setRunning(false);
            return 1;
          }
          // schedule next idx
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

  // Compute current position and report up
  const safeIdx = Math.min(legIdx, Math.max(0, legs.length - 1));
  const curLeg: ComputedLeg | undefined = legs[safeIdx];
  let pos: Pt | null = null;
  let heading = 0;
  let distRemainingLeg = 0;
  if (curLeg) {
    pos = interpolate(curLeg.from, curLeg.to, Math.min(1, legFrac));
    heading = initialBearing(pos, curLeg.to);
    distRemainingLeg = curLeg.distanceNm * (1 - legFrac);
  }
  useEffect(() => {
    onPosition(pos, heading);
    return () => onPosition(null, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lon, heading]);

  // Elapsed and remaining
  const elapsedH =
    legs.slice(0, safeIdx).reduce((s, l) => s + l.eteHours, 0) + (curLeg ? curLeg.eteHours * legFrac : 0);
  const remainingH = Math.max(0, totals.eteH - elapsedH);
  const fuelUsed = legs.slice(0, safeIdx).reduce((s, l) => s + l.fuelGal, 0) + (curLeg ? curLeg.fuelGal * legFrac : 0);
  const fuelRemaining = Math.max(0, aircraft.fuelCapacityGal - fuelUsed);
  const oatC = curLeg?.wind?.tempC ?? estimateOAT(cruiseAltFt);

  // Live weather at aircraft position — fetches whenever pos changes (throttled 60s)
  const wxTimerRef = useRef<number>(0);
  useEffect(() => {
    if (!pos) return;
    const now = Date.now();
    if (now - wxTimerRef.current < 60_000) return; // throttle to once per minute
    wxTimerRef.current = now;
    setWxLoading(true);
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${pos.lat.toFixed(4)}&longitude=${pos.lon.toFixed(4)}&current=temperature_2m,windspeed_10m,winddirection_10m,windgusts_10m,weathercode&wind_speed_unit=kn&timezone=auto`,
    )
      .then((r) => r.json())
      .then((d) => {
        const c = d.current;
        const WMO: Record<number, string> = {
          0: "Clear",
          1: "Mainly clear",
          2: "Partly cloudy",
          3: "Overcast",
          45: "Fog",
          51: "Drizzle",
          61: "Light rain",
          63: "Rain",
          65: "Heavy rain",
          71: "Snow",
          80: "Showers",
          95: "Thunderstorm",
        };
        setLiveWx({
          dir: c.winddirection_10m,
          spd: c.windspeed_10m,
          gust: c.windgusts_10m,
          tempC: c.temperature_2m,
          desc: WMO[c.weathercode] ?? "—",
          fetchedAt: Date.now(),
        });
      })
      .catch(() => {})
      .finally(() => setWxLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.round((pos?.lat ?? 0) * 10) / 10, Math.round((pos?.lon ?? 0) * 10) / 10]);

  const reset = () => {
    setLegIdx(0);
    setLegFrac(0);
    setRunning(false);
  };

  return (
    <>
      {/* ── Toggle button — always visible when panel is hidden ── */}
      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          className="absolute top-3 right-3 z-[600] h-9 w-9 flex items-center justify-center rounded-md bg-slate-900/90 border border-cyan-500/40 text-cyan-300 hover:text-white shadow-lg transition"
          title="Show flight HUD"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* ── Live weather widget — bottom left, always visible during flight ── */}
      <div className="absolute bottom-3 left-3 z-[600] font-num">
        {wxCollapsed ? (
          <button
            onClick={() => setWxCollapsed(false)}
            className="h-9 w-9 flex items-center justify-center rounded-full bg-slate-900/90 border border-cyan-500/40 text-cyan-300 hover:text-white shadow-lg transition"
            title="Show wind"
          >
            <Wind className="h-4 w-4" />
          </button>
        ) : (
          <div className="rounded-lg bg-slate-900/92 border border-cyan-500/30 shadow-xl p-2.5 text-[10px] text-cyan-100 min-w-[160px]">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-cyan-400/70">
                <Wind className="h-2.5 w-2.5" />
                Wind at pos
                {wxLoading && <span className="opacity-50 animate-pulse ml-1">…</span>}
              </div>
              <button onClick={() => setWxCollapsed(true)} className="text-cyan-400/50 hover:text-cyan-300 transition">
                <EyeOff className="h-3 w-3" />
              </button>
            </div>
            {liveWx ? (
              <>
                <div className="text-sm font-bold">
                  {liveWx.dir}° / {Math.round(liveWx.spd)}kt{" "}
                  {liveWx.gust > liveWx.spd + 5 ? (
                    <span className="text-amber-400">G{Math.round(liveWx.gust)}</span>
                  ) : null}
                </div>
                <div className="opacity-70 mt-0.5">
                  {liveWx.tempC}°C · {liveWx.desc}
                </div>
                <div className="opacity-40 text-[9px] mt-0.5">{new Date(liveWx.fetchedAt).toLocaleTimeString()}</div>
              </>
            ) : (
              <div className="opacity-50 italic">Fetching…</div>
            )}
          </div>
        )}
      </div>

      {/* ── HUD Panel ── */}
      {panelOpen && (
        <aside className="w-[340px] shrink-0 border-l border-border bg-gradient-to-b from-slate-950 to-slate-900 p-3 overflow-y-auto panel-scroll relative text-xs text-cyan-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-aviation animate-pulse">●</span>
              <h2 className="font-semibold uppercase tracking-widest text-cyan-200">Live Flight HUD</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPanelOpen(false)}
                title="Hide panel"
                className="h-7 w-7 flex items-center justify-center rounded-md bg-slate-800 text-cyan-300 hover:text-white"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onExit}
                title="End flight"
                className="h-7 w-7 flex items-center justify-center rounded-md bg-rose-900/60 text-rose-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3">
            <div className="text-[10px] uppercase tracking-wider text-cyan-400/70">Aircraft</div>
            <div className="font-semibold text-sm">{aircraft.name}</div>
          </div>

          {/* Primary flight readout */}
          <div className="grid grid-cols-2 gap-2 mb-3 font-num">
            <HudStat label="GS" value={`${Math.round(curLeg?.groundSpeedKts ?? aircraft.cruiseKts)}`} unit="kt" />
            <HudStat label="TAS" value={`${aircraft.cruiseKts}`} unit="kt" />
            <HudStat label="ALT" value={cruiseAltFt.toLocaleString()} unit="ft" />
            <HudStat label="HDG" value={`${Math.round(heading)}°`} />
            <HudStat label="OAT" value={`${Math.round(oatC)}°C`} />
            <HudStat label="VS" value={`0`} unit="fpm" />
          </div>

          {/* Wind / cross */}
          {curLeg?.wind && (
            <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3 font-num">
              <div className="text-[10px] uppercase tracking-wider text-cyan-400/70 mb-1">
                Wind @ {cruiseAltFt.toLocaleString()}ft
              </div>
              <div className="flex justify-between text-sm">
                <span>
                  {Math.round(curLeg.wind.dirFromTrue)}° / {Math.round(curLeg.wind.speedKts)}kt
                </span>
                <span className={curLeg.crosswindKts > aircraft.maxCrosswindKts ? "text-severe" : ""}>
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

          {/* Progress */}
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
                    <span className="opacity-70">in</span>{" "}
                    {formatHM(distRemainingLeg / Math.max(1, curLeg.groundSpeedKts))}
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
                <span className="opacity-70">Fuel rem</span>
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

          {/* Sim controls */}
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
        </aside>
      )}
    </>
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

// ISA: temp decreases ~1.98°C per 1000ft from 15°C at sea level
function estimateOAT(altFt: number): number {
  return 15 - (altFt / 1000) * 1.98;
}

// reference to keep haversine usage available if needed later
void haversineNm;
