"use client";

import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Star,
  X,
  Crosshair,
  Loader2,
  Compass,
  Save,
  Trash2,
  Cloud,
} from "lucide-react";
import { AVIATION_STATIONS, INDIA_WAYPOINTS } from "@/lib/weather/config";
import { destinationPoint, formatDMS, toDMSPair } from "@/lib/weather/flightMath";
import type { CustomMarker, MarkerKind } from "./FlightPlanPanel";
import type { FpWaypoint } from "@/lib/weather/flightPlan";
import { CoordinateInputDMS } from "./CoordinateInputDMS";

const MARKER_KIND_LABELS: Record<MarkerKind, string> = {
  helipad: "Helipad / Rooftop / Ground",
  airport: "Airstrip / Uncontrolled Airport",
  fix: "Visual Landmark / VFR Fix",
  obstacle: "Critical Obstacle / Mast / Crane",
  custom: "Custom Pilot Point",
};

function wmoDescription(code: number): string {
  if (code === 0) return "Clear skies";
  if (code <= 3) return "Partly cloudy";
  if (code <= 9) return "Fog";
  if (code <= 19) return "Drizzle";
  if (code <= 29) return "Rain";
  if (code <= 39) return "Snow";
  if (code <= 49) return "Fog";
  if (code <= 59) return "Drizzle";
  if (code <= 69) return "Rain";
  if (code <= 79) return "Snow";
  if (code <= 84) return "Rain showers";
  if (code <= 94) return "Snow showers";
  return "Thunderstorm";
}

async function fetchElevation(lat: number, lon: number): Promise<number | null> {
  try {
    const res = await fetch(
      `https://api.open-elevation.com/api/v1/lookup?locations=${lat.toFixed(6)},${lon.toFixed(6)}`,
    );
    const data = await res.json();
    const elev = data?.results?.[0]?.elevation;
    return elev != null ? Math.round(elev * 3.28084) : null;
  } catch {
    return null;
  }
}

