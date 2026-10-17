"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  PenTool,
  X,
  Layers,
  Trash2,
  Eye,
  EyeOff,
  Compass,
  MapPin,
  HelpCircle,
  AlertTriangle,
  MousePointer,
  RotateCcw,
  Check,
} from "lucide-react";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import { AVIATION_STATIONS, INDIA_WAYPOINTS } from "@/lib/weather/config";
import { destinationPoint, haversineNm } from "@/lib/weather/flightMath";
import type { DrawingShape } from "./MapShell";
import type { CustomMarker } from "./FlightPlanPanel";
import DmeArcBuilder from "./DmeArcBuilder";

interface Props {
  onClose: () => void;
  drawings: DrawingShape[];
  onDrawingsChange: (list: DrawingShape[]) => void;
  drawingMode: "freehand" | "polygon" | "circle" | "triangle" | null;
  setDrawingMode: (mode: "freehand" | "polygon" | "circle" | "triangle" | null) => void;
  activeColor: string;
  setActiveColor: (color: string) => void;
  activeWeight: number;
  setActiveWeight: (weight: number) => void;
  activeFill: boolean;
  setActiveFill: (fill: boolean) => void;
  circleRadiusNm: number;
  setCircleRadiusNm: (radius: number) => void;
  activeDrawingPoints: Array<{ lat: number; lon: number; ident?: string }>;
  setActiveDrawingPoints: (pts: Array<{ lat: number; lon: number; ident?: string }>) => void;
  routeWaypoints?: any[];
  aircraftInsideAreaIds: string[]; // List of shape IDs the plane is currently inside
  customMarkers?: CustomMarker[];
  editingShapeId: string | null;
  setEditingShapeId: (id: string | null) => void;
}

const PRESET_COLORS = [
  { value: "#22d3ee", name: "Cyan" },
  { value: "#d946ef", name: "Magenta" },
  { value: "#10b981", name: "Emerald" },
  { value: "#eab308", name: "Yellow" },
  { value: "#ef4444", name: "Red" },
  { value: "#f97316", name: "Orange" },
];

