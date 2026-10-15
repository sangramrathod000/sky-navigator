export type MapStyleKind = "raster" | "vector";

export type MapStyleGroup = "raster" | "vector" | "google" | "custom";

export interface MapStyle {
  id: string;
  label: string;
  emoji: string;
  kind: MapStyleKind;
  group: MapStyleGroup;
  url: string;
  attribution: string;
  subdomains?: string[];
  needsKey?: "google" | "custom";
  preview: string;
}

export const DEFAULT_MAP_STYLE_ID = "esri-topo";

const CARTO_SUBDOMAINS = ["a", "b", "c", "d"];
const OSM_SUBDOMAINS = ["a", "b", "c"];

export const MAP_STYLES: MapStyle[] = [
  {
    id: "carto-voyager",
    label: "Voyager",
    emoji: "🗺",
    kind: "raster",
    group: "raster",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO (Key required)",
    subdomains: CARTO_SUBDOMAINS,
    needsKey: "custom",
    preview: "linear-gradient(135deg,#e2e8f0,#94a3b8)",
  },
  {
    id: "carto-positron",
    label: "Light",
    emoji: "☀️",
    kind: "raster",
    group: "raster",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO (Key required)",
    subdomains: CARTO_SUBDOMAINS,
    needsKey: "custom",
    preview: "linear-gradient(135deg,#f8fafc,#cbd5e1)",
  },
  {
    id: "openstreetmap",
    label: "Street",
    emoji: "🏙",
    kind: "raster",
    group: "raster",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
    subdomains: OSM_SUBDOMAINS,
    preview: "linear-gradient(135deg,#fff9c4,#fff176)",
  },
  {
    id: "otm",
    label: "Terrain",
    emoji: "🏔",
    kind: "raster",
    group: "raster",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenTopoMap",
    subdomains: OSM_SUBDOMAINS,
    preview: "linear-gradient(135deg,#a5d6a7,#66bb6a)",
  },
  {
    id: "esri-satellite",
    label: "Satellite",
    emoji: "🛰",
    kind: "raster",
    group: "raster",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri",
    preview: "linear-gradient(135deg,#1a3a1a,#2d5a2d)",
  },
  {
    id: "esri-natgeo",
    label: "NatGeo",
    emoji: "🌍",
    kind: "raster",
    group: "raster",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; NatGeo",
    preview: "linear-gradient(135deg,#d4edda,#a8d5b5)",
  },
  {
    id: "esri-topo",
    label: "Topo",
    emoji: "⛰",
    kind: "raster",
    group: "raster",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri",
    preview: "linear-gradient(135deg,#c8b89a,#8fbc8f)",
  },
  {
    id: "carto-dark",
    label: "Dark",
    emoji: "🌑",
    kind: "raster",
    group: "raster",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OSM &copy; CARTO (Key required)",
    subdomains: CARTO_SUBDOMAINS,
    needsKey: "custom",
    preview: "linear-gradient(135deg,#0f172a,#1e293b)",
  },
  {
    id: "openfreemap-liberty",
    label: "Liberty",
    emoji: "🎨",
    kind: "vector",
    group: "vector",
    url: "https://tiles.openfreemap.org/styles/liberty",
    attribution: "&copy; OpenFreeMap &copy; OSM",
    preview: "linear-gradient(135deg,#dbeafe,#93c5fd)",
  },
  {
    id: "openfreemap-bright",
    label: "Bright GL",
    emoji: "✨",
    kind: "vector",
    group: "vector",
    url: "https://tiles.openfreemap.org/styles/bright",
    attribution: "&copy; OpenFreeMap &copy; OSM",
    preview: "linear-gradient(135deg,#fef3c7,#fde68a)",
  },
  {
    id: "carto-voyager-gl",
    label: "Voyager GL",
    emoji: "🧭",
    kind: "vector",
    group: "vector",
    url: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#cbd5e1,#64748b)",
  },
  {
    id: "carto-positron-gl",
    label: "Light GL",
    emoji: "💡",
    kind: "vector",
    group: "vector",
    url: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#f1f5f9,#e2e8f0)",
  },
  {
    id: "carto-dark-gl",
    label: "Dark GL",
    emoji: "🌃",
    kind: "vector",
    group: "vector",
    url: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    attribution: "&copy; OSM &copy; CARTO",
    preview: "linear-gradient(135deg,#1e293b,#0f172a)",
  },
  {
    id: "maplibre-demo",
    label: "Demo GL",
    emoji: "🧪",
    kind: "vector",
    group: "vector",
    url: "https://demotiles.maplibre.org/style.json",
    attribution: "&copy; MapLibre",
    preview: "linear-gradient(135deg,#6366f1,#8b5cf6)",
  },
  {
    id: "google-roads",
    label: "Google",
    emoji: "🔵",
    kind: "raster",
    group: "google",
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
    kind: "raster",
    group: "google",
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
    kind: "raster",
    group: "google",
    url: "https://mt{s}.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google",
    needsKey: "google",
    preview: "linear-gradient(135deg,#004d40,#00695c)",
  },
  {
    id: "custom-maplibre",
    label: "Custom",
    emoji: "⚙️",
    kind: "vector",
    group: "custom",
    url: "",
    attribution: "&copy; Custom MapLibre style",
    needsKey: "custom",
    preview: "linear-gradient(135deg,#0891b2,#06b6d4)",
  },
];

