"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  History,
  X,
  Eye,
  EyeOff,
  Trash2,
  Edit2,
  Check,
  MapPin,
  Search,
  AlertTriangle,
  PlaneTakeoff,
  Calendar,
  Compass,
} from "lucide-react";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import {
  listTracks,
  deleteTrack,
  clearTracks,
  renameTrack,
  type FlightTrack,
} from "@/lib/weather/tracks";
import { type Pt } from "@/lib/weather/flightMath";
import { toast } from "sonner";

interface Props {
  onClose: () => void;
  hiddenTrackIds: Set<string>;
  onToggleTrackVisibility: (id: string) => void;
  onFocusTrack: (points: Pt[]) => void;
  onTracksChanged?: () => void;
}

export function FlightHistoryPanel({
  onClose,
  hiddenTrackIds,
  onToggleTrackVisibility,
  onFocusTrack,
  onTracksChanged,
}: Props) {
  const [tracks, setTracks] = useState<FlightTrack[]>([]);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const refresh = () => {
    const loaded = listTracks();
    setTracks(loaded);
    if (onTracksChanged) {
      onTracksChanged();
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const filteredTracks = useMemo(() => {
    const query = search.toLowerCase().trim();
    if (!query) return tracks;
    return tracks.filter(
      (t) =>
        t.name.toLowerCase().includes(query) ||
        new Date(t.startTime).toLocaleDateString().includes(query)
    );
  }, [tracks, search]);

  const handleStartRename = (track: FlightTrack) => {
    setEditingId(track.id);
    setEditingName(track.name);
  };

  const handleSaveRename = (id: string) => {
    if (!editingName.trim()) {
      toast.error("Track name cannot be empty");
      return;
    }
    renameTrack(id, editingName.trim());
    toast.success("Track renamed successfully");
    setEditingId(null);
    refresh();
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete flight track "${name}"?`)) {
      deleteTrack(id);
      toast.info(`Deleted track: ${name}`);
      refresh();
    }
  };

  const handleClearAll = () => {
    if (confirm("🚨 WARNING: Are you sure you want to wipe all flight track logs? This action cannot be undone.")) {
      clearTracks();
      toast.success("All flight history cleared");
      refresh();
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <DraggablePanel
      id="flight-history-panel"
      defaultWidth={380}
      minWidth={320}
      maxWidth={460}
      minHeight={360}
      maxHeight={650}
      className="absolute top-16 right-3 z-[1100] rounded-md bg-panel/95 backdrop-blur-md border border-border text-xs overflow-hidden"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-secondary/35 border-b border-border/80 drag-handle cursor-move select-none">
        <div className="flex items-center gap-1.5 font-bold text-foreground">
          <History className="h-4 w-4 text-aviation animate-pulse" />
          <span>Flight History Logs</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-secondary rounded transition text-muted-foreground hover:text-foreground"
          title="Close Panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Action Header & Search */}
      <div className="p-3 border-b border-border/40 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
            Saved logs ({tracks.length})
          </span>
          {tracks.length > 0 && (
            <button
              onClick={handleClearAll}
              className="text-[10px] text-destructive hover:underline font-semibold"
            >
              Clear All Logs
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search flights by name or date..."
            className="w-full h-8 pl-8 pr-3 rounded bg-input border border-border text-xs focus:outline-none focus:ring-1 focus:ring-aviation"
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 panel-scroll min-h-[180px] max-h-[460px]">
        {filteredTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
            <div className="w-10 h-10 rounded-full bg-secondary/40 flex items-center justify-center mb-3">
              <PlaneTakeoff className="h-5 w-5 text-muted-foreground/60" />
            </div>
            <p className="font-semibold text-muted-foreground">No flight logs found</p>
            <p className="text-[10px] text-muted-foreground/60 max-w-[240px] mt-1">
              Flight paths are automatically recorded in memory when simulation or live flight navigation is active.
            </p>
          </div>
        ) : (
          filteredTracks.map((track) => {
            const isEditing = editingId === track.id;
            const isHidden = hiddenTrackIds.has(track.id);

            return (
              <div
                key={track.id}
                className={`group rounded-lg border p-2.5 transition flex flex-col gap-1.5 shadow-sm
                  ${
                    isHidden
                      ? "bg-secondary/10 border-border/50 opacity-60"
                      : "bg-card border-border hover:border-aviation/40"
                  }`}
              >
                {/* Track Name Header */}
                <div className="flex items-start justify-between gap-1.5">
                  {isEditing ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveRename(track.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                        className="w-full h-6 px-1.5 rounded bg-input border border-aviation text-xs focus:outline-none"
                      />
                      <button
                        onClick={() => handleSaveRename(track.id)}
                        className="p-1 bg-aviation text-slate-900 rounded hover:opacity-90 shrink-0"
                        title="Save Name"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-1 bg-secondary text-muted-foreground rounded hover:text-foreground shrink-0 border border-border"
                        title="Cancel"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-foreground truncate text-[11px] group-hover:text-aviation transition">
                        {track.name}
                      </div>
                    </div>
                  )}

                  {!isEditing && (
                    <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100 transition">
                      <button
                        onClick={() => handleStartRename(track)}
                        className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground"
                        title="Rename Track"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onToggleTrackVisibility(track.id)}
                        className={`p-1 hover:bg-secondary rounded ${
                          isHidden ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground hover:text-foreground"
                        }`}
                        title={isHidden ? "Show overlay on map" : "Hide overlay on map"}
                      >
                        {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                      <button
                        onClick={() => onFocusTrack(track.points)}
                        className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground"
                        title="Center Map on Track"
                      >
                        <MapPin className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(track.id, track.name)}
                        className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-destructive"
                        title="Delete Log"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Track Details */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-muted-foreground font-medium border-t border-border/30 pt-1.5">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-3 w-3 opacity-60" />
                    <span>{formatDate(track.startTime)}</span>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-[9px] justify-end">
                    <span>{formatTime(track.startTime)}</span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Compass className="h-3 w-3 opacity-60" />
                    <span className="font-num text-foreground font-semibold">
                      {track.distanceNm.toFixed(1)} nm
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 justify-end">
                    <span className="font-num font-semibold">{track.points.length} pts</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Info */}
      <div className="px-3 py-2 bg-secondary/15 border-t border-border/40 text-[9px] text-muted-foreground flex items-center justify-between">
        <span>Logged coordinates remain locally.</span>
        <span className="font-semibold text-aviation">SkyNavigator Logbook</span>
      </div>
    </DraggablePanel>
  );
}
