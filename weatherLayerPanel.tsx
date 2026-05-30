"use client";
import { useState } from "react";
import { Layers, Map, ChevronDown, ChevronUp, Info, Settings, X, Eye, EyeOff } from "lucide-react";

// ── Map Styles ────────────────────────────────────────────────────────────────
export interface MapStyle {
  id: string;
  label: string;
  emoji: string;
  url: string;
  attribution: string;
  subdomains?: string[];
  needsKey?: "google" | "thunderforest";
  preview: string; // css gradient for thumbnail
}

export const MAP_STYLES: MapStyle[] = [
  {
    id: "carto-dark",
    label: "Dark",
    emoji: "🌑",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#0f172a,#1e293b)",
  },
  {
    id: "carto-voyager",
    label: "Voyager",
    emoji: "🗺",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#e2e8f0,#94a3b8)",
  },
  {
    id: "carto-positron",
    label: "Light",
    emoji: "☀️",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#f8fafc,#cbd5e1)",
  },
  {
    id: "esri-satellite",
    label: "Satellite",
    emoji: "🛰",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri",
    preview: "linear-gradient(135deg,#1a3a1a,#2d5a2d)",
  },
  {
    id: "esri-natgeo",
    label: "NatGeo",
    emoji: "🌍",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; NatGeo",
    preview: "linear-gradient(135deg,#d4edda,#a8d5b5)",
  },
  {
    id: "esri-topo",
    label: "Topo",
    emoji: "⛰",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri",
    preview: "linear-gradient(135deg,#c8b89a,#8fbc8f)",
  },
  {
    id: "openstreetmap",
    label: "Street",
    emoji: "🏙",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
    preview: "linear-gradient(135deg,#fff9c4,#fff176)",
  },
  {
    id: "otm",
    label: "Terrain",
    emoji: "🏔",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenTopoMap",
    preview: "linear-gradient(135deg,#a5d6a7,#66bb6a)",
  },
  {
    id: "stadia-outdoors",
    label: "Outdoors",
    emoji: "🌲",
    url: "https://tiles.stadiamaps.com/tiles/outdoors/{z}/{x}/{y}{r}.png",
    attribution: "&copy; Stadia Maps",
    preview: "linear-gradient(135deg,#b2dfdb,#80cbc4)",
  },
  {
    id: "stadia-alidade-dark",
    label: "Alidade",
    emoji: "🌃",
    url: "https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png",
    attribution: "&copy; Stadia Maps",
    preview: "linear-gradient(135deg,#1a1a2e,#16213e)",
  },
  {
    id: "google-roads",
    label: "Google",
    emoji: "🔵",
    url: "https://mt{s}.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google",
    needsKey: "google",
    preview: "linear-gradient(135deg,#e8f4f8,#bbdefb)",
  },
  {
    id: "google-satellite",
    label: "G.Sat",
    emoji: "🌐",
    url: "https://mt{s}.google.com/vt/lyrs=s&hl=en&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google",
    needsKey: "google",
    preview: "linear-gradient(135deg,#1b5e20,#2e7d32)",
  },
  {
    id: "google-hybrid",
    label: "G.Hybrid",
    emoji: "🌏",
    url: "https://mt{s}.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google",
    needsKey: "google",
    preview: "linear-gradient(135deg,#004d40,#00695c)",
  },
];

// ── Weather Overlays ──────────────────────────────────────────────────────────
export interface OverlayDef {
  id: string;
  emoji: string;
  label: string;
  sublabel: string;
  source: "rainviewer" | "owm";
  color: string;
  needsOwm?: boolean;
  pilotTip: string;
}

