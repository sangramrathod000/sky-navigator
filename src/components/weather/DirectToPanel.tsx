"use client";
import { useState, useEffect } from "react";
import { AlertTriangle, Cloud, Loader2, Mountain, Plane, MapPin, X, Wind } from "lucide-react";
import type { DirectToBriefing } from "@/lib/weather/aviation.functions";
import { formatHM } from "@/lib/weather/flightMath";

interface Props {
  lat: number;
  lon: number;
  px: number;
  py: number;
  originLabel: string | null;
  briefing: DirectToBriefing | null;
  loading: boolean;
  error: string | null;
  cruiseAltFt: number;
  onActivate: () => void;
  onMarkPointOnly: () => void;
  onMarkAndAddRoute: () => void;
  onClose: () => void;
  onRequestGps?: () => void;
}

function toDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemi}`;
}

const CB_COLOR = { low: "text-emerald-400", moderate: "text-amber-400", high: "text-red-400" };

export default function DirectToPanel({
  lat,
  lon,
  px,
  py,
  originLabel,
  briefing,
  loading,
  error,
  cruiseAltFt,
  onActivate,
  onMarkPointOnly,
  onMarkAndAddRoute,
  onClose,
  onRequestGps,
}: Props) {
  const [isMobile, setIsMobile] = useState(false);
  const eteH =
    briefing && briefing.distanceNm > 0
      ? briefing.distanceNm / Math.max(60, briefing.winds.altitudes.find((a) => a.altitudeFt === cruiseAltFt)?.speed ?? 90)
      : 0;

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return (
    <>
      {isMobile && (
        <div 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] z-[640]"
          onClick={onClose}
        />
      )}
      <div
        data-map-popup="true"
        className={isMobile ? "fixed z-[650] drop-shadow-2xl font-sans" : "absolute z-[650] animate-in fade-in zoom-in-95 duration-100"}
        style={
          isMobile
            ? {
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
                width: "calc(100vw - 2rem)",
                maxWidth: "320px",
              }
            : {
                left: px,
                top: py,
                transform: "translate(-50%, calc(-100% - 12px))",
              }
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-lg bg-panel/98 backdrop-blur-md border border-border shadow-2xl w-full max-h-[min(70vh,520px)] overflow-hidden flex flex-col text-xs">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card/80 shrink-0">
          <div className="flex items-center gap-1.5">
            <Plane className="h-3.5 w-3.5 text-aviation" />
            <span className="font-semibold text-[11px] uppercase tracking-wider text-aviation">Direct To</span>
          </div>
          <button
            onClick={onClose}
            className="h-5 w-5 flex items-center justify-center rounded hover:bg-secondary text-muted-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        <div className="overflow-y-auto panel-scroll p-3 space-y-2.5">
          <div className="font-mono text-[10px] text-muted-foreground bg-card/60 rounded px-2 py-1.5 border border-border/40">
            <div>{toDMS(lat, true)}</div>
            <div>{toDMS(lon, false)}</div>
          </div>

          {originLabel ? (
            <div className="text-[10px] text-emerald-400/90">
              Route from <b>{originLabel}</b>
              {briefing && (
                <span className="font-num text-foreground ml-1">
                  · {Math.round(briefing.distanceNm)} nm · {briefing.trueBearing}°T · ~{formatHM(eteH)}
                </span>
              )}
            </div>
          ) : (
            <div className="rounded bg-amber-500/10 border border-amber-500/30 px-2 py-1.5 space-y-2">
              <div className="text-[10px] text-amber-400 flex gap-1.5">
                <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                Allow GPS so Direct To can build a route from your position.
              </div>
              {onRequestGps && (
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="w-full h-7 rounded bg-aviation text-slate-900 text-[10px] font-semibold hover:opacity-90"
                >
                  Allow GPS
                </button>
              )}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading briefing…
            </div>
          )}

          {error && (
            <div className="text-[10px] text-destructive bg-destructive/10 rounded px-2 py-1.5">{error}</div>
          )}

          {briefing && !loading && (
            <>
              <div className="grid grid-cols-2 gap-1.5 font-num">
                <div className="rounded bg-card border border-border p-2">
                  <div className="text-[9px] text-muted-foreground uppercase">Surface</div>
                  <div className="font-semibold">
                    {briefing.surface.windDir}° / {Math.round(briefing.surface.windKts)} kt
                  </div>
                  <div className="text-[10px] opacity-70">
                    {Math.round(briefing.surface.tempC)}°C · {briefing.surface.desc}
                  </div>
                </div>
                <div className="rounded bg-card border border-border p-2">
                  <div className="text-[9px] text-muted-foreground uppercase flex items-center gap-1">
                    <Mountain className="h-2.5 w-2.5" /> Max terrain (10 nm)
                  </div>
                  <div className="font-semibold">{briefing.maxTerrainFt.toLocaleString()} ft</div>
                  <div className="text-[10px] opacity-70">
                    Clearance @ {cruiseAltFt.toLocaleString()} ft: {briefing.terrainClearanceFt.toLocaleString()} ft
                  </div>
                </div>
              </div>

              <div className="rounded bg-card border border-border p-2">
                <div className="text-[9px] text-muted-foreground uppercase mb-1.5 flex items-center gap-1">
                  <Cloud className="h-2.5 w-2.5 text-cyan-400" /> Cloud & CB Telemetry
                </div>
                <div className="space-y-1 text-[10px] text-cyan-200 font-mono">
                  {(() => {
                    const temp = briefing.surface.tempC ?? 28;
                    const dew = briefing.ceiling.dewPoint ?? (temp - 5);
                    const spread = temp - dew;
                    const cloudBaseFt = Math.max(1000, Math.round((spread / 2.5) * 1000));
                    
                    const isCbActive = briefing.cbRisk && briefing.cbRisk !== "low";
                    const cbBaseFt = Math.max(800, Math.round((spread / 2.5) * 1000 - 300));
                    const cbTopsFt = Math.round(18000 + Math.max(0, (briefing.ceiling.cloudLow - 50) * 200));

                    return (
                      <>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Est. Cloud Base:</span>
                          <span className="font-semibold text-foreground font-num">{cloudBaseFt.toLocaleString()} ft</span>
                        </div>
                        {isCbActive && (
                          <div className="mt-1.5 pt-1.5 border-t border-border/30 space-y-0.5 bg-red-500/10 border border-red-500/20 p-1.5 rounded text-[9.5px] text-red-300">
                            <div className="flex items-center gap-1 font-bold text-red-400 uppercase tracking-wider text-[8px]">
                              <AlertTriangle className="h-2.5 w-2.5 text-red-400" />
                              Active CB Storm Cloud
                            </div>
                            <div className="flex justify-between">
                              <span>CB Base:</span>
                              <span className="font-semibold font-num">{cbBaseFt.toLocaleString()} ft</span>
                            </div>
                            <div className="flex justify-between">
                              <span>CB Tops:</span>
                              <span className="font-semibold font-num">{cbTopsFt.toLocaleString()} ft</span>
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className={`mt-2 text-[10px] font-semibold ${CB_COLOR[briefing.cbRisk]}`}>
                  CB risk: {briefing.cbRisk.toUpperCase()}
                  {briefing.stability.cape > 0 && (
                    <span className="font-normal opacity-70 ml-1">CAPE {Math.round(briefing.stability.cape)}</span>
                  )}
                </div>
              </div>

              <div className="rounded bg-card border border-border p-2">
                <div className="text-[9px] text-muted-foreground uppercase mb-1 flex items-center gap-1">
                  <Wind className="h-2.5 w-2.5" /> Winds aloft @ destination
                </div>
                <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-2 gap-y-0.5 font-num text-[10px]">
                  <span className="text-muted-foreground">Alt</span>
                  <span className="text-muted-foreground">Dir</span>
                  <span className="text-muted-foreground text-right">Kt</span>
                  <span className="text-muted-foreground text-right">°C</span>
                  {briefing.winds.altitudes.map((a) => (
                    <span key={a.altitudeFt} className="contents">
                      <span className="font-semibold">{a.altitudeFt.toLocaleString()}</span>
                      <span>{Math.round(a.direction)}°</span>
                      <span className="text-right">{Math.round(a.speed)}</span>
                      <span className="text-right">{Math.round(a.temperature)}</span>
                    </span>
                  ))}
                </div>
              </div>

              {briefing.cautions.length > 0 && (
                <div className="space-y-1">
                  {briefing.cautions.map((c, i) => (
                    <div
                      key={i}
                      className="flex gap-1.5 text-[10px] text-amber-400/90 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {c}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-col gap-1.5 p-3 border-t border-border shrink-0 bg-card/40">
          <button
            onClick={onActivate}
            disabled={!originLabel || loading}
            className="h-8 w-full rounded bg-aviation text-slate-900 font-bold text-[11.5px] flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 shadow transition cursor-pointer"
          >
            <Plane className="h-3.5 w-3.5" />
            Direct To / Activate Route
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onMarkPointOnly}
              className="h-8 rounded bg-secondary hover:bg-accent border border-border/80 text-foreground font-semibold text-[10px] flex items-center justify-center gap-1 transition cursor-pointer"
              title="Save custom waypoint marker only"
            >
              <MapPin className="h-3 w-3 text-pink-400" />
              Just Mark Point
            </button>
            <button
              onClick={onMarkAndAddRoute}
              className="h-8 rounded bg-pink-600 hover:bg-pink-700 text-white font-semibold text-[10px] flex items-center justify-center gap-1 transition shadow shadow-pink-500/10 cursor-pointer"
              title="Save custom waypoint and add to active flight route"
            >
              <MapPin className="h-3 w-3" />
              Mark & Add Route
            </button>
          </div>
        </div>
      </div>
      {!isMobile && (
        <div className="mx-auto w-0 h-0 border-l-[7px] border-r-[7px] border-t-[7px] border-l-transparent border-r-transparent border-t-border/80" />
      )}
    </div>
  </>
  );
}
