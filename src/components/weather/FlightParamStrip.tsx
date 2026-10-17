"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Gauge, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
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
      updateHeight(52); // Collapsed touch target is 44px plus 8px bottom spacing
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
      <Button
        onClick={onToggle}
        title="Show flight parameters"
        className="absolute left-1/2 -translate-x-1/2 bottom-2 z-[1100] h-11 gap-2 rounded-lg border border-border bg-panel text-foreground px-4 text-xs"
      >
        <Gauge className="h-3.5 w-3.5" />
        Flight params
        <ChevronUp className="h-3 w-3" />
      </Button>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flight-parameter-strip absolute left-3 right-3 bottom-2 z-[1100] overflow-hidden rounded-lg border border-border bg-panel text-foreground sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(960px,calc(100%-1.5rem))]"
    >
      <div className="flex h-11 items-center gap-2 border-b border-border px-3">
        <Gauge className="h-4 w-4 text-aviation" />
        <span className="text-xs font-semibold">Flight parameters</span>
        <Button asChild variant="ghost" size="icon" className="ml-auto h-11 w-11"><Link to="/settings" title="Configure flight parameters" aria-label="Configure flight parameters"><Settings /></Link></Button>
        <Button variant="ghost" size="icon" className="h-11 w-11" onClick={onToggle} title="Collapse flight parameters" aria-label="Collapse flight parameters"><ChevronDown /></Button>
      </div>
      <div className="grid max-h-[min(200px,30dvh)] grid-cols-3 overflow-y-auto overscroll-contain panel-scroll sm:grid-cols-6 font-num">
        {!showAny && (
          <div className="px-3 py-2 italic text-aviation">
            No parameters selected — open Settings to choose.
          </div>
        )}
        {params.timer && (
          <Group>
            <Cell
              label="EET"
              value={formatStopwatch(elapsedSec)}
              valueClass="text-aviation font-mono"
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
              valueClass="text-aviation"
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
              valueClass="text-aviation"
            />
            <Cell label="D.DIST" value={pos && destWp ? `${destDistNm.toFixed(1)}` : "—"} unit="nm" />
            <Cell label="D.ETE" value={formatHM(destEteH)} />
            <Cell label="D.ETA" value={destEtaLabel} valueClass="text-warning" />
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
              valueClass={headwind < 0 ? "text-aviation" : "text-warning"}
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
              valueClass="text-aviation text-[10px]"
            />
            <Cell
              label="VS"
              value={altFt != null ? `${vsFpm >= 0 ? "+" : ""}${vsFpm}` : "—"}
              unit="fpm"
              valueClass={vsFpm > 100 ? "text-aviation" : vsFpm < -100 ? "text-destructive" : ""}
            />
          </Group>
        )}
      </div>
    </div>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <div className="contents">{children}</div>;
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
    <div className="min-w-0 min-h-14 px-3 py-2 flex flex-col justify-center border-r border-b border-border/60">
      <span className="text-[10px] uppercase tracking-normal text-muted-foreground">{label}</span>
      <span className={`text-sm font-semibold leading-snug break-words w-full ${valueClass ?? ""}`}>
        {value}
        {unit ? <span className="text-[10px] font-normal opacity-70 ml-0.5">{unit}</span> : null}
      </span>
    </div>
  );
}