export const OVERLAYS: OverlayDef[] = [
  { id: "radar",    emoji: "🌧", label: "Live Radar",    sublabel: "Precip returns",      source: "rainviewer", color: "#3b82f6", pilotTip: "Active precip, CB cells, avoid red/purple areas" },
  { id: "satellite",emoji: "🛰", label: "IR Satellite",  sublabel: "Infrared cloud tops",  source: "rainviewer", color: "#8b5cf6", pilotTip: "Cold tops = high clouds = possible CB towers" },
  { id: "wind",     emoji: "💨", label: "Wind",          sublabel: "Surface wind flow",    source: "owm",        color: "#22d3ee", needsOwm: true, pilotTip: "Surface wind direction & speed for T/O and landing" },
  { id: "temp",     emoji: "🌡", label: "Temperature",   sublabel: "Surface air temp °C",  source: "owm",        color: "#f97316", needsOwm: true, pilotTip: "ISA deviation, density altitude, icing risk check" },
  { id: "clouds",   emoji: "☁", label: "Cloud Cover",   sublabel: "Total cloud fraction", source: "owm",        color: "#94a3b8", needsOwm: true, pilotTip: "VFR ceiling, VMC vs IMC boundary assessment" },
  { id: "precip",   emoji: "🌦", label: "Precipitation", sublabel: "Rain & convective",    source: "owm",        color: "#06b6d4", needsOwm: true, pilotTip: "Rain intensity, go/no-go for VFR operations" },
  { id: "pressure", emoji: "📊", label: "Pressure",      sublabel: "Sea level hPa",        source: "owm",        color: "#a78bfa", needsOwm: true, pilotTip: "QNH setting, frontal systems, turbulence zones" },
  { id: "humidity", emoji: "💧", label: "Humidity",      sublabel: "Relative humidity %",  source: "owm",        color: "#34d399", needsOwm: true, pilotTip: "Fog & low vis risk, carburettor icing probability" },
  { id: "snow",     emoji: "❄", label: "Snow / Ice",    sublabel: "Snowfall & icing",     source: "owm",        color: "#bae6fd", needsOwm: true, pilotTip: "Structural icing risk, snow NOTAMs awareness" },
];

export type ActiveOverlays = Record<string, boolean>;

