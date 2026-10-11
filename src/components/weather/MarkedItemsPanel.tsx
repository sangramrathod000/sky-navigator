"use client";

import React, { useState, useMemo } from "react";
import {
  BookmarkCheck,
  X,
  MapPin,
  Route,
  Layers,
  History,
  Search,
  Plus,
  Trash2,
  Edit2,
  Check,
  ArrowUp,
  ArrowDown,
  Navigation,
  Crosshair,
  Eye,
  EyeOff,
  Plane,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Info,
} from "lucide-react";
import type { UseFlightPlan, FpWaypoint } from "@/lib/weather/flightPlan";
import type { CustomMarker, MarkerKind } from "./FlightPlanPanel";
import type { DrawingShape } from "./MapShell";
import { deleteTrack, renameTrack, type FlightTrack } from "@/lib/weather/tracks";
import { formatHM } from "@/lib/weather/flightMath";

interface MarkedItemsPanelProps {
  onClose: () => void;
  // Waypoints
  customMarkers: CustomMarker[];
  onCustomMarkersChange: (markers: CustomMarker[]) => void;
  // Route
  fp: UseFlightPlan;
  // Areas
  drawings: DrawingShape[];
  onDrawingsChange: (drawings: DrawingShape[]) => void;
  // Tracks
  historyTracks?: FlightTrack[];
  hiddenTrackIds?: Set<string>;
  onToggleTrackVisibility?: (id: string) => void;
  onTracksChanged?: () => void;
  // Current user / GPS location for quick pin placement
  userLocation?: { lat: number; lon: number } | null;
}

type TabKey = "routes" | "waypoints" | "areas" | "tracks";

const PRESET_COLORS = [
  { value: "#22d3ee", name: "Cyan" },
  { value: "#ec4899", name: "Pink" },
  { value: "#10b981", name: "Emerald" },
  { value: "#eab308", name: "Yellow" },
  { value: "#ef4444", name: "Red" },
  { value: "#f97316", name: "Orange" },
  { value: "#8b5cf6", name: "Purple" },
];

