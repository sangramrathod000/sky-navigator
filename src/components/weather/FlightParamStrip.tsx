"use client";
import { ChevronDown, ChevronUp, Gauge } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { haversineNm, initialBearing, formatHM, type Pt } from "@/lib/weather/flightMath";
import { useHudParams } from "@/lib/weather/hudParams";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

interface Props {
  fp: UseFlightPlan;
  pos: Pt | null;
  hdg: number;
  gsKts: number;
  altFt?: number | null;
  winds?: any | null;
  expanded: boolean;
  onToggle: () => void;
}

export default function FlightParamStrip({
  fp,
  pos,
  hdg,
  gsKts,
  altFt,
  winds,
  expanded,
  onToggle,
}: Props) {
  const [params] = useHudParams();
  const showAny = params.nextWp || params.core || params.wind;

  // Compute next waypoint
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

  // Wind components — use first altitude entry
  const w = winds?.altitudes?.[0];
  let headwind = 0;
  let crosswind = 0;
  if (w && fp.waypoints.length >= 2 && nextWp && pos) {
    const trk = initialBearing(pos, nextWp);
    const delta = ((w.direction - trk) * Math.PI) / 180;
    headwind = Math.round(w.speed * Math.cos(delta));
    crosswind = Math.round(Math.abs(w.speed * Math.sin(delta)));
  }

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
    <div className="absolute left-1/2 -translate-x-1/2 bottom-2 z-[1100] max-w-[calc(100%-1.5rem)] rounded-xl border border-emerald-500/40 bg-emerald-950/90 backdrop-blur-md shadow-2xl text-emerald-100">
      <div className="flex items-center gap-1 px-2 py-1 border-b border-emerald-500/30">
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
          className="ml-1 text-emerald-300 hover:text-white"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap items-stretch divide-x divide-emerald-500/20 font-num text-[11px]">
        {!showAny && (
          <div className="px-3 py-2 italic text-emerald-300/70">
            No parameters selected — open Settings to choose.
          </div>
        )}
        {params.core && (
          <Group>
            <Cell label="GS" value={`${Math.round(gsKts)}`} unit="kt" />
            <Cell label="HDG" value={`${Math.round(hdg)}°`} />
            <Cell
              label="ALT"
              value={altFt != null ? Math.round(altFt).toLocaleString() : "—"}
              unit="ft"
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
      </div>
    </div>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <div className="flex">{children}</div>;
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
    <div className="px-2.5 py-1.5 flex flex-col items-start min-w-[58px]">
      <span className="text-[9px] uppercase tracking-wider text-emerald-400/70">{label}</span>
      <span className={`text-sm font-bold leading-tight ${valueClass ?? ""}`}>
        {value}
        {unit ? <span className="text-[9px] font-normal opacity-70 ml-0.5">{unit}</span> : null}
      </span>
    </div>
  );
}
