"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Paperclip,
  Upload,
  Trash2,
  FileText,
  ImageIcon,
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  addAttachment,
  AttachmentError,
  listAttachments,
  removeAttachment,
  type Attachment,
} from "@/lib/weather/attachments";

interface Props {
  storageKey: string;
  /** Optional label for the section header (e.g. "Approach Plates / Photos") */
  title?: string;
  /** Compact = small inline button only (used in flight-plan waypoint row) */
  compact?: boolean;
  /** Aviation accent color */
  accentClass?: string;
}

export function AttachmentManager({
  storageKey,
  title = "Approach Plates / Photos",
  compact = false,
  accentClass = "text-aviation",
}: Props) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [viewer, setViewer] = useState<Attachment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => setItems(listAttachments(storageKey));

  useEffect(() => {
    refresh();
  }, [storageKey]);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setError(null);
    setUploading(true);
    try {
      for (const f of files) {
        await addAttachment(storageKey, f);
      }
      refresh();
    } catch (err) {
      setError(err instanceof AttachmentError ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const remove = (id: string) => {
    if (!confirm("Remove this attachment?")) return;
    removeAttachment(storageKey, id);
    refresh();
  };

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title={`Attachments (${items.length})`}
          className={`relative p-1 text-muted-foreground hover:${accentClass} transition`}
        >
          <Paperclip className="h-3 w-3" />
          {items.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-aviation text-[8px] leading-none rounded-full px-1 py-px font-bold text-background">
              {items.length}
            </span>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={onPick}
          className="hidden"
        />
        {items.length > 0 && (
          <CompactList items={items} onOpen={setViewer} onRemove={remove} />
        )}
        {viewer && <ViewerModal attachment={viewer} onClose={() => setViewer(null)} />}
        {error && (
          <div className="absolute z-[3000] bottom-4 right-4 max-w-xs rounded-lg bg-destructive/95 text-destructive-foreground text-xs px-3 py-2 shadow-xl">
            {error}
            <button onClick={() => setError(null)} className="ml-2 underline">
              dismiss
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${accentClass}`}>
          <Paperclip className="h-3.5 w-3.5" />
          {title}
        </h3>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 hover:bg-secondary/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider disabled:opacity-50"
        >
          <Upload className="h-3 w-3" />
          {uploading ? "Saving…" : "Add"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={onPick}
          className="hidden"
        />
      </div>

      <p className="text-[10px] text-muted-foreground leading-snug">
        Stored locally on this device. Images & PDFs, max 2 MB each (~4.5 MB total).
      </p>

      {error && (
        <div className="rounded-md bg-destructive/20 border border-destructive/40 text-destructive-foreground text-[10px] px-2 py-1.5">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-[11px] text-muted-foreground italic text-center py-3 border border-dashed border-border rounded-md">
          No plates or photos yet. Add IAP, SID/STAR, taxi diagrams, or field photos.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {items.map((a) => (
            <button
              key={a.id}
              onClick={() => setViewer(a)}
              className="group relative aspect-square rounded-md overflow-hidden border border-border bg-secondary/30 hover:border-aviation transition text-left"
            >
              {a.kind === "image" ? (
                <img
                  src={a.dataUrl}
                  alt={a.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-rose-900/30 to-rose-700/10">
                  <FileText className="h-6 w-6 text-rose-300" />
                  <span className="text-[8px] uppercase tracking-wider text-rose-300 font-bold">PDF</span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1.5 py-1">
                <div className="text-[9px] font-semibold truncate text-white">{a.name}</div>
              </div>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  remove(a.id);
                }}
                role="button"
                tabIndex={0}
                className="absolute top-1 right-1 p-1 rounded bg-black/60 text-white opacity-0 group-hover:opacity-100 hover:bg-destructive transition"
                title="Remove"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </span>
            </button>
          ))}
        </div>
      )}

      {viewer && <ViewerModal attachment={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}

function CompactList({
  items,
  onOpen,
  onRemove,
}: {
  items: Attachment[];
  onOpen: (a: Attachment) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="absolute z-[1500] mt-1 right-0 min-w-[180px] rounded-md border border-border bg-panel/95 backdrop-blur shadow-xl p-1 hidden group-focus-within:block">
      {items.map((a) => (
        <div key={a.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-secondary/50">
          {a.kind === "image" ? (
            <ImageIcon className="h-3 w-3 text-aviation" />
          ) : (
            <FileText className="h-3 w-3 text-rose-300" />
          )}
          <button onClick={() => onOpen(a)} className="flex-1 text-left text-[11px] truncate">
            {a.name}
          </button>
          <button onClick={() => onRemove(a.id)} className="text-muted-foreground hover:text-destructive">
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}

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
      className="fixed inset-0 z-[3000] bg-black/85 backdrop-blur-sm flex flex-col"
      onClick={onClose}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3 h-12 bg-panel/90 border-b border-border shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isPdf ? (
            <FileText className="h-4 w-4 text-rose-300 shrink-0" />
          ) : (
            <ImageIcon className="h-4 w-4 text-aviation shrink-0" />
          )}
          <span className="text-sm font-semibold truncate">{attachment.name}</span>
          <span className="text-[10px] text-muted-foreground font-mono shrink-0">
            {(attachment.size / 1000).toFixed(0)} KB
          </span>
        </div>
        <div className="flex items-center gap-1">
          {!isPdf && (
            <>
              <ToolBtn onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))} title="Zoom out">
                <ZoomOut className="h-4 w-4" />
              </ToolBtn>
              <span className="text-[10px] font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
              <ToolBtn onClick={() => setZoom((z) => Math.min(8, z * 1.25))} title="Zoom in">
                <ZoomIn className="h-4 w-4" />
              </ToolBtn>
              <ToolBtn onClick={() => setRot((r) => (r + 90) % 360)} title="Rotate">
                <RotateCw className="h-4 w-4" />
              </ToolBtn>
              <ToolBtn
                onClick={() => {
                  setZoom(1);
                  setRot(0);
                  setPan({ x: 0, y: 0 });
                }}
                title="Reset"
              >
                <span className="text-[10px] font-bold px-1">1:1</span>
              </ToolBtn>
            </>
          )}
          <a
            href={attachment.dataUrl}
            download={attachment.name}
            onClick={(e) => e.stopPropagation()}
            className="px-2 py-1 text-[10px] uppercase tracking-wider font-semibold rounded hover:bg-secondary/60"
          >
            Download
          </a>
          <ToolBtn onClick={onClose} title="Close">
            <X className="h-4 w-4" />
          </ToolBtn>
        </div>
      </div>

      {/* Content */}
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
            className="w-full h-full bg-white"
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

function ToolBtn({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-1.5 rounded hover:bg-secondary/60 text-foreground/80 hover:text-foreground transition"
    >
      {children}
    </button>
  );
}