export default function MarkedItemsPanel({
  onClose,
  customMarkers,
  onCustomMarkersChange,
  fp,
  drawings,
  onDrawingsChange,
  historyTracks = [],
  hiddenTrackIds = new Set(),
  onToggleTrackVisibility,
  onTracksChanged,
  userLocation,
}: MarkedItemsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("routes");
  const [searchQuery, setSearchQuery] = useState("");

  // Edit states for individual items
  const [editingWpId, setEditingWpId] = useState<string | null>(null);
  const [editWpName, setEditWpName] = useState("");
  const [editWpIdent, setEditWpIdent] = useState("");

  const [editingMarkerId, setEditingMarkerId] = useState<string | null>(null);
  const [editMarkerData, setEditMarkerData] = useState<{
    name: string;
    ident: string;
    lat: number;
    lon: number;
    elevFt: number | null;
    notes: string;
    kind: MarkerKind;
  } | null>(null);

  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [editAreaData, setEditAreaData] = useState<{
    name: string;
    radius?: number;
    color: string;
    isFill: boolean;
  } | null>(null);

  // New waypoint inline creator
  const [showNewMarkerForm, setShowNewMarkerForm] = useState(false);
  const [newMarkerName, setNewMarkerName] = useState("");
  const [newMarkerIdent, setNewMarkerIdent] = useState("");
  const [newMarkerLat, setNewMarkerLat] = useState<string>(
    userLocation ? userLocation.lat.toFixed(4) : "28.6139"
  );
  const [newMarkerLon, setNewMarkerLon] = useState<string>(
    userLocation ? userLocation.lon.toFixed(4) : "77.2090"
  );
  const [newMarkerElev, setNewMarkerElev] = useState<string>("");
  const [newMarkerKind, setNewMarkerKind] = useState<MarkerKind>("custom");
  const [newMarkerNotes, setNewMarkerNotes] = useState("");
  const [addedRouteToast, setAddedRouteToast] = useState<string | null>(null);

  // Helper to fly map to coordinates
  const panToPoint = (lat: number, lon: number, zoom?: number) => {
    window.dispatchEvent(
      new CustomEvent("skyNav.map.panTo", {
        detail: { lat, lon, zoom: zoom ?? 12 },
      })
    );
  };

  // Helper to fit map to multiple points
  const fitPointsOnMap = (pts: Array<{ lat: number; lon: number }>) => {
    if (!pts || pts.length === 0) return;
    window.dispatchEvent(
      new CustomEvent("skyNav.map.fitBounds", {
        detail: pts,
      })
    );
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Route Operations
  // ─────────────────────────────────────────────────────────────────────────────
  const handleRemoveRouteWp = (id: string) => {
    fp.removeWaypoint(id);
  };

  const handleMoveRouteWp = (id: string, delta: 1 | -1) => {
    fp.moveWaypoint(id, delta);
  };

  const handleStartEditRouteWp = (w: FpWaypoint) => {
    setEditingWpId(w.id);
    setEditWpName(w.name);
    setEditWpIdent(w.ident);
  };

  const handleSaveRouteWp = (id: string) => {
    const w = fp.waypoints.find((x) => x.id === id);
    if (w) {
      fp.updateWaypoint(id, {
        name: editWpName.trim() || w.name,
        ident: editWpIdent.trim().toUpperCase() || w.ident,
      });
    }
    setEditingWpId(null);
  };

  const handleClearRoute = () => {
    if (window.confirm(`Clear all ${fp.waypoints.length} waypoints from the flight route?`)) {
      fp.clearPlan();
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Waypoint / Marker Operations
  // ─────────────────────────────────────────────────────────────────────────────
  const handleCreateMarker = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(newMarkerLat);
    const lon = parseFloat(newMarkerLon);
    if (isNaN(lat) || isNaN(lon)) {
      alert("Please enter valid numerical latitude and longitude.");
      return;
    }
    const name = newMarkerName.trim() || `Point ${customMarkers.length + 1}`;
    const ident = (newMarkerIdent.trim() || name.slice(0, 5)).toUpperCase();
    const elevFt = newMarkerElev ? parseFloat(newMarkerElev) : null;

    const newMarker: CustomMarker = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      ident,
      kind: newMarkerKind,
      lat,
      lon,
      elevFt: isNaN(elevFt as number) ? null : elevFt,
      notes: newMarkerNotes.trim() || undefined,
      addedAt: Date.now(),
    };

    const updated = [newMarker, ...customMarkers];
    onCustomMarkersChange(updated);
    try {
      localStorage.setItem("skyNavigator_customMarkers", JSON.stringify(updated));
    } catch {}

    // Reset form
    setShowNewMarkerForm(false);
    setNewMarkerName("");
    setNewMarkerIdent("");
    setNewMarkerNotes("");
    setNewMarkerElev("");

    // Pan to new marker
    panToPoint(lat, lon);
  };

  const handleDeleteMarker = (id: string) => {
    if (window.confirm("Delete this marked waypoint?")) {
      const updated = customMarkers.filter((m) => m.id !== id);
      onCustomMarkersChange(updated);
      try {
        localStorage.setItem("skyNavigator_customMarkers", JSON.stringify(updated));
      } catch {}
    }
  };

  const handleStartEditMarker = (m: CustomMarker) => {
    setEditingMarkerId(m.id);
    setEditMarkerData({
      name: m.name,
      ident: m.ident,
      lat: m.lat,
      lon: m.lon,
      elevFt: m.elevFt,
      notes: m.notes || "",
      kind: m.kind,
    });
  };

  const handleSaveMarkerEdit = (id: string) => {
    if (!editMarkerData) return;
    const updated = customMarkers.map((m) =>
      m.id === id
        ? {
            ...m,
            name: editMarkerData.name.trim() || m.name,
            ident: (editMarkerData.ident.trim() || m.ident).toUpperCase(),
            lat: editMarkerData.lat,
            lon: editMarkerData.lon,
            elevFt: editMarkerData.elevFt,
            notes: editMarkerData.notes.trim() || undefined,
            kind: editMarkerData.kind,
          }
        : m
    );
    onCustomMarkersChange(updated);
    try {
      localStorage.setItem("skyNavigator_customMarkers", JSON.stringify(updated));
    } catch {}
    setEditingMarkerId(null);
    setEditMarkerData(null);
  };

  const handleAddMarkerToRoute = (m: CustomMarker) => {
    fp.addWaypoint({
      ident: m.ident || m.name.slice(0, 5).toUpperCase(),
      name: m.name,
      lat: m.lat,
      lon: m.lon,
      type: "user",
      markerId: m.id,
    });
    setAddedRouteToast(m.ident || m.name);
    setTimeout(() => setAddedRouteToast(null), 2500);
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Area Operations
  // ─────────────────────────────────────────────────────────────────────────────
  const handleToggleAreaActive = (id: string) => {
    const updated = drawings.map((d) => (d.id === id ? { ...d, isActive: !d.isActive } : d));
    onDrawingsChange(updated);
    try {
      localStorage.setItem("skyNavigator_drawings", JSON.stringify(updated));
    } catch {}
  };

  const handleDeleteArea = (id: string) => {
    if (window.confirm("Delete this marked area?")) {
      const updated = drawings.filter((d) => d.id !== id);
      onDrawingsChange(updated);
      try {
        localStorage.setItem("skyNavigator_drawings", JSON.stringify(updated));
      } catch {}
    }
  };

  const handleStartEditArea = (d: DrawingShape) => {
    setEditingAreaId(d.id);
    setEditAreaData({
      name: d.name,
      radius: d.radius,
      color: d.color,
      isFill: !!d.isFill,
    });
  };

  const handleSaveAreaEdit = (id: string) => {
    if (!editAreaData) return;
    const updated = drawings.map((d) =>
      d.id === id
        ? {
            ...d,
            name: editAreaData.name.trim() || d.name,
            radius: editAreaData.radius ?? d.radius,
            color: editAreaData.color,
            isFill: editAreaData.isFill,
          }
        : d
    );
    onDrawingsChange(updated);
    try {
      localStorage.setItem("skyNavigator_drawings", JSON.stringify(updated));
    } catch {}
    setEditingAreaId(null);
    setEditAreaData(null);
  };

  const handleFitAreaOnMap = (d: DrawingShape) => {
    if (d.type === "circle" && d.center) {
      panToPoint(d.center.lat, d.center.lon, 11);
    } else if (d.points.length > 0) {
      fitPointsOnMap(d.points);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Filtered lists based on search input
  // ─────────────────────────────────────────────────────────────────────────────
  const filteredRouteWaypoints = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return fp.waypoints;
    return fp.waypoints.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.ident.toLowerCase().includes(q) ||
        w.type.toLowerCase().includes(q)
    );
  }, [fp.waypoints, searchQuery]);

  const filteredMarkers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return customMarkers;
    return customMarkers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.ident.toLowerCase().includes(q) ||
        m.kind.toLowerCase().includes(q) ||
        (m.notes && m.notes.toLowerCase().includes(q))
    );
  }, [customMarkers, searchQuery]);

  const filteredAreas = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return drawings;
    return drawings.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q)
    );
  }, [drawings, searchQuery]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return historyTracks;
    return historyTracks.filter((t) => t.name.toLowerCase().includes(q));
  }, [historyTracks, searchQuery]);

  return (
    <>
      {/* Backdrop for outside click dismiss on all screen sizes */}
      <div
        className="fixed inset-0 z-[1250] bg-black/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Main Drawer Container */}
      <aside
        className="fixed inset-y-0 right-0 z-[1300] w-full sm:w-[440px] max-w-[100vw] bg-panel/98 border-l border-border backdrop-blur-md shadow-2xl flex flex-col text-xs text-foreground overflow-hidden font-display animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* --- HEADER --- */}
        <div className="flex items-center justify-between p-3.5 border-b border-border/60 bg-secondary/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-aviation/10 border border-aviation/30 flex items-center justify-center shrink-0">
              <BookmarkCheck className="h-4 w-4 text-aviation" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-xs uppercase tracking-wider truncate">
                  Marked Items & Overlays
                </h2>
                <span className="text-[10px] bg-aviation/15 border border-aviation/30 text-aviation px-1.5 py-0.2 rounded font-mono font-semibold">
                  {fp.waypoints.length + customMarkers.length + drawings.length} ITEMS
                </span>
              </div>
              <div className="text-[10.5px] text-muted-foreground truncate">
                Routes · Custom Waypoints · Areas & Bounds · Tracks
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="h-8 w-8 flex items-center justify-center rounded-lg bg-secondary/80 hover:bg-secondary text-muted-foreground hover:text-foreground transition shrink-0"
            title="Close Panel [Esc]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* --- TOAST NOTIFICATION --- */}
        {addedRouteToast && (
          <div className="bg-emerald-950/80 border-b border-emerald-500/40 text-emerald-300 px-3.5 py-1.5 flex items-center justify-between text-[11px] animate-in fade-in">
            <span className="flex items-center gap-1.5 font-medium">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Added <b>{addedRouteToast}</b> to flight route!
            </span>
            <button
              onClick={() => setActiveTab("routes")}
              className="underline text-[10px] hover:text-white"
            >
              View Route
            </button>
          </div>
        )}

        {/* --- TABS --- */}
        <div className="flex border-b border-border/40 bg-secondary/10 shrink-0 p-1 gap-1">
          <button
            onClick={() => setActiveTab("routes")}
            className={`flex-1 py-2 px-1.5 text-center text-[11px] font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "routes"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            <span>Routes</span>
            <span className="font-mono text-[9px] px-1 rounded-full bg-black/20">
              {fp.waypoints.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("waypoints")}
            className={`flex-1 py-2 px-1.5 text-center text-[11px] font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "waypoints"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Waypoints</span>
            <span className="font-mono text-[9px] px-1 rounded-full bg-black/20">
              {customMarkers.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("areas")}
            className={`flex-1 py-2 px-1.5 text-center text-[11px] font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "areas"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Areas</span>
            <span className="font-mono text-[9px] px-1 rounded-full bg-black/20">
              {drawings.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("tracks")}
            className={`flex-1 py-2 px-1.5 text-center text-[11px] font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === "tracks"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Tracks</span>
            <span className="font-mono text-[9px] px-1 rounded-full bg-black/20">
              {historyTracks.length}
            </span>
          </button>
        </div>

        {/* --- SEARCH / FILTER BAR --- */}
        <div className="p-2.5 border-b border-border/30 bg-card/40 flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full h-8 pl-8 pr-2.5 bg-input/80 border border-border/60 rounded-lg text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-aviation"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {activeTab === "waypoints" && (
            <button
              onClick={() => setShowNewMarkerForm((v) => !v)}
              className="h-8 px-2.5 rounded-lg bg-aviation text-slate-950 font-semibold flex items-center gap-1 hover:opacity-90 transition shrink-0"
              title="Add New Custom Waypoint"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          )}

          {activeTab === "routes" && fp.waypoints.length > 1 && (
            <button
              onClick={() => fitPointsOnMap(fp.waypoints)}
              className="h-8 px-2 rounded-lg bg-secondary text-foreground hover:bg-accent flex items-center gap-1 transition shrink-0"
              title="Fit Entire Route on Map"
            >
              <Crosshair className="h-3.5 w-3.5 text-aviation" />
              <span>Fit</span>
            </button>
          )}
        </div>

        {/* --- CONTENT AREA --- */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 panel-scroll">
          {/* ========================================================================= */}
          {/* 1. ROUTES TAB */}
          {/* ========================================================================= */}
          {activeTab === "routes" && (
            <div className="space-y-2.5">
              {/* Route Summary Pill */}
              <div className="p-3 rounded-xl bg-card border border-border flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Active Flight Route
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5 font-num">
                    <span className="text-xl font-bold text-foreground">
                      {fp.totals.distNm.toFixed(1)} NM
                    </span>
                    <span className="text-xs text-muted-foreground">
                      · {fp.legs.length} {fp.legs.length === 1 ? "Leg" : "Legs"}
                    </span>
                    {fp.totals.eteH > 0 && (
                      <span className="text-xs text-aviation">
                        · {formatHM(fp.totals.eteH)} ETE
                      </span>
                    )}
                  </div>
                </div>

                {fp.waypoints.length > 0 && (
                  <button
                    onClick={handleClearRoute}
                    className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-lg transition flex items-center gap-1"
                    title="Clear entire flight plan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="text-[10.5px]">Clear</span>
                  </button>
                )}
              </div>

              {fp.waypoints.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-border/80 bg-card/20 space-y-2.5">
                  <Route className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                  <div className="font-semibold text-muted-foreground">No Route Waypoints Set</div>
                  <p className="text-[11px] text-muted-foreground/80 max-w-xs mx-auto leading-relaxed">
                    Add points from your <b>Waypoints</b> tab, search for an airport, or long-press anywhere on the map to set an origin and destination.
                  </p>
                  <button
                    onClick={() => setActiveTab("waypoints")}
                    className="mt-2 h-7 px-3 rounded-lg bg-aviation/10 border border-aviation/30 text-aviation font-semibold hover:bg-aviation/20 transition inline-flex items-center gap-1"
                  >
                    <MapPin className="h-3 w-3" />
                    Browse Marked Waypoints
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredRouteWaypoints.map((w, idx) => {
                    const isEditing = editingWpId === w.id;
                    const isFirst = idx === 0;
                    const isLast = idx === fp.waypoints.length - 1;
                    const leg = idx > 0 ? fp.legs[idx - 1] : null;

                    return (
                      <div
                        key={w.id}
                        className="p-2.5 rounded-xl bg-card border border-border/80 hover:border-aviation/40 transition flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-5 w-5 rounded-md bg-secondary flex items-center justify-center font-num text-[10px] font-bold text-muted-foreground shrink-0">
                              #{idx + 1}
                            </span>
                            {isEditing ? (
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  value={editWpIdent}
                                  onChange={(e) => setEditWpIdent(e.target.value)}
                                  placeholder="IDENT"
                                  className="w-16 h-6 px-1.5 bg-input border border-border rounded text-[11px] font-mono uppercase"
                                />
                                <input
                                  value={editWpName}
                                  onChange={(e) => setEditWpName(e.target.value)}
                                  placeholder="Waypoint Name"
                                  className="flex-1 h-6 px-1.5 bg-input border border-border rounded text-[11px]"
                                />
                                <button
                                  onClick={() => handleSaveRouteWp(w.id)}
                                  className="p-1 bg-aviation text-slate-950 rounded hover:opacity-90"
                                  title="Save"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-foreground font-mono truncate">
                                    {w.ident}
                                  </span>
                                  <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-secondary text-muted-foreground font-medium">
                                    {w.type}
                                  </span>
                                </div>
                                <div className="text-[10px] text-muted-foreground truncate">
                                  {w.name}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Quick Actions */}
                          <div className="flex items-center gap-0.5 shrink-0">
                            {!isEditing && (
                              <>
                                <button
                                  onClick={() => handleStartEditRouteWp(w)}
                                  className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-secondary transition"
                                  title="Edit Name/Ident"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => panToPoint(w.lat, w.lon)}
                                  className="p-1 text-muted-foreground hover:text-aviation rounded hover:bg-secondary transition"
                                  title="Locate on Map"
                                >
                                  <Navigation className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleMoveRouteWp(w.id, -1)}
                                  disabled={isFirst}
                                  className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 rounded hover:bg-secondary transition"
                                  title="Move Up"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleMoveRouteWp(w.id, 1)}
                                  disabled={isLast}
                                  className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 rounded hover:bg-secondary transition"
                                  title="Move Down"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleRemoveRouteWp(w.id)}
                                  className="p-1 text-muted-foreground hover:text-rose-400 rounded hover:bg-secondary transition"
                                  title="Remove from Route"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Coords & Leg info */}
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono pt-1 border-t border-border/30">
                          <span>
                            {w.lat.toFixed(3)}°, {w.lon.toFixed(3)}°
                          </span>
                          {leg && (
                            <span className="text-aviation">
                              {leg.distanceNm.toFixed(1)} NM · {Math.round(leg.magCourse)}° M
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* 2. WAYPOINTS TAB */}
          {/* ========================================================================= */}
          {activeTab === "waypoints" && (
            <div className="space-y-2.5">
              {/* New Waypoint Inline Form */}
              {showNewMarkerForm && (
                <form
                  onSubmit={handleCreateMarker}
                  className="p-3 rounded-xl bg-card border border-aviation/50 shadow-lg space-y-2.5 animate-in fade-in"
                >
                  <div className="flex items-center justify-between font-semibold text-xs text-aviation">
                    <span>Create Custom Waypoint</span>
                    <button
                      type="button"
                      onClick={() => setShowNewMarkerForm(false)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Name
                      </label>
                      <input
                        value={newMarkerName}
                        onChange={(e) => setNewMarkerName(e.target.value)}
                        placeholder="e.g. Helipad Alpha"
                        required
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Ident
                      </label>
                      <input
                        value={newMarkerIdent}
                        onChange={(e) => setNewMarkerIdent(e.target.value)}
                        placeholder="e.g. ALPHA"
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs font-mono uppercase"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Latitude
                      </label>
                      <input
                        value={newMarkerLat}
                        onChange={(e) => setNewMarkerLat(e.target.value)}
                        placeholder="28.6139"
                        required
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Longitude
                      </label>
                      <input
                        value={newMarkerLon}
                        onChange={(e) => setNewMarkerLon(e.target.value)}
                        placeholder="77.2090"
                        required
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Elev (ft)
                      </label>
                      <input
                        value={newMarkerElev}
                        onChange={(e) => setNewMarkerElev(e.target.value)}
                        placeholder="optional"
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Category
                      </label>
                      <select
                        value={newMarkerKind}
                        onChange={(e) => setNewMarkerKind(e.target.value as MarkerKind)}
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs"
                      >
                        <option value="helipad">Helipad</option>
                        <option value="airport">Airstrip / Airport</option>
                        <option value="fix">VFR Fix / Waypoint</option>
                        <option value="obstacle">Obstacle / Tower</option>
                        <option value="custom">Custom Point</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-semibold text-muted-foreground">
                        Notes
                      </label>
                      <input
                        value={newMarkerNotes}
                        onChange={(e) => setNewMarkerNotes(e.target.value)}
                        placeholder="e.g. Unpaved, powerlines nearby"
                        className="w-full h-7 px-2 bg-input border border-border rounded text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewMarkerForm(false)}
                      className="flex-1 h-7 rounded bg-secondary text-muted-foreground hover:text-foreground text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 h-7 rounded bg-aviation text-slate-950 font-bold text-xs hover:opacity-90 transition"
                    >
                      Save Waypoint
                    </button>
                  </div>
                </form>
              )}

              {customMarkers.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-border/80 bg-card/20 space-y-2.5">
                  <MapPin className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                  <div className="font-semibold text-muted-foreground">No Marked Waypoints</div>
                  <p className="text-[11px] text-muted-foreground/80 max-w-xs mx-auto leading-relaxed">
                    Mark special helipads, emergency zones, obstacles, or landing strips so you can quickly add them to your flight route.
                  </p>
                  <button
                    onClick={() => setShowNewMarkerForm(true)}
                    className="mt-2 h-7 px-3 rounded-lg bg-aviation text-slate-950 font-bold hover:opacity-90 transition inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create First Waypoint
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredMarkers.map((m) => {
                    const isEditing = editingMarkerId === m.id;

                    return (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-card border border-border/80 hover:border-aviation/40 transition flex flex-col gap-1.5"
                      >
                        {isEditing && editMarkerData ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                value={editMarkerData.name}
                                onChange={(e) =>
                                  setEditMarkerData({ ...editMarkerData, name: e.target.value })
                                }
                                placeholder="Name"
                                className="h-7 px-2 bg-input border border-border rounded text-xs"
                              />
                              <input
                                value={editMarkerData.ident}
                                onChange={(e) =>
                                  setEditMarkerData({ ...editMarkerData, ident: e.target.value })
                                }
                                placeholder="Ident"
                                className="h-7 px-2 bg-input border border-border rounded text-xs font-mono uppercase"
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                type="number"
                                step="0.0001"
                                value={editMarkerData.lat}
                                onChange={(e) =>
                                  setEditMarkerData({
                                    ...editMarkerData,
                                    lat: parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="Lat"
                                className="h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                              />
                              <input
                                type="number"
                                step="0.0001"
                                value={editMarkerData.lon}
                                onChange={(e) =>
                                  setEditMarkerData({
                                    ...editMarkerData,
                                    lon: parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="Lon"
                                className="h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                              />
                              <input
                                type="number"
                                value={editMarkerData.elevFt ?? ""}
                                onChange={(e) =>
                                  setEditMarkerData({
                                    ...editMarkerData,
                                    elevFt: e.target.value ? parseFloat(e.target.value) : null,
                                  })
                                }
                                placeholder="Elev ft"
                                className="h-7 px-2 bg-input border border-border rounded text-xs font-mono"
                              />
                            </div>
                            <input
                              value={editMarkerData.notes}
                              onChange={(e) =>
                                setEditMarkerData({ ...editMarkerData, notes: e.target.value })
                              }
                              placeholder="Notes (optional)"
                              className="w-full h-7 px-2 bg-input border border-border rounded text-xs"
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => setEditingMarkerId(null)}
                                className="flex-1 h-6 rounded bg-secondary text-xs text-muted-foreground hover:text-foreground"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleSaveMarkerEdit(m.id)}
                                className="flex-1 h-6 rounded bg-aviation text-slate-950 font-bold text-xs hover:opacity-90"
                              >
                                Save Changes
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="h-7 w-7 rounded-lg bg-pink-500/10 border border-pink-500/30 flex items-center justify-center text-pink-400 shrink-0">
                                  <MapPin className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-foreground font-mono">
                                      {m.ident}
                                    </span>
                                    <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-secondary text-muted-foreground font-medium">
                                      {m.kind}
                                    </span>
                                    {m.elevFt !== null && (
                                      <span className="text-[10px] text-muted-foreground font-num">
                                        · {m.elevFt.toLocaleString()} ft MSL
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {m.name}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleAddMarkerToRoute(m)}
                                  className="h-6 px-2 rounded bg-aviation/15 text-aviation border border-aviation/30 hover:bg-aviation hover:text-slate-950 font-semibold text-[10.5px] transition flex items-center gap-1"
                                  title="Add this waypoint to active flight route"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>Route</span>
                                </button>
                                <button
                                  onClick={() => panToPoint(m.lat, m.lon)}
                                  className="p-1 text-muted-foreground hover:text-aviation rounded hover:bg-secondary transition"
                                  title="Locate on Map"
                                >
                                  <Navigation className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleStartEditMarker(m)}
                                  className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-secondary transition"
                                  title="Edit Waypoint"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleDeleteMarker(m.id)}
                                  className="p-1 text-muted-foreground hover:text-rose-400 rounded hover:bg-secondary transition"
                                  title="Delete Waypoint"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {m.notes && (
                              <div className="text-[10.5px] text-muted-foreground/80 bg-secondary/30 rounded px-2 py-1 leading-snug">
                                {m.notes}
                              </div>
                            )}

                            <div className="text-[10px] text-muted-foreground font-mono flex items-center justify-between pt-0.5">
                              <span>
                                {m.lat.toFixed(4)}°, {m.lon.toFixed(4)}°
                              </span>
                              <span>Added {new Date(m.addedAt).toLocaleDateString()}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* 3. AREAS TAB */}
          {/* ========================================================================= */}
          {activeTab === "areas" && (
            <div className="space-y-2.5">
              {drawings.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-border/80 bg-card/20 space-y-2.5">
                  <Layers className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                  <div className="font-semibold text-muted-foreground">No Marked Areas</div>
                  <p className="text-[11px] text-muted-foreground/80 max-w-xs mx-auto leading-relaxed">
                    Create geofenced circular drop zones, restricted airspace polygons, or custom flight boundaries using the Drawings tool.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredAreas.map((d) => {
                    const isEditing = editingAreaId === d.id;

                    return (
                      <div
                        key={d.id}
                        className="p-2.5 rounded-xl bg-card border border-border/80 hover:border-aviation/40 transition flex flex-col gap-1.5"
                      >
                        {isEditing && editAreaData ? (
                          <div className="space-y-2">
                            <input
                              value={editAreaData.name}
                              onChange={(e) =>
                                setEditAreaData({ ...editAreaData, name: e.target.value })
                              }
                              placeholder="Area Name"
                              className="w-full h-7 px-2 bg-input border border-border rounded text-xs"
                            />
                            {d.type === "circle" && (
                              <div>
                                <label className="text-[10px] text-muted-foreground flex justify-between">
                                  <span>Circle Radius</span>
                                  <span className="font-num font-bold text-foreground">
                                    {editAreaData.radius ?? d.radius ?? 5} NM
                                  </span>
                                </label>
                                <input
                                  type="range"
                                  min="1"
                                  max="50"
                                  step="0.5"
                                  value={editAreaData.radius ?? d.radius ?? 5}
                                  onChange={(e) =>
                                    setEditAreaData({
                                      ...editAreaData,
                                      radius: parseFloat(e.target.value),
                                    })
                                  }
                                  className="w-full"
                                />
                              </div>
                            )}

                            <div>
                              <label className="text-[10px] text-muted-foreground block mb-1">
                                Color
                              </label>
                              <div className="flex gap-1.5">
                                {PRESET_COLORS.map((c) => (
                                  <button
                                    key={c.value}
                                    type="button"
                                    onClick={() =>
                                      setEditAreaData({ ...editAreaData, color: c.value })
                                    }
                                    className={`h-6 w-6 rounded-full border-2 transition ${
                                      editAreaData.color === c.value
                                        ? "border-white scale-110"
                                        : "border-transparent"
                                    }`}
                                    style={{ backgroundColor: c.value }}
                                  />
                                ))}
                              </div>
                            </div>

                            <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editAreaData.isFill}
                                onChange={(e) =>
                                  setEditAreaData({ ...editAreaData, isFill: e.target.checked })
                                }
                                className="rounded bg-input border-border"
                              />
                              <span>Fill background color</span>
                            </label>

                            <div className="flex gap-2">
                              <button
                                onClick={() => setEditingAreaId(null)}
                                className="flex-1 h-6 rounded bg-secondary text-xs text-muted-foreground hover:text-foreground"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleSaveAreaEdit(d.id)}
                                className="flex-1 h-6 rounded bg-aviation text-slate-950 font-bold text-xs hover:opacity-90"
                              >
                                Save Area
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-3.5 w-3.5 rounded-full shrink-0 shadow-sm"
                                  style={{ backgroundColor: d.color }}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-foreground truncate">
                                      {d.name}
                                    </span>
                                    <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-secondary text-muted-foreground font-mono">
                                      {d.type === "circle"
                                        ? `${d.radius ?? 5} NM Circle`
                                        : `${d.type} (${d.points.length} pts)`}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleToggleAreaActive(d.id)}
                                  className={`p-1 rounded transition ${
                                    d.isActive
                                      ? "text-aviation hover:bg-secondary"
                                      : "text-muted-foreground/50 hover:text-foreground"
                                  }`}
                                  title={d.isActive ? "Area is Active (Tap to hide)" : "Area is Hidden (Tap to show)"}
                                >
                                  {d.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                </button>
                                <button
                                  onClick={() => handleFitAreaOnMap(d)}
                                  className="p-1 text-muted-foreground hover:text-aviation rounded hover:bg-secondary transition"
                                  title="Fit Area on Map"
                                >
                                  <Navigation className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleStartEditArea(d)}
                                  className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-secondary transition"
                                  title="Edit Area Settings"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => handleDeleteArea(d.id)}
                                  className="p-1 text-muted-foreground hover:text-rose-400 rounded hover:bg-secondary transition"
                                  title="Delete Area"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            <div className="text-[10px] text-muted-foreground font-mono flex items-center justify-between pt-0.5">
                              <span>Status: {d.isActive ? "Active (Monitored)" : "Hidden"}</span>
                              <span>Created {new Date(d.addedAt).toLocaleDateString()}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* 4. TRACKS TAB */}
          {/* ========================================================================= */}
          {activeTab === "tracks" && (
            <div className="space-y-2.5">
              {historyTracks.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-border/80 bg-card/20 space-y-2.5">
                  <History className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                  <div className="font-semibold text-muted-foreground">No Recorded Tracks</div>
                  <p className="text-[11px] text-muted-foreground/80 max-w-xs mx-auto leading-relaxed">
                    Flight breadcrumbs are automatically recorded when flying in Simulator or Live GPS mode.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTracks.map((t) => {
                    const isHidden = hiddenTrackIds.has(t.id);
                    const durationSec = Math.round((t.endTime - t.startTime) / 1000);
                    const durationStr =
                      durationSec > 3600
                        ? `${Math.floor(durationSec / 3600)}h ${Math.floor((durationSec % 3600) / 60)}m`
                        : `${Math.floor(durationSec / 60)}m`;

                    return (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-xl bg-card border border-border/80 hover:border-aviation/40 transition flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground truncate">
                              {t.name}
                            </div>
                            <div className="text-[10.5px] text-muted-foreground font-num">
                              {t.distanceNm.toFixed(1)} NM · {durationStr} · {t.points.length} pts
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {onToggleTrackVisibility && (
                              <button
                                onClick={() => onToggleTrackVisibility(t.id)}
                                className={`p-1 rounded transition ${
                                  !isHidden
                                    ? "text-aviation hover:bg-secondary"
                                    : "text-muted-foreground/40 hover:text-foreground"
                                }`}
                                title={!isHidden ? "Track is Visible" : "Track is Hidden"}
                              >
                                {!isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <button
                              onClick={() => fitPointsOnMap(t.points)}
                              className="p-1 text-muted-foreground hover:text-aviation rounded hover:bg-secondary transition"
                              title="Fit Track on Map"
                            >
                              <Navigation className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Delete recorded track "${t.name}"?`)) {
                                  deleteTrack(t.id);
                                  onTracksChanged?.();
                                }
                              }}
                              className="p-1 text-muted-foreground hover:text-rose-400 rounded hover:bg-secondary transition"
                              title="Delete Track"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="text-[10px] text-muted-foreground font-mono">
                          {new Date(t.startTime).toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
