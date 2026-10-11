"use client";
import { MapPin, Navigation, SkipForward, Trash2, RotateCcw } from "lucide-react";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

interface Props {
  fp: UseFlightPlan;
  onDirectToPick: () => void;
  onMarkOnMap?: () => void;
  onSkipLeg?: () => void;
  onResetSim?: () => void;
  showSimControls?: boolean;
  inFlightDirectToActive?: boolean;
  inFlightMarkActive?: boolean;
  showObstructions?: boolean;
  onToggleObstructions?: () => void;
}

export default function FlightHudRouteControls({
  fp,
  onDirectToPick,
  onMarkOnMap,
  onSkipLeg,
  onResetSim,
  showSimControls,
  inFlightDirectToActive,
  inFlightMarkActive,
  showObstructions = false,
  onToggleObstructions,
}: Props) {
  const { waypoints } = fp;

  return (
    <div className="rounded-lg bg-slate-900/70 border border-cyan-500/30 p-3 mb-3">
      <div className="text-[10px] uppercase tracking-wider text-cyan-400/70 mb-2">Route control</div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={onDirectToPick}
          className={`h-8 rounded text-[10px] font-semibold flex items-center justify-center gap-1 transition ${
            inFlightDirectToActive
              ? "bg-aviation text-slate-900 animate-pulse"
              : "bg-aviation/20 text-cyan-200 hover:bg-aviation/30"
          }`}
        >
          <Navigation className="h-3 w-3" />
          {inFlightDirectToActive ? "Click map…" : "Direct To"}
        </button>
        {onSkipLeg && waypoints.length >= 2 && (
          <button
            onClick={onSkipLeg}
            className="h-8 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 text-[10px] flex items-center justify-center gap-1"
          >
            <SkipForward className="h-3 w-3" />
            Skip leg
          </button>
        )}
        {waypoints.length > 0 && (
          <button
            onClick={() => {
              if (waypoints.length > 1) fp.removeWaypoint(waypoints[0].id);
              else fp.clearPlan();
            }}
            className="h-8 rounded bg-slate-800 hover:bg-rose-900/40 text-rose-300 text-[10px] flex items-center justify-center gap-1"
          >
            <Trash2 className="h-3 w-3" />
            Drop next WP
          </button>
        )}
        <button
          onClick={onMarkOnMap ?? onDirectToPick}
          className={`h-8 rounded text-[10px] flex items-center justify-center gap-1 hover:bg-pink-500/30 ${
            inFlightMarkActive
              ? "bg-pink-500 text-white animate-pulse"
              : "bg-pink-500/20 text-pink-300"
          }`}
          title="Pick map point to save marker"
        >
          <MapPin className="h-3 w-3" />
          {inFlightMarkActive ? "Click map…" : "Mark on map"}
        </button>
        {onToggleObstructions && (
          <button
            onClick={onToggleObstructions}
            className={`col-span-2 h-8 rounded text-[10px] font-semibold flex items-center justify-center gap-1 transition ${
              showObstructions
                ? "bg-amber-500 text-slate-900"
                : "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
            }`}
            title="Toggle obstruction detection layer"
          >
            <span>⚠</span>
            {showObstructions ? "Hide Obstructions" : "Show Obstructions"}
          </button>
        )}
      </div>
      {showSimControls && onResetSim && (
        <button
          onClick={onResetSim}
          className="mt-1.5 w-full h-7 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 text-[10px] flex items-center justify-center gap-1"
        >
          <RotateCcw className="h-3 w-3" />
          Reset sim on route
        </button>
      )}
      {inFlightDirectToActive && (
        <p className="text-[9px] text-cyan-400/60 mt-1.5 text-center">Tap destination on map — route replaces from current position</p>
      )}
    </div>
  );
}