async function fetchMarkerWeather(lat: number, lon: number): Promise<CustomMarker["weather"]> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,visibility,wind_speed_10m,wind_direction_10m,weather_code` +
      `&wind_speed_unit=kn`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const current = data?.current;
    return {
      tempC: current?.temperature_2m,
      windDirT: current?.wind_direction_10m,
      windKts: current?.wind_speed_10m,
      visKm: current?.visibility != null ? current.visibility / 1000 : undefined,
      desc: current?.weather_code != null ? wmoDescription(current.weather_code) : undefined,
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

interface CustomMarkerModalProps {
  isOpen: boolean;
  onClose: () => void;
  marker: CustomMarker | null;
  isEditing: boolean;
  onSave: (marker: CustomMarker, addToRoute?: boolean) => void;
  onDelete?: (markerId: string) => void;
  routeWaypoints?: FpWaypoint[];
  allowAddToRoute?: boolean;
}

export function CustomMarkerModal({
  isOpen,
  onClose,
  marker,
  isEditing,
  onSave,
  onDelete,
  routeWaypoints = [],
  allowAddToRoute = true,
}: CustomMarkerModalProps) {
  const [formData, setFormData] = useState<CustomMarker | null>(null);
  const [refMode, setRefMode] = useState<"direct" | "reference">("direct");
  const [refSource, setRefSource] = useState<"search" | "route" | "custom">("search");
  const [refSearch, setRefSearch] = useState("");
  const [selectedRefPoint, setSelectedRefPoint] = useState<{
    ident: string;
    name: string;
    lat: number;
    lon: number;
  } | null>(null);
  const [customRefLat, setCustomRefLat] = useState("");
  const [customRefLon, setCustomRefLon] = useState("");
  const [refBearing, setRefBearing] = useState("");
  const [refDistance, setRefDistance] = useState("");
  const [markerElevLoading, setMarkerElevLoading] = useState(false);
  const [markerWeatherLoading, setMarkerWeatherLoading] = useState(false);
  const [addToRoute, setAddToRoute] = useState(false);

  useEffect(() => {
    if (marker) {
      setFormData({ ...marker });
      setRefMode("direct");
      setRefSearch("");
      setSelectedRefPoint(null);
      setRefBearing("");
      setRefDistance("");
      setAddToRoute(false);
    }
  }, [marker]);

  const updateField = <K extends keyof CustomMarker>(key: K, value: CustomMarker[K]) => {
    setFormData((prev) => (prev ? { ...prev, [key]: value } : null));
  };

  // Recalculate coordinates from reference point + bearing + distance
  useEffect(() => {
    if (refMode !== "reference") return;
    const brg = parseFloat(refBearing);
    const dist = parseFloat(refDistance);
    if (!Number.isFinite(brg) || !Number.isFinite(dist) || dist <= 0) return;

    let base: { lat: number; lon: number } | null = null;
    if (refSource === "search" || refSource === "route") {
      if (selectedRefPoint) base = selectedRefPoint;
    } else if (refSource === "custom") {
      const cLat = parseFloat(customRefLat);
      const cLon = parseFloat(customRefLon);
      if (Number.isFinite(cLat) && Number.isFinite(cLon)) {
        base = { lat: cLat, lon: cLon };
      }
    }

    if (base) {
      const dest = destinationPoint(base, brg, dist);
      setFormData((prev) => (prev ? { ...prev, lat: dest.lat, lon: dest.lon } : null));
    }
  }, [refMode, refSource, selectedRefPoint, customRefLat, customRefLon, refBearing, refDistance]);

  const handleAutoElevation = async () => {
    if (!formData?.lat || !formData?.lon) return;
    setMarkerElevLoading(true);
    const elev = await fetchElevation(formData.lat, formData.lon);
    if (elev != null) {
      updateField("elevFt", elev);
    }
    setMarkerElevLoading(false);
  };

  const handleAutoWeather = async () => {
    if (!formData?.lat || !formData?.lon) return;
    setMarkerWeatherLoading(true);
    const wx = await fetchMarkerWeather(formData.lat, formData.lon);
    if (wx) {
      updateField("weather", wx);
    }
    setMarkerWeatherLoading(false);
  };

  const handleSave = () => {
    if (!formData || !formData.name.trim() || !formData.lat || !formData.lon) return;
    const finalIdent =
      formData.ident.trim() ||
      formData.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 5).toUpperCase() ||
      "PNT";

    const cleaned: CustomMarker = {
      ...formData,
      name: formData.name.trim(),
      ident: finalIdent.toUpperCase(),
      lat: formData.lat,
      lon: formData.lon,
      elevFt: formData.elevFt ?? null,
      notes: formData.notes?.trim() || undefined,
      pilotNotes: formData.pilotNotes?.trim() || undefined,
    };

    onSave(cleaned, addToRoute);
    onClose();
  };

  if (!isOpen || !formData || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="relative w-full max-w-[500px] mx-3 max-h-[92vh] bg-panel border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col font-display text-xs text-foreground">
        {/* --- HEADER --- */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/80 shrink-0">
          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 text-aviation" />
            <span className="font-semibold text-sm uppercase tracking-wider">
              {isEditing ? "Edit Custom Marker" : "Add Custom Waypoint / Marker"}
            </span>
          </div>
          <button
            onClick={onClose}
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition"
            title="Close [Esc]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* --- BODY --- */}
        <div className="overflow-y-auto flex-1 px-4 py-3 space-y-4 panel-scroll">
          {/* Identity */}
          <div>
            <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5 font-semibold">
              Identity
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label className="text-[10px] text-muted-foreground mb-0.5 block">Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="e.g. Rooftop Helipad AIIMS"
                  className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-aviation focus:outline-none transition"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-0.5 block">Short Ident (auto if blank)</label>
                <input
                  type="text"
                  value={formData.ident}
                  onChange={(e) => updateField("ident", e.target.value.toUpperCase().slice(0, 6))}
                  placeholder="AIIMS1"
                  className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none transition"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-0.5 block">Type</label>
                <select
                  value={formData.kind}
                  onChange={(e) => updateField("kind", e.target.value as MarkerKind)}
                  className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-aviation focus:outline-none transition"
                >
                  {(Object.keys(MARKER_KIND_LABELS) as MarkerKind[]).map((k) => (
                    <option key={k} value={k}>
                      {MARKER_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Coordinates Mode */}
          <div>
            <div className="flex items-center justify-between mb-1.5 border-b border-border pb-0.5">
              <span className="text-[9px] uppercase tracking-widest text-muted-foreground font-semibold">
                Coordinates Mode
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setRefMode("direct")}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
                    refMode === "direct"
                      ? "bg-aviation/20 border-aviation text-aviation"
                      : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Direct Coords
                </button>
                <button
                  type="button"
                  onClick={() => setRefMode("reference")}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
                    refMode === "reference"
                      ? "bg-aviation/20 border-aviation text-aviation"
                      : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Range & Bearing
                </button>
              </div>
            </div>

            {refMode === "direct" ? (
              <CoordinateInputDMS
                lat={formData.lat}
                lon={formData.lon}
                defaultMode="dms"
                onChange={(lat, lon) => {
                  setFormData((prev) => (prev ? { ...prev, lat, lon } : null));
                }}
              />
            ) : (
              /* Range & Bearing mode */
              <div className="space-y-3 bg-secondary/15 p-2.5 rounded-lg border border-border/60">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                    Reference Base
                  </span>
                  <div className="flex gap-1">
                    {(["search", "route", "custom"] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => {
                          setRefSource(src);
                          setSelectedRefPoint(null);
                          setRefSearch("");
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition ${
                          refSource === src
                            ? "bg-aviation text-slate-950"
                            : "bg-secondary text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {src === "search" ? "Db Search" : src === "route" ? "Flight Plan" : "Custom Base"}
                      </button>
                    ))}
                  </div>
                </div>

                {refSource === "search" && (
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground mb-0.5 block">Search Reference Airport/Waypoint</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={refSearch}
                        onChange={(e) => setRefSearch(e.target.value)}
                        placeholder="Type ident e.g. VIDP, VIJP, GUR..."
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:outline-none focus:border-aviation"
                      />
                      {selectedRefPoint && (
                        <button
                          type="button"
                          onClick={() => setSelectedRefPoint(null)}
                          className="absolute right-2 top-1 text-xs text-destructive hover:underline font-semibold"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {!selectedRefPoint && refSearch.trim() && (() => {
                      const sq = refSearch.trim().toUpperCase();
                      const dbMatches = [
                        ...AVIATION_STATIONS.filter(
                          (a) => a.icao.includes(sq) || a.name.toUpperCase().includes(sq),
                        ).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "Airport" })),
                        ...INDIA_WAYPOINTS.filter(
                          (w) => w.ident.includes(sq) || w.name.toUpperCase().includes(sq),
                        ).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon, type: w.type })),
                      ].slice(0, 5);

                      if (dbMatches.length === 0) {
                        return <div className="text-[10px] text-muted-foreground italic mt-1">No stations found</div>;
                      }

                      return (
                        <div className="rounded border border-border bg-popover text-popover-foreground shadow-md max-h-36 overflow-y-auto mt-1 p-1 space-y-0.5">
                          {dbMatches.map((m) => (
                            <button
                              key={`Target-${m.ident}-${m.lat}`}
                              type="button"
                              onClick={() => {
                                setSelectedRefPoint(m);
                                setRefSearch(m.ident);
                              }}
                              className="w-full text-left px-2 py-1 hover:bg-accent rounded text-[10px] flex items-center justify-between"
                            >
                              <span className="font-semibold">
                                {m.ident} <span className="opacity-65">({m.type})</span>
                              </span>
                              <span className="text-muted-foreground truncate max-w-[180px]">{m.name}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    {selectedRefPoint && (
                      <div className="text-[10.5px] bg-card border border-border/80 p-1.5 rounded flex items-center justify-between text-muted-foreground font-mono">
                        <div>
                          <span className="font-semibold text-foreground">{selectedRefPoint.ident}</span> · {selectedRefPoint.name}
                          <div className="text-[9.5px] text-aviation mt-0.5">
                            Base: {toDMSPair(selectedRefPoint.lat, selectedRefPoint.lon)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {refSource === "route" && (
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground mb-0.5 block">Select Route Waypoint</label>
                    {routeWaypoints.length === 0 ? (
                      <div className="text-[10.5px] text-muted-foreground italic border p-2 text-center rounded">
                        No waypoints in your current flight plan
                      </div>
                    ) : (
                      <select
                        value={selectedRefPoint ? `${selectedRefPoint.ident}-${selectedRefPoint.lat}` : ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setSelectedRefPoint(null);
                            return;
                          }
                          const found = routeWaypoints.find((w) => `${w.ident}-${w.lat}` === val);
                          if (found) {
                            setSelectedRefPoint({
                              ident: found.ident,
                              name: found.name,
                              lat: found.lat,
                              lon: found.lon,
                            });
                          }
                        }}
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:outline-none transition"
                      >
                        <option value="">-- Choose Route Waypoint --</option>
                        {routeWaypoints.map((w, idx) => (
                          <option key={`${w.ident}-${w.lat}-${idx}`} value={`${w.ident}-${w.lat}`}>
                            {idx + 1}. {w.ident} ({w.name})
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedRefPoint && (
                      <div className="text-[9.5px] font-mono text-aviation mt-0.5">
                        Base: {toDMSPair(selectedRefPoint.lat, selectedRefPoint.lon)}
                      </div>
                    )}
                  </div>
                )}

                {refSource === "custom" && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-muted-foreground font-semibold block">Custom Baseline Coordinates</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Base Lat</div>
                        <input
                          type="number"
                          step="0.000001"
                          value={customRefLat}
                          onChange={(e) => setCustomRefLat(e.target.value)}
                          placeholder="e.g. 28.5687"
                          className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:outline-none focus:border-aviation"
                        />
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground mb-0.5">Base Lon</div>
                        <input
                          type="number"
                          step="0.000001"
                          value={customRefLon}
                          onChange={(e) => setCustomRefLon(e.target.value)}
                          placeholder="e.g. 77.1006"
                          className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:outline-none focus:border-aviation"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Bearing and distance input */}
                <div className="grid grid-cols-2 gap-2 border-t border-border/30 pt-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground mb-0.5 block">Bearing (° True)</label>
                    <input
                      type="number"
                      min="0"
                      max="360"
                      value={refBearing}
                      onChange={(e) => setRefBearing(e.target.value)}
                      placeholder="e.g. 090 (East)"
                      className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:outline-none focus:border-aviation"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground mb-0.5 block">Distance (nm Range)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={refDistance}
                      onChange={(e) => setRefDistance(e.target.value)}
                      placeholder="e.g. 15 nm"
                      className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:outline-none focus:border-aviation"
                    />
                  </div>
                </div>

                {/* Auto-calculated coordinates display in DMS */}
                {formData.lat && formData.lon ? (
                  <div className="text-[10.5px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-1.5 rounded text-center font-mono">
                    🎯 Target: {toDMSPair(formData.lat, formData.lon)}
                  </div>
                ) : null}
              </div>
            )}

            {/* Elevation row */}
            <div className="mt-2.5 flex items-end gap-2">
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground mb-0.5 block">Elevation (ft AMSL)</label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={formData.elevFt ?? ""}
                    onChange={(e) =>
                      updateField("elevFt", e.target.value === "" ? null : parseInt(e.target.value, 10))
                    }
                    placeholder="Auto or enter"
                    className="flex-1 h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={handleAutoElevation}
                    disabled={markerElevLoading || !formData.lat || !formData.lon}
                    className="h-7 px-2.5 rounded bg-secondary border border-border text-[10px] font-semibold hover:border-aviation hover:text-aviation disabled:opacity-40 flex items-center gap-1 transition shrink-0"
                    title="Auto-fetch elevation from Open-Elevation"
                  >
                    {markerElevLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Crosshair className="h-3 w-3" />
                    )}
                    Auto
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Helipad / Airfield Specifics */}
          {(formData.kind === "helipad" || formData.kind === "airport") && (
            <div>
              <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5 font-semibold">
                {formData.kind === "helipad" ? "Helipad Details" : "Airfield Details"}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground mb-0.5 block">Best Approach Dir (°M)</label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={360}
                      value={formData.approachDir ?? ""}
                      onChange={(e) =>
                        updateField("approachDir", e.target.value === "" ? undefined : parseInt(e.target.value, 10))
                      }
                      placeholder="e.g. 270"
                      className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none transition"
                    />
                    <Compass className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground mb-0.5 block">Preferred T/O Dir (°M)</label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={360}
                      value={formData.takeoffDir ?? ""}
                      onChange={(e) =>
                        updateField("takeoffDir", e.target.value === "" ? undefined : parseInt(e.target.value, 10))
                      }
                      placeholder="e.g. 090"
                      className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none transition"
                    />
                    <Compass className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] text-muted-foreground mb-0.5 block">Surface Type</label>
                  <select
                    value={formData.surfaceType ?? "concrete"}
                    onChange={(e) => updateField("surfaceType", e.target.value)}
                    className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:border-aviation focus:outline-none transition"
                  >
                    <option value="concrete">Concrete / Asphalt</option>
                    <option value="grass">Grass / Turf</option>
                    <option value="gravel">Gravel / Dirt</option>
                    <option value="metal">Metal / Elevated</option>
                    <option value="water">Water (floats)</option>
                    <option value="unpaved">Unpaved / Unknown</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Pilot Notes */}
          <div>
            <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1.5 border-b border-border pb-0.5 font-semibold">
              Pilot Notes
            </div>
            <textarea
              value={formData.pilotNotes || formData.notes || ""}
              onChange={(e) => updateField("pilotNotes", e.target.value)}
              placeholder="Obstacles, noise-sensitive area, frequency, special procedures, NOTAMs…"
              rows={2}
              className="w-full rounded bg-input border border-border px-2 py-1.5 text-xs focus:border-aviation focus:outline-none transition resize-none"
            />
          </div>

          {/* Live Weather Snapshot */}
          <div>
            <div className="flex items-center justify-between mb-1.5 border-b border-border pb-0.5">
              <span className="text-[9px] uppercase tracking-widest text-muted-foreground font-semibold">
                Weather at Location
              </span>
              <button
                type="button"
                onClick={handleAutoWeather}
                disabled={markerWeatherLoading || !formData.lat || !formData.lon}
                className="text-[10px] px-2 py-0.5 rounded bg-secondary border border-border hover:border-aviation hover:text-aviation disabled:opacity-40 flex items-center gap-1 transition"
              >
                {markerWeatherLoading ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                ) : (
                  <Cloud className="h-2.5 w-2.5" />
                )}
                Fetch Weather
              </button>
            </div>
            {formData.weather ? (
              <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
                {[
                  ["Temp", formData.weather.tempC != null ? `${Math.round(formData.weather.tempC)}°C` : "—"],
                  [
                    "Wind",
                    formData.weather.windKts != null
                      ? `${formData.weather.windDirT ?? "?"}° / ${formData.weather.windKts}kt`
                      : "—",
                  ],
                  ["Vis", formData.weather.visKm != null ? `${formData.weather.visKm.toFixed(1)} km` : "—"],
                  ["Sky", formData.weather.desc ?? "—"],
                ].map(([label, val]) => (
                  <div key={label} className="rounded bg-card border border-border p-1.5 text-center">
                    <div className="text-muted-foreground text-[9px] mb-0.5">{label}</div>
                    <div className="font-semibold text-[10px]">{val}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[10.5px] text-muted-foreground italic text-center py-1.5 border border-dashed border-border rounded">
                {!formData.lat || !formData.lon
                  ? "Enter coordinates first"
                  : `Click "Fetch Weather" to get live conditions`}
              </div>
            )}
          </div>

          {/* Add to current route checkbox */}
          {allowAddToRoute && !isEditing && (
            <label className="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={addToRoute}
                onChange={(e) => setAddToRoute(e.target.checked)}
                className="rounded border-border text-aviation focus:ring-aviation"
              />
              <span>Also add this waypoint to current active flight route</span>
            </label>
          )}
        </div>

        {/* --- FOOTER --- */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-card/80 shrink-0">
          {isEditing && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(formData.id);
                onClose();
              }}
              className="text-[11px] text-destructive hover:opacity-80 flex items-center gap-1 font-semibold"
            >
              <Trash2 className="h-3 w-3" />
              Delete Marker
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded bg-secondary text-muted-foreground hover:text-foreground text-[11px] font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!formData.name.trim() || !formData.lat || !formData.lon}
              className="h-8 px-4 rounded bg-aviation text-slate-950 font-semibold text-[11px] flex items-center gap-1.5 hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
            >
              <Save className="h-3.5 w-3.5" />
              {isEditing ? "Save Changes" : addToRoute ? "Save & Add to Route" : "Add Marker"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