export function getMapStyleById(id: string): MapStyle {
  return MAP_STYLES.find((s) => s.id === id) ?? MAP_STYLES.find((s) => s.id === DEFAULT_MAP_STYLE_ID)!;
}

export function resolveMapStyleUrl(
  style: MapStyle,
  keys: { googleMapsApiKey?: string; maplibreStyleUrl?: string },
): string | null {
  if (style.needsKey === "google") {
    // Google raster tiles require the key in the URL; never expose user keys there.
    return null;
  }
  if (style.needsKey === "custom") {
    const url = keys.maplibreStyleUrl?.trim();
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:") return null;
      if (parsed.search) return null;
      return url;
    } catch {
      return null;
    }
  }
  return style.url;
}

export function isMapStyleAvailable(
  style: MapStyle,
  keys: { googleMapsApiKey?: string; maplibreStyleUrl?: string },
): boolean {
  return resolveMapStyleUrl(style, keys) !== null;
}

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
  { id: "radar", emoji: "🌧", label: "Live Radar", sublabel: "Precip returns", source: "rainviewer", color: "#3b82f6", pilotTip: "Active precip, CB cells, avoid red/purple areas" },
  { id: "satellite", emoji: "🛰", label: "IR Satellite", sublabel: "Infrared cloud tops", source: "rainviewer", color: "#8b5cf6", pilotTip: "Cold tops = high clouds = possible CB towers" },
  { id: "wind", emoji: "💨", label: "Wind", sublabel: "Surface wind flow", source: "owm", color: "#22d3ee", needsOwm: true, pilotTip: "Surface wind direction & speed for T/O and landing" },
  { id: "temp", emoji: "🌡", label: "Temperature", sublabel: "Surface air temp °C", source: "owm", color: "#f97316", needsOwm: true, pilotTip: "ISA deviation, density altitude, icing risk check" },
  { id: "clouds", emoji: "☁", label: "Cloud Cover", sublabel: "Total cloud fraction", source: "owm", color: "#94a3b8", needsOwm: true, pilotTip: "VFR ceiling, VMC vs IMC boundary assessment" },
  { id: "precip", emoji: "🌦", label: "Precipitation", sublabel: "Rain & convective", source: "owm", color: "#06b6d4", needsOwm: true, pilotTip: "Rain intensity, go/no-go for VFR operations" },
  { id: "pressure", emoji: "📊", label: "Pressure", sublabel: "Sea level hPa", source: "owm", color: "#a78bfa", needsOwm: true, pilotTip: "QNH setting, frontal systems, turbulence zones" },
  { id: "humidity", emoji: "💧", label: "Humidity", sublabel: "Relative humidity %", source: "owm", color: "#34d399", needsOwm: true, pilotTip: "Fog & low vis risk, carburettor icing probability" },
  { id: "snow", emoji: "❄", label: "Snow / Ice", sublabel: "Snowfall & icing", source: "owm", color: "#bae6fd", needsOwm: true, pilotTip: "Structural icing risk, snow NOTAMs awareness" },
];

export type ActiveOverlays = Record<string, boolean>;
