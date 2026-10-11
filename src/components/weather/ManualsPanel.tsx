"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  BookOpen,
  FileText,
  ImageIcon,
  Trash2,
  Upload,
  X,
  Search,
  Plus,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FolderOpen,
  AlertTriangle,
  Plane,
  MapPin,
  Download,
} from "lucide-react";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import {
  listAllAttachments,
  addAttachment,
  removeAttachment,
  getUsage,
  type Attachment,
} from "@/lib/weather/attachments";
import { toast } from "sonner";

interface Props {
  onClose: () => void;
}

export function ManualsPanel({ onClose }: Props) {
  const [store, setStore] = useState<Record<string, Attachment[]>>({});
  const [search, setSearch] = useState("");
  const [viewer, setViewer] = useState<Attachment | null>(null);
  
  // Upload Form State
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [assocType, setAssocType] = useState<"general" | "airport" | "waypoint">("general");
  const [assocKeyInput, setAssocKeyInput] = useState("");
  const [note, setNote] = useState("");
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    setStore(listAllAttachments());
  };

  useEffect(() => {
    refresh();
  }, []);

  // Format grouping keys to be human-readable
  const formatKey = (key: string) => {
    if (key === "general") return "General / System Manuals";
    if (key.startsWith("icao:")) return `✈️ Airport: ${key.replace("icao:", "").toUpperCase()}`;
    if (key.startsWith("wp:")) return `📍 Waypoint: ${key.replace("wp:", "").toUpperCase()}`;
    return key;
  };

  // Filtered store based on search query
  const filteredStore = useMemo(() => {
    const out: Record<string, Attachment[]> = {};
    const query = search.toLowerCase().trim();
    if (!query) return store;

    for (const [key, list] of Object.entries(store)) {
      const matching = list.filter(
        (a) =>
          a.name.toLowerCase().includes(query) ||
          (a.note && a.note.toLowerCase().includes(query)) ||
          key.toLowerCase().includes(query)
      );
      if (matching.length > 0) {
        out[key] = matching;
      }
    }
    return out;
  }, [store, search]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    const files = fileInputRef.current?.files;
    if (!files || files.length === 0) {
      setUploadError("Please select a file to upload.");
      return;
    }

    const file = files[0];
    let storageKey = "general";
    if (assocType === "airport") {
      if (!assocKeyInput.trim()) {
        setUploadError("Please enter an Airport ICAO code.");
        return;
      }
      storageKey = `icao:${assocKeyInput.trim().toUpperCase()}`;
    } else if (assocType === "waypoint") {
      if (!assocKeyInput.trim()) {
        setUploadError("Please enter a Waypoint ID.");
        return;
      }
      storageKey = `wp:${assocKeyInput.trim().toUpperCase()}`;
    }

    setUploading(true);
    try {
      await addAttachment(storageKey, file, { note: note.trim() || undefined });
      toast.success(`Uploaded "${file.name}" successfully!`);
      
      // Reset form
      setNote("");
      setAssocKeyInput("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      
      refresh();
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload file.");
      toast.error("Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (key: string, id: string, name: string) => {
    if (confirm(`Are you sure you want to delete "${name}"?`)) {
      removeAttachment(key, id);
      toast.info(`Deleted "${name}"`);
      refresh();
    }
  };

  const usage = getUsage();

  return (
    <>
      <DraggablePanel
        id="manuals-library"
        defaultWidth={400}
        minWidth={320}
        maxWidth={500}
        minHeight={400}
        maxHeight={700}
        className="absolute top-16 right-3 z-[1100] rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-2xl text-xs overflow-hidden"
      >
        {/* Header Title */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-aviation" />
            <span className="font-bold text-xs uppercase tracking-wider text-aviation">
              Manuals & Charts Library
            </span>
          </div>
          <button
            onClick={onClose}
            className="h-5 w-5 flex items-center justify-center rounded hover:bg-secondary text-muted-foreground transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable Main Area */}
        <div className="flex-1 overflow-y-auto panel-scroll p-3 space-y-4">
          
          {/* Storage usage bar */}
          <div className="bg-secondary/40 border border-border/40 p-2 rounded-md space-y-1">
            <div className="flex justify-between text-[9px] text-muted-foreground uppercase tracking-wider font-mono">
              <span>App Storage Cushion</span>
              <span className={usage.pct > 80 ? "text-red-400 font-bold" : ""}>
                {(usage.used / 1_000_000).toFixed(2)} MB / {(usage.max / 1_000_000).toFixed(1)} MB ({Math.round(usage.pct)}%)
              </span>
            </div>
            <div className="h-1.5 w-full bg-muted/50 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  usage.pct > 85 ? "bg-red-500" : usage.pct > 60 ? "bg-amber-500" : "bg-aviation"
                }`}
                style={{ width: `${usage.pct}%` }}
              />
            </div>
          </div>

          {/* Upload Form Expansion */}
          <details className="group border border-border bg-secondary/20 rounded-md overflow-hidden transition-all duration-200">
            <summary className="flex items-center justify-between px-3 py-2 cursor-pointer bg-secondary/40 hover:bg-secondary/60 text-xs font-semibold select-none list-none">
              <span className="flex items-center gap-2">
                <Upload className="h-3.5 w-3.5 text-aviation" />
                Upload New Manual / Chart
              </span>
              <span className="text-[10px] text-muted-foreground group-open:rotate-180 transition-transform">▼</span>
            </summary>
            
            <form onSubmit={handleUpload} className="p-3 border-t border-border/40 space-y-3 bg-card/40">
              {uploadError && (
                <div className="p-2 text-[10px] text-destructive bg-destructive/10 border border-destructive/20 rounded flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[9px] uppercase tracking-wider text-muted-foreground font-mono">Category</label>
                  <select
                    value={assocType}
                    onChange={(e) => setAssocType(e.target.value as any)}
                    className="h-8 rounded bg-input border border-border px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring font-medium"
                  >
                    <option value="general">📁 General Manual</option>
                    <option value="airport">✈️ Airport ICAO</option>
                    <option value="waypoint">📍 Waypoint ID</option>
                  </select>
                </div>

                {assocType !== "general" && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase tracking-wider text-muted-foreground font-mono">
                      {assocType === "airport" ? "Airport ICAO Code" : "Waypoint ID"}
                    </label>
                    <input
                      type="text"
                      placeholder={assocType === "airport" ? "e.g., VIDP" : "e.g., DEL"}
                      value={assocKeyInput}
                      onChange={(e) => setAssocKeyInput(e.target.value)}
                      maxLength={8}
                      className="h-8 rounded bg-input border border-border px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring font-mono"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[9px] uppercase tracking-wider text-muted-foreground font-mono">Select Document</label>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,application/pdf"
                  className="block w-full text-[10px] text-muted-foreground file:mr-2 file:py-1 file:px-2 file:rounded-md file:border file:border-border file:text-[10px] file:font-semibold file:bg-secondary file:text-foreground hover:file:bg-muted cursor-pointer"
                />
                <span className="text-[8px] text-muted-foreground/80">Supports PNG, JPG, WebP images, or PDFs up to 2 MB.</span>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[9px] uppercase tracking-wider text-muted-foreground font-mono">Pilot Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. ILS Rwy 11 Chart, POH section..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="h-8 rounded bg-input border border-border px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="w-full h-8 rounded bg-aviation text-slate-900 font-bold hover:opacity-90 flex items-center justify-center gap-1.5 transition disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Add to Library"}
              </button>
            </form>
          </details>

          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name, key, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 rounded-md bg-input border border-border pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Documents Group Listing */}
          <div className="space-y-3">
            {Object.keys(filteredStore).length === 0 ? (
              <div className="py-8 text-center text-muted-foreground flex flex-col items-center gap-1.5">
                <FolderOpen className="h-6 w-6 opacity-30" />
                <span>No manuals found in memory.</span>
              </div>
            ) : (
              Object.entries(filteredStore).map(([key, list]) => (
                <div key={key} className="border border-border/70 rounded-md overflow-hidden">
                  <div className="bg-secondary/30 px-3 py-1.5 font-bold text-[10px] text-muted-foreground flex items-center gap-1 border-b border-border/40 font-mono">
                    {formatKey(key)}
                  </div>
                  <div className="divide-y divide-border/40">
                    {list.map((a) => (
                      <div
                        key={a.id}
                        className="px-3 py-2 flex items-start gap-2 hover:bg-secondary/20 transition group/item"
                      >
                        {a.kind === "pdf" ? (
                          <FileText className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-aviation shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            onClick={() => setViewer(a)}
                            className="font-semibold text-foreground hover:text-aviation hover:underline text-left block w-full truncate leading-tight"
                          >
                            {a.name}
                          </button>
                          {a.note && (
                            <div className="text-[10px] text-muted-foreground truncate">{a.note}</div>
                          )}
                          <div className="text-[8.5px] text-muted-foreground/60 font-mono mt-0.5">
                            {(a.size / 1000).toFixed(0)} KB · {new Date(a.addedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 opacity-40 group-hover/item:opacity-100 transition-opacity">
                          <button
                            onClick={() => setViewer(a)}
                            className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground transition"
                            title="View document"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(key, a.id, a.name)}
                            className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-destructive transition"
                            title="Delete manual"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </DraggablePanel>

      {/* Embedded Fullscreen Document Viewer Modal */}
      {viewer && (
        <ViewerModal attachment={viewer} onClose={() => setViewer(null)} />
      )}
    </>
  );
}

// Fullscreen interactive Zoom/Rotate modal viewer for documents
function ViewerModal({ attachment, onClose }: { attachment: Attachment; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(8, z * 1.25));
      if (e.key === "-") setZoom((z) => Math.max(0.25, z / 1.25));
      if (e.key === "0") {
        setZoom(1);
        setRot(0);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isPdf = attachment.kind === "pdf";

  return (
    <div
      className="fixed inset-0 z-[3000] bg-black/90 backdrop-blur-sm flex flex-col"
      onClick={onClose}
    >
      {/* Header toolbar */}
      <div
        className="flex items-center justify-between gap-2 px-3 h-12 bg-panel/95 border-b border-border shrink-0 text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isPdf ? (
            <FileText className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <ImageIcon className="h-4 w-4 text-aviation shrink-0" />
          )}
          <span className="text-sm font-semibold truncate">{attachment.name}</span>
          <span className="text-[10px] text-muted-foreground font-mono shrink-0">
            {(attachment.size / 1000).toFixed(0)} KB
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {!isPdf && (
            <>
              <button
                onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}
                title="Zoom out"
                className="p-1.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="text-[10px] font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(8, z * 1.25))}
                title="Zoom in"
                className="p-1.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                onClick={() => setRot((r) => (r + 90) % 360)}
                title="Rotate"
                className="p-1.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setRot(0);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground text-[10px] font-bold px-1.5"
                title="Reset zoom"
              >
                1:1
              </button>
            </>
          )}
          <a
            href={attachment.dataUrl}
            download={attachment.name}
            onClick={(e) => e.stopPropagation()}
            className="h-8 px-2.5 flex items-center gap-1 rounded bg-secondary hover:bg-accent text-foreground text-[10px] uppercase tracking-wider font-semibold transition"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Document Viewport */}
      <div
        className="flex-1 overflow-hidden flex items-center justify-center select-none"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => {
          if (isPdf) return;
          e.preventDefault();
          setZoom((z) => Math.max(0.25, Math.min(8, z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))));
        }}
        onMouseDown={(e) => {
          if (isPdf) return;
          dragRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current) return;
          setPan({ x: e.clientX - dragRef.current.x, y: e.clientY - dragRef.current.y });
        }}
        onMouseUp={() => (dragRef.current = null)}
        onMouseLeave={() => (dragRef.current = null)}
        style={{ cursor: !isPdf && zoom > 1 ? "grab" : "default" }}
      >
        {isPdf ? (
          <iframe
            src={attachment.dataUrl}
            title={attachment.name}
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <img
            src={attachment.dataUrl}
            alt={attachment.name}
            draggable={false}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rot}deg)`,
              transition: dragRef.current ? "none" : "transform 0.15s ease",
              maxWidth: "100%",
              maxHeight: "100%",
            }}
            className="will-change-transform"
          />
        )}
      </div>
    </div>
  );
}