// ── Settings Modal ────────────────────────────────────────────────────────────
function SettingsModal({
  googleKey, owmKey,
  onSave, onClose,
}: {
  googleKey: string; owmKey: string;
  onSave: (g: string, o: string) => void;
  onClose: () => void;
}) {
  const [g, setG] = useState(googleKey);
  const [o, setO] = useState(owmKey);
  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-[380px] rounded-xl bg-panel border border-border shadow-2xl p-5 text-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Settings className="h-4 w-4 text-aviation" /> API Keys
          </div>
          <button onClick={onClose}><X className="h-4 w-4 text-muted-foreground hover:text-foreground" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Google Maps API Key <span className="text-[9px] normal-case opacity-60">(unlocks Google Roads, Satellite, Hybrid)</span>
            </label>
            <input value={g} onChange={e => setG(e.target.value)}
              placeholder="AIza…"
              className="w-full h-8 rounded bg-input border border-border px-2 font-mono text-[11px]" />
            <div className="text-[9px] text-muted-foreground mt-1">
              Get free key → <span className="text-aviation">console.cloud.google.com</span> → Maps JS API
            </div>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              OpenWeatherMap API Key <span className="text-[9px] normal-case opacity-60">(unlocks 7 weather overlays)</span>
            </label>
            <input value={o} onChange={e => setO(e.target.value)}
              placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full h-8 rounded bg-input border border-border px-2 font-mono text-[11px]" />
            <div className="text-[9px] text-muted-foreground mt-1">
              Get free key → <span className="text-aviation">openweathermap.org/api</span> → Free tier
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={onClose}
            className="flex-1 h-9 rounded bg-secondary text-muted-foreground text-xs hover:text-foreground transition">
            Cancel
          </button>
          <button onClick={() => { onSave(g, o); onClose(); }}
            className="flex-1 h-9 rounded bg-aviation text-slate-900 text-xs font-semibold hover:opacity-90 transition">
            Save keys
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────
interface Props {
  activeStyleId: string;
  onStyleChange: (style: MapStyle) => void;
  activeOverlays: ActiveOverlays;
  onToggleOverlay: (id: string) => void;
  googleKey: string;
  owmKey: string;
  onSaveKeys: (google: string, owm: string) => void;
  rvRadarReady: boolean;
  rvSatReady: boolean;
}

export default function WeatherLayerPanel({
  activeStyleId, onStyleChange,
  activeOverlays, onToggleOverlay,
  googleKey, owmKey, onSaveKeys,
  rvRadarReady, rvSatReady,
}: Props) {
  const [tab, setTab]               = useState<"map" | "wx">("map");
  const [collapsed, setCollapsed]   = useState(false);
  const [settingsOpen, setSettings] = useState(false);
  const [tooltip, setTooltip]       = useState<string | null>(null);

  const hasGoogle   = Boolean(googleKey);
  const hasOwm      = Boolean(owmKey);
  const activeWxCt  = Object.values(activeOverlays).filter(Boolean).length;

  if (collapsed) {
    return (
      <button
        onClick={() => setCollapsed(false)}
        className="absolute left-3 bottom-10 z-[1000] flex items-center gap-1.5 px-3 h-9 rounded-xl
                   bg-panel/95 border border-border backdrop-blur-md shadow-xl text-xs font-semibold
                   text-muted-foreground hover:text-foreground transition"
        style={{ pointerEvents: "all" }}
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
          googleKey={googleKey} owmKey={owmKey}
          onSave={onSaveKeys}
          onClose={() => setSettings(false)}
        />
      )}

      <div
        className="absolute left-3 bottom-10 z-[1000] w-56 rounded-xl border border-border
                   bg-panel/97 backdrop-blur-md shadow-2xl text-xs overflow-hidden"
        style={{ pointerEvents: "all" }}
      >
        {/* Header */}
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
            <button onClick={() => setSettings(true)}
              className="p-1 text-muted-foreground hover:text-foreground transition" title="API Keys">
              <Settings className="h-3 w-3" />
            </button>
            <button onClick={() => setCollapsed(true)}
              className="p-1 text-muted-foreground hover:text-foreground transition">
              <EyeOff className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          <button onClick={() => setTab("map")}
            className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-semibold transition flex items-center justify-center gap-1
              ${tab === "map" ? "text-aviation border-b-2 border-aviation" : "text-muted-foreground hover:text-foreground"}`}>
            <Map className="h-3 w-3" /> Map Style
          </button>
          <button onClick={() => setTab("wx")}
            className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-semibold transition flex items-center justify-center gap-1
              ${tab === "wx" ? "text-aviation border-b-2 border-aviation" : "text-muted-foreground hover:text-foreground"}`}>
            <Layers className="h-3 w-3" /> Weather
            {activeWxCt > 0 && <span className="text-aviation">({activeWxCt})</span>}
          </button>
        </div>

        {/* ── MAP STYLE TAB ── */}
        {tab === "map" && (
          <div className="p-2 max-h-72 overflow-y-auto panel-scroll">
            {/* Free styles */}
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              Free — no key needed
            </div>
            <div className="grid grid-cols-3 gap-1 mb-3">
              {MAP_STYLES.filter(s => !s.needsKey).map(s => (
                <button key={s.id} onClick={() => onStyleChange(s)}
                  title={s.label}
                  className={`relative rounded-lg overflow-hidden h-14 flex flex-col items-center justify-end pb-1 transition border-2
                    ${activeStyleId === s.id
                      ? "border-aviation shadow-[0_0_8px_rgba(34,211,238,0.4)]"
                      : "border-transparent hover:border-border"}`}
                  style={{ background: s.preview }}
                >
                  <span className="text-[14px]">{s.emoji}</span>
                  <span className="text-[8px] text-white font-semibold drop-shadow-md leading-none">{s.label}</span>
                  {activeStyleId === s.id && (
                    <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-aviation" />
                  )}
                </button>
              ))}
            </div>

            {/* Google styles */}
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground px-1 mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
                Google Maps
              </div>
              {!hasGoogle && (
                <button onClick={() => setSettings(true)}
                  className="text-[9px] text-aviation hover:underline">+ Add key</button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MAP_STYLES.filter(s => s.needsKey === "google").map(s => (
                <button key={s.id}
                  onClick={() => hasGoogle && onStyleChange(s)}
                  title={hasGoogle ? s.label : "Add Google API key in settings"}
                  className={`relative rounded-lg overflow-hidden h-14 flex flex-col items-center justify-end pb-1 transition border-2
                    ${!hasGoogle ? "opacity-40 cursor-not-allowed border-transparent" :
                      activeStyleId === s.id
                        ? "border-aviation shadow-[0_0_8px_rgba(34,211,238,0.4)]"
                        : "border-transparent hover:border-border"}`}
                  style={{ background: s.preview }}
                >
                  <span className="text-[14px]">{s.emoji}</span>
                  <span className="text-[8px] text-white font-semibold drop-shadow-md leading-none">{s.label}</span>
                  {!hasGoogle && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-[8px] bg-black/60 text-white px-1 rounded">🔑 key</span>
                    </div>
                  )}
                  {activeStyleId === s.id && hasGoogle && (
                    <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-aviation" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── WEATHER OVERLAYS TAB ── */}
        {tab === "wx" && (
          <div className="max-h-72 overflow-y-auto panel-scroll">
            {/* Source legend */}
            <div className="flex gap-3 px-3 py-1.5 border-b border-border/40 text-[9px] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-blue-400" />RainViewer — free</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-orange-400" />OWM — free key</span>
            </div>

            <div className="p-1.5 space-y-0.5">
              {OVERLAYS.map(lyr => {
                const disabled  = (lyr.needsOwm && !hasOwm) ||
                                  (lyr.id === "radar" && !rvRadarReady) ||
                                  (lyr.id === "satellite" && !rvSatReady);
                const active    = activeOverlays[lyr.id] && !disabled;
                const showTip   = tooltip === lyr.id;

                return (
                  <div key={lyr.id}>
                    <button
                      onClick={() => !disabled && onToggleOverlay(lyr.id)}
                      disabled={disabled}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition text-left
                        ${active ? "bg-card border border-aviation/30" : "hover:bg-secondary/40 border border-transparent"}
                        ${disabled ? "opacity-35 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      {/* Dot indicator */}
                      <div className={`shrink-0 w-2.5 h-2.5 rounded-full border-2 transition-all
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
                          {(lyr.id === "radar" && !rvRadarReady) && (
                            <span className="text-[8px] text-muted-foreground">loading…</span>
                          )}
                        </div>
                        <div className="text-[9px] text-muted-foreground truncate">{lyr.sublabel}</div>
                      </div>
                      {/* Info toggle */}
                      <button
                        onClick={e => { e.stopPropagation(); setTooltip(showTip ? null : lyr.id); }}
                        className="shrink-0 text-muted-foreground/40 hover:text-muted-foreground transition p-0.5"
                      >
                        <Info className="h-3 w-3" />
                      </button>
                    </button>

                    {showTip && (
                      <div className="mx-2 mb-1 rounded bg-card border border-aviation/20 px-2 py-1.5 text-[10px] text-muted-foreground leading-relaxed">
                        <span className="text-aviation font-semibold">Pilot: </span>{lyr.pilotTip}
                        {lyr.needsOwm && !hasOwm && (
                          <button onClick={() => setSettings(true)}
                            className="block mt-1 text-aviation hover:underline">
                            → Add OWM key in settings
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Clear all */}
            {activeWxCt > 0 && (
              <div className="border-t border-border px-3 py-1.5">
                <button
                  onClick={() => OVERLAYS.forEach(l => activeOverlays[l.id] && onToggleOverlay(l.id))}
                  className="text-[10px] text-muted-foreground hover:text-destructive transition"
                >
                  Clear all overlays
                </button>
              </div>
            )}

            {!hasOwm && (
              <div className="border-t border-border px-3 py-2 text-[9px] text-muted-foreground leading-relaxed">
                💡 Add free <span className="text-aviation">OpenWeatherMap</span> key to unlock 7 more layers
                <button onClick={() => setSettings(true)} className="block text-aviation hover:underline mt-0.5">
                  Open settings →
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
