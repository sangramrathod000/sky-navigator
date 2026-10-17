"use client";
import { useState, useEffect, useMemo } from "react";
import { AlertTriangle, Compass, RotateCcw, Search, Check, X } from "lucide-react";
import { AVIATION_STATIONS } from "@/lib/weather/config";
import {
  normBearing,
  magToTrue,
  trueToMag,
  magVariation,
  arcSweepDeg,
  computeArcPoints,
  arcLengthNm,
  initialBearing,
  haversineNm,
} from "@/lib/weather/flightMath";
import type { DrawingShape } from "./MapShell";
import type { CustomMarker } from "./FlightPlanPanel";

export interface ReferenceCenter {
  lat: number;
  lon: number;
  ident: string;
  name?: string;
}

interface PointOption {
  id: string;
  kind: string;
  ident: string;
  name: string;
  lat: number;
  lon: number;
}

interface Props {
  referenceCenter: ReferenceCenter | null;
  activeColor: string;
  activeWeight: number;
  shapeName: string;
  setShapeName: (name: string) => void;
  shapeNote: string;
  setShapeNote: (note: string) => void;
  customMarkers?: CustomMarker[];
  routeWaypoints?: any[];
  editingArc?: DrawingShape | null;
  onSave: (shape: DrawingShape) => void;
  onCancelEdit?: () => void;
}

