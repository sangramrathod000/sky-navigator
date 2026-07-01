"use client";
import { useState } from "react";
import { Layers, Map, Info, Settings, X, EyeOff } from "lucide-react";
import { usePersistedState } from "@/lib/weather/usePersistedState";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import {
  MAP_STYLES,
  OVERLAYS,
  type MapStyle,
  type ActiveOverlays,
  isMapStyleAvailable,
} from "@/lib/weather/mapStyles";

interface Props {
  activeStyleId: string;
  onStyleChange: (style: MapStyle) => void;
  activeOverlays: ActiveOverlays;
  onToggleOverlay: (id: string) => void;
  onClearOverlays: () => void;
  googleKey: string;
  owmKey: string;
  maplibreStyleUrl: string;
  onSaveKeys: (google: string, owm: string, maplibreStyleUrl: string) => void;
  rvRadarReady: boolean;
  rvSatReady: boolean;
  // NASA GIBS configuration and opacity controls
  gibsSatellite?: "terra" | "aqua" | "viirs";
  gibsDate?: string;
  gibsBaseUrl?: string;
  satelliteOpacity?: { vis: number; ir: number; wv: number };
  onUpdateSatelliteOpacity?: (opacity: { vis: number; ir: number; wv: number }) => void;
  mode?: "ground" | "aviation" | "marine";
  /** Extra px offset from the bottom (e.g. when a flight strip is visible) */
  bottomOffsetPx?: number;
  /** Extra px offset from the left (kept for API compatibility, use 0 for vertical stacking) */
  leftOffsetPx?: number;
  /** Controlled collapsed state (persisted by parent) */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Fires with the panel's outer size whenever it mounts or resizes. */
  onSizeChange?: (size: { width: number; height: number }) => void;
}


function SettingsModal({
  googleKey,
  owmKey,
  maplibreStyleUrl,
  onSave,
  onClose,
}: {
  googleKey: string;
  owmKey: string;
  maplibreStyleUrl: string;
  onSave: (g: string, o: string, m: string) => void;
  onClose: () => void;
}) {
  const [g, setG] = useState(googleKey);
  const [o, setO] = useState(owmKey);
  const [m, setM] = useState(maplibreStyleUrl);

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-[400px] max-h-[90vh] overflow-y-auto rounded-xl bg-panel border border-border shadow-2xl p-5 text-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Settings className="h-4 w-4 text-aviation" /> Map API Keys
          </div>
          <button onClick={onClose}>
            <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Google Maps API Key
            </label>
            <input
              value={g}
              onChange={(e) => setG(e.target.value)}
              placeholder="AIza…"
              className="w-full h-8 rounded bg-input border border-border px-2 font-mono text-[11px]"
            />
            <div className="text-[9px] text-muted-foreground mt-1">
              Unlocks Google Roads, Satellite, and Hybrid tiles.
            </div>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              OpenWeatherMap API Key
            </label>
            <input
              value={o}
              onChange={(e) => setO(e.target.value)}
              placeholder="32-char OWM key"
              className="w-full h-8 rounded bg-input border border-border px-2 font-mono text-[11px]"
            />
            <div className="text-[9px] text-muted-foreground mt-1">Unlocks wind, temp, pressure, and other overlays.</div>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              MapLibre / Martin style URL
            </label>
            <input
              value={m}
              onChange={(e) => setM(e.target.value)}
              placeholder="https://your-server/styles/basic/style.json"
              className="w-full h-8 rounded bg-input border border-border px-2 font-mono text-[11px]"
            />
            <div className="text-[9px] text-muted-foreground mt-1 leading-relaxed">
              Paste a MapLibre style.json URL from your Martin tile server or any MapLibre-compatible host. Unlocks the
              Custom map option with 3D vector rendering.
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button
            onClick={onClose}
            className="flex-1 h-9 rounded bg-secondary text-muted-foreground text-xs hover:text-foreground transition"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(g, o, m);
              onClose();
            }}
            className="flex-1 h-9 rounded bg-aviation text-slate-900 text-xs font-semibold hover:opacity-90 transition"
          >
            Save keys
          </button>
        </div>
      </div>
    </div>
  );
}

