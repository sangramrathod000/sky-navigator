"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Gauge } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import { useHudParams } from "@/lib/weather/hudParams";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

interface Props {
  fp: UseFlightPlan;
  pos: Pt | null;
  hdg: number;
  gsKts: number;
  altFt?: number | null;
  altitudeIsGpsEllipsoid?: boolean;
  winds?: any | null;
  expanded: boolean;
  onToggle: () => void;
  flightStartTime?: number | null;
  onHeightChange?: (height: number) => void;
}

export default function FlightParamStrip({
  fp,
  pos,
  hdg,
  gsKts,
  altFt,
  altitudeIsGpsEllipsoid = false,
  winds,
  expanded,
  onToggle,
  flightStartTime,
  onHeightChange,
}: Props) {
  const [params] = useHudParams();
  const { units } = useMeasurementUnits();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastHeightRef = useRef<number | null>(null);

  // 1. Dynamic Height Reporting
  useEffect(() => {
    if (!onHeightChange) return;

    const updateHeight = (newHeight: number) => {
      // Use 2px threshold to ignore subpixel oscillation / rounding issues
      if (lastHeightRef.current === null || Math.abs(lastHeightRef.current - newHeight) >= 2) {
        lastHeightRef.current = newHeight;
        onHeightChange(newHeight);
      }
    };

    if (!expanded) {
      updateHeight(44); // Collapsed button has height 36px (h-9) + 8px bottom spacing = 44px
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    // Report initial height
    updateHeight(el.offsetHeight + 8);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const h = entry.target.clientHeight + 8;
        window.requestAnimationFrame(() => {
          updateHeight(h);
        });
      }
    });
    resizeObserver.observe(el);

    return () => resizeObserver.disconnect();
  }, [expanded, onHeightChange, params]);

  // 2. Flight EET Timer Stopwatch
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (!flightStartTime) {
      setElapsedSec(0);
      return;
    }
    const updateTime = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - flightStartTime) / 1000)));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [flightStartTime]);

  const formatStopwatch = (totalSec: number) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // 3. Vertical Speed (VS) Calculator
  const lastAltRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const [vsFpm, setVsFpm] = useState(0);
  useEffect(() => {
    if (altFt == null) {
      lastAltRef.current = null;
      lastTimeRef.current = null;
      setVsFpm(0);
      return;
    }
    const now = Date.now();
    if (lastAltRef.current !== null && lastTimeRef.current !== null) {
      const dtMinutes = (now - lastTimeRef.current) / 60000;
      if (dtMinutes > 0.01) {
        const diffAlt = altFt - lastAltRef.current;
        const vs = Math.round(diffAlt / dtMinutes);
        setVsFpm((prev) => Math.round(prev * 0.6 + vs * 0.4));
        lastAltRef.current = altFt;
        lastTimeRef.current = now;
      }
    } else {
      lastAltRef.current = altFt;
      lastTimeRef.current = now;
      setVsFpm(0);
    }
  }, [altFt]);

  // 4. Next Waypoint Calculations
  let nextWp = fp.waypoints[0] ?? null;
  let nextDistNm = 0;
  let nextBrg = 0;
  if (pos && fp.waypoints.length) {
    let best = Infinity;
    fp.waypoints.forEach((w) => {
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

  // 5. Destination Calculations
  const destWp = fp.waypoints[fp.waypoints.length - 1] ?? null;
  let destDistNm = 0;
  let destEteH = NaN;
  let destEtaLabel = "—";
  if (pos && fp.waypoints.length) {
    let bestDist = Infinity;
    let nextWpIdx = -1;
    fp.waypoints.forEach((w, idx) => {
      const d = haversineNm(pos, w);
      if (d < bestDist) {
        bestDist = d;
        nextWpIdx = idx;
      }
    });
    if (nextWpIdx !== -1) {
      destDistNm = bestDist;
      for (let i = nextWpIdx; i < fp.waypoints.length - 1; i++) {
        destDistNm += haversineNm(fp.waypoints[i], fp.waypoints[i + 1]);
      }
      if (gsKts > 1) {
        destEteH = destDistNm / gsKts;
        const etaMs = Date.now() + destEteH * 3600 * 1000;
        const etaDate = new Date(etaMs);
        destEtaLabel =
          etaDate.getUTCHours().toString().padStart(2, "0") +
          ":" +
          etaDate.getUTCMinutes().toString().padStart(2, "0") +
          "Z";
      }
    }
  }

  // 6. Wind Components Calculations
  const w = winds?.altitudes?.[0];
  let headwind = 0;
  let crosswind = 0;
  if (w && fp.waypoints.length >= 2 && nextWp && pos) {
    const trk = initialBearing(pos, nextWp);
    const delta = ((w.direction - trk) * Math.PI) / 180;
    headwind = Math.round(w.speed * Math.cos(delta));
    crosswind = Math.round(Math.abs(w.speed * Math.sin(delta)));
  }

  const showAny = params.nextWp || params.core || params.wind || params.destWp || params.timer || params.pos;

  if (!expanded) {
    return (
      <button
        onClick={onToggle}
        title="Show flight parameters"
        className="absolute left-1/2 -translate-x-1/2 bottom-2 z-[1100] flex items-center gap-1.5 px-3 h-9 rounded-xl bg-emerald-900/80 border border-emerald-500/40 backdrop-blur-md shadow-xl text-xs font-semibold text-emerald-100 hover:text-white transition"
      >
        <Gauge className="h-3.5 w-3.5" />
        Flight params
        <ChevronUp className="h-3 w-3" />
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      className="absolute left-1/2 -translate-x-1/2 bottom-2 z-[1100] max-w-[calc(100%-1.5rem)] rounded-xl border border-emerald-500/40 bg-emerald-950/90 backdrop-blur-md shadow-2xl text-emerald-100"
    >
      <div className="flex items-center gap-1 px-2.5 py-1 border-b border-emerald-500/30">
        <Gauge className="h-3.5 w-3.5 text-emerald-300" />
        <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-200">
          Flight parameters
        </span>
        <Link
          to="/settings"
          className="ml-auto text-[10px] text-emerald-300/80 hover:text-white underline-offset-2 hover:underline"
          title="Configure parameters"
        >
          Configure
        </Link>
        <button
          onClick={onToggle}
          title="Collapse"
          className="ml-1.5 text-emerald-300 hover:text-white transition"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-3 xs:grid-cols-4 sm:flex sm:flex-wrap items-stretch divide-emerald-500/20 sm:divide-x font-num text-[11px] p-1 sm:p-0">
        {!showAny && (
          <div className="px-3 py-2 italic text-emerald-300/70">
            No parameters selected — open Settings to choose.
          </div>
        )}
        {params.timer && (
          <Group>
            <Cell
              label="EET"
              value={formatStopwatch(elapsedSec)}
              valueClass="text-emerald-300 font-mono"
            />
          </Group>
        )}
        {params.core && (
          <Group>
            <Cell label="GS" value={`${Math.round(gsKts)}`} unit="kt" />
            <Cell label={altitudeIsGpsEllipsoid ? "TRK TRUE" : "HDG SIM"} value={`${Math.round(hdg)}°`} />
            <Cell
              label={altitudeIsGpsEllipsoid ? "GPS ALT WGS84" : "SIM ALT"}
              value={altFt != null ? Math.round(units.height === "m" ? altFt * 0.3048 : altFt).toLocaleString() : "NO DATA"}
              unit={units.height}
            />
          </Group>
        )}
        {params.nextWp && (
          <Group>
            <Cell
              label="WP"
              value={nextWp ? nextWp.ident : "—"}
              valueClass="text-emerald-200"
            />
            <Cell label="DIST" value={pos && nextWp ? `${nextDistNm.toFixed(1)}` : "—"} unit="nm" />
            <Cell label="BRG" value={pos && nextWp ? `${Math.round(nextBrg)}°` : "—"} />
            <Cell label="ETE" value={formatHM(nextEteH)} />
          </Group>
        )}
        {params.destWp && (
          <Group>
            <Cell
              label="DEST"
              value={destWp ? destWp.ident : "—"}
              valueClass="text-emerald-300"
            />
            <Cell label="D.DIST" value={pos && destWp ? `${destDistNm.toFixed(1)}` : "—"} unit="nm" />
            <Cell label="D.ETE" value={formatHM(destEteH)} />
            <Cell label="D.ETA" value={destEtaLabel} valueClass="text-amber-200" />
          </Group>
        )}
        {params.wind && (
          <Group>
            <Cell
              label="WIND"
              value={w ? `${Math.round(w.direction)}°/${Math.round(w.speed)}` : "—"}
              unit={w ? "kt" : ""}
            />
            <Cell
              label="HW"
              value={w ? `${headwind >= 0 ? "+" : ""}${headwind}` : "—"}
              unit={w ? "kt" : ""}
              valueClass={headwind < 0 ? "text-emerald-300" : "text-amber-300"}
            />
            <Cell
              label="XW"
              value={w ? `${crosswind}` : "—"}
              unit={w ? "kt" : ""}
            />
          </Group>
        )}
        {params.pos && (
          <Group>
            <Cell
              label="POS"
              value={pos ? `${pos.lat.toFixed(4)}, ${pos.lon.toFixed(4)}` : "—"}
              valueClass="text-emerald-300/90 text-[10px]"
            />
            <Cell
              label="VS"
              value={altFt != null ? `${vsFpm >= 0 ? "+" : ""}${vsFpm}` : "—"}
              unit="fpm"
              valueClass={vsFpm > 100 ? "text-emerald-300" : vsFpm < -100 ? "text-red-400" : ""}
            />
          </Group>
        )}
      </div>
    </div>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <div className="contents sm:flex sm:items-stretch">{children}</div>;
}

function Cell({
  label,
  value,
  unit,
  valueClass,
}: {
  label: string;
  value: string;
  unit?: string;
  valueClass?: string;
}) {
  return (
    <div className="px-1.5 py-1 sm:px-2.5 sm:py-1.5 flex flex-col items-start min-w-[50px] sm:min-w-[58px] border-r border-b border-emerald-500/10 sm:border-0 last:border-0">
      <span className="text-[8px] sm:text-[9px] uppercase tracking-wider text-emerald-400/70">{label}</span>
      <span className={`text-[10px] sm:text-xs font-bold leading-tight truncate w-full ${valueClass ?? ""}`}>
        {value}
        {unit ? <span className="text-[8px] sm:text-[9px] font-normal opacity-70 ml-0.5">{unit}</span> : null}
      </span>
    </div>
  );
}
