"use client";
import { X } from "lucide-react";

export interface RouteAction {
  label: string;
  onClick: () => void;
  tone?: "primary" | "danger" | "normal";
  hint?: string;
}

interface Props {
  /** pixel position inside the map container */
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  actions: RouteAction[];
  onClose: () => void;
}

// Small action menu opened by tapping the route line or a route waypoint.
// Always stays inside the map area; every button is >= 44 px tall for touch.
export function RouteActionsPopup({ x, y, title, subtitle, actions, onClose }: Props) {
  return (
    <div
      data-map-popup
      role="dialog"
      aria-label={title}
      className="absolute z-[1250] w-[240px] max-w-[calc(100%-16px)] rounded-lg border border-border bg-panel/95 p-2 text-xs shadow-2xl backdrop-blur-md"
      style={{ left: `clamp(8px, ${Math.round(x)}px, calc(100% - 248px))`, top: `clamp(8px, ${Math.round(y)}px, calc(100% - 300px))` }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-foreground">{title}</div>
          {subtitle && <div className="text-[11px] text-muted-foreground">{subtitle}</div>}
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-col gap-1.5">
        {actions.map((a) => (
          <button
            key={a.label}
            onClick={a.onClick}
            className={`min-h-11 rounded-md px-3 py-2 text-left text-sm font-semibold transition ${
              a.tone === "primary"
                ? "bg-aviation text-slate-900 hover:opacity-90"
                : a.tone === "danger"
                  ? "border border-red-500/60 bg-red-950/60 text-red-200 hover:bg-red-900/70"
                  : "bg-secondary text-foreground hover:bg-accent"
            }`}
          >
            {a.label}
            {a.hint && <span className="block text-[11px] font-normal opacity-70">{a.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
