import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useApiKeysEditor, type UserApiKeys } from "@/lib/settings/apiKeys";
import { saveOpenAipKeyToServer } from "@/lib/weather/aviation.functions";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Check,
  Trash2,
  ShieldCheck,
  KeyRound,
  Settings as SettingsIcon,
  Gauge,
  History,
  Calendar,
  Edit2,
  Compass,
  MapPin,
} from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import { useHudParams, HUD_PARAM_META, type HudParamKey } from "@/lib/weather/hudParams";
import { listTracks, deleteTrack, clearTracks, renameTrack, type FlightTrack } from "@/lib/weather/tracks";
import { toast } from "sonner";
import DataPanel from "@/components/native/DataPanel";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Trilok Settings — Units & Flight Display" },
      { name: "description", content: "Configure measurement units and private API keys for IMD, Google Maps, and WAQI." },
      { property: "og:title", content: "Trilok Settings — Units & Flight Display" },
      { property: "og:description", content: "Manage measurement units, flight display preferences and weather service keys." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

interface KeyFieldDef {
  id: keyof UserApiKeys;
  label: string;
  description: string;
  helpUrl?: string;
  helpLabel?: string;
  placeholder?: string;
  pairWith?: keyof UserApiKeys;
  pairLabel?: string;
  pairPlaceholder?: string;
  feature: string;
  fallback: string;
  category: "weather" | "map" | "aviation";
}

const FIELDS: KeyFieldDef[] = [
  {
    id: "imdApiKey",
    label: "IMD API key",
    description:
      "Your private India Meteorological Department API key. When set, alerts come from the IMD API instead of the public RSS feed.",
    helpUrl: "https://mausam.imd.gov.in/",
    helpLabel: "IMD portal",
    placeholder: "Paste your IMD key",
    pairWith: "imdApiBaseUrl",
    pairLabel: "IMD API base URL (optional)",
    pairPlaceholder: "https://api.imd.gov.in/v1/warnings",
    feature: "Weather alerts & warnings",
    fallback: "Public IMD RSS feed",
    category: "weather",
  },
  {
    id: "googleMapsApiKey",
    label: "Google Maps API key",
    description:
      "Used for richer place search (Geocoding) and Google map tiles. When unset, the app uses OpenStreetMap + Nominatim.",
    helpUrl: "https://console.cloud.google.com/google/maps-apis/credentials",
    helpLabel: "Google Cloud Console",
    placeholder: "AIza…",
    feature: "Search & map tiles",
    fallback: "Nominatim + CARTO Voyager tiles",
    category: "map",
  },
  {
    id: "waqiToken",
    label: "WAQI token (optional)",
    description:
      "World Air Quality Index token. When set, AQI data comes from WAQI instead of Open-Meteo's air quality model.",
    helpUrl: "https://aqicn.org/data-platform/token/",
    helpLabel: "Get a free token",
    placeholder: "Paste your WAQI token",
    feature: "Air quality (AQI)",
    fallback: "Open-Meteo AQI",
    category: "weather",
  },
  {
    id: "owmApiKey",
    label: "OpenWeatherMap key",
    description:
      "Free OWM API key unlocks Windy-style overlay tiles on the map: wind, temperature, pressure, clouds, precipitation. RainViewer radar works without any key.",
    helpUrl: "https://home.openweathermap.org/api_keys",
    helpLabel: "Get a free key",
    placeholder: "32-char OWM key",
    feature: "Map weather overlays",
    fallback: "RainViewer radar only",
    category: "weather",
  },
  {
    id: "maplibreStyleUrl",
    label: "MapLibre / Martin style URL",
    description:
      "Optional style.json URL from a Martin tile server or any MapLibre-compatible host. Unlocks the Custom map style with GPU vector rendering and 3D buildings.",
    helpUrl: "https://maplibre.org/martin/",
    helpLabel: "Martin tile server",
    placeholder: "https://your-server/styles/basic/style.json",
    feature: "Custom vector map",
    fallback: "Built-in open source styles",
    category: "map",
  },
  {
    id: "avwxToken",
    label: "AVWX.rest Token",
    description:
      "Your private AVWX.rest API token. Unlocks decoded airport METARs and station coordinates directly from the premier aviation weather platform.",
    helpUrl: "https://avwx.rest/",
    helpLabel: "Get a free AVWX token",
    placeholder: "Paste your AVWX token",
    feature: "AVWX METAR data",
    fallback: "NOAA Aviation Weather / Open-Meteo fallback",
    category: "aviation",
  },
  {
    id: "checkwxApiKey",
    label: "CheckWX API Key",
    description:
      "Your private CheckWX developer API key. Unlocks highly fast, globally cached decoded METAR feeds directly in the briefing suite.",
    helpUrl: "https://www.checkwx.com/",
    helpLabel: "Get a free CheckWX key",
    placeholder: "Paste your CheckWX API key",
    feature: "CheckWX METAR data",
    fallback: "NOAA Aviation Weather / Open-Meteo fallback",
    category: "aviation",
  },
  {
    id: "rapidApiKey",
    label: "AeroDataBox RapidAPI Key",
    description:
      "Your RapidAPI key for the AeroDataBox API endpoint. Unlocks rich METAR forecasts, flight categorization, and airport telemetry.",
    helpUrl: "https://rapidapi.com/aero-data-box-aero-data-box-default/api/aerodatabox/",
    helpLabel: "Get a free RapidAPI key",
    placeholder: "Paste your RapidAPI key",
    feature: "AeroDataBox METAR data",
    fallback: "NOAA Aviation Weather / Open-Meteo fallback",
    category: "aviation",
  },
  {
    id: "openaipKey",
    label: "OpenAIP API Key",
    description:
      "Your private OpenAIP Core API key. Unlocks real-time aviation obstacle detection along your active route and syncs it with the server's .env file.",
    helpUrl: "https://www.openaip.net/",
    helpLabel: "Get an OpenAIP key",
    placeholder: "Paste your OpenAIP key",
    feature: "Obstruction Detection & Overlays",
    fallback: "No obstacles rendering",
    category: "aviation",
  },
];


function GibsConfigCard({
  keys,
  update,
  disabled = false,
}: {
  keys: UserApiKeys;
  update: (patch: UserApiKeys) => void;
  disabled?: boolean;
}) {
  const [sat, setSat] = useState<"terra" | "aqua" | "viirs">(keys.gibsSatellite ?? "terra");
  const [dateMode, setDateMode] = useState<"live" | "custom">(keys.gibsDate ? "custom" : "live");
  const [dateVal, setDateVal] = useState(keys.gibsDate ?? "");
  const [baseUrl, setBaseUrl] = useState(keys.gibsBaseUrl ?? "");
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setSat(keys.gibsSatellite ?? "terra");
    setDateMode(keys.gibsDate ? "custom" : "live");
    setDateVal(keys.gibsDate ?? "");
    setBaseUrl(keys.gibsBaseUrl ?? "");
  }, [keys.gibsSatellite, keys.gibsDate, keys.gibsBaseUrl]);

  const dirty =
    sat !== (keys.gibsSatellite ?? "terra") ||
    dateMode !== (keys.gibsDate ? "custom" : "live") ||
    (dateMode === "custom" && dateVal !== (keys.gibsDate ?? "")) ||
    baseUrl !== (keys.gibsBaseUrl ?? "");

  const handleSave = () => {
    update({
      gibsSatellite: sat,
      gibsDate: dateMode === "custom" ? dateVal : "",
      gibsBaseUrl: baseUrl,
    });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1500);
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 mb-2">
        <h3 className="text-sm font-semibold">🛰️ NASA GIBS Satellite Imagery Config</h3>
        <span className="text-[10px] font-num uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
          Open Access
        </span>
      </div>
      <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
        Configure preferred satellite platforms and capture dates for NASA's Global Imagery Browse Services (GIBS). This service provides live, high-resolution daily overlays with zero API keys required.
      </p>

      <div className="space-y-3">
        <div>
          <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Satellite Platform
          </label>
          <select
            value={sat}
            onChange={(e) => setSat(e.target.value as any)}
            className="w-full mt-1 h-9 rounded-md bg-input border border-border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring font-medium"
          >
            <option value="terra">🌍 MODIS Terra (Default - Broad Morning Coverage)</option>
            <option value="aqua">🌊 MODIS Aqua (Afternoon Swath)</option>
            <option value="viirs">⚡ Suomi NPP VIIRS (Ultra-High Resolution 375m)</option>
          </select>
        </div>

        <div>
          <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            Capture Date
          </label>
          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={() => {
                setDateMode("live");
                setDateVal("");
              }}
              className={`flex-1 h-8 rounded text-xs font-semibold border transition ${dateMode === "live"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                }`}
            >
              Live / Today's Latest
            </button>
            <button
              type="button"
              onClick={() => setDateMode("custom")}
              className={`flex-1 h-8 rounded text-xs font-semibold border transition ${dateMode === "custom"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                }`}
            >
              Historical Date
            </button>
          </div>
          {dateMode === "custom" && (
            <input
              type="date"
              value={dateVal}
              onChange={(e) => setDateVal(e.target.value)}
              className="w-full mt-2 h-9 px-3 rounded-md bg-input border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          )}
        </div>

        <div>
          <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            NASA GIBS Base WMTS URL (Optional)
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/"
            className="w-full mt-1 h-9 px-3 rounded-md bg-input border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <span className="text-[9px] text-muted-foreground block mt-1 leading-relaxed">
            Default: <code>https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/</code>. Leave blank to use standard NASA CDN.
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-4">
        <button
          onClick={handleSave}
          disabled={!dirty || disabled}
          className="flex items-center gap-1.5 px-3 h-8 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition disabled:opacity-40"
        >
          {justSaved ? <Check className="h-3.5 w-3.5" /> : null}
          {justSaved ? "Saved" : "Save changes"}
        </button>
      </div>
    </div>
  );
}


