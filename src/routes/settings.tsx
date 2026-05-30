import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useApiKeysEditor, type UserApiKeys } from "@/lib/settings/apiKeys";
import { ArrowLeft, Eye, EyeOff, Check, Trash2, ShieldCheck, KeyRound } from "lucide-react";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — India Weather" },
      { name: "description", content: "Configure private API keys for IMD, Google Maps, and WAQI." },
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
  },
];


function SettingsPage() {
  const { keys, update, clearOne } = useApiKeysEditor();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-3 px-4 h-14 border-b border-border bg-panel backdrop-blur-md">
        <Link
          to="/ground"
          className="flex items-center gap-1.5 px-2 py-1 rounded text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
        <div className="flex items-center gap-2 ml-2">
          <KeyRound className="h-4 w-4 text-primary" />
          <h1 className="text-sm font-semibold tracking-tight">Settings · Private APIs</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-8">
        <section>
          <h2 className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Private API keys</h2>
          <p className="text-sm text-muted-foreground">
            Add your own keys to unlock higher-quality data sources. The app keeps working on free APIs when no key is set.
          </p>
        </section>

        <div className="space-y-4">
          {FIELDS.map((f) => (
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
        </div>

        <section className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Active data sources</h3>
          <div className="space-y-2">
            {FIELDS.map((f) => {
              const active = Boolean(keys[f.id]);
              return (
                <div key={f.id} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{f.feature}</span>
                  <span
                    className={`font-num text-xs px-2 py-0.5 rounded-full border ${
                      active
                        ? "bg-primary/15 border-primary/40 text-primary"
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
            Your keys are stored only in this browser (localStorage) and are sent per-request to the app's server
            functions, which forward them to the respective provider. Keys are never logged or persisted server-side.
          </p>
        </section>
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
}: {
  field: KeyFieldDef;
  value: string;
  pairValue: string;
  onSave: (v: string, pairV: string) => void;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [pairDraft, setPairDraft] = useState(pairValue);
  const [show, setShow] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const active = Boolean(value);
  const dirty = draft !== value || pairDraft !== pairValue;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">{field.label}</h3>
            <span
              className={`text-[10px] font-num uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
                active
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
          disabled={!dirty}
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
            className="flex items-center gap-1.5 px-3 h-8 rounded-md bg-secondary text-muted-foreground hover:text-foreground text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
