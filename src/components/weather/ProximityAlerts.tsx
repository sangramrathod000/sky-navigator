"use client";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { X, Plus, MapPin } from "lucide-react";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import { AVIATION_STATIONS, INDIA_WAYPOINTS, INDIA_HELIPADS } from "@/lib/weather/config";
import { getMetar } from "@/lib/weather/aviation.functions";
import { useUserKeys } from "@/lib/settings/apiKeys";

export interface ProximityPoi {
  id: string;
  kind: "airport" | "vor" | "fix" | "helipad";
  ident: string;
  name: string;
  city?: string;
  lat: number;
  lon: number;
  elevation?: number;
  runways?: string[];
}

export interface ActiveAlert extends ProximityPoi {
  distNm: number;
  bearing: number;
  eteH: number;
}

export const ALL_POIS: ProximityPoi[] = [
  ...AVIATION_STATIONS.map((a) => ({
    id: `apt:${a.icao}`, kind: "airport" as const, ident: a.icao, name: a.name,
    city: a.city, lat: a.lat, lon: a.lon, elevation: a.elevation, runways: a.runways,
  })),
  ...INDIA_WAYPOINTS.map((w) => ({
    id: `wp:${w.ident}`, kind: w.type === "VOR" ? "vor" as const : "fix" as const,
    ident: w.ident, name: w.name, lat: w.lat, lon: w.lon,
  })),
  ...INDIA_HELIPADS.map((h) => ({
    id: `hp:${h.name}`, kind: "helipad" as const, ident: "HLP", name: h.name,
    city: h.city, lat: h.lat, lon: h.lon,
  })),
];

const RADIUS_NM = 20;

export function useProximityAlerts(
  aircraftPos: Pt | null,
  gsKts: number,
  dismissed: Set<string>,
): ActiveAlert[] {
  return useMemo(() => {
    if (!aircraftPos) return [];
    const out: ActiveAlert[] = [];
    ALL_POIS.forEach((p) => {
      const d = haversineNm(aircraftPos, p);
      if (d <= RADIUS_NM && !dismissed.has(p.id)) {
        out.push({
          ...p,
          distNm: d,
          bearing: initialBearing(aircraftPos, p),
          eteH: gsKts > 1 ? d / gsKts : NaN,
        });
      }
    });
    return out.sort((a, b) => a.distNm - b.distNm);
  }, [aircraftPos, gsKts, dismissed]);
}

interface PanelProps {
  alerts: ActiveAlert[];
  dismissed: Set<string>;
  onDismiss: (id: string) => void;
  onRestore: (id: string) => void;
  aircraftPos: Pt | null;
  className?: string;
}

