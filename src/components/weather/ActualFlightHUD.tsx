"use client";
import { useEffect, useRef, useState } from "react";
import { X, Plane, Wind, EyeOff, ChevronRight } from "lucide-react";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

interface Props {
  fp: UseFlightPlan;
  onPosition: (p: Pt | null, headingDeg: number, gsKts: number) => void;
  onExit: () => void;
}

export default function ActualFlightHUD({ fp, onPosition, onExit }: Props) {
  const { legs, waypoints, aircraft: fpAircraft, cruiseAltFt, totals } = fp;
  const aircraft = (() => {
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
  const [pos, setPos] = useState<Pt | null>(null);
  const [hdg, setHdg] = useState(0);
  const [gsKts, setGsKts] = useState(0);
  const [altFt, setAltFt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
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
  const lastRef = useRef<{ p: Pt; t: number } | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation not available on this device");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (g) => {
        const np: Pt = { lat: g.coords.latitude, lon: g.coords.longitude };
        setPos(np);
        if (g.coords.altitude != null) setAltFt(g.coords.altitude * 3.281);
        // GPS speed (m/s) → kt
        let speed = g.coords.speed != null ? g.coords.speed * 1.9438 : NaN;
        // Heading from GPS or derive from last fix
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
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  useEffect(() => {
    onPosition(pos, hdg, gsKts);
    return () => onPosition(null, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lon, hdg, gsKts]);

  // Nearest upcoming waypoint along plan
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
  const nextEteH = gsKts > 1 ? nextDistNm / gsKts : NaN;

  // Live weather at GPS position — throttled to once per minute
  const wxTimerRef = useRef<number>(0);
  useEffect(() => {
    if (!pos) return;
    const now = Date.now();
    if (now - wxTimerRef.current < 60_000) return;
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

  // Determine which leg we are on (closest upcoming)
  const legIdx = Math.max(0, waypoints.findIndex((w) => w === nextWp) - 1);
  const curLeg = legs[legIdx];

  return (
    <>
      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          className="absolute top-3 right-3 z-[600] h-9 w-9 flex items-center justify-center rounded-md bg-slate-900/90 border border-emerald-500/40 text-emerald-300 hover:text-white shadow-lg transition"
          title="Show flight HUD"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* Live weather widget — bottom left */}
      <div className="absolute bottom-3 left-3 z-[600] font-num">
        {wxCollapsed ? (
          <button
            onClick={() => setWxCollapsed(false)}
            className="h-9 w-9 flex items-center justify-center rounded-full bg-slate-900/90 border border-emerald-500/40 text-emerald-300 hover:text-white shadow-lg transition"
            title="Show wind"
          >
            <Wind className="h-4 w-4" />
          </button>
        ) : (
          <div className="rounded-lg bg-slate-900/92 border border-emerald-500/30 shadow-xl p-2.5 text-[10px] text-emerald-100 min-w-[160px]">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-emerald-400/70">
                <Wind className="h-2.5 w-2.5" />
                Wind · live GPS
                {wxLoading && <span className="opacity-50 animate-pulse ml-1">…</span>}
              </div>
              <button
                onClick={() => setWxCollapsed(true)}
                className="text-emerald-400/50 hover:text-emerald-300 transition"
              >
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
              <div className="opacity-50 italic">Waiting for GPS fix…</div>
            )}
          </div>
        )}
      </div>

      {panelOpen && (
        <aside className="w-[340px] shrink-0 border-l border-border bg-gradient-to-b from-emerald-950 to-slate-900 p-3 overflow-y-auto panel-scroll relative text-xs text-emerald-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Plane className="h-4 w-4 text-emerald-300 animate-pulse" />
              <h2 className="font-semibold uppercase tracking-widest text-emerald-200">Live GPS Flight</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPanelOpen(false)}
                title="Hide panel"
                className="h-7 w-7 flex items-center justify-center rounded-md bg-slate-800 text-emerald-300 hover:text-white"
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

          {error && (
            <div className="rounded-lg bg-rose-900/40 border border-rose-500/40 p-3 mb-3 text-rose-200">{error}</div>
          )}

          <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3">
            <div className="text-[10px] uppercase tracking-wider text-emerald-400/70">Aircraft</div>
            <div className="font-semibold text-sm">{aircraft.name}</div>
            <div className="text-[10px] opacity-70 mt-0.5">
              Planned cruise {cruiseAltFt.toLocaleString()}ft · TAS {aircraft.cruiseKts}kt
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3 font-num">
            <Stat label="GS" value={`${Math.round(gsKts)}`} unit="kt" />
            <Stat label="HDG" value={`${Math.round(hdg)}°`} />
            <Stat label="ALT" value={altFt != null ? Math.round(altFt).toLocaleString() : "—"} unit="ft" />
            <Stat label="POS" value={pos ? `${pos.lat.toFixed(3)}, ${pos.lon.toFixed(3)}` : "—"} />
          </div>

          {curLeg?.wind && (
            <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3 font-num">
              <div className="text-[10px] uppercase tracking-wider text-emerald-400/70 mb-1">
                Leg Wind @ {cruiseAltFt.toLocaleString()}ft
              </div>
              <div className="flex justify-between text-sm">
                <span>
                  {Math.round(curLeg.wind.dirFromTrue)}° / {Math.round(curLeg.wind.speedKts)}kt
                </span>
                <span className={curLeg.crosswindKts > aircraft.maxCrosswindKts ? "text-severe" : ""}>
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
        </aside>
      )}
    </>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-md bg-slate-900/70 border border-emerald-500/30 p-2">
      <div className="text-[10px] uppercase text-emerald-400/70 tracking-wider">{label}</div>
      <div className="text-lg font-bold leading-tight">
        {value}
        <span className="text-[10px] opacity-70 ml-0.5">{unit ?? ""}</span>
      </div>
    </div>
  );
}