function StyleButton({
  style,
  active,
  disabled,
  disabledHint,
  onClick,
}: {
  style: MapStyle;
  active: boolean;
  disabled?: boolean;
  disabledHint?: string;
  onClick: () => void;
}) {
  return (
    <button
      key={style.id}
      onClick={() => !disabled && onClick()}
      title={disabled ? disabledHint : style.label}
      className={`relative rounded-lg overflow-hidden h-14 flex flex-col items-center justify-end pb-1 transition border-2
        ${disabled ? "opacity-40 cursor-not-allowed border-transparent" :
          active
            ? "border-aviation shadow-[0_0_8px_rgba(34,211,238,0.4)]"
            : "border-transparent hover:border-border"}`}
      style={{ background: style.preview }}
    >
      <span className="text-[14px]">{style.emoji}</span>
      <span className="text-[8px] text-white font-semibold drop-shadow-md leading-none">{style.label}</span>
      {disabled && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[8px] bg-black/60 text-white px-1 rounded">🔑 key</span>
        </div>
      )}
      {active && !disabled && <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-aviation" />}
    </button>
  );
}

export default function WeatherLayerPanel({
  activeStyleId,
  onStyleChange,
  activeOverlays,
  onToggleOverlay,
  onClearOverlays,
  googleKey,
  owmKey,
  maplibreStyleUrl,
  onSaveKeys,
  rvRadarReady,
  rvSatReady,
  gibsSatellite,
  gibsDate,
  gibsBaseUrl,
  satelliteOpacity,
  onUpdateSatelliteOpacity,
  mode = "aviation",
  bottomOffsetPx = 0,
  leftOffsetPx = 0,
  collapsed: collapsedProp,
  onToggleCollapsed,
  onSizeChange,
}: Props) {
  const [tab, setTab] = usePersistedState<"map" | "wx">("trilok.layers.tab", "map");
  const [collapsedInternal, setCollapsedInternal] = useState(false);
  const collapsed = collapsedProp ?? collapsedInternal;
  const toggleCollapsed = () => {
    if (onToggleCollapsed) onToggleCollapsed();
    else setCollapsedInternal((v) => !v);
  };
  const setCollapsed = (v: boolean) => {
    if (onToggleCollapsed) {
      if (v !== collapsed) onToggleCollapsed();
    } else setCollapsedInternal(v);
  };
  const [settingsOpen, setSettings] = useState(false);
  const [tooltip, setTooltip] = usePersistedState<string | null>("trilok.layers.tooltip", null);

  const keys = { googleMapsApiKey: googleKey, maplibreStyleUrl };
  const hasGoogle = Boolean(googleKey);
  const hasOwm = Boolean(owmKey);
  const hasCustom = Boolean(maplibreStyleUrl.trim());
  const activeWxCt = Object.values(activeOverlays).filter(Boolean).length;

  const rasterStyles = MAP_STYLES.filter((s) => s.group === "raster");
  const vectorStyles = MAP_STYLES.filter((s) => s.group === "vector");
  const googleStyles = MAP_STYLES.filter((s) => s.group === "google");
  const customStyles = MAP_STYLES.filter((s) => s.group === "custom");

  if (collapsed) {
    return (
      <button
        onClick={() => setCollapsed(false)}
        className="absolute z-[1000] flex items-center gap-1.5 px-3 h-9 rounded-xl
                   bg-panel/95 border border-border backdrop-blur-md shadow-xl text-xs font-semibold
                   text-muted-foreground hover:text-foreground transition"
        style={{ pointerEvents: "all", bottom: bottomOffsetPx, left: 12 + leftOffsetPx }}
      >
        <Layers className="h-3.5 w-3.5 text-aviation" />
        Layers
        {activeWxCt > 0 && (
          <span className="h-4 min-w-4 px-1 rounded-full bg-aviation text-slate-900 text-[9px] font-bold">
            {activeWxCt}
          </span>
        )}
      </button>
    );
  }

  return (
    <>
      {settingsOpen && (
        <SettingsModal
          googleKey={googleKey}
          owmKey={owmKey}
          maplibreStyleUrl={maplibreStyleUrl}
          onSave={onSaveKeys}
          onClose={() => setSettings(false)}
        />
      )}

      <DraggablePanel
        id="weather-layer"
        defaultWidth={224}
        minWidth={200}
        maxWidth={350}
        minHeight={250}
        maxHeight={550}
        onSizeChange={onSizeChange}
        className="absolute z-[1000] rounded-xl border border-border bg-panel/97 backdrop-blur-md shadow-2xl text-xs overflow-hidden"
        style={{ bottom: bottomOffsetPx + 36 + 12, left: 12 + leftOffsetPx }}
      >
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-aviation" />
            <span className="font-semibold text-[11px] uppercase tracking-wider">Layers</span>
            {activeWxCt > 0 && (
              <span className="h-4 min-w-4 px-1 rounded-full bg-aviation text-slate-900 text-[9px] font-bold flex items-center justify-center">
                {activeWxCt}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setSettings(true)}
              className="p-1 text-muted-foreground hover:text-foreground transition"
              title="API Keys"
            >
              <Settings className="h-3 w-3" />
            </button>
            <button onClick={() => setCollapsed(true)} className="p-1 text-muted-foreground hover:text-foreground transition">
              <EyeOff className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="flex border-b border-border">
          <button
            onClick={() => setTab("map")}
            className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-semibold transition flex items-center justify-center gap-1
              ${tab === "map" ? "text-aviation border-b-2 border-aviation" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Map className="h-3 w-3" /> Map Style
          </button>
          <button
            onClick={() => setTab("wx")}
            className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-semibold transition flex items-center justify-center gap-1
              ${tab === "wx" ? "text-aviation border-b-2 border-aviation" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Layers className="h-3 w-3" /> Weather
            {activeWxCt > 0 && <span className="text-aviation">({activeWxCt})</span>}
          </button>
        </div>

        {tab === "map" && (
          <div className="p-2 max-h-80 overflow-y-auto panel-scroll">
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              Open source raster
            </div>
            <div className="grid grid-cols-3 gap-1 mb-3">
              {rasterStyles.map((s) => (
                <StyleButton key={s.id} style={s} active={activeStyleId === s.id} onClick={() => onStyleChange(s)} />
              ))}
            </div>

            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400 inline-block" />
              OpenGL / MapLibre vector
            </div>
            <div className="grid grid-cols-3 gap-1 mb-3">
              {vectorStyles.map((s) => (
                <StyleButton key={s.id} style={s} active={activeStyleId === s.id} onClick={() => onStyleChange(s)} />
              ))}
            </div>

            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />
                Martin / custom GL
              </div>
              {!hasCustom && (
                <button onClick={() => setSettings(true)} className="text-[9px] text-aviation hover:underline">
                  + Add URL
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 mb-3">
              {customStyles.map((s) => (
                <StyleButton
                  key={s.id}
                  style={s}
                  active={activeStyleId === s.id}
                  disabled={!hasCustom}
                  disabledHint="Add MapLibre style URL in settings"
                  onClick={() => onStyleChange(s)}
                />
              ))}
            </div>

            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
                Google Maps
              </div>
              {!hasGoogle && (
                <button onClick={() => setSettings(true)} className="text-[9px] text-aviation hover:underline">
                  + Add key
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {googleStyles.map((s) => (
                <StyleButton
                  key={s.id}
                  style={s}
                  active={activeStyleId === s.id}
                  disabled={!isMapStyleAvailable(s, keys)}
                  disabledHint="Add Google API key in settings"
                  onClick={() => onStyleChange(s)}
                />
              ))}
            </div>
          </div>
        )}

        {tab === "wx" && (
          <div className="max-h-80 overflow-y-auto panel-scroll">
            <div className="flex gap-3 px-3 py-1.5 border-b border-border/40 text-[9px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                RainViewer — free
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                OWM — free key
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                NASA GIBS — live
              </span>
            </div>

            {/* NASA GIBS Satellite Drawer */}
            <div className="p-2 border-b border-border/40 bg-secondary/15">
              <div className="flex items-center justify-between mb-1.5 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-aviation">
                    🛰️ NASA GIBS satellite
                  </span>
                </div>
                <div className="text-[9px] text-muted-foreground font-mono">
                  {gibsSatellite === "viirs" ? "VIIRS 375m" : gibsSatellite === "aqua" ? "Aqua MODIS" : "Terra MODIS"} 
                  {gibsDate ? ` (${gibsDate})` : " (Live)"}
                </div>
              </div>

              <div className="space-y-1.5">
                {/* 1. VISIBLE SATELLITE OVERLAY */}
                <div>
                  <button
                    onClick={() => onToggleOverlay("gibs-vis")}
                    className={`w-full flex items-center justify-between px-2 py-1 h-7 rounded transition text-left text-[10px]
                      ${activeOverlays["gibs-vis"] ? "bg-card border border-aviation/30 font-semibold" : "hover:bg-secondary/40 border border-transparent text-muted-foreground"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" style={activeOverlays["gibs-vis"] ? { boxShadow: "0 0 4px #34d399" } : { opacity: 0.4 }} />
                      <span>👁️ Visible Imagery (True Color)</span>
                    </div>
                    <span className="text-[8px] opacity-60">VIS</span>
                  </button>
                  {activeOverlays["gibs-vis"] && (
                    <div className="px-2 py-1 flex items-center gap-2">
                      <span className="text-[9px] text-muted-foreground shrink-0">Opacity</span>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={satelliteOpacity?.vis ?? 0.5}
                        onChange={(e) => onUpdateSatelliteOpacity?.({
                          vis: parseFloat(e.target.value),
                          ir: satelliteOpacity?.ir ?? 0.6,
                          wv: satelliteOpacity?.wv ?? 0.4,
                        })}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                      />
                      <span className="text-[9px] font-mono text-foreground shrink-0 w-6 text-right font-semibold">
                        {Math.round((satelliteOpacity?.vis ?? 0.5) * 100)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* 2. INFRARED SATELLITE OVERLAY */}
                <div>
                  <button
                    onClick={() => onToggleOverlay("gibs-ir")}
                    className={`w-full flex items-center justify-between px-2 py-1 h-7 rounded transition text-left text-[10px]
                      ${activeOverlays["gibs-ir"] ? "bg-card border border-aviation/30 font-semibold text-foreground" : "hover:bg-secondary/40 border border-transparent text-muted-foreground"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" style={activeOverlays["gibs-ir"] ? { boxShadow: "0 0 4px #22d3ee" } : { opacity: 0.4 }} />
                      <span>🔥 Thermal Infrared (IR Band 31)</span>
                    </div>
                    <span className="text-[8px] opacity-60">IR</span>
                  </button>
                  {activeOverlays["gibs-ir"] && (
                    <div className="px-2 py-1 flex items-center gap-2">
                      <span className="text-[9px] text-muted-foreground shrink-0">Opacity</span>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={satelliteOpacity?.ir ?? 0.6}
                        onChange={(e) => onUpdateSatelliteOpacity?.({
                          vis: satelliteOpacity?.vis ?? 0.5,
                          ir: parseFloat(e.target.value),
                          wv: satelliteOpacity?.wv ?? 0.4,
                        })}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                      />
                      <span className="text-[9px] font-mono text-foreground shrink-0 w-6 text-right font-semibold">
                        {Math.round((satelliteOpacity?.ir ?? 0.6) * 100)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* 3. WATER VAPOR SATELLITE OVERLAY */}
                <div>
                  <button
                    onClick={() => onToggleOverlay("gibs-wv")}
                    className={`w-full flex items-center justify-between px-2 py-1 h-7 rounded transition text-left text-[10px]
                      ${activeOverlays["gibs-wv"] ? "bg-card border border-aviation/30 font-semibold text-foreground" : "hover:bg-secondary/40 border border-transparent text-muted-foreground"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400" style={activeOverlays["gibs-wv"] ? { boxShadow: "0 0 4px #a78bfa" } : { opacity: 0.4 }} />
                      <span>💧 Columnar Water Vapor (WV)</span>
                    </div>
                    <span className="text-[8px] opacity-60">WV</span>
                  </button>
                  {activeOverlays["gibs-wv"] && (
                    <div className="px-2 py-1 flex items-center gap-2">
                      <span className="text-[9px] text-muted-foreground shrink-0">Opacity</span>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={satelliteOpacity?.wv ?? 0.4}
                        onChange={(e) => onUpdateSatelliteOpacity?.({
                          vis: satelliteOpacity?.vis ?? 0.5,
                          ir: satelliteOpacity?.ir ?? 0.6,
                          wv: parseFloat(e.target.value),
                        })}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                      />
                      <span className="text-[9px] font-mono text-foreground shrink-0 w-6 text-right font-semibold">
                        {Math.round((satelliteOpacity?.wv ?? 0.4) * 100)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* 4. CB/TCU DANGEROUS CLOUDS HIGHLIGHT INTERCEPT */}
                <div>
                  <button
                    onClick={() => {
                      onToggleOverlay("gibs-highlight");
                      // Auto-activate IR layer if currently inactive
                      if (!activeOverlays["gibs-ir"]) {
                        onToggleOverlay("gibs-ir");
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2 py-1 h-7 rounded transition text-left text-[10px] font-semibold border
                      ${activeOverlays["gibs-highlight"] 
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-400 shadow-[0_0_8px_rgba(239,68,68,0.15)] animate-pulse" 
                        : "hover:bg-secondary/40 border-transparent text-muted-foreground"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" style={activeOverlays["gibs-highlight"] ? { boxShadow: "0 0 6px #ef4444" } : { opacity: 0.4 }} />
                      <span>⚡ Analyze CB & TCU Clouds</span>
                    </div>
                    <span className="text-[8px] bg-rose-500/20 text-rose-400 px-1 rounded font-num">HAZARD</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-1.5 space-y-0.5">

              {mode === "aviation" && (
                <div key="history" className="mb-1.5 border-b border-border/30 pb-1.5">
                  <button
                    onClick={() => onToggleOverlay("history")}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition text-left
                      ${activeOverlays["history"] ? "bg-card border border-aviation/30" : "hover:bg-secondary/40 border border-transparent"}`}
                  >
                    <div
                      className={`shrink-0 w-2.5 h-2.5 rounded-full border-2 transition-all
                      ${activeOverlays["history"] ? "border-transparent scale-110" : "border-muted-foreground/40"}`}
                      style={activeOverlays["history"] ? { backgroundColor: "#8b5cf6", boxShadow: "0 0 5px #8b5cf688" } : {}}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span>🗺️</span>
                        <span className={`font-semibold text-[11px] ${activeOverlays["history"] ? "text-foreground" : "text-muted-foreground"}`}>
                          Flight History Tracks
                        </span>
                      </div>
                      <div className="text-[9px] text-muted-foreground truncate">Show breadcrumbs of previous flights</div>
                    </div>
                  </button>
                </div>
              )}

              {OVERLAYS.map((lyr) => {
                const disabled =
                  (lyr.needsOwm && !hasOwm) ||
                  (lyr.id === "radar" && !rvRadarReady) ||
                  (lyr.id === "satellite" && !rvSatReady);
                const active = activeOverlays[lyr.id] && !disabled;
                const showTip = tooltip === lyr.id;

                return (
                  <div key={lyr.id}>
                    <button
                      onClick={() => !disabled && onToggleOverlay(lyr.id)}
                      disabled={disabled}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition text-left
                        ${active ? "bg-card border border-aviation/30" : "hover:bg-secondary/40 border border-transparent"}
                        ${disabled ? "opacity-35 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      <div
                        className={`shrink-0 w-2.5 h-2.5 rounded-full border-2 transition-all
                        ${active ? "border-transparent scale-110" : "border-muted-foreground/40"}`}
                        style={active ? { backgroundColor: lyr.color, boxShadow: `0 0 5px ${lyr.color}88` } : {}}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <span>{lyr.emoji}</span>
                          <span className={`font-semibold text-[11px] ${active ? "text-foreground" : "text-muted-foreground"}`}>
                            {lyr.label}
                          </span>
                          {lyr.source === "rainviewer" && !disabled && (
                            <span className="text-[8px] px-1 rounded bg-blue-500/20 text-blue-400">FREE</span>
                          )}
                          {lyr.needsOwm && !hasOwm && (
                            <span className="text-[8px] px-1 rounded bg-orange-500/20 text-orange-400">KEY</span>
                          )}
                          {lyr.id === "radar" && !rvRadarReady && (
                            <span className="text-[8px] text-muted-foreground">loading…</span>
                          )}
                        </div>
                        <div className="text-[9px] text-muted-foreground truncate">{lyr.sublabel}</div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setTooltip(showTip ? null : lyr.id);
                        }}
                        className="shrink-0 text-muted-foreground/40 hover:text-muted-foreground transition p-0.5"
                      >
                        <Info className="h-3 w-3" />
                      </button>
                    </button>

                    {showTip && (
                      <div className="mx-2 mb-1 rounded bg-card border border-aviation/20 px-2 py-1.5 text-[10px] text-muted-foreground leading-relaxed">
                        {mode === "aviation" && (
                          <span className="text-aviation font-semibold">Pilot: </span>
                        )}
                        {mode === "aviation"
                          ? lyr.pilotTip
                          : lyr.sublabel}
                        {lyr.needsOwm && !hasOwm && (
                          <button onClick={() => setSettings(true)} className="block mt-1 text-aviation hover:underline">
                            → Add OWM key in settings
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeWxCt > 0 && (
              <div className="border-t border-border px-3 py-1.5">
                <button onClick={onClearOverlays} className="text-[10px] text-muted-foreground hover:text-destructive transition">
                  Clear all overlays
                </button>
              </div>
            )}

            {!hasOwm && (
              <div className="border-t border-border px-3 py-2 text-[9px] text-muted-foreground leading-relaxed">
                Add a free OpenWeatherMap key to unlock 7 more weather layers.
                <button onClick={() => setSettings(true)} className="block text-aviation hover:underline mt-0.5">
                  Open settings →
                </button>
              </div>
            )}
          </div>
        )}
      </DraggablePanel>
    </>
  );
}