export default function ProximityPanel({
  alerts,
  dismissed,
  onDismiss,
  onRestore,
  aircraftPos,
  className,
}: PanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Find dismissed-but-still-nearby for the "restore" chips
  const nearbyDismissed = useMemo(() => {
    if (!aircraftPos) return [] as ProximityPoi[];
    return ALL_POIS.filter((p) => dismissed.has(p.id) && haversineNm(aircraftPos, p) <= RADIUS_NM);
  }, [aircraftPos, dismissed]);

  if (!aircraftPos || (alerts.length === 0 && nearbyDismissed.length === 0)) return null;

  const defaultClasses = "absolute top-3 right-3 z-[600] w-[300px] space-y-2 max-h-[70vh] overflow-y-auto panel-scroll pointer-events-auto";
  const containerClasses = className || defaultClasses;

  if (isCollapsed) {
    return (
      <div className={`${containerClasses} items-end`}>
        <button
          onClick={() => setIsCollapsed(false)}
          className="flex items-center gap-2 px-3 h-9 rounded-xl bg-slate-900/95 border border-amber-500/50 backdrop-blur-md shadow-2xl text-[11px] font-bold text-amber-300 hover:text-white transition pointer-events-auto shrink-0 select-none cursor-pointer"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          ⚠️ {alerts.length} Nearby Points (Tap to view)
        </button>
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <div className="flex items-center justify-between px-2.5 h-8 bg-slate-900/95 border border-slate-700/50 rounded-lg text-slate-200 backdrop-blur shadow-lg shrink-0 select-none">
        <span className="text-[10px] uppercase tracking-wider font-bold text-amber-400 flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          Nearby Points ({alerts.length})
        </span>
        <button
          onClick={() => setIsCollapsed(true)}
          className="text-[10px] text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer transition"
          title="Minimize proximity panel"
        >
          Hide Panel
        </button>
      </div>
      
      {alerts.map((a) => (
        <AlertCard key={a.id} alert={a} onDismiss={() => onDismiss(a.id)} />
      ))}
      
      {nearbyDismissed.length > 0 && (
        <div className="rounded-md bg-slate-900/90 backdrop-blur border border-slate-700 p-2 text-[10px] shrink-0">
          <div className="text-slate-400 uppercase tracking-wider mb-1">Dismissed nearby — tap to restore</div>
          <div className="flex flex-wrap gap-1">
            {nearbyDismissed.map((p) => (
              <button
                key={p.id}
                onClick={() => onRestore(p.id)}
                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer transition"
                title={p.name}
              >
                <Plus className="h-2.5 w-2.5" />{p.ident}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AlertCard({ alert, onDismiss }: { alert: ActiveAlert; onDismiss: () => void }) {
  const [metar, setMetar] = useState<string | null>(null);
  const [metarLoading, setMetarLoading] = useState(false);
  const fetchMetar = useServerFn(getMetar);
  const userKeys = useUserKeys();

  useEffect(() => {
    if (alert.kind !== "airport") return;
    let cancelled = false;
    setMetarLoading(true);
    fetchMetar({
      data: {
        icao: alert.ident,
        provider: userKeys.aviationProvider ?? "noaa",
        avwxToken: userKeys.avwxToken,
        checkwxApiKey: userKeys.checkwxApiKey,
        rapidApiKey: userKeys.rapidApiKey,
      },
    })
      .then((r) => { if (!cancelled) setMetar(r?.raw ?? null); })
      .catch(() => { if (!cancelled) setMetar(null); })
      .finally(() => { if (!cancelled) setMetarLoading(false); });
    return () => { cancelled = true; };
  }, [
    alert.id,
    userKeys.aviationProvider,
    userKeys.avwxToken,
    userKeys.checkwxApiKey,
    userKeys.rapidApiKey,
  ]);

  const accent =
    alert.kind === "airport" ? "border-cyan-400/50 bg-cyan-950/70" :
    alert.kind === "helipad" ? "border-fuchsia-400/50 bg-fuchsia-950/70" :
    alert.kind === "vor" ? "border-violet-400/50 bg-violet-950/70" :
    "border-slate-400/50 bg-slate-900/80";

  return (
    <div className={`rounded-lg border ${accent} backdrop-blur shadow-xl p-3 text-xs text-slate-100 animate-in fade-in slide-in-from-right-2`}>
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-cyan-300">
            <MapPin className="h-3 w-3" />
            {alert.kind} · within {RADIUS_NM}nm
          </div>
          <div className="font-bold text-sm leading-tight mt-0.5">{alert.ident}</div>
          <div className="text-[11px] opacity-80 truncate">{alert.name}</div>
          {alert.city && <div className="text-[10px] opacity-60">{alert.city}</div>}
        </div>
        <button
          onClick={onDismiss}
          className="h-6 w-6 shrink-0 flex items-center justify-center rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white"
          title="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1 font-num text-[11px] mb-2">
        <div className="rounded bg-black/30 p-1.5">
          <div className="text-[9px] uppercase opacity-60">Range</div>
          <div className="font-bold">{alert.distNm.toFixed(1)}nm</div>
        </div>
        <div className="rounded bg-black/30 p-1.5">
          <div className="text-[9px] uppercase opacity-60">Brg</div>
          <div className="font-bold">{Math.round(alert.bearing)}°</div>
        </div>
        <div className="rounded bg-black/30 p-1.5">
          <div className="text-[9px] uppercase opacity-60">ETE</div>
          <div className="font-bold">{isFinite(alert.eteH) ? formatHM(alert.eteH) : "—"}</div>
        </div>
      </div>

      {alert.kind === "airport" && (
        <div className="space-y-1 text-[10px]">
          {alert.runways && alert.runways.length > 0 && (
            <div><span className="opacity-60">RWY: </span><span className="font-num font-semibold">{alert.runways.join(", ")}</span></div>
          )}
          {alert.elevation != null && (
            <div><span className="opacity-60">ELEV: </span><span className="font-num font-semibold">{alert.elevation} ft</span></div>
          )}
          <div className="rounded bg-black/40 p-1.5 font-mono text-[10px] leading-tight">
            <div className="text-[9px] uppercase opacity-60 mb-0.5">METAR</div>
            {metarLoading ? <span className="opacity-60">loading…</span> : (metar ?? <span className="opacity-60">no data</span>)}
          </div>
        </div>
      )}
    </div>
  );
}