export default function DrawingsPanel({
  onClose,
  drawings,
  onDrawingsChange,
  drawingMode,
  setDrawingMode,
  activeColor,
  setActiveColor,
  activeWeight,
  setActiveWeight,
  activeFill,
  setActiveFill,
  circleRadiusNm,
  setCircleRadiusNm,
  activeDrawingPoints,
  setActiveDrawingPoints,
  routeWaypoints = [],
  aircraftInsideAreaIds,
  customMarkers = [],
  editingShapeId,
  setEditingShapeId,
}: Props) {
  const [shapeName, setShapeName] = useState("");
  const [activeTab, setActiveTab] = useState<"tools" | "list">("tools");

  // Line from reference fix states
  const [refSource, setRefSource] = useState<"search" | "route" | "custom">("search");
  const [refSearch, setRefSearch] = useState("");
  const [selectedRefPoint, setSelectedRefPoint] = useState<{ ident: string; name: string; lat: number; lon: number } | null>(null);
  const [customRefLat, setCustomRefLat] = useState("");
  const [customRefLon, setCustomRefLon] = useState("");
  const [lineBearing, setLineBearing] = useState("090");
  const [lineRange, setLineRange] = useState("10");
  const [lineToolSubTab, setLineToolSubTab] = useState<"line" | "arc">("line");

  const arcRefCenter = useMemo(() => {
    if (refSource === "custom") {
      const lat = parseFloat(customRefLat);
      const lon = parseFloat(customRefLon);
      if (!isNaN(lat) && !isNaN(lon)) {
        return { lat, lon, ident: "Custom", name: "Custom Coordinates" };
      }
      return null;
    }
    return selectedRefPoint;
  }, [refSource, customRefLat, customRefLon, selectedRefPoint]);

  const editingArc = useMemo(
    () => drawings.find((d) => d.id === editingShapeId && d.type === "arc") || null,
    [drawings, editingShapeId]
  );

  const handleSaveArc = (newShape: DrawingShape) => {
    if (editingShapeId) {
      const updated = drawings.map((d) => (d.id === editingShapeId ? newShape : d));
      onDrawingsChange(updated);
      setEditingShapeId(null);
    } else {
      onDrawingsChange([...drawings, newShape]);
    }
    setShapeName("");
    setShapeNote("");
  };

  // Sticky Note and Point Builder States
  const [shapeNote, setShapeNote] = useState("");
  const [builderSource, setBuilderSource] = useState<"marked" | "coords" | "bearing">("marked");
  const [manualBuilderLat, setManualBuilderLat] = useState("");
  const [manualBuilderLon, setManualBuilderLon] = useState("");
  const [offsetBearing, setOffsetBearing] = useState("090");
  const [offsetRange, setOffsetRange] = useState("10");
  const [insertingAfterIndex, setInsertingAfterIndex] = useState<number | null>(null);
  const [insertSearchQuery, setInsertSearchQuery] = useState("");

  // Offset point custom reference states
  const [offsetRefType, setOffsetRefType] = useState<"last" | "db" | "waypoints" | "coords">("last");
  const [offsetRefPoint, setOffsetRefPoint] = useState<{ ident: string; name: string; lat: number; lon: number } | null>(null);
  const [offsetSearchQuery, setOffsetSearchQuery] = useState("");
  const [offsetRefMarkerId, setOffsetRefMarkerId] = useState("");
  const [offsetRefRouteWpIndex, setOffsetRefRouteWpIndex] = useState("");
  const [offsetCustomLat, setOffsetCustomLat] = useState("");
  const [offsetCustomLon, setOffsetCustomLon] = useState("");
  const [includeOffsetRefPoint, setIncludeOffsetRefPoint] = useState(false);
  const [includeOffsetLabelParams, setIncludeOffsetLabelParams] = useState(true);

  useEffect(() => {
    if (activeDrawingPoints.length === 0 && offsetRefType === "last") {
      setOffsetRefType("db");
    }
  }, [activeDrawingPoints.length, offsetRefType]);

  // Decoupled waypoint selection states
  const [builderSearchQuery, setBuilderSearchQuery] = useState("");
  const [selectedRefMarker, setSelectedRefMarker] = useState("");
  const [selectedRefRouteWp, setSelectedRefRouteWp] = useState("");

  const handleAddCoordsPoint = () => {
    const latVal = parseFloat(manualBuilderLat);
    const lonVal = parseFloat(manualBuilderLon);
    if (!isNaN(latVal) && !isNaN(lonVal)) {
      setActiveDrawingPoints([...activeDrawingPoints, { lat: latVal, lon: lonVal, ident: `Manual (${latVal.toFixed(2)}, ${lonVal.toFixed(2)})` }]);
      setManualBuilderLat("");
      setManualBuilderLon("");
    }
  };

  const handleAddOffsetPoint = () => {
    let refPt: { lat: number; lon: number; ident?: string } | null = null;
    
    if (offsetRefType === "last") {
      if (activeDrawingPoints.length === 0) {
        alert("Please add a starting point (from waypoints or coordinates) before using last point offset.");
        return;
      }
      refPt = activeDrawingPoints[activeDrawingPoints.length - 1];
    } else if (offsetRefType === "db") {
      if (!offsetRefPoint) {
        alert("Please select a reference point first.");
        return;
      }
      refPt = offsetRefPoint;
    } else if (offsetRefType === "waypoints") {
      if (offsetRefMarkerId) {
        const m = customMarkers.find((c) => c.id === offsetRefMarkerId);
        if (m) refPt = { lat: m.lat, lon: m.lon, ident: m.ident || "Marker" };
      } else {
        const wpIdx = parseInt(offsetRefRouteWpIndex);
        if (!isNaN(wpIdx) && routeWaypoints && routeWaypoints[wpIdx]) {
          const w = routeWaypoints[wpIdx];
          refPt = { lat: w.lat, lon: w.lon, ident: w.ident };
        }
      }
      if (!refPt) {
        alert("Please select a route waypoint or custom marker first.");
        return;
      }
    } else if (offsetRefType === "coords") {
      const latVal = parseFloat(offsetCustomLat);
      const lonVal = parseFloat(offsetCustomLon);
      if (isNaN(latVal) || isNaN(lonVal)) {
        alert("Please enter valid latitude and longitude coordinates.");
        return;
      }
      refPt = { lat: latVal, lon: lonVal, ident: `Ref (${latVal.toFixed(2)}, ${lonVal.toFixed(2)})` };
    }

    const bearingVal = parseFloat(offsetBearing);
    const rangeVal = parseFloat(offsetRange);
    
    if (!refPt) return;

    if (!isNaN(bearingVal) && !isNaN(rangeVal) && rangeVal > 0) {
      try {
        const dest = destinationPoint(refPt, bearingVal, rangeVal);
        const refIdent = refPt.ident || `${refPt.lat.toFixed(4)}, ${refPt.lon.toFixed(4)}`;
        const identStr = includeOffsetLabelParams
          ? `${refIdent} (${bearingVal}°/${rangeVal}nm)`
          : `${refIdent} Offset`;

        const newPt = {
          lat: parseFloat(dest.lat.toFixed(6)),
          lon: parseFloat(dest.lon.toFixed(6)),
          ident: identStr
        };

        if (includeOffsetRefPoint) {
          const isAlreadyLast = activeDrawingPoints.length > 0 &&
            Math.abs(activeDrawingPoints[activeDrawingPoints.length - 1].lat - refPt.lat) < 0.0001 &&
            Math.abs(activeDrawingPoints[activeDrawingPoints.length - 1].lon - refPt.lon) < 0.0001;

          if (!isAlreadyLast) {
            const refPtToAdd = {
              lat: refPt.lat,
              lon: refPt.lon,
              ident: refIdent
            };
            setActiveDrawingPoints([...activeDrawingPoints, refPtToAdd, newPt]);
          } else {
            setActiveDrawingPoints([...activeDrawingPoints, newPt]);
          }
        } else {
          setActiveDrawingPoints([...activeDrawingPoints, newPt]);
        }
      } catch (err) {
        console.error("Failed to compute offset point:", err);
      }
    }
  };

  const handleRemovePoint = (index: number) => {
    const updated = activeDrawingPoints.filter((_, idx) => idx !== index);
    setActiveDrawingPoints(updated);
    if (insertingAfterIndex === index) {
      setInsertingAfterIndex(null);
    } else if (insertingAfterIndex !== null && insertingAfterIndex > index) {
      setInsertingAfterIndex(insertingAfterIndex - 1);
    }
  };

  const handleSwapPoints = (idxA: number, idxB: number) => {
    if (idxA < 0 || idxA >= activeDrawingPoints.length || idxB < 0 || idxB >= activeDrawingPoints.length) return;
    const updated = [...activeDrawingPoints];
    const temp = updated[idxA];
    updated[idxA] = updated[idxB];
    updated[idxB] = temp;
    setActiveDrawingPoints(updated);
  };

  const handleDrop = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const updated = [...activeDrawingPoints];
    const [removed] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, removed);
    setActiveDrawingPoints(updated);
  };

  const handleInsertPoint = (afterIdx: number, pt: { lat: number; lon: number; ident?: string }) => {
    const updated = [...activeDrawingPoints];
    updated.splice(afterIdx + 1, 0, pt);
    setActiveDrawingPoints(updated);
    setInsertingAfterIndex(null);
    setInsertSearchQuery("");
  };

  // Trigger fitBounds event on the map for a given drawing
  const focusOnDrawing = (d: DrawingShape) => {
    let focusPoints: Array<{ lat: number; lon: number }> = [];
    if (d.type === "circle" && d.center) {
      // Calculate a rough bounding box for circle focus
      const center = d.center;
      const radiusDeg = (d.radius ?? 5) / 60; // 1 nm is approx 1/60 degrees
      focusPoints = [
        { lat: center.lat + radiusDeg, lon: center.lon + radiusDeg },
        { lat: center.lat - radiusDeg, lon: center.lon - radiusDeg },
      ];
    } else if (d.points && d.points.length > 0) {
      focusPoints = d.points;
    }

    if (focusPoints.length > 0) {
      const event = new CustomEvent("skyNav.map.fitBounds", { detail: focusPoints });
      window.dispatchEvent(event);
    }
  };

  // Create range & bearing line
  const handleCreateLine = () => {
    let baseLat = 0;
    let baseLon = 0;
    let baseName = "";
    let baseValid = false;

    if (refSource === "custom") {
      const latVal = parseFloat(customRefLat);
      const lonVal = parseFloat(customRefLon);
      if (!isNaN(latVal) && !isNaN(lonVal)) {
        baseLat = latVal;
        baseLon = lonVal;
        baseName = `${latVal.toFixed(3)}, ${lonVal.toFixed(3)}`;
        baseValid = true;
      }
    } else if (selectedRefPoint) {
      baseLat = selectedRefPoint.lat;
      baseLon = selectedRefPoint.lon;
      baseName = selectedRefPoint.ident;
      baseValid = true;
    }

    const bearingVal = parseFloat(lineBearing);
    const rangeVal = parseFloat(lineRange);

    if (baseValid && !isNaN(bearingVal) && !isNaN(rangeVal) && rangeVal > 0) {
      try {
        const dest = destinationPoint({ lat: baseLat, lon: baseLon }, bearingVal, rangeVal);
        const endPoint = { lat: parseFloat(dest.lat.toFixed(6)), lon: parseFloat(dest.lon.toFixed(6)) };

        const name = shapeName.trim() || `Line from ${baseName} (${bearingVal}°/${rangeVal}nm)`;
        const newShape: DrawingShape = {
          id: `draw_${Date.now()}`,
          name,
          type: "line",
          points: [
            { lat: baseLat, lon: baseLon },
            endPoint,
          ],
          color: activeColor,
          weight: activeWeight,
          isActive: true,
          note: shapeNote.trim() || undefined,
          addedAt: Date.now(),
        };

        const updated = [newShape, ...drawings];
        onDrawingsChange(updated);
        setShapeName("");
        setShapeNote("");
        setActiveTab("list");
      } catch (err) {
        console.error("Failed to create range bearing line:", err);
      }
    }
  };

  // Complete and save Polygon drawing
  const handleSavePolygon = () => {
    if (activeDrawingPoints.length < 3) return;

    // Join the last point with first to close the polygon
    const closedPoints = [...activeDrawingPoints, activeDrawingPoints[0]];
    const name = shapeName.trim() || `Area Polygon #${drawings.length + 1}`;

    if (editingShapeId) {
      const updated = drawings.map((d) => {
        if (d.id === editingShapeId) {
          return {
            ...d,
            name,
            points: closedPoints,
            color: activeColor,
            weight: activeWeight,
            isFill: activeFill,
            note: shapeNote.trim() || undefined,
          };
        }
        return d;
      });
      onDrawingsChange(updated);
      setEditingShapeId(null);
    } else {
      const newShape: DrawingShape = {
        id: `draw_${Date.now()}`,
        name,
        type: "polygon",
        points: closedPoints,
        color: activeColor,
        weight: activeWeight,
        isActive: true,
        isFill: activeFill,
        note: shapeNote.trim() || undefined,
        addedAt: Date.now(),
      };
      const updated = [newShape, ...drawings];
      onDrawingsChange(updated);
    }

    setActiveDrawingPoints([]);
    setShapeName("");
    setShapeNote("");
    setDrawingMode(null);
    setActiveTab("list");
  };

  // Add Circle/Triangle completed drawings from MapShell
  const handleDrawingFromMap = (completedShape: {
    type: "circle" | "triangle" | "freehand";
    points: Array<{ lat: number; lon: number }>;
    center?: { lat: number; lon: number };
    radius?: number;
  }) => {
    const defaultName =
      completedShape.type === "circle"
        ? `Area Circle (${completedShape.radius}nm)`
        : completedShape.type === "triangle"
        ? `Area Triangle`
        : `Freehand Draw`;

    const newShape: DrawingShape = {
      id: `draw_${Date.now()}`,
      name: shapeName.trim() || defaultName,
      type: completedShape.type,
      points: completedShape.points,
      center: completedShape.center,
      radius: completedShape.radius,
      color: activeColor,
      weight: activeWeight,
      isActive: true,
      isFill: activeFill,
      note: shapeNote.trim() || undefined,
      addedAt: Date.now(),
    };

    const updated = [newShape, ...drawings];
    onDrawingsChange(updated);
    setShapeName("");
    setShapeNote("");
    setDrawingMode(null);
    setActiveTab("list");
  };

  // Handle callback from props if MapShell submits a drawing
  const handleDrawingCompletedRef = useRef(handleDrawingFromMap);
  useEffect(() => {
    handleDrawingCompletedRef.current = handleDrawingFromMap;
  });

  // Expose function globally for MapShell callback
  useEffect(() => {
    (window as any).skyNav_onDrawingCompleted = (completedShape: any) => {
      handleDrawingCompletedRef.current(completedShape);
    };
    return () => {
      delete (window as any).skyNav_onDrawingCompleted;
    };
  }, []);

  const toggleDrawingActive = (id: string) => {
    const updated = drawings.map((d) => (d.id === id ? { ...d, isActive: !d.isActive } : d));
    onDrawingsChange(updated);
  };

  const deleteDrawing = (id: string) => {
    const updated = drawings.filter((d) => d.id !== id);
    onDrawingsChange(updated);
  };

  const updateDrawingName = (id: string, name: string) => {
    const updated = drawings.map((d) => (d.id === id ? { ...d, name } : d));
    onDrawingsChange(updated);
  };

  const startEditingDrawing = (d: DrawingShape) => {
    setEditingShapeId(d.id);
    setShapeName(d.name);
    setShapeNote(d.note || "");
    setActiveColor(d.color);
    setActiveWeight(d.weight);
    setActiveFill(d.isFill ?? false);
    
    let pts = [...d.points];
    if ((d.type === "polygon" || d.type === "triangle") && pts.length >= 4) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (first.lat === last.lat && first.lon === last.lon) {
        pts.pop();
      }
    }
    
    const mappedPts = pts.map((pt, idx) => {
      const match = routeWaypoints.find((w: any) => w.lat === pt.lat && w.lon === pt.lon) ||
                    customMarkers.find((m) => m.lat === pt.lat && m.lon === pt.lon) ||
                    INDIA_WAYPOINTS.find((w) => w.lat === pt.lat && w.lon === pt.lon) ||
                    AVIATION_STATIONS.find((a) => a.lat === pt.lat && a.lon === pt.lon);
      return {
        lat: pt.lat,
        lon: pt.lon,
        ident: (pt as any).ident || match?.ident || match?.icao || match?.name || `Point ${idx + 1}`
      };
    });
    
    setActiveDrawingPoints(mappedPts);
    if (d.type === "arc") {
      setDrawingMode(null);
      setLineToolSubTab("arc");
      if (d.center) {
        setSelectedRefPoint({
          ident: d.arc?.refIdent || "REF",
          name: d.arc?.refName || "",
          lat: d.center.lat,
          lon: d.center.lon,
        });
        setCustomRefLat(d.center.lat.toString());
        setCustomRefLon(d.center.lon.toString());
        setRefSource("custom");
      }
    } else {
      setDrawingMode(d.type as any);
    }
    setActiveTab("tools");
  };

  const cancelEdit = () => {
    setEditingShapeId(null);
    setActiveDrawingPoints([]);
    setShapeName("");
    setShapeNote("");
    setDrawingMode(null);
  };

  const clearAllDrawings = () => {
    if (confirm("Are you sure you want to clear all drawings from memory?")) {
      onDrawingsChange([]);
    }
  };

  return (
    <DraggablePanel
      id="drawings-panel"
      defaultWidth={250}
      minWidth={230}
      maxWidth={360}
      minHeight={300}
      maxHeight={600}
      className="absolute top-16 right-3 z-[1000] rounded-xl border border-border bg-panel/96 backdrop-blur-md shadow-2xl text-xs overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card/60">
        <div className="flex items-center gap-1.5 font-semibold text-[11px] uppercase tracking-wider">
          <PenTool className="h-3.5 w-3.5 text-aviation" />
          Drawings & Bounds
        </div>
        <button onClick={onClose} className="p-1 hover:bg-secondary rounded">
          <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border bg-card/30">
        <button
          onClick={() => {
            setActiveTab("tools");
            setDrawingMode(null);
            setActiveDrawingPoints([]);
            setEditingShapeId(null);
          }}
          className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold border-b-2 transition
            ${activeTab === "tools" ? "text-aviation border-aviation" : "text-muted-foreground hover:text-foreground border-transparent"}`}
        >
          Tools / Shapes
        </button>
        <button
          onClick={() => setActiveTab("list")}
          className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold border-b-2 transition
            ${activeTab === "list" ? "text-aviation border-aviation" : "text-muted-foreground hover:text-foreground border-transparent"}`}
        >
          My Drawings ({drawings.length})
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 panel-scroll flex flex-col justify-between">
        <div className="space-y-4">
          {/* Boundary Area Warnings */}
          {aircraftInsideAreaIds.length > 0 && (
            <div className="space-y-1.5 bg-emerald-500/10 border border-emerald-500/30 p-2.5 rounded-lg text-[10.5px] text-emerald-400 font-medium animate-pulse">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="uppercase text-[9px] tracking-wider font-bold">Boundary Alert</span>
              </div>
              <p className="text-foreground/90 font-sans leading-tight">
                Aircraft is currently inside active area:{" "}
                <strong>
                  {drawings
                    .filter((d) => aircraftInsideAreaIds.includes(d.id))
                    .map((d) => d.name)
                    .join(", ")}
                </strong>
              </p>
            </div>
          )}

          {activeTab === "tools" ? (
            <div className="space-y-3.5">
              {/* Tool Picker */}
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5 font-bold">
                  Select Drawing Tool
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "freehand", label: "✏️ Pen / Draw" },
                    { id: "polygon", label: "🛑 Mark Area" },
                    { id: "triangle", label: "▲ Triangle" },
                    { id: "circle", label: "⭕ Circle Center" },
                  ].map((tool) => (
                    <button
                      key={tool.id}
                      onClick={() => {
                        setDrawingMode(drawingMode === tool.id ? null : (tool.id as any));
                        setActiveDrawingPoints([]);
                        setEditingShapeId(null);
                      }}
                      className={`h-8 px-2 rounded-md font-semibold text-[10.5px] flex items-center justify-center border transition
                        ${drawingMode === tool.id
                          ? "bg-aviation border-aviation text-slate-900 shadow-md scale-[1.02]"
                          : "bg-secondary/40 border-border text-foreground hover:border-muted-foreground/60"}`}
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>
                {drawingMode && (
                  <div className="mt-2 p-2 rounded bg-aviation/10 border border-aviation/20 text-[10px] text-muted-foreground leading-relaxed flex items-start gap-1">
                    <MousePointer className="h-3 w-3 mt-0.5 text-aviation shrink-0" />
                    <span>
                      {drawingMode === "freehand"
                        ? "Click & drag on map to draw a freehand path."
                        : drawingMode === "polygon"
                        ? "Click locations on map to place corners of your area."
                        : drawingMode === "triangle"
                        ? "Click 3 points on the map to create a triangle."
                        : "Click map once to set circle center."}
                    </span>
                  </div>
                )}
              </div>

              {/* Points Builder UI for Area shapes */}
              {(drawingMode === "polygon" || drawingMode === "triangle") && (
                <div className="border-t border-border/30 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      Points Builder
                    </label>
                    <span className="text-[9px] text-muted-foreground italic">Add points sequentially</span>
                  </div>

                  {/* Render plotted points list (Upside / Above input selectors) */}
                  {activeDrawingPoints.length > 0 && (
                    <div className="bg-secondary/25 border border-border/40 rounded-lg p-2 space-y-1">
                      <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-muted-foreground font-bold mb-1">
                        <span>Plotted Points ({activeDrawingPoints.length})</span>
                        <div className="flex items-center gap-2">
                          {editingShapeId && (
                            <button
                              onClick={cancelEdit}
                              className="text-amber-400 hover:text-amber-300 font-semibold"
                            >
                              Cancel Edit
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setActiveDrawingPoints([]);
                              if (editingShapeId) setEditingShapeId(null);
                            }}
                            className="text-red-400 hover:text-red-300 font-semibold"
                          >
                            Clear All
                          </button>
                        </div>
                      </div>
                      <div className="max-h-44 overflow-y-auto space-y-1 panel-scroll pr-1">
                        {activeDrawingPoints.map((pt, idx) => (
                          <div key={idx} className="space-y-1">
                            <div
                              draggable={true}
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", idx.toString());
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const fromIdx = parseInt(e.dataTransfer.getData("text/plain"), 10);
                                if (!isNaN(fromIdx)) {
                                  handleDrop(fromIdx, idx);
                                }
                              }}
                              className="flex items-center justify-between bg-card/60 hover:bg-card/90 px-2 py-1 rounded border border-border/30 text-[9.5px] cursor-grab active:cursor-grabbing group transition"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[8px] text-muted-foreground font-mono select-none">
                                  ☰
                                </span>
                                <span className="font-bold text-aviation shrink-0">
                                  #{idx + 1}
                                </span>
                                <span className="truncate text-foreground font-semibold" title={pt.ident}>
                                  {pt.ident ? pt.ident : `${pt.lat.toFixed(4)}, ${pt.lon.toFixed(4)}`}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition">
                                <button
                                  type="button"
                                  onClick={() => handleSwapPoints(idx, idx - 1)}
                                  disabled={idx === 0}
                                  className="h-4 w-4 bg-secondary/40 hover:bg-secondary rounded flex items-center justify-center text-[8px] disabled:opacity-20 font-bold"
                                  title="Move Up"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSwapPoints(idx, idx + 1)}
                                  disabled={idx === activeDrawingPoints.length - 1}
                                  className="h-4 w-4 bg-secondary/40 hover:bg-secondary rounded flex items-center justify-center text-[8px] disabled:opacity-20 font-bold"
                                  title="Move Down"
                                >
                                  ▼
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setInsertingAfterIndex(insertingAfterIndex === idx ? null : idx)}
                                  className={`px-1 h-4 rounded text-[7.5px] font-bold uppercase transition-all ${
                                    insertingAfterIndex === idx
                                      ? "bg-aviation text-slate-950 font-extrabold"
                                      : "bg-secondary/40 hover:bg-secondary text-muted-foreground hover:text-foreground"
                                  }`}
                                  title="Insert Waypoint After"
                                >
                                  + Ins
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePoint(idx)}
                                  className="h-4 w-4 bg-secondary/40 hover:bg-red-955/40 text-muted-foreground hover:text-red-400 rounded flex items-center justify-center transition-colors"
                                  title="Remove Node"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>

                            {/* Inline Insert After Sub-panel */}
                            {insertingAfterIndex === idx && (
                              <div className="bg-secondary/45 border border-border/30 rounded-lg p-2 mt-0.5 space-y-2 text-[9px] shadow-inner">
                                <div className="flex items-center justify-between font-bold text-[8.5px] uppercase tracking-wider text-muted-foreground border-b border-border/20 pb-1">
                                  <span>Insert After Point #{idx + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => setInsertingAfterIndex(null)}
                                    className="text-red-400 font-bold hover:text-red-300 transition-colors"
                                  >
                                    Cancel
                                  </button>
                                </div>
                                
                                {customMarkers.length > 0 && (
                                  <div className="space-y-0.5">
                                    <label className="block text-[8px] uppercase tracking-widest text-muted-foreground font-semibold">Marked WPs</label>
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (!val) return;
                                        const custom = customMarkers.find((m) => m.id === val);
                                        if (custom) {
                                          handleInsertPoint(idx, { lat: custom.lat, lon: custom.lon, ident: custom.ident || "USER" });
                                        }
                                      }}
                                      className="w-full h-6 rounded bg-input border border-border px-1 text-[9px] focus:ring-1 focus:ring-aviation"
                                    >
                                      <option value="">-- Select Marked WP --</option>
                                      {customMarkers.map((m) => (
                                        <option key={m.id} value={m.id}>
                                          ★ {m.ident || "USER"} ({m.name})
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                {routeWaypoints.length > 0 && (
                                  <div className="space-y-0.5">
                                    <label className="block text-[8px] uppercase tracking-widest text-muted-foreground font-semibold">Route Points</label>
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (!val) return;
                                        const rWp = routeWaypoints.find((w, rIdx) => w.id === val || `route-wp-${rIdx}` === val);
                                        if (rWp) {
                                          handleInsertPoint(idx, { lat: rWp.lat, lon: rWp.lon, ident: rWp.ident });
                                        }
                                      }}
                                      className="w-full h-6 rounded bg-input border border-border px-1 text-[9px] focus:ring-1 focus:ring-aviation"
                                    >
                                      <option value="">-- Select Route Point --</option>
                                      {routeWaypoints.map((w, rIdx) => (
                                        <option key={w.id || `route-wp-${rIdx}`} value={w.id || `route-wp-${rIdx}`}>
                                          {rIdx + 1}. {w.ident}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                <div className="space-y-0.5">
                                  <label className="block text-[8px] uppercase tracking-widest text-muted-foreground font-semibold font-bold">Search DB</label>
                                  <input
                                    type="text"
                                    value={insertSearchQuery}
                                    onChange={(e) => setInsertSearchQuery(e.target.value)}
                                    placeholder="Search Ident (e.g. GUR)"
                                    className="w-full h-6 rounded bg-input border border-border px-2 text-[9px] focus:ring-1 focus:ring-aviation"
                                  />
                                  {insertSearchQuery.trim() && (() => {
                                    const sq = insertSearchQuery.trim().toUpperCase();
                                    const dbMatches = [
                                      ...AVIATION_STATIONS.filter((a) => a.icao.includes(sq)).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "airport" })),
                                      ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(sq)).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon, type: w.type })),
                                    ].slice(0, 4);

                                    if (dbMatches.length === 0) return null;
                                    return (
                                      <div className="rounded border border-border bg-popover text-popover-foreground max-h-24 overflow-y-auto mt-0.5 p-0.5 space-y-0.5 shadow-md">
                                        {dbMatches.map((m) => (
                                          <button
                                            key={`${m.ident}-${m.lat}`}
                                            type="button"
                                            onClick={() => {
                                              handleInsertPoint(idx, { lat: m.lat, lon: m.lon, ident: m.ident });
                                            }}
                                            className="w-full text-left px-1.5 py-0.5 hover:bg-accent rounded text-[8.5px] flex justify-between items-center"
                                          >
                                            <span className="font-semibold text-foreground">{m.ident}</span>
                                            <span className="text-[7.5px] text-muted-foreground truncate max-w-[80px]">{m.name}</span>
                                          </button>
                                        ))}
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* builderSource tab selector */}
                  <div className="flex gap-1 bg-secondary/20 p-0.5 rounded border border-border/30">
                    {(["marked", "coords", "bearing"] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setBuilderSource(src)}
                        className={`flex-1 py-0.5 rounded text-[8.5px] font-bold uppercase transition ${
                          builderSource === src
                            ? "bg-aviation text-slate-900 font-extrabold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {src === "marked" ? "Waypoints" : src === "coords" ? "Coords" : "Offset (R/B)"}
                      </button>
                    ))}
                  </div>

                  {/* Marked WP Tab */}
                  {builderSource === "marked" && (
                    <div className="space-y-3 bg-secondary/15 border border-border/20 p-2.5 rounded-lg">
                      {/* 1. Custom Marked Waypoints Dropdown */}
                      <div className="space-y-1">
                        <label className="block text-[9px] uppercase tracking-wider text-muted-foreground font-bold">
                          User Marked Waypoints
                        </label>
                        {customMarkers.length === 0 ? (
                          <div className="text-[9px] text-muted-foreground italic border border-dashed border-border/30 p-1.5 text-center rounded bg-card/25">
                            No custom marked waypoints
                          </div>
                        ) : (
                          <select
                            value=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const custom = customMarkers.find((m) => m.id === val);
                              if (custom) {
                                setActiveDrawingPoints([...activeDrawingPoints, { lat: custom.lat, lon: custom.lon }]);
                              }
                            }}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:ring-1 focus:ring-aviation"
                          >
                            <option value="">-- Select Marked WP --</option>
                            {customMarkers.map((m) => (
                              <option key={m.id} value={m.id}>
                                ★ {m.ident || "USER"} ({m.name})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* 2. Flight Plan Route Dropdown */}
                      <div className="space-y-1">
                        <label className="block text-[9px] uppercase tracking-wider text-muted-foreground font-bold">
                          Flight Plan Route
                        </label>
                        {routeWaypoints.length === 0 ? (
                          <div className="text-[9px] text-muted-foreground italic border border-dashed border-border/30 p-1.5 text-center rounded bg-card/25">
                            No active route waypoints
                          </div>
                        ) : (
                          <select
                            value=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const rWp = routeWaypoints.find((w, idx) => w.id === val || `route-wp-${idx}` === val);
                              if (rWp) {
                                setActiveDrawingPoints([...activeDrawingPoints, { lat: rWp.lat, lon: rWp.lon }]);
                              }
                            }}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:ring-1 focus:ring-aviation"
                          >
                            <option value="">-- Select Route Point --</option>
                            {routeWaypoints.map((w, idx) => (
                              <option key={w.id || `route-wp-${idx}`} value={w.id || `route-wp-${idx}`}>
                                {idx + 1}. {w.ident} ({w.name})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* 3. Database Waypoint Search Box */}
                      <div className="space-y-1">
                        <label className="block text-[9px] uppercase tracking-wider text-muted-foreground font-bold">
                          Search Database Station/Fix
                        </label>
                        <input
                          type="text"
                          value={builderSearchQuery}
                          onChange={(e) => setBuilderSearchQuery(e.target.value)}
                          placeholder="Ident (e.g. VIDP, JAL, GUR)"
                          className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:ring-1 focus:ring-aviation"
                        />
                        {builderSearchQuery.trim() && (() => {
                          const sq = builderSearchQuery.trim().toUpperCase();
                          const dbMatches = [
                            ...AVIATION_STATIONS.filter((a) => a.icao.includes(sq)).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon, type: "airport" })),
                            ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(sq)).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon, type: w.type })),
                          ].slice(0, 4);

                          if (dbMatches.length === 0) return null;
                          return (
                            <div className="rounded border border-border bg-popover text-popover-foreground max-h-24 overflow-y-auto mt-1 p-1 space-y-0.5 shadow-md">
                              {dbMatches.map((m) => (
                                <button
                                  key={`${m.ident}-${m.lat}`}
                                  type="button"
                                  onClick={() => {
                                    setActiveDrawingPoints([...activeDrawingPoints, { lat: m.lat, lon: m.lon, ident: m.ident }]);
                                    setBuilderSearchQuery("");
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-accent rounded text-[10px] flex justify-between items-center"
                                >
                                  <div>
                                    <span className="font-semibold text-foreground">{m.ident}</span>
                                    <span className="text-[8px] text-muted-foreground ml-1.5 uppercase font-mono">({m.type})</span>
                                  </div>
                                  <span className="text-[9px] text-muted-foreground truncate max-w-[100px]">{m.name}</span>
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Coords Tab */}
                  {builderSource === "coords" && (
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Lat"
                        value={manualBuilderLat}
                        onChange={(e) => setManualBuilderLat(e.target.value)}
                        className="w-[70px] h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                      />
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Lon"
                        value={manualBuilderLon}
                        onChange={(e) => setManualBuilderLon(e.target.value)}
                        className="w-[70px] h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                      />
                      <button
                        onClick={handleAddCoordsPoint}
                        disabled={!manualBuilderLat || !manualBuilderLon}
                        className="h-7 px-2.5 rounded bg-aviation text-slate-955 font-bold hover:opacity-90 disabled:opacity-40 flex-1"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  {/* Offset Tab (Range & Bearing) */}
                  {builderSource === "bearing" && (
                    <div className="space-y-2">
                      {/* Reference point source selection */}
                      <div className="flex gap-1 bg-secondary/20 p-0.5 rounded border border-border/30">
                        {(["last", "db", "waypoints", "coords"] as const).map((src) => {
                          if (src === "last" && activeDrawingPoints.length === 0) return null;
                          return (
                            <button
                              key={src}
                              type="button"
                              onClick={() => {
                                setOffsetRefType(src);
                                setOffsetRefPoint(null);
                                setOffsetSearchQuery("");
                                setOffsetRefMarkerId("");
                                setOffsetRefRouteWpIndex("");
                              }}
                              className={`flex-1 py-0.5 rounded text-[8px] font-bold uppercase transition ${
                                offsetRefType === src
                                  ? "bg-aviation text-slate-950 font-extrabold"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {src === "last" ? "Last Pt" : src === "db" ? "Search" : src === "waypoints" ? "Waypoints" : "Custom"}
                            </button>
                          );
                        })}
                      </div>

                      {/* Last Point status info */}
                      {offsetRefType === "last" && activeDrawingPoints.length > 0 && (
                        <div className="text-[8.5px] text-muted-foreground leading-normal">
                          Ref: Last Point ({activeDrawingPoints[activeDrawingPoints.length - 1].lat.toFixed(4)}, {activeDrawingPoints[activeDrawingPoints.length - 1].lon.toFixed(4)})
                        </div>
                      )}

                      {/* Db Search field */}
                      {offsetRefType === "db" && (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={offsetSearchQuery}
                            onChange={(e) => setOffsetSearchQuery(e.target.value)}
                            placeholder="Search Ident (e.g. VIDP, GUR)"
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:ring-1 focus:ring-aviation font-mono"
                          />
                          {!offsetRefPoint && offsetSearchQuery.trim() && (() => {
                            const sq = offsetSearchQuery.trim().toUpperCase();
                            const dbMatches = [
                              ...AVIATION_STATIONS.filter((a) => a.icao.includes(sq)).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon })),
                              ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(sq)).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon })),
                            ].slice(0, 4);

                            if (dbMatches.length === 0) return null;
                            return (
                              <div className="rounded border border-border bg-popover text-popover-foreground max-h-24 overflow-y-auto mt-1 p-1 space-y-0.5 shadow-md">
                                {dbMatches.map((m) => (
                                  <button
                                    key={`${m.ident}-${m.lat}`}
                                    type="button"
                                    onClick={() => {
                                      setOffsetRefPoint(m);
                                      setOffsetSearchQuery(m.ident);
                                    }}
                                    className="w-full text-left px-2 py-0.5 hover:bg-accent rounded text-[10px] flex justify-between truncate"
                                  >
                                    <span className="font-semibold">{m.ident}</span>
                                    <span className="text-[9px] text-muted-foreground">{m.name}</span>
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                          {offsetRefPoint && (
                            <div className="text-[8.5px] text-aviation font-semibold">
                              ✓ Selected: {offsetRefPoint.ident} ({offsetRefPoint.lat.toFixed(4)}, {offsetRefPoint.lon.toFixed(4)})
                            </div>
                          )}
                        </div>
                      )}

                      {/* Waypoints dropdown selection */}
                      {offsetRefType === "waypoints" && (
                        <div className="space-y-1.5 bg-secondary/10 p-2 rounded-lg border border-border/20">
                          {customMarkers && customMarkers.length > 0 && (
                            <div className="space-y-0.5">
                              <label className="block text-[8px] uppercase tracking-wider text-muted-foreground font-bold">
                                Custom Marked Pins
                              </label>
                              <select
                                value={offsetRefMarkerId}
                                onChange={(e) => {
                                  setOffsetRefMarkerId(e.target.value);
                                  setOffsetRefRouteWpIndex("");
                                }}
                                className="w-full h-7 rounded bg-input border border-border px-1 text-xs"
                              >
                                <option value="">-- Choose Marked Pin --</option>
                                {customMarkers.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    ★ {m.ident} ({m.name || "User"})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          {routeWaypoints && routeWaypoints.length > 0 && (
                            <div className="space-y-0.5">
                              <label className="block text-[8px] uppercase tracking-wider text-muted-foreground font-bold">
                                Flight Plan Route Fixes
                              </label>
                              <select
                                value={offsetRefRouteWpIndex}
                                onChange={(e) => {
                                  setOffsetRefRouteWpIndex(e.target.value);
                                  setOffsetRefMarkerId("");
                                }}
                                className="w-full h-7 rounded bg-input border border-border px-1 text-xs"
                              >
                                <option value="">-- Choose Route Waypoint --</option>
                                {routeWaypoints.map((w, idx) => (
                                  <option key={idx} value={idx}>
                                    {idx + 1}. {w.ident} ({w.name || "Fix"})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          {(!customMarkers || customMarkers.length === 0) && (!routeWaypoints || routeWaypoints.length === 0) && (
                            <div className="text-[9px] text-muted-foreground italic text-center py-1">
                              No marked waypoints or flight plan fixes available.
                            </div>
                          )}
                        </div>
                      )}

                      {/* Custom coords input */}
                      {offsetRefType === "coords" && (
                        <div className="flex gap-1.5 font-sans">
                          <div className="flex-1">
                            <input
                              type="number"
                              placeholder="Ref Lat"
                              value={offsetCustomLat}
                              onChange={(e) => setOffsetCustomLat(e.target.value)}
                              className="w-full h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                            />
                          </div>
                          <div className="flex-1">
                            <input
                              type="number"
                              placeholder="Ref Lon"
                              value={offsetCustomLon}
                              onChange={(e) => setOffsetCustomLon(e.target.value)}
                              className="w-full h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                            />
                          </div>
                        </div>
                      )}

                      {/* Inclusion Options */}
                      <div className="space-y-1.5 py-1.5 border-t border-border/10 font-sans">
                        <label className="flex items-center gap-1.5 text-[9px] text-muted-foreground font-semibold cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includeOffsetLabelParams}
                            onChange={(e) => setIncludeOffsetLabelParams(e.target.checked)}
                            className="rounded bg-input border border-border h-3 w-3 accent-aviation"
                          />
                          <span>Include Range & Bearing in point label</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[9px] text-muted-foreground font-semibold cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includeOffsetRefPoint}
                            onChange={(e) => setIncludeOffsetRefPoint(e.target.checked)}
                            className="rounded bg-input border border-border h-3 w-3 accent-aviation"
                          />
                          <span>Include reference point in drawing path</span>
                        </label>
                      </div>

                      {/* Range & Bearing inputs and Add button */}
                      <div className="flex gap-1.5 pt-1.5 border-t border-border/10">
                        <div className="flex-1">
                          <input
                            type="number"
                            placeholder="Brg (°T)"
                            value={offsetBearing}
                            onChange={(e) => setOffsetBearing(e.target.value)}
                            className="w-full h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                          />
                        </div>
                        <div className="flex-1">
                          <input
                            type="number"
                            placeholder="Dist (nm)"
                            value={offsetRange}
                            onChange={(e) => setOffsetRange(e.target.value)}
                            className="w-full h-7 rounded bg-input border border-border px-1.5 text-xs font-num"
                          />
                        </div>
                        <button
                          onClick={handleAddOffsetPoint}
                          className="h-7 px-2.5 rounded bg-aviation text-slate-950 font-bold hover:opacity-90 transition cursor-pointer select-none text-[11px]"
                        >
                          Add Pt
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Polygon Finish Trigger */}
              {drawingMode === "polygon" && activeDrawingPoints.length >= 3 && (
                <button
                  onClick={handleSavePolygon}
                  className="w-full h-8 rounded-md bg-emerald-500 text-slate-950 font-bold hover:opacity-90 flex items-center justify-center gap-1 shadow"
                >
                  <Check className="h-3.5 w-3.5" />
                  {editingShapeId ? "Update & Close Area" : "Save & Close Area"} ({activeDrawingPoints.length} points)
                </button>
              )}

              {/* Help Instructions when no drawing tool is selected */}
              {!drawingMode && (
                <div className="mt-1 p-2.5 rounded-lg bg-secondary/15 border border-border/40 text-[10.5px] text-muted-foreground leading-normal flex items-start gap-1.5">
                  <HelpCircle className="h-4 w-4 text-aviation shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-foreground block mb-0.5">Start Drawing</span>
                    Select a drawing tool above (e.g. click <strong>Mark Area</strong> to build a boundary from waypoints).
                  </div>
                </div>
              )}

              {/* Range & Bearing Line Builder (Only shown when no map tool is selected) */}
              {drawingMode === null && (
                <div className="border-t border-border/30 pt-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      Range & Bearing Line
                    </label>
                    <span className="text-[9px] text-muted-foreground font-mono">DME / Radial Line</span>
                  </div>
                  
                  {/* Reference Baseline selection */}
                  <div className="flex gap-1 mb-2 bg-secondary/20 p-0.5 rounded border border-border/30">
                    {(["search", "route", "custom"] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => {
                          setRefSource(src);
                          setSelectedRefPoint(null);
                          setRefSearch("");
                          setSelectedRefMarker("");
                          setSelectedRefRouteWp("");
                        }}
                        className={`flex-1 py-0.5 rounded text-[8.5px] font-bold uppercase transition ${
                          refSource === src
                            ? "bg-aviation text-slate-955 font-extrabold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {src === "search" ? "Db search" : src === "route" ? "Waypoints" : "Custom"}
                      </button>
                    ))}
                  </div>

                  {refSource === "search" && (
                    <div className="space-y-1 mb-2">
                      <input
                        type="text"
                        value={refSearch}
                        onChange={(e) => {
                          setRefSearch(e.target.value);
                          if (selectedRefPoint && selectedRefPoint.ident !== e.target.value) {
                            setSelectedRefPoint(null);
                          }
                        }}
                        placeholder="Ident (e.g. VIDP, GUR, JAL)"
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs focus:ring-1 focus:ring-aviation"
                      />
                      {!selectedRefPoint && refSearch.trim() && (() => {
                        const sq = refSearch.trim().toUpperCase();
                        const dbMatches = [
                          ...AVIATION_STATIONS.filter((a) => a.icao.includes(sq)).map((a) => ({ ident: a.icao, name: a.name, lat: a.lat, lon: a.lon })),
                          ...INDIA_WAYPOINTS.filter((w) => w.ident.includes(sq)).map((w) => ({ ident: w.ident, name: w.name, lat: w.lat, lon: w.lon })),
                        ].slice(0, 4);

                        if (dbMatches.length === 0) {
                          return (
                            <div className="text-[9.5px] text-muted-foreground bg-secondary/20 border border-border/30 rounded p-1.5 mt-1 leading-tight">
                              VOR/fix not listed? Add it once in Marked Items -&gt; Waypoints (kind: fix) from AIP coordinates, then pick it under Waypoints.
                            </div>
                          );
                        }
                        return (
                          <div className="rounded border border-border bg-popover text-popover-foreground max-h-24 overflow-y-auto mt-1 p-1 space-y-0.5 shadow-md">
                            {dbMatches.map((m) => (
                              <button
                                key={`${m.ident}-${m.lat}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedRefPoint(m);
                                    setRefSearch(m.ident);
                                  }}
                                  className="w-full text-left px-2 py-0.5 hover:bg-accent rounded text-[10px] flex justify-between truncate"
                                >
                                  <span className="font-semibold">{m.ident}</span>
                                  <span className="text-[9px] text-muted-foreground">{m.name}</span>
                                </button>
                              ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {refSource === "route" && (
                    <div className="space-y-2 bg-secondary/15 border border-border/20 p-2.5 rounded-lg mb-2">
                      {/* 1. Custom Marked Waypoints select */}
                      <div className="space-y-1">
                        <label className="block text-[8.5px] uppercase tracking-wider text-muted-foreground font-bold">
                          User Marked Waypoints
                        </label>
                        {customMarkers.length === 0 ? (
                          <div className="text-[9px] text-muted-foreground italic border border-dashed border-border/30 p-1 rounded bg-card/25 text-center">
                            No marked waypoints
                          </div>
                        ) : (
                          <select
                            value={selectedRefMarker}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelectedRefMarker(val);
                              if (!val) {
                                setSelectedRefPoint(null);
                                return;
                              }
                              const found = customMarkers.find((m) => m.id === val);
                              if (found) {
                                setSelectedRefPoint({ ident: found.ident || "USER", name: found.name, lat: found.lat, lon: found.lon });
                                setSelectedRefRouteWp(""); // Clear other select
                              }
                            }}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs"
                          >
                            <option value="">-- Select Marked WP --</option>
                            {customMarkers.map((m) => (
                              <option key={m.id} value={m.id}>
                                ★ {m.ident || "USER"} ({m.name})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* 2. Flight Plan Route waypoints select */}
                      <div className="space-y-1">
                        <label className="block text-[8.5px] uppercase tracking-wider text-muted-foreground font-bold">
                          Flight Plan Route
                        </label>
                        {routeWaypoints.length === 0 ? (
                          <div className="text-[9px] text-muted-foreground italic border border-dashed border-border/30 p-1 rounded bg-card/25 text-center">
                            No route waypoints
                          </div>
                        ) : (
                          <select
                            value={selectedRefRouteWp}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelectedRefRouteWp(val);
                              if (!val) {
                                setSelectedRefPoint(null);
                                return;
                              }
                              const found = routeWaypoints.find((w, idx) => w.id === val || `route-wp-${idx}` === val);
                              if (found) {
                                setSelectedRefPoint({ ident: found.ident, name: found.name, lat: found.lat, lon: found.lon });
                                setSelectedRefMarker(""); // Clear other select
                              }
                            }}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs"
                          >
                            <option value="">-- Select Route Point --</option>
                            {routeWaypoints.map((w, idx) => (
                              <option key={w.id || `route-wp-${idx}`} value={w.id || `route-wp-${idx}`}>
                                {idx + 1}. {w.ident} ({w.name})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {refSource === "custom" && (
                    <div className="grid grid-cols-2 gap-1.5 mb-2">
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Base Lat"
                        value={customRefLat}
                        onChange={(e) => setCustomRefLat(e.target.value)}
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num"
                      />
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Base Lon"
                        value={customRefLon}
                        onChange={(e) => setCustomRefLon(e.target.value)}
                        className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num"
                      />
                    </div>
                  )}

                  {/* Tool sub-tab: Radial Line vs DME Arc */}
                  <div className="flex gap-1 mb-2.5 bg-secondary/30 p-0.5 rounded border border-border/40">
                    <button
                      type="button"
                      onClick={() => setLineToolSubTab("line")}
                      className={`flex-1 py-1 rounded text-[9px] font-bold uppercase transition ${
                        lineToolSubTab === "line"
                          ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Radial Line
                    </button>
                    <button
                      type="button"
                      onClick={() => setLineToolSubTab("arc")}
                      className={`flex-1 py-1 rounded text-[9px] font-bold uppercase transition ${
                        lineToolSubTab === "arc"
                          ? "bg-aviation text-slate-955 font-extrabold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      DME Arc
                    </button>
                  </div>

                  {lineToolSubTab === "line" ? (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 mb-2.5">
                        <div>
                          <div className="text-[9px] text-muted-foreground mb-0.5">Bearing (°True)</div>
                          <input
                            type="number"
                            min="0"
                            max="360"
                            value={lineBearing}
                            onChange={(e) => setLineBearing(e.target.value)}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num"
                          />
                        </div>
                        <div>
                          <div className="text-[9px] text-muted-foreground mb-0.5">Range (nm)</div>
                          <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            value={lineRange}
                            onChange={(e) => setLineRange(e.target.value)}
                            className="w-full h-7 rounded bg-input border border-border px-2 text-xs font-num"
                          />
                        </div>
                      </div>

                      <button
                        onClick={handleCreateLine}
                        disabled={
                          (refSource === "custom" && (!customRefLat || !customRefLon)) ||
                          (refSource !== "custom" && !selectedRefPoint)
                        }
                        className="w-full h-7 rounded bg-aviation text-slate-955 font-bold hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed shadow"
                      >
                        Create DME Bearing Line
                      </button>
                    </>
                  ) : (
                    <DmeArcBuilder
                      referenceCenter={arcRefCenter}
                      activeColor={activeColor}
                      activeWeight={activeWeight}
                      shapeName={shapeName}
                      setShapeName={setShapeName}
                      shapeNote={shapeNote}
                      setShapeNote={setShapeNote}
                      customMarkers={customMarkers}
                      routeWaypoints={routeWaypoints}
                      editingArc={editingArc}
                      onSave={handleSaveArc}
                      onCancelEdit={cancelEdit}
                    />
                  )}
                </div>
              )}

              {/* Customize Active Drawing Settings */}
              <div className="border-t border-border/30 pt-3 space-y-2.5">
                <label className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                  Shape Styles & Name
                </label>
                
                <div>
                  <div className="text-[9px] text-muted-foreground mb-0.5">Drawing / Shape Name</div>
                  <input
                    type="text"
                    value={shapeName}
                    onChange={(e) => setShapeName(e.target.value)}
                    placeholder="e.g. Danger Area D11"
                    className="w-full h-7 rounded bg-input border border-border px-2 text-xs"
                  />
                </div>

                <div>
                  <div className="text-[9px] text-muted-foreground mb-0.5">Purpose / Sticky Note (Pinned on Map)</div>
                  <input
                    type="text"
                    value={shapeNote}
                    onChange={(e) => setShapeNote(e.target.value)}
                    placeholder="e.g. Avoid turbulence, training area"
                    className="w-full h-7 rounded bg-input border border-border px-2 text-xs"
                  />
                </div>

                {/* Preset Colors */}
                <div>
                  <div className="text-[9px] text-muted-foreground mb-1">Color Preset</div>
                  <div className="flex gap-1.5">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c.value}
                        onClick={() => setActiveColor(c.value)}
                        className={`h-5 w-5 rounded-full border transition hover:scale-110 flex items-center justify-center shrink-0
                          ${activeColor === c.value ? "border-white scale-105" : "border-transparent"}`}
                        style={{ backgroundColor: c.value }}
                      >
                        {activeColor === c.value && <span className="text-[7.5px] text-slate-955">✓</span>}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Weight and Fill Settings */}
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div>
                    <div className="text-[9px] text-muted-foreground mb-0.5">Line Weight: {activeWeight}px</div>
                    <input
                      type="range"
                      min="1"
                      max="8"
                      value={activeWeight}
                      onChange={(e) => setActiveWeight(parseInt(e.target.value))}
                      className="w-full h-5 accent-aviation"
                    />
                  </div>
                  <div>
                    <div className="text-[9px] text-muted-foreground mb-1">Area Fill Style</div>
                    <button
                      onClick={() => setActiveFill(!activeFill)}
                      className={`w-full h-6 rounded text-[9px] font-bold border transition
                        ${activeFill
                          ? "bg-aviation/20 border-aviation/40 text-aviation"
                          : "bg-secondary/40 border-border text-muted-foreground hover:text-foreground"}`}
                    >
                      {activeFill ? "Filled (30% opac)" : "Outline Only"}
                    </button>
                  </div>
                </div>

                {/* Circle Specific Radius Input */}
                {drawingMode === "circle" && (
                  <div>
                    <div className="text-[9px] text-muted-foreground mb-0.5">Circle Radius: {circleRadiusNm} nm</div>
                    <input
                      type="range"
                      min="1"
                      max="30"
                      step="0.5"
                      value={circleRadiusNm}
                      onChange={(e) => setCircleRadiusNm(parseFloat(e.target.value))}
                      className="w-full h-5 accent-aviation"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Drawings List Tab */
            <div className="space-y-2 max-h-96 overflow-y-auto panel-scroll pr-0.5 flex-1">
              {drawings.length === 0 ? (
                <div className="text-[10px] text-muted-foreground italic text-center py-6 border border-dashed border-border rounded-lg">
                  No custom drawings. Use tools tab to start drawing.
                </div>
              ) : (
                drawings.map((d) => {
                  const isInside = aircraftInsideAreaIds.includes(d.id);
                  return (
                    <div
                      key={d.id}
                      className={`rounded-lg p-2 bg-secondary/15 border flex flex-col gap-1.5 transition
                        ${isInside ? "border-emerald-500/40 bg-emerald-500/5" : "border-border/60"}`}
                    >
                      {/* Name header & actions */}
                      <div className="flex items-center justify-between">
                        <input
                          type="text"
                          value={d.name}
                          onChange={(e) => updateDrawingName(d.id, e.target.value)}
                          className="font-semibold text-foreground bg-transparent border-0 hover:bg-input/30 focus:bg-input/60 rounded px-1 -ml-1 text-[10.5px] truncate max-w-[130px]"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Inside Boundary Tag */}
                          {isInside && (
                            <span className="text-[7.5px] font-bold px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-400 uppercase tracking-widest leading-none">
                              Inside
                            </span>
                          )}

                          <button
                            onClick={() => toggleDrawingActive(d.id)}
                            className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground"
                            title={d.isActive ? "Hide on Map" : "Show on Map"}
                          >
                            {d.isActive ? <Eye className="h-3 w-3 text-aviation" /> : <EyeOff className="h-3 w-3" />}
                          </button>
                          
                          <button
                            onClick={() => startEditingDrawing(d)}
                            className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-aviation"
                            title="Edit Drawing"
                          >
                            <PenTool className={`h-3 w-3 ${editingShapeId === d.id ? "text-aviation animate-pulse" : ""}`} />
                          </button>

                          <button
                            onClick={() => focusOnDrawing(d)}
                            className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-aviation"
                            title="Focus Map on Drawing"
                          >
                            🔍
                          </button>

                          <button
                            onClick={() => deleteDrawing(d.id)}
                            className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-destructive"
                            title="Delete Drawing"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {/* Details row */}
                      <div className="flex justify-between items-center text-[9px] text-muted-foreground font-num">
                        <span className="capitalize">
                          Type: <strong>{d.type === "freehand" ? "Pen Draw" : d.type === "arc" ? "DME Arc" : d.type}</strong>
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: d.color }} />
                          <span>
                            {d.type === "circle"
                              ? `Radius: ${d.radius}nm`
                              : d.type === "line"
                              ? `Range: ${haversineNm(d.points[0], d.points[1]).toFixed(1)}nm`
                              : d.type === "arc"
                              ? `${d.radius ?? 15} nm · ${Math.round(d.arc?.sweepDeg ?? 0)}°`
                              : `${d.points.length} nodes`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Clear All Option */}
        {activeTab === "list" && drawings.length > 0 && (
          <button
            onClick={clearAllDrawings}
            className="w-full mt-3 h-7 rounded border border-destructive/30 hover:border-destructive hover:bg-destructive/10 text-destructive text-[10px] font-semibold transition cursor-pointer"
          >
            Clear All Drawings
          </button>
        )}
      </div>
    </DraggablePanel>
  );
}