function SettingsPage() {
  const router = useRouter();
  const { keys, ready, update, clearOne, clearAll } = useApiKeysEditor();
  const { units, updateUnits } = useMeasurementUnits();
  const [hudParams, setHudParams] = useHudParams();
  const [activeTab, setActiveTab] = useState<"units" | "hud" | "api" | "maps" | "tracks" | "data">("units");
  const [tracks, setTracks] = useState<FlightTrack[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      let fallback = "/aviation";
      try {
        const saved = localStorage.getItem("trilok.lastMode");
        if (saved === "ground" || saved === "aviation" || saved === "marine") {
          fallback = `/${saved}`;
        }
      } catch { }
      router.navigate({ to: fallback as any });
    }
  };

  const refreshTracks = () => {
    if (typeof window !== "undefined") {
      setTracks(listTracks());
    }
  };

  useEffect(() => {
    refreshTracks();
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-3 px-4 h-[calc(3.5rem+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] border-b border-border bg-panel backdrop-blur-md">
        <button
          type="button"
          onClick={handleBack}
          className="flex items-center gap-1.5 px-2 py-1 rounded text-sm text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="flex items-center gap-2 ml-2">
          <SettingsIcon className="h-4 w-4 text-primary animate-pulse" />
          <h1 className="text-sm font-semibold tracking-tight">System Settings & Preferences</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-8">

        {/* Navigation Tabs */}
        <div className="flex border-b border-border gap-1 overflow-x-auto pb-px scrollbar-none">
          <button
            onClick={() => setActiveTab("units")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "units"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            📏 General Units
          </button>
          <button
            onClick={() => setActiveTab("hud")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "hud"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            ✈️ In-Flight HUD
          </button>
          <button
            onClick={() => setActiveTab("api")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "api"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            🔑 API Credentials
          </button>
          <button
            onClick={() => setActiveTab("maps")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "maps"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            🗺️ Maps & Layers
          </button>
          <button
            onClick={() => setActiveTab("tracks")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "tracks"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            📂 Flight History
          </button>
          <button
            onClick={() => setActiveTab("data")}
            className={`px-4 py-2.5 text-xs uppercase tracking-wider font-semibold transition border-b-2 shrink-0 ${activeTab === "data"
                ? "text-primary border-primary font-bold"
                : "text-muted-foreground border-transparent hover:text-foreground hover:border-muted-foreground/30"
              }`}
          >
            💾 Data & Permissions
          </button>
        </div>

        {/* Tab content area */}
        <div className="mt-4">
          {activeTab === "units" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* SECTION 1: MEASUREMENT UNITS */}
              <section className="space-y-4">
                <div>
                  <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-bold mb-1">Global Measurement Units</h2>
                  <p className="text-xs text-muted-foreground">
                    Configure your preferred unit of measurements. These values apply reactively across aviation flight instruments, ground tracks, and marine logs.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  {/* Height & Altitude */}
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
                    <div>
                      <h3 className="text-sm font-semibold">Altitude & Elevation</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Used for flight levels, vertical speed, and terrain clearances.</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => updateUnits({ height: "ft" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.height === "ft"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Feet (ft)
                      </button>
                      <button
                        onClick={() => updateUnits({ height: "m" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.height === "m"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Meters (m)
                      </button>
                    </div>
                  </div>

                  {/* Fuel & Liquid Quantity */}
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
                    <div>
                      <h3 className="text-sm font-semibold">Fuel & Capacity</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Used for remaining fuel quantities, tank capacities, and consumption rates.</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => updateUnits({ fuel: "gal" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.fuel === "gal"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Gallons (gal)
                      </button>
                      <button
                        onClick={() => updateUnits({ fuel: "ltr" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.fuel === "ltr"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Liters (ltr)
                      </button>
                      <button
                        onClick={() => updateUnits({ fuel: "kg" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.fuel === "kg"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Kilograms (kg)
                      </button>
                    </div>
                  </div>

                  {/* Speed & Velocity */}
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
                    <div>
                      <h3 className="text-sm font-semibold">Speed & Wind Velocity</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Used for speedometer tape, circular dials, wind indicators, and track speeds.</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => updateUnits({ speed: "kts" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.speed === "kts"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Knots (kts)
                      </button>
                      <button
                        onClick={() => updateUnits({ speed: "kmh" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.speed === "kmh"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        km/h
                      </button>
                      <button
                        onClick={() => updateUnits({ speed: "mph" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.speed === "mph"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        mph
                      </button>
                    </div>
                  </div>

                  {/* Mass & Weight */}
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
                    <div>
                      <h3 className="text-sm font-semibold">Weight & Balance Mass</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Used for Max Takeoff Weights (MTOW) and All Up Weights (AUW) calculations.</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => updateUnits({ weight: "lbs" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.weight === "lbs"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Pounds (lbs)
                      </button>
                      <button
                        onClick={() => updateUnits({ weight: "kg" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.weight === "kg"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Kilograms (kg)
                      </button>
                    </div>
                  </div>

                  {/* Temperature scale */}
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
                    <div>
                      <h3 className="text-sm font-semibold">Temperature scale</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Used for METAR, weather indicators, and deck temp readings.</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => updateUnits({ temp: "C" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.temp === "C"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Celsius (°C)
                      </button>
                      <button
                        onClick={() => updateUnits({ temp: "F" })}
                        className={`flex-1 h-8 rounded-md text-xs font-semibold border transition ${units.temp === "F"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        Fahrenheit (°F)
                      </button>
                    </div>
                  </div>

                </div>
              </section>
            </div>
          )}

          {activeTab === "hud" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* SECTION 1B: IN-FLIGHT DISPLAY */}
              <section className="space-y-4">
                <div>
                  <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-bold mb-1 flex items-center gap-2">
                    <Gauge className="h-3.5 w-3.5 text-primary" /> In-Flight Display
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Choose which parameter groups appear in the bottom strip while flying (simulator or actual flight). The strip is collapsible to a chip.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(Object.keys(HUD_PARAM_META) as HudParamKey[]).map((k) => {
                    const meta = HUD_PARAM_META[k];
                    const active = hudParams[k];
                    return (
                      <button
                        key={k}
                        onClick={() => setHudParams({ [k]: !active })}
                        className={`text-left rounded-lg border p-3 transition ${active
                            ? "bg-primary/10 border-primary/50"
                            : "bg-card border-border hover:border-muted-foreground/40"
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold">{meta.label}</span>
                          <span
                            className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-full ${active
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground"
                              }`}
                          >
                            {active ? "On" : "Off"}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">{meta.description}</p>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === "api" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* SECTION 2: WEATHER DATA APIS */}
              <section className="space-y-4">
                <div className="border-b border-border pb-2">
                  <h2 className="text-sm font-bold text-primary flex items-center gap-1.5">
                    🌤️ Weather Data APIs
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Optional provider keys are used only by supported client-direct HTTPS requests. Credentials stay off application-server URLs.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                  <span>Android saves keys in app-private Preferences, which is not a hardware-backed secret vault. Browser builds keep keys in memory only. Providers may log requests.</span>
                  <button
                    type="button"
                    onClick={() => { if (ready && window.confirm("Clear all saved provider keys and settings?")) clearAll(); }}
                    disabled={!ready}
                    className="shrink-0 rounded border border-destructive/40 px-2.5 py-1.5 text-destructive hover:bg-destructive/10"
                  >
                    Clear all keys
                  </button>
                </div>

                <div className="space-y-4">
                  {FIELDS.filter(f => f.category === "weather").map((f) => (
                    <KeyCard
                      key={f.id}
                      field={f}
                      value={keys[f.id] ?? ""}
                      pairValue={f.pairWith ? keys[f.pairWith] ?? "" : ""}
                      disabled={!ready}
                      onSave={(v, pairV) => {
                        const patch: UserApiKeys = { [f.id]: v } as UserApiKeys;
                        if (f.pairWith) (patch as any)[f.pairWith] = pairV;
                        update(patch);
                      }}
                      onClear={() => {
                        clearOne(f.id);
                        if (f.pairWith) clearOne(f.pairWith);
                      }}
                    />
                  ))}
                </div>
              </section>

              {/* SECTION 4: AVIATION DATA APIS */}
              <section className="space-y-4">
                <div className="border-b border-border pb-2">
                  <h2 className="text-sm font-bold text-primary flex items-center gap-1.5">
                    ✈️ Aviation Data APIs
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure authentic international aviation weather feeds, decoded METAR streams, and preferred data providers.
                  </p>
                </div>

                {/* Preferred Provider Selection Dropdown */}
                <div className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <h3 className="text-sm font-semibold">Preferred Aviation Data Provider</h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        Select which authentic global network provides METAR observations. NOAA is free and doesn't require any key.
                      </p>
                    </div>
                  </div>
                  <select
                    value={keys.aviationProvider ?? "noaa"}
                    onChange={(e) => update({ aviationProvider: e.target.value as any })}
                    disabled={!ready}
                    className="w-full h-9 rounded-md bg-input border border-border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring font-medium"
                  >
                    <option value="noaa">🇺🇸 NOAA Aviation Weather (Free, Default)</option>
                    <option value="avwx">✈️ AVWX.rest API (Requires AVWX token)</option>
                    <option value="checkwx">🌦️ CheckWX API (Requires CheckWX key)</option>
                    <option value="aerodatabox">📦 AeroDataBox API (Requires RapidAPI key)</option>
                  </select>
                </div>

                <div className="space-y-4">
                  {FIELDS.filter(f => f.category === "aviation").map((f) => (
                    <KeyCard
                      key={f.id}
                      field={f}
                      value={keys[f.id] ?? ""}
                      pairValue={f.pairWith ? keys[f.pairWith] ?? "" : ""}
                      disabled={!ready}
                      onSave={async (v, pairV) => {
                        const patch: UserApiKeys = { [f.id]: v } as UserApiKeys;
                        if (f.pairWith) (patch as any)[f.pairWith] = pairV;
                        update(patch);

                        if (f.id === "openaipKey") {
                          try {
                            const res = await saveOpenAipKeyToServer({ data: v });
                            if (res?.success) {
                              toast.success("Successfully synced API key with server .env file!");
                            }
                          } catch (err: any) {
                            console.error(err);
                            toast.error(`Key saved locally, but failed to write to server .env: ${err.message}`);
                          }
                        }
                      }}
                      onClear={async () => {
                        clearOne(f.id);
                        if (f.pairWith) clearOne(f.pairWith);

                        if (f.id === "openaipKey") {
                          try {
                            await saveOpenAipKeyToServer({ data: "" });
                            toast.success("Removed API key from server .env file!");
                          } catch (err: any) {
                            console.error(err);
                          }
                        }
                      }}
                    />
                  ))}
                </div>
              </section>

              {/* Client data source configuration status */}
              <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
                <h3 className="text-xs uppercase tracking-widest text-muted-foreground mb-3 font-semibold">Configured Client Data Sources</h3>
                <div className="space-y-2">
                  {FIELDS.map((f) => {
                    const active = Boolean(keys[f.id]);
                    return (
                      <div key={f.id} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{f.feature}</span>
                        <span
                          className={`font-num text-[10px] px-2.5 py-0.5 rounded-full border ${active
                              ? "bg-primary/15 border-primary/40 text-primary font-semibold"
                              : "bg-secondary border-border text-muted-foreground"
                            }`}
                        >
                          {active ? `Private (${f.label.split(" ")[0]})` : f.fallback}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="flex items-start gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                <p>
                  Provider calls run directly from this device over HTTPS; this app does not forward credentials through an application server. Android uses app-private Preferences, not encrypted Keystore storage. Browser builds keep credentials in memory only. Providers may log requests.
                </p>
              </section>
            </div>
          )}

          {activeTab === "maps" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* SECTION 3: MAPS & VISUAL APIS */}
              <section className="space-y-4">
                <div className="border-b border-border pb-2">
                  <h2 className="text-sm font-bold text-primary flex items-center gap-1.5">
                    🗺️ Maps & Visual APIs
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure premium geocoding servers, Google Maps map tiles, and custom vector styles with GPU 3D buildings.
                  </p>
                </div>

                <div className="space-y-4">
                  {FIELDS.filter(f => f.category === "map").map((f) => (
                    <KeyCard
                      key={f.id}
                      field={f}
                      value={keys[f.id] ?? ""}
                      pairValue={f.pairWith ? keys[f.pairWith] ?? "" : ""}
                      onSave={(v, pairV) => {
                        const patch: UserApiKeys = { [f.id]: v } as UserApiKeys;
                        if (f.pairWith) (patch as any)[f.pairWith] = pairV;
                        update(patch);
                      }}
                      onClear={() => {
                        clearOne(f.id);
                        if (f.pairWith) clearOne(f.pairWith);
                      }}
                    />
                  ))}
                  <GibsConfigCard keys={keys} update={update} disabled={!ready} />
                </div>
              </section>
            </div>
          )}

          {activeTab === "tracks" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* SECTION 4: FLIGHT HISTORY LOGBOOK */}
              <section className="space-y-4">
                <div className="border-b border-border pb-2 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-primary flex items-center gap-1.5">
                      📂 Saved Flight History Logs
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      View, rename, and manage your en-route flight breadcrumbs logs saved in local storage.
                    </p>
                  </div>
                  {tracks.length > 0 && (
                    <button
                      onClick={() => {
                        if (confirm("🚨 WARNING: Are you sure you want to delete all flight history? This cannot be undone.")) {
                          clearTracks();
                          setTracks([]);
                          toast.success("All flight history cleared");
                        }
                      }}
                      className="px-3 h-8 rounded-md bg-destructive text-destructive-foreground text-xs font-semibold hover:bg-destructive/90 transition"
                    >
                      Clear All History
                    </button>
                  )}
                </div>

                {tracks.length === 0 ? (
                  <div className="rounded-lg border border-border bg-card p-8 text-center flex flex-col items-center justify-center">
                    <History className="h-8 w-8 text-muted-foreground opacity-60 mb-2" />
                    <h3 className="text-sm font-semibold">No Flight History Found</h3>
                    <p className="text-xs text-muted-foreground mt-1 max-w-sm leading-relaxed">
                      Coordinates are automatically logged as breadcrumbs when simulation or actual flight modes are running.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tracks.map((track) => {
                      const isEditing = editingId === track.id;
                      return (
                        <div
                          key={track.id}
                          className="rounded-lg border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm hover:border-primary/30 transition"
                        >
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-2 max-w-md">
                                <input
                                  type="text"
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      if (!editingName.trim()) return;
                                      renameTrack(track.id, editingName.trim());
                                      setEditingId(null);
                                      refreshTracks();
                                      toast.success("Track renamed");
                                    }
                                    if (e.key === "Escape") setEditingId(null);
                                  }}
                                  className="h-8 flex-1 rounded bg-input border border-border px-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                                />
                                <button
                                  onClick={() => {
                                    if (!editingName.trim()) return;
                                    renameTrack(track.id, editingName.trim());
                                    setEditingId(null);
                                    refreshTracks();
                                    toast.success("Track renamed");
                                  }}
                                  className="px-2.5 h-8 rounded bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className="px-2.5 h-8 rounded bg-secondary text-muted-foreground text-xs border border-border hover:text-foreground transition"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div>
                                <h4 className="text-sm font-semibold truncate text-foreground flex items-center gap-1.5">
                                  <span>{track.name}</span>
                                  <button
                                    onClick={() => {
                                      setEditingId(track.id);
                                      setEditingName(track.name);
                                    }}
                                    className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100 transition"
                                    title="Rename"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                  </button>
                                </h4>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground mt-1.5 font-medium">
                                  <span className="flex items-center gap-1">
                                    <Calendar className="h-3.5 w-3.5 opacity-70" />
                                    {new Date(track.startTime).toLocaleDateString()} at{" "}
                                    {new Date(track.startTime).toLocaleTimeString(undefined, {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Compass className="h-3.5 w-3.5 opacity-70" />
                                    Distance: {track.distanceNm.toFixed(1)} nm
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5 opacity-70" />
                                    Coordinates: {track.points.length} points
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              onClick={() => {
                                if (confirm(`Are you sure you want to delete "${track.name}"?`)) {
                                  deleteTrack(track.id);
                                  refreshTracks();
                                  toast.info("Track deleted");
                                }
                              }}
                              className="h-8 px-3 rounded-md bg-secondary text-muted-foreground border border-border hover:bg-destructive hover:text-destructive-foreground hover:border-transparent transition flex items-center gap-1 text-xs"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
          {activeTab === "data" && (
            <div className="animate-in fade-in duration-200">
              <DataPanel />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function KeyCard({
  field,
  value,
  pairValue,
  onSave,
  onClear,
  disabled = false,
}: {
  field: KeyFieldDef;
  value: string;
  pairValue: string;
  onSave: (v: string, pairV: string) => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [pairDraft, setPairDraft] = useState(pairValue);
  const [show, setShow] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const active = Boolean(value);
  const dirty = draft !== value || pairDraft !== pairValue;

  useEffect(() => { setDraft(value); }, [value]);
  useEffect(() => { setPairDraft(pairValue); }, [pairValue]);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">{field.label}</h3>
            <span
              className={`text-[10px] font-num uppercase tracking-wider px-1.5 py-0.5 rounded-full ${active
                  ? "bg-primary/15 text-primary border border-primary/40"
                  : "bg-secondary text-muted-foreground border border-border"
                }`}
            >
              {active ? "Active" : "Free fallback"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{field.description}</p>
          {field.helpUrl && (
            <a
              href={field.helpUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-primary hover:underline mt-1 inline-block"
            >
              {field.helpLabel ?? "Where to get this"} ↗
            </a>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="relative">
          <input
            type={show ? "text" : "password"}
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={field.placeholder}
            className="w-full pr-9 h-9 px-3 rounded-md bg-input border border-border text-sm font-num focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={show ? "Hide" : "Show"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {field.pairWith && (
          <div>
            <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {field.pairLabel}
            </label>
            <input
              type="text"
              value={pairDraft}
              onChange={(e) => setPairDraft(e.target.value)}
              disabled={disabled}
              placeholder={field.pairPlaceholder}
              className="w-full mt-1 h-9 px-3 rounded-md bg-input border border-border text-sm font-num focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 mt-3">
        <button
          onClick={() => {
            onSave(draft.trim(), pairDraft.trim());
            setJustSaved(true);
            setTimeout(() => setJustSaved(false), 1500);
          }}
          disabled={!dirty || disabled}
          className="flex items-center gap-1.5 px-3 h-8 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition disabled:opacity-40"
        >
          {justSaved ? <Check className="h-3.5 w-3.5" /> : null}
          {justSaved ? "Saved" : "Save"}
        </button>
        {active && (
          <button
            onClick={() => {
              onClear();
              setDraft("");
              setPairDraft("");
            }}
            disabled={disabled}
            className="flex items-center gap-1.5 px-3 h-8 rounded-md bg-secondary text-muted-foreground hover:text-foreground text-xs disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
