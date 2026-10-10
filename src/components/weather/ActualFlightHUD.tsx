"use client";
import { useEffect, useRef, useState } from "react";
import { X, Plane, EyeOff } from "lucide-react";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import { useRouteProgress } from "@/lib/weather/routeProgress";
import { geolocationErrorMessage } from "@/lib/geolocation";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";
import FlightHudRouteControls from "./FlightHudRouteControls";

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
}: Props) {
  const { legs, waypoints, aircraft: fpAircraft, cruiseAltFt, totals } = fp;
  const { units } = useMeasurementUnits();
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

  const [pos, setPos] = useState<Pt | null>(null);
  const [hdg, setHdg] = useState<number | null>(null);
  const [gsKts, setGsKts] = useState<number | null>(null);
  const [altFt, setAltFt] = useState<number | null>(null);
  const [altitudeAccuracyM, setAltitudeAccuracyM] = useState<number | null>(null);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const lastRef = useRef<{ p: Pt; t: number } | null>(null);
  const hadFreshFixRef = useRef(false);
  const gpsStale = lastFixAt == null || now - lastFixAt > 5000;
  const hasUsableFix = !!pos && !gpsStale && accuracyM != null && accuracyM <= 100;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!gpsStale) {
      hadFreshFixRef.current = true;
      return;
    }
    if (hadFreshFixRef.current) {
      navigator.vibrate?.(180);
      hadFreshFixRef.current = false;
    }
  }, [gpsStale]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation not available on this device");
      return;
    }

    const onSuccess = (g: GeolocationPosition) => {
      const accuracy = g.coords.accuracy;
      setAccuracyM(Number.isFinite(accuracy) ? accuracy : null);
      if (!Number.isFinite(accuracy) || accuracy > 100) {
        setError(`GPS accuracy ${Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : "unavailable"}; waiting for a fix within 100 m.`);
        setPos(null);
        setHdg(null);
        setGsKts(null);
        setAltFt(null);
        setAltitudeAccuracyM(null);
        lastRef.current = null;
        return;
      }
      setLastFixAt(g.timestamp);
      setError(null);
      const np: Pt = { lat: g.coords.latitude, lon: g.coords.longitude };
      setPos(np);
      const altitudeM = g.coords.altitude;
      setAltFt(altitudeM != null && Number.isFinite(altitudeM) ? altitudeM * 3.28084 : null);
      setAltitudeAccuracyM(
        altitudeM != null && g.coords.altitudeAccuracy != null && Number.isFinite(g.coords.altitudeAccuracy)
          ? g.coords.altitudeAccuracy
          : null,
      );
      let speed = g.coords.speed != null ? g.coords.speed * 1.9438 : NaN;
      // Geolocation heading and the bearing between fixes describe course/track over ground, not nose heading.
      let heading = g.coords.heading != null && !isNaN(g.coords.heading) ? g.coords.heading : NaN;
      const last = lastRef.current;
      if (last) {
        const dtH = (g.timestamp - last.t) / 3_600_000;
        const dNm = haversineNm(last.p, np);
        if (dtH > 0 && (isNaN(speed) || speed === 0)) speed = dNm / dtH;
        if (isNaN(heading) && dNm > 0.005) heading = initialBearing(last.p, np);
      }
      setGsKts(Number.isFinite(speed) ? speed : null);
      setHdg(Number.isFinite(heading) ? heading : null);
      lastRef.current = { p: np, t: g.timestamp };
    };

    const watchId = navigator.geolocation.watchPosition(
      onSuccess,
      (err) => setError(geolocationErrorMessage(err)),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  useEffect(() => {
    onPosition(gpsStale ? null : pos, gpsStale ? 0 : hdg ?? 0, gpsStale ? 0 : gsKts ?? 0, gpsStale ? null : altFt);
    return () => onPosition(null, 0, 0, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lon, hdg, gsKts, altFt, gpsStale]);

  // HUD-05: sequence-aware NEXT waypoint (shared model, only advances forward along the route)
  const progress = useRouteProgress(waypoints, gpsStale ? null : pos);
  const nextWp = progress.targetIdx >= 0 ? waypoints[progress.targetIdx] : null;
  const nextDistNm = progress.distNm ?? 0;
  const nextBrg = progress.bearingTrue ?? 0;
  const nextEteH = gsKts != null && gsKts > 1 ? nextDistNm / gsKts : NaN;
  const legIdx = progress.legIdx;
  const curLeg = legIdx >= 0 ? legs[legIdx] : undefined;

  // Panel hidden — render nothing (WeatherApp shows the toggle button)
  if (!hudOpen) return null;

  return (
    <aside className="w-[340px] max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:right-0 max-[1099px]:z-[1300] max-[1099px]:w-[min(360px,94vw)] max-[1099px]:shadow-2xl shrink-0 border-l border-border bg-gradient-to-b from-emerald-950 to-slate-900 p-3 overflow-y-auto panel-scroll relative text-xs text-emerald-100">
      {/* Header with hide + exit */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Plane className="h-4 w-4 text-emerald-300 animate-pulse" />
          <h2 className="font-semibold uppercase tracking-widest text-emerald-200">GPS Flight HUD</h2>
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

      {gpsStale ? (
        <div className="rounded-lg bg-rose-950 border-2 border-rose-500 p-3 mb-3 text-rose-100">
          <div className="font-bold">
            {lastFixAt == null
              ? accuracyM != null && accuracyM > 100 ? "LOW ACCURACY — FIX REJECTED" : "WAITING FOR GPS FIX"
              : "GPS LOST — DATA CLEARED"}
          </div>
          <div className="text-[10px] mt-1">
            {lastFixAt == null
              ? accuracyM != null && accuracyM > 100
                ? `Reported accuracy ±${Math.round(accuracyM)} m; requires ≤100 m.`
                : "No usable high-accuracy position has been received."
              : `Last usable fix ${new Date(lastFixAt).toLocaleTimeString()}.`}
          </div>
        </div>
      ) : pos ? (
        <div className="rounded-lg bg-emerald-950/50 border border-emerald-500/40 p-2 mb-3 text-emerald-100 text-[10px]">
          GPS fix · horizontal accuracy ±{Math.round(accuracyM!)} m · vertical accuracy {altitudeAccuracyM == null ? "NO DATA" : `±${Math.round(altitudeAccuracyM)} m`} · updated {new Date(lastFixAt!).toLocaleTimeString()}
        </div>
      ) : (
        <div className="rounded-lg bg-amber-950/50 border border-amber-500/40 p-2 mb-3 text-amber-100 text-[10px]">
          LOW ACCURACY · fix suppressed; waiting for reported accuracy within 100 m.
        </div>
      )}

      <div className="rounded-lg bg-slate-900/70 border border-emerald-500/30 p-3 mb-3">
        <div className="text-[10px] uppercase tracking-wider text-emerald-400/70">Aircraft</div>
        <div className="font-semibold text-sm">{aircraft.name}</div>
        <div className="text-[10px] opacity-70 mt-0.5">
          Planned cruise {Math.round(units.height === "m" ? cruiseAltFt * 0.3048 : cruiseAltFt).toLocaleString()}{units.height} · TAS {aircraft.cruiseKts}kt
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-3 font-num">
        <Stat label="GS" value={hasUsableFix && gsKts != null ? `${Math.round(gsKts)}` : "NO DATA"} unit={hasUsableFix && gsKts != null ? "kt" : undefined} />
        <Stat label="TRK (TRUE)" value={hasUsableFix && hdg != null ? `${Math.round(hdg)}°` : "NO DATA"} />
        <Stat
          label="GPS ALT (WGS84)"
          value={hasUsableFix && altFt != null ? Math.round(units.height === "m" ? altFt * 0.3048 : altFt).toLocaleString() : "NO DATA"}
          unit={hasUsableFix && altFt != null ? units.height : undefined}
        />
        <Stat label="POS" value={hasUsableFix ? `${pos.lat.toFixed(3)}, ${pos.lon.toFixed(3)}` : "NO DATA"} />
      </div>
      <div className="text-[10px] text-amber-200/80 mb-3">WGS-84 ellipsoid height; this is not barometric or mean-sea-level altitude and must not be used for terrain clearance.</div>

      {onDirectToPick && (
        <FlightHudRouteControls
          fp={fp}
          onDirectToPick={onDirectToPick}
          onMarkOnMap={onMarkOnMap}
          inFlightDirectToActive={inFlightDirectToActive}
          inFlightMarkActive={inFlightMarkActive}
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
          <div className="text-[10px] uppercase tracking-wider text-emerald-400/70 mb-1">Next Waypoint{progress.joinedByNearest ? " (nearest at start)" : ""}{progress.finished ? " · ARRIVED" : ""}</div>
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
            <span className="opacity-70">Est. trip burn</span> <b>{totals.fuelGal.toFixed(1)} gal</b>
          </div>
          <div>
            <span className="opacity-70">Fuel on board</span> <b>NO DATA</b>
          </div>
        </div>
      </div>
    </aside>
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
