"use client";
import { useState } from "react";
import { Plane, Trash2, ArrowUp, ArrowDown, MapPin, Play, AlertTriangle, X } from "lucide-react";
import { AIRCRAFT } from "@/lib/weather/aircraft";
import { AVIATION_STATIONS, INDIA_WAYPOINTS, INDIA_HELIPADS } from "@/lib/weather/config";
import { formatHM } from "@/lib/weather/flightMath";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";

interface Props {
  fp: UseFlightPlan;
  addPickMode: boolean;
  onTogglePickMode: () => void;
  onStartFlight: () => void;
  onClose: () => void;
}

export default function FlightPlanPanel({ fp, addPickMode, onTogglePickMode, onStartFlight, onClose }: Props) {
  const [search, setSearch] = useState("");
  const q = search.trim().toUpperCase();

  const matches = q
    ? [
        ...AVIATION_STATIONS.filter((a) => a.icao.includes(q) || a.name.toUpperCase().includes(q) || a.city?.toUpperCase().includes(q)).map((a) => ({
          ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "airport" as const,
        })),
        ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(q) || w.name.toUpperCase().includes(q)).map((w) => ({
          ident: w.ident, name: w.name, lat: w.lat, lon: w.lon, type: w.type === "VOR" ? ("vor" as const) : ("fix" as const),
        })),
        ...INDIA_HELIPADS.filter((h) => h.name.toUpperCase().includes(q) || h.city.toUpperCase().includes(q)).map((h) => ({
          ident: "HLP", name: h.name, lat: h.lat, lon: h.lon, type: "helipad" as const,
        })),
      ].slice(0, 8)
    : [];

  const { aircraft, totals, legs, waypoints, cruiseAltFt, cruiseLevels } = fp;

  return (
    <aside className="w-[340px] shrink-0 border-l border-border bg-panel backdrop-blur-md p-3 overflow-y-auto panel-scroll relative text-xs">
      <button onClick={onClose} className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-md bg-secondary text-muted-foreground hover:text-foreground z-10">
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-center gap-2 mb-3">
        <Plane className="h-4 w-4 text-aviation" />
        <h2 className="font-semibold uppercase tracking-widest">Flight Plan</h2>
      </div>

      {/* Aircraft picker */}
      <div className="mb-3">
        <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Aircraft</label>
        <select
          value={fp.aircraftId}
          onChange={(e) => fp.setAircraft(e.target.value)}
          className="w-full h-9 rounded-md bg-input border border-border px-2 text-xs"
        >
          {AIRCRAFT.map((a) => (
            <option key={a.id} value={a.id}>{a.name} ({a.category})</option>
          ))}
        </select>
        <div className="grid grid-cols-3 gap-1.5 mt-2 font-num text-[10px]">
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">Cruise</div><div className="font-semibold">{aircraft.cruiseKts}kt</div></div>
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">Burn</div><div className="font-semibold">{aircraft.fuelBurnGph}gph</div></div>
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">Range</div><div className="font-semibold">{aircraft.rangeNm}nm</div></div>
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">Ceiling</div><div className="font-semibold">{aircraft.serviceCeilingFt.toLocaleString()}ft</div></div>
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">XW max</div><div className="font-semibold">{aircraft.maxCrosswindKts}kt</div></div>
          <div className="rounded bg-card border border-border p-1.5"><div className="text-muted-foreground">Vne</div><div className="font-semibold">{aircraft.vneKts}kt</div></div>
        </div>
      </div>

      {/* Cruise altitude */}
      <div className="mb-3">
        <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Cruise altitude · <span className="font-num font-semibold text-foreground">{cruiseAltFt.toLocaleString()} ft</span></label>
        <div className="flex flex-wrap gap-1">
          {cruiseLevels.map((ft) => (
            <button key={ft} onClick={() => fp.setCruiseAlt(ft)}
              className={`px-2 py-1 rounded text-[10px] font-num transition ${
                ft === cruiseAltFt ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}>{ft >= 1000 ? `${ft / 1000}k` : ft}</button>
          ))}
        </div>
      </div>

      {/* Waypoint add */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Add waypoint</label>
          <button onClick={onTogglePickMode}
            className={`text-[10px] px-2 py-0.5 rounded transition ${addPickMode ? "bg-aviation text-slate-900" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
            <MapPin className="h-3 w-3 inline -mt-0.5 mr-1" />{addPickMode ? "Click map…" : "Pick from map"}
          </button>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ICAO / name / VOR…"
          className="w-full h-8 rounded-md bg-input border border-border px-2 text-xs"
        />
        {matches.length > 0 && (
          <div className="mt-1 border border-border rounded-md bg-popover max-h-44 overflow-auto panel-scroll">
            {matches.map((m, i) => (
              <button key={`${m.ident}-${i}`} onClick={() => { fp.addWaypoint(m); setSearch(""); }}
                className="w-full text-left px-2 py-1.5 hover:bg-accent border-b border-border/40 last:border-0">
                <div className="font-semibold">{m.ident} <span className="text-[10px] uppercase opacity-60">{m.type}</span></div>
                <div className="text-[10px] opacity-70 truncate">{m.name}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Waypoints list */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Route ({waypoints.length})</label>
          {waypoints.length > 0 && (
            <button onClick={fp.clearPlan} className="text-[10px] text-muted-foreground hover:text-destructive">Clear all</button>
          )}
        </div>
        {waypoints.length === 0 ? (
          <div className="text-[11px] text-muted-foreground italic py-3 text-center border border-dashed border-border rounded">No waypoints. Search or pick from map.</div>
        ) : (
          <div className="space-y-1">
            {waypoints.map((w, i) => (
              <div key={w.id} className="flex items-center gap-1 rounded bg-card border border-border px-2 py-1.5">
                <span className="w-5 h-5 flex items-center justify-center rounded-full bg-aviation/20 text-aviation text-[10px] font-bold shrink-0">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{w.ident}</div>
                  <div className="text-[10px] opacity-70 truncate">{w.name}</div>
                </div>
                <button onClick={() => fp.moveWaypoint(w.id, -1)} disabled={i === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                <button onClick={() => fp.moveWaypoint(w.id, 1)} disabled={i === waypoints.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                <button onClick={() => fp.removeWaypoint(w.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leg table */}
      {legs.length > 0 && (
        <div className="mb-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Legs</div>
          <div className="space-y-1">
            {legs.map((l, i) => (
              <div key={i} className="rounded bg-card border border-border p-2 font-num">
                <div className="flex justify-between text-[11px] font-semibold mb-0.5">
                  <span>{l.from.ident} → {l.to.ident}</span>
                  <span>{Math.round(l.distanceNm)} nm</span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px] text-muted-foreground">
                  <div>MC {Math.round(l.magCourse)}°</div>
                  <div>GS {Math.round(l.groundSpeedKts)}kt</div>
                  <div>ETE {formatHM(l.eteHours)}</div>
                  <div>{l.fuelGal.toFixed(1)}gal</div>
                </div>
                {l.wind && (
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    Wind {Math.round(l.wind.dirFromTrue)}°/{Math.round(l.wind.speedKts)}kt · HW {Math.round(l.headwindKts)} · XW {Math.round(l.crosswindKts)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Totals */}
      {legs.length > 0 && (
        <div className="rounded-lg bg-card border border-border p-3 mb-3 font-num">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Totals</div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div><div className="opacity-70">Distance</div><div className="font-semibold text-base">{Math.round(totals.distNm)} nm</div></div>
            <div><div className="opacity-70">ETE</div><div className="font-semibold text-base">{totals.eteLabel}</div></div>
            <div><div className="opacity-70">Trip fuel</div><div className="font-semibold">{totals.fuelGal.toFixed(1)} gal</div></div>
            <div><div className="opacity-70">+ Reserve</div><div className="font-semibold">{totals.reserveGal.toFixed(1)} gal</div></div>
            <div className="col-span-2"><div className="opacity-70">Fuel required</div>
              <div className={`font-semibold ${totals.fuelOk ? "text-india-green" : "text-severe"}`}>
                {totals.fuelRequired.toFixed(1)} / {aircraft.fuelCapacityGal} gal {totals.fuelOk ? "✓" : "⚠ over"}
              </div>
            </div>
          </div>
          {(!totals.altOk || !totals.withinRange || totals.crosswindWarn) && (
            <div className="mt-2 space-y-1">
              {!totals.altOk && <div className="text-[10px] text-severe flex items-center gap-1"><AlertTriangle className="h-3 w-3" />Cruise alt exceeds service ceiling</div>}
              {!totals.withinRange && <div className="text-[10px] text-severe flex items-center gap-1"><AlertTriangle className="h-3 w-3" />Trip distance exceeds aircraft range</div>}
              {totals.crosswindWarn && <div className="text-[10px] text-severe flex items-center gap-1"><AlertTriangle className="h-3 w-3" />Leg crosswind exceeds limit</div>}
            </div>
          )}
        </div>
      )}

      <button
        onClick={onStartFlight}
        disabled={legs.length === 0}
        className="w-full h-10 rounded-md bg-aviation text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Play className="h-3.5 w-3.5" />Start flight simulation
      </button>
    </aside>
  );
}