export default function DmeArcBuilder({
  referenceCenter,
  activeColor,
  activeWeight,
  shapeName,
  setShapeName,
  shapeNote,
  setShapeNote,
  customMarkers = [],
  routeWaypoints = [],
  editingArc = null,
  onSave,
  onCancelEdit,
}: Props) {
  // Mode: "radials" or "points"
  const [builderMode, setBuilderMode] = useState<"radials" | "points">("radials");

  // Form states
  const [radiusInput, setRadiusInput] = useState<string>("15");
  const [startRadialInput, setStartRadialInput] = useState<string>("090");
  const [endRadialInput, setEndRadialInput] = useState<string>("180");
  const [inputRef, setInputRef] = useState<"M" | "T">("M");
  const [direction, setDirection] = useState<"cw" | "ccw">("cw");
  const [showSpokes, setShowSpokes] = useState<boolean>(true);

  // "By points" search states
  const [startPointSearch, setStartPointSearch] = useState<string>("");
  const [endPointSearch, setEndPointSearch] = useState<string>("");
  const [selectedStartPoint, setSelectedStartPoint] = useState<PointOption | null>(null);
  const [selectedEndPoint, setSelectedEndPoint] = useState<PointOption | null>(null);

  // Populate from editingArc if present
  useEffect(() => {
    if (editingArc && editingArc.type === "arc") {
      setRadiusInput(editingArc.radius ? String(editingArc.radius) : "15");
      if (editingArc.arc) {
        setStartRadialInput(String(editingArc.arc.startInput ?? Math.round(editingArc.arc.startTrue)));
        setEndRadialInput(String(editingArc.arc.endInput ?? Math.round(editingArc.arc.endTrue)));
        setInputRef(editingArc.arc.inputRef ?? "M");
        setDirection(editingArc.arc.direction ?? "cw");
        setShowSpokes(editingArc.arc.showSpokes !== false);
      }
    }
  }, [editingArc]);

  // Combined point candidates for "By points"
  const allPointOptions = useMemo<PointOption[]>(() => {
    const list: PointOption[] = [];

    // 1. Airports
    for (const a of AVIATION_STATIONS) {
      list.push({
        id: `apt-${a.icao}`,
        kind: "airport",
        ident: a.icao,
        name: a.name,
        lat: a.lat,
        lon: a.lon,
      });
    }

    // 2. Custom marked waypoints (including kind fix / waypoint)
    for (const m of customMarkers) {
      list.push({
        id: `marker-${m.id}`,
        kind: m.kind || "fix",
        ident: m.ident || "USER",
        name: m.name,
        lat: m.lat,
        lon: m.lon,
      });
    }

    // 3. Route waypoints
    routeWaypoints.forEach((w, idx) => {
      list.push({
        id: `route-${w.id || idx}`,
        kind: "route",
        ident: w.ident,
        name: w.name || `Leg ${idx + 1}`,
        lat: w.lat,
        lon: w.lon,
      });
    });

    return list;
  }, [customMarkers, routeWaypoints]);

  // Search results for start & end points
  const startMatches = useMemo(() => {
    if (!startPointSearch.trim() || selectedStartPoint) return [];
    const q = startPointSearch.trim().toUpperCase();
    return allPointOptions
      .filter((p) => p.ident.toUpperCase().includes(q) || p.name.toUpperCase().includes(q))
      .slice(0, 6);
  }, [allPointOptions, startPointSearch, selectedStartPoint]);

  const endMatches = useMemo(() => {
    if (!endPointSearch.trim() || selectedEndPoint) return [];
    const q = endPointSearch.trim().toUpperCase();
    return allPointOptions
      .filter((p) => p.ident.toUpperCase().includes(q) || p.name.toUpperCase().includes(q))
      .slice(0, 6);
  }, [allPointOptions, endPointSearch, selectedEndPoint]);

  // Handle selecting start point
  const handleSelectStartPoint = (opt: PointOption) => {
    setSelectedStartPoint(opt);
    setStartPointSearch(opt.ident);
    if (referenceCenter) {
      const trueBrg = initialBearing(referenceCenter, opt);
      const rad = inputRef === "M" ? trueToMag(trueBrg, referenceCenter) : trueBrg;
      setStartRadialInput(String(Math.round(rad)).padStart(3, "0"));
    }
  };

  // Handle selecting end point
  const handleSelectEndPoint = (opt: PointOption) => {
    setSelectedEndPoint(opt);
    setEndPointSearch(opt.ident);
    if (referenceCenter) {
      const trueBrg = initialBearing(referenceCenter, opt);
      const rad = inputRef === "M" ? trueToMag(trueBrg, referenceCenter) : trueBrg;
      setEndRadialInput(String(Math.round(rad)).padStart(3, "0"));
    }
  };

  // Distance from reference center to selected start point (if any)
  const startPointDistance = useMemo(() => {
    if (!referenceCenter || !selectedStartPoint) return null;
    return haversineNm(referenceCenter, selectedStartPoint);
  }, [referenceCenter, selectedStartPoint]);

  // Magnetic variation at reference center
  const magVar = useMemo(() => {
    if (!referenceCenter) return 0;
    return magVariation(referenceCenter);
  }, [referenceCenter]);

  // Validation
  const radiusNm = parseFloat(radiusInput);
  const startRad = parseFloat(startRadialInput);
  const endRad = parseFloat(endRadialInput);

  const isRadiusValid = !isNaN(radiusNm) && radiusNm > 0 && radiusNm <= 300;
  const areRadialsValid = !isNaN(startRad) && !isNaN(endRad);
  const isValid = referenceCenter !== null && isRadiusValid && areRadialsValid;

  // Compute true radials, sweep, length, and polyline vertices
  const arcCalculations = useMemo(() => {
    if (!referenceCenter || !isRadiusValid || !areRadialsValid) return null;

    const startTrue = inputRef === "M" ? magToTrue(startRad, referenceCenter) : normBearing(startRad);
    const endTrue = inputRef === "M" ? magToTrue(endRad, referenceCenter) : normBearing(endRad);
    const sweep = arcSweepDeg(startTrue, endTrue, direction);
    const points = computeArcPoints(referenceCenter, radiusNm, startTrue, endTrue, direction);
    const lengthNm = arcLengthNm(radiusNm, sweep);

    return {
      startTrue,
      endTrue,
      sweep,
      points,
      lengthNm,
    };
  }, [referenceCenter, isRadiusValid, areRadialsValid, inputRef, startRad, endRad, direction, radiusNm]);

  // Live preview broadcast
  useEffect(() => {
    if (isValid && arcCalculations && referenceCenter) {
      window.dispatchEvent(
        new CustomEvent("skyNav.map.arcPreview", {
          detail: {
            points: arcCalculations.points,
            center: { lat: referenceCenter.lat, lon: referenceCenter.lon },
            color: activeColor,
            weight: activeWeight,
            showSpokes,
          },
        })
      );
    } else {
      window.dispatchEvent(new CustomEvent("skyNav.map.arcPreview", { detail: null }));
    }

    return () => {
      window.dispatchEvent(new CustomEvent("skyNav.map.arcPreview", { detail: null }));
    };
  }, [isValid, arcCalculations, referenceCenter, activeColor, activeWeight, showSpokes]);

  const handleSave = () => {
    if (!isValid || !arcCalculations || !referenceCenter) return;

    const refIdent = referenceCenter.ident || "REF";
    const defaultName = `${refIdent} ${radiusNm} DME Arc`;
    const finalName = shapeName.trim() || defaultName;

    const newShape: DrawingShape = {
      id: editingArc ? editingArc.id : `draw_arc_${Date.now()}`,
      name: finalName,
      type: "arc",
      points: arcCalculations.points,
      center: { lat: referenceCenter.lat, lon: referenceCenter.lon },
      radius: radiusNm,
      color: activeColor,
      weight: activeWeight,
      isActive: true,
      opacity: 0.85,
      note: shapeNote.trim() || undefined,
      addedAt: editingArc ? editingArc.addedAt : Date.now(),
      arc: {
        refIdent,
        refName: referenceCenter.name,
        startTrue: arcCalculations.startTrue,
        endTrue: arcCalculations.endTrue,
        direction,
        sweepDeg: arcCalculations.sweep,
        inputRef,
        startInput: startRad,
        endInput: endRad,
        magVarDeg: magVar,
        showSpokes,
      },
    };

    onSave(newShape);
  };

  return (
    <div className="space-y-2.5 text-xs">
      {!referenceCenter && (
        <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-500 dark:text-amber-400 text-[10px] flex items-start gap-1.5 leading-tight">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>Please select a Reference Baseline above (via Db search, Waypoints, or Custom).</span>
        </div>
      )}

      {/* Mode Switch: By Radials vs By Points */}
      <div className="flex gap-1 bg-secondary/30 p-0.5 rounded border border-border/40">
        <button
          type="button"
          onClick={() => setBuilderMode("radials")}
          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase transition ${
            builderMode === "radials"
              ? "bg-aviation text-slate-955 shadow-sm font-extrabold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          By Radials
        </button>
        <button
          type="button"
          onClick={() => setBuilderMode("points")}
          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase transition ${
            builderMode === "points"
              ? "bg-aviation text-slate-955 shadow-sm font-extrabold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          By Points
        </button>
      </div>

      {/* DME Distance (nm) */}
      <div>
        <div className="flex items-center justify-between mb-0.5">
          <label className="text-[9.5px] font-semibold text-muted-foreground">
            DME Distance (nm)
          </label>
          {startPointDistance !== null && (
            <button
              type="button"
              onClick={() => setRadiusInput(startPointDistance.toFixed(1))}
              className="text-[8.5px] text-aviation hover:underline font-mono"
            >
              Use start point ({startPointDistance.toFixed(1)} nm)
            </button>
          )}
        </div>
        <input
          type="number"
          min="0.1"
          max="300"
          step="0.1"
          value={radiusInput}
          onChange={(e) => setRadiusInput(e.target.value)}
          placeholder="e.g. 15"
          className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num focus:ring-1 focus:ring-aviation"
        />
        {/* Warnings / Errors */}
        {radiusInput.trim() !== "" && !isNaN(radiusNm) && (
          <>
            {(radiusNm <= 0 || radiusNm > 300) && (
              <div className="text-[9px] text-destructive mt-0.5">
                Distance must be between 0.1 and 300 nm.
              </div>
            )}
            {radiusNm > 199 && radiusNm <= 300 && (
              <div className="text-[9px] text-amber-500 dark:text-amber-400 mt-0.5">
                ⚠ DME &gt; 199 nm exceeds typical VOR/DME service volume.
              </div>
            )}
            {radiusNm > 0 && radiusNm < 1 && (
              <div className="text-[9px] text-amber-500 dark:text-amber-400 mt-0.5">
                ⚠ DME &lt; 1 nm is unusually small for an arc.
              </div>
            )}
          </>
        )}
      </div>

      {/* "By Radials" Mode */}
      {builderMode === "radials" && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[9.5px] font-semibold text-muted-foreground mb-0.5">
              Start Radial ({inputRef === "M" ? "°M" : "°T"})
            </div>
            <input
              type="number"
              min="0"
              max="360"
              step="1"
              value={startRadialInput}
              onChange={(e) => setStartRadialInput(e.target.value)}
              placeholder="090"
              className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num focus:ring-1 focus:ring-aviation"
            />
          </div>
          <div>
            <div className="text-[9.5px] font-semibold text-muted-foreground mb-0.5">
              End Radial ({inputRef === "M" ? "°M" : "°T"})
            </div>
            <input
              type="number"
              min="0"
              max="360"
              step="1"
              value={endRadialInput}
              onChange={(e) => setEndRadialInput(e.target.value)}
              placeholder="180"
              className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num focus:ring-1 focus:ring-aviation"
            />
          </div>
        </div>
      )}

      {/* "By Points" Mode */}
      {builderMode === "points" && (
        <div className="space-y-2 bg-secondary/15 p-2 rounded-lg border border-border/30">
          {/* Start Point Search */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[9px] text-muted-foreground font-semibold">
              <span>Start Point</span>
              {selectedStartPoint && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStartPoint(null);
                    setStartPointSearch("");
                  }}
                  className="text-destructive hover:underline text-[8.5px]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type="text"
                value={startPointSearch}
                onChange={(e) => {
                  setStartPointSearch(e.target.value);
                  setSelectedStartPoint(null);
                }}
                placeholder="Airport, fix, or waypoint..."
                className="w-full h-7 rounded bg-input border border-border px-2 text-xs pr-6 focus:ring-1 focus:ring-aviation"
              />
              <Search className="h-3 w-3 absolute right-2 top-2 text-muted-foreground pointer-events-none" />
            </div>
            {startMatches.length > 0 && (
              <div className="rounded border border-border bg-popover text-popover-foreground max-h-28 overflow-y-auto mt-1 p-0.5 shadow-lg space-y-0.5">
                {startMatches.map((m) => (
                  <button
                    key={`start-${m.id}`}
                    type="button"
                    onClick={() => handleSelectStartPoint(m)}
                    className="w-full text-left px-2 py-1 hover:bg-accent rounded text-[10px] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-[7.5px] uppercase font-bold px-1 rounded bg-secondary text-secondary-foreground border border-border/50">
                        {m.kind}
                      </span>
                      <span className="font-bold">{m.ident}</span>
                      <span className="text-[9px] text-muted-foreground truncate max-w-[90px]">
                        {m.name}
                      </span>
                    </div>
                    <span className="text-[8.5px] text-muted-foreground font-num shrink-0">
                      {m.lat.toFixed(2)}, {m.lon.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {selectedStartPoint && (
              <div className="text-[8.5px] text-emerald-500 font-num">
                Radial: R-{startRadialInput}°{inputRef}
              </div>
            )}
          </div>

          {/* End Point Search */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[9px] text-muted-foreground font-semibold">
              <span>End Point</span>
              {selectedEndPoint && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEndPoint(null);
                    setEndPointSearch("");
                  }}
                  className="text-destructive hover:underline text-[8.5px]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type="text"
                value={endPointSearch}
                onChange={(e) => {
                  setEndPointSearch(e.target.value);
                  setSelectedEndPoint(null);
                }}
                placeholder="Airport, fix, or waypoint..."
                className="w-full h-7 rounded bg-input border border-border px-2 text-xs pr-6 focus:ring-1 focus:ring-aviation"
              />
              <Search className="h-3 w-3 absolute right-2 top-2 text-muted-foreground pointer-events-none" />
            </div>
            {endMatches.length > 0 && (
              <div className="rounded border border-border bg-popover text-popover-foreground max-h-28 overflow-y-auto mt-1 p-0.5 shadow-lg space-y-0.5">
                {endMatches.map((m) => (
                  <button
                    key={`end-${m.id}`}
                    type="button"
                    onClick={() => handleSelectEndPoint(m)}
                    className="w-full text-left px-2 py-1 hover:bg-accent rounded text-[10px] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-[7.5px] uppercase font-bold px-1 rounded bg-secondary text-secondary-foreground border border-border/50">
                        {m.kind}
                      </span>
                      <span className="font-bold">{m.ident}</span>
                      <span className="text-[9px] text-muted-foreground truncate max-w-[90px]">
                        {m.name}
                      </span>
                    </div>
                    <span className="text-[8.5px] text-muted-foreground font-num shrink-0">
                      {m.lat.toFixed(2)}, {m.lon.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {selectedEndPoint && (
              <div className="text-[8.5px] text-emerald-500 font-num">
                Radial: R-{endRadialInput}°{inputRef}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Radial Unit Reference (°M / °T) & Direction (CW / CCW) */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-[9px] text-muted-foreground mb-0.5 font-semibold">Reference</div>
          <div className="flex gap-1 bg-secondary/20 p-0.5 rounded border border-border/30">
            <button
              type="button"
              onClick={() => {
                if (inputRef !== "M" && referenceCenter && areRadialsValid) {
                  // Convert current true to mag
                  setStartRadialInput(String(Math.round(trueToMag(startRad, referenceCenter))).padStart(3, "0"));
                  setEndRadialInput(String(Math.round(trueToMag(endRad, referenceCenter))).padStart(3, "0"));
                }
                setInputRef("M");
              }}
              className={`flex-1 py-0.5 rounded text-[8.5px] font-bold transition ${
                inputRef === "M"
                  ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              °M (Mag)
            </button>
            <button
              type="button"
              onClick={() => {
                if (inputRef !== "T" && referenceCenter && areRadialsValid) {
                  // Convert current mag to true
                  setStartRadialInput(String(Math.round(magToTrue(startRad, referenceCenter))).padStart(3, "0"));
                  setEndRadialInput(String(Math.round(magToTrue(endRad, referenceCenter))).padStart(3, "0"));
                }
                setInputRef("T");
              }}
              className={`flex-1 py-0.5 rounded text-[8.5px] font-bold transition ${
                inputRef === "T"
                  ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              °T (True)
            </button>
          </div>
        </div>

        <div>
          <div className="text-[9px] text-muted-foreground mb-0.5 font-semibold">Turn Direction</div>
          <div className="flex gap-1 bg-secondary/20 p-0.5 rounded border border-border/30">
            <button
              type="button"
              onClick={() => setDirection("cw")}
              className={`flex-1 py-0.5 rounded text-[8.5px] font-bold transition ${
                direction === "cw"
                  ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              CW ↷
            </button>
            <button
              type="button"
              onClick={() => setDirection("ccw")}
              className={`flex-1 py-0.5 rounded text-[8.5px] font-bold transition ${
                direction === "ccw"
                  ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              CCW ↶
            </button>
          </div>
        </div>
      </div>

      {/* Show Radial Spokes Checkbox */}
      <div className="flex items-center gap-2 pt-0.5">
        <input
          type="checkbox"
          id="show-spokes-checkbox"
          checked={showSpokes}
          onChange={(e) => setShowSpokes(e.target.checked)}
          className="rounded border-border text-aviation focus:ring-aviation h-3.5 w-3.5"
        />
        <label htmlFor="show-spokes-checkbox" className="text-[9.5px] text-muted-foreground cursor-pointer select-none">
          Draw radial spokes from center to arc ends
        </label>
      </div>

      {/* Live Arc Summary */}
      {arcCalculations && (
        <div className="bg-secondary/20 border border-border/30 rounded p-2 space-y-1 font-mono text-[9px]">
          <div className="flex justify-between items-center text-foreground font-semibold">
            <span>
              {radiusNm} DME · Sweep {Math.round(arcCalculations.sweep)}° · {direction.toUpperCase()}
            </span>
            <span className="text-aviation font-bold">
              {arcCalculations.lengthNm.toFixed(1)} nm
            </span>
          </div>
          <div className="text-[8.5px] text-muted-foreground flex justify-between">
            <span>
              True: R-{String(Math.round(arcCalculations.startTrue)).padStart(3, "0")}° → R-
              {String(Math.round(arcCalculations.endTrue)).padStart(3, "0")}°
            </span>
            <span>Var: {magVar >= 0 ? "+" : ""}{magVar.toFixed(1)}°</span>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="pt-1 flex gap-1.5">
        {editingArc && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="flex-1 h-7 rounded border border-border text-muted-foreground hover:text-foreground text-[10px] font-bold transition"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={!isValid}
          className="flex-1 h-7 rounded bg-aviation text-slate-955 font-bold hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed shadow text-[10.5px]"
        >
          {editingArc ? "Update DME Arc" : "Create DME Arc"}
        </button>
      </div>
    </div>
  );
}
