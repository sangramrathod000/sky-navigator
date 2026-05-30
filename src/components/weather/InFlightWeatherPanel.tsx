"use client";
import { Cloud, EyeOff, Loader2, Wind, AlertTriangle } from "lucide-react";
import type { WindsAloft, AviationCeiling } from "@/lib/weather/types";

interface LiveWx {
  dir: number;
  spd: number;
  gust: number;
  tempC: number;
  desc: string;
  fetchedAt: number;
}

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  flightMode: "sim" | "actual";
  liveWx: LiveWx | null;
  liveWinds: WindsAloft | null;
  liveCeiling: AviationCeiling | null;
  cbRisk: "low" | "moderate" | "high" | null;
  cruiseAltFt: number;
  legWind?: { dirFromTrue: number; speedKts: number; tempC?: number } | null;
  legLabel?: string;
  loading?: boolean;
}

const CB_COLOR = { low: "text-emerald-400", moderate: "text-amber-400", high: "text-red-400" };

export default function InFlightWeatherPanel({
  collapsed,
  onToggleCollapsed,
  flightMode,
  liveWx,
  liveWinds,
  liveCeiling,
  cbRisk,
  cruiseAltFt,
  legWind,
  legLabel,
  loading,
}: Props) {
  if (collapsed) {
    return (
      <button
        onClick={onToggleCollapsed}
        className="h-9 w-9 flex items-center justify-center rounded-full bg-slate-900/95 border border-cyan-500/50 text-cyan-300 hover:text-white shadow-xl transition"
        title="Show live weather"
      >
        <Wind className="h-4 w-4" />
      </button>
    );
  }

  const cruiseWind = liveWinds?.altitudes.find((a) => a.altitudeFt === cruiseAltFt);

  return (
    <div className="rounded-lg bg-slate-900/95 border border-cyan-500/30 shadow-xl p-2.5 min-w-[220px] max-w-[280px] font-mono text-xs">
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-cyan-400/70">
          <Wind className="h-2.5 w-2.5" />
          {flightMode === "actual" ? "Live en-route wx" : "Sim en-route wx"}
        </div>
        <button onClick={onToggleCollapsed} className="text-cyan-400/50 hover:text-cyan-300">
          <EyeOff className="h-3 w-3" />
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-1.5 text-cyan-400/60 py-2">
          <Loader2 className="h-3 w-3 animate-spin" />
          Updating…
        </div>
      )}

      {liveWx && (
        <div className="mb-2 pb-2 border-b border-cyan-500/20">
          <div className="text-[9px] text-cyan-400/60 uppercase mb-0.5">Surface @ aircraft</div>
          <div className="text-sm font-bold text-cyan-100">
            {Math.round(liveWx.dir)}° / {Math.round(liveWx.spd)} kt
            {liveWx.gust > liveWx.spd + 5 && (
              <span className="text-amber-400 ml-1">G{Math.round(liveWx.gust)}</span>
            )}
          </div>
          <div className="text-[10px] text-cyan-300/70">
            {Math.round(liveWx.tempC)}°C · {liveWx.desc}
          </div>
        </div>
      )}

      {legWind && legLabel && (
        <div className="mb-2 pb-2 border-b border-cyan-500/20">
          <div className="text-[9px] text-cyan-400/60 uppercase mb-0.5">Route leg {legLabel}</div>
          <div className="text-[11px] text-cyan-100 font-semibold">
            {Math.round(legWind.dirFromTrue)}° / {Math.round(legWind.speedKts)} kt
            {legWind.tempC != null && <span className="font-normal opacity-70"> · {Math.round(legWind.tempC)}°C</span>}
          </div>
        </div>
      )}

      {liveCeiling && (
        <div className="mb-2 pb-2 border-b border-cyan-500/20">
          <div className="text-[9px] text-cyan-400/60 uppercase mb-0.5 flex items-center gap-1">
            <Cloud className="h-2.5 w-2.5" /> Clouds
          </div>
          <div className="grid grid-cols-3 gap-1 text-[10px] text-cyan-200">
            <span>L {Math.round(liveCeiling.cloudLow)}%</span>
            <span>M {Math.round(liveCeiling.cloudMid)}%</span>
            <span>H {Math.round(liveCeiling.cloudHigh)}%</span>
          </div>
        </div>
      )}

      {cbRisk && (
        <div className={`mb-2 text-[10px] font-semibold flex items-center gap-1 ${CB_COLOR[cbRisk]}`}>
          {cbRisk !== "low" && <AlertTriangle className="h-3 w-3" />}
          CB risk: {cbRisk}
        </div>
      )}

      {liveWinds && liveWinds.altitudes.length > 0 && (
        <div>
          <div className="text-[9px] text-cyan-400/60 uppercase mb-1">Winds aloft (position)</div>
          <div className="max-h-28 overflow-y-auto panel-scroll space-y-0.5">
            {liveWinds.altitudes.map((a) => (
              <div
                key={a.altitudeFt}
                className={`grid grid-cols-[auto_1fr_auto] gap-x-2 text-[10px] ${
                  a.altitudeFt === cruiseAltFt ? "text-cyan-100 font-semibold" : "text-cyan-300/80"
                }`}
              >
                <span>{a.altitudeFt >= 1000 ? `${a.altitudeFt / 1000}k` : a.altitudeFt}</span>
                <span>{Math.round(a.direction)}°</span>
                <span className="text-right">{Math.round(a.speed)} kt</span>
              </div>
            ))}
          </div>
          {cruiseWind && (
            <div className="text-[9px] text-cyan-400/50 mt-1">
              Cruise {cruiseAltFt.toLocaleString()} ft: {Math.round(cruiseWind.direction)}° / {Math.round(cruiseWind.speed)} kt
            </div>
          )}
        </div>
      )}

      {!liveWx && !liveWinds && !loading && (
        <div className="text-[10px] text-cyan-400/50 italic py-1">Waiting for position…</div>
      )}
    </div>
  );
}
