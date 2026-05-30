import { useState, useEffect, lazy, Suspense, Fragment, useRef } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { useServerFn as useSF } from "@tanstack/react-start";
import {
  getGroundCurrent,
  getGroundForecast,
  getGroundGrid,
  getGroundAlerts,
  getAqi,
} from "@/lib/weather/ground.functions";
import {
  getAirports,
  getWindsAloft,
  getCeiling,
  getAviationForecast,
  getRouteWinds,
} from "@/lib/weather/aviation.functions";
import { getPorts, getWaves, getCyclones } from "@/lib/weather/marine.functions";
import { geocode, reverseGeocode } from "@/lib/weather/geo.functions";
import { INDIA_BOUNDS, AVIATION_STATIONS } from "@/lib/weather/config";

import type { Mode } from "@/lib/weather/types";
import { useUserKeys } from "@/lib/settings/apiKeys";
import {
  Cloud,
  Plane,
  Anchor,
  MapPin,
  Search,
  Loader2,
  AlertTriangle,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Menu,
  X,
  Wind,
  EyeOff,
  ChevronRight,
  MoreVertical,
} from "lucide-react";

const MapShell = lazy(() => import("./MapShell"));
const FlightPlanPanel = lazy(() => import("./FlightPlanPanel"));
const LiveFlightHUD = lazy(() => import("./LiveFlightHUD"));
const ActualFlightHUD = lazy(() => import("./ActualFlightHUD"));

import { useFlightPlan } from "@/lib/weather/flightPlan";
import type { Pt } from "@/lib/weather/flightMath";
import ProximityPanel, { useProximityAlerts } from "./ProximityAlerts";

const MODE_META: Record<Mode, { label: string; icon: typeof Cloud; color: string; path: string }> = {
  ground: { label: "Ground", icon: Cloud, color: "var(--ground)", path: "/ground" },
  aviation: { label: "Aviation", icon: Plane, color: "var(--aviation)", path: "/aviation" },
  marine: { label: "Marine", icon: Anchor, color: "var(--marine)", path: "/marine" },
};

const WEATHER_LABELS: Record<number, string> = {
  0: "Clear",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  80: "Showers",
  81: "Heavy showers",
  82: "Violent showers",
  95: "Thunderstorm",
  96: "T-storm + hail",
  99: "Severe T-storm",
};

function toDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemi}`;
}

export function WeatherApp({ mode }: { mode: Mode }) {
  const [selected, setSelected] = useState<{ lat: number; lon: number } | null>({
    lat: INDIA_BOUNDS.centerLat,
    lon: INDIA_BOUNDS.centerLon,
  });
  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ name: string; displayName: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [placeName, setPlaceName] = useState<string>("India");
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [headerOpen, setHeaderOpen] = useState(false);

  // Flight planning state
  const fp = useFlightPlan();
  const [fpOpen, setFpOpen] = useState(false);
  const [fpPickMode, setFpPickMode] = useState(false);
  const [flightMode, setFlightMode] = useState<"sim" | "actual" | null>(null);
  const [livePos, setLivePos] = useState<Pt | null>(null);
  const [liveHdg, setLiveHdg] = useState(0);
  const [liveGs, setLiveGs] = useState(0);
  const [hudOpen, setHudOpen] = useState(false);
  const [wxCollapsed, setWxCollapsed] = useState(false);
  const [windsCollapsed, setWindsCollapsed] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [liveWinds, setLiveWinds] = useState<any>(null);
  const [liveWx, setLiveWx] = useState<{
    dir: number;
    spd: number;
    gust: number;
    tempC: number;
    desc: string;
    fetchedAt: number;
  } | null>(null);
  const [dismissedProx, setDismissedProx] = useState<Set<string>>(new Set());
  // Aircraft params synced from FlightPlanPanel so HUDs always show the right aircraft
  const [activeAircraftParams, setActiveAircraftParams] = useState<any>(null);
  // Map click popup — stores both lat/lon AND pixel position for correct placement
  const [mapClickPopup, setMapClickPopup] = useState<{ lat: number; lon: number; px: number; py: number } | null>(null);
  // Signal FlightPlanPanel to open marker modal pre-filled with these coords
  const [pendingMarkerCoords, setPendingMarkerCoords] = useState<{ lat: number; lon: number } | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const fetchRouteWinds = useSF(getRouteWinds);

  // Proximity alerts when flying (sim or actual)
  const proxAlerts = useProximityAlerts(flightMode ? livePos : null, liveGs || fp.aircraft.cruiseKts, dismissedProx);
  const dismissProx = (id: string) =>
    setDismissedProx((s) => {
      const n = new Set(s);
      n.add(id);
      return n;
    });
  const restoreProx = (id: string) =>
    setDismissedProx((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });

  // Fetch winds for each leg whenever route or cruise alt changes
  useEffect(() => {
    if (fp.waypoints.length < 2) return;
    fetchRouteWinds({
      data: {
        altitudeFt: fp.cruiseAltFt,
        legs: fp.waypoints.map((w) => ({ lat: w.lat, lon: w.lon })),
      },
    })
      .then((rows) => {
        const map: Record<number, { speedKts: number; dirFromTrue: number; tempC: number }> = {};
        rows.forEach((r: any, i: number) => {
          map[i] = r;
        });
        fp.setLegWinds(map);
      })
      .catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fp.waypoints, fp.cruiseAltFt]);

  // Live weather at aircraft position during flight
  useEffect(() => {
    if (!flightMode || !livePos) return;
    const WMO: Record<number, string> = {
      0: "Clear",
      1: "Mainly clear",
      2: "Partly cloudy",
      3: "Overcast",
      45: "Fog",
      51: "Drizzle",
      61: "Light rain",
      63: "Rain",
      65: "Heavy rain",
      71: "Snow",
      80: "Showers",
      95: "Thunderstorm",
    };
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${livePos.lat.toFixed(4)}&longitude=${livePos.lon.toFixed(4)}&current=temperature_2m,windspeed_10m,winddirection_10m,windgusts_10m,weathercode&wind_speed_unit=kn&timezone=auto`,
    )
      .then((r) => r.json())
      .then((d) => {
        const c = d.current;
        setLiveWx({
          dir: c.winddirection_10m,
          spd: c.windspeed_10m,
          gust: c.windgusts_10m,
          tempC: c.temperature_2m,
          desc: WMO[c.weathercode] ?? "—",
          fetchedAt: Date.now(),
        });
      })
      .catch(() => {});
    // throttle: only refetch when position changes by ~0.1 deg (~10km)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.round((livePos?.lat ?? 0) * 10), Math.round((livePos?.lon ?? 0) * 10), flightMode]);

  const userKeys = useUserKeys();

  // Server fn wrappers
  const fetchGroundCurrent = useSF(getGroundCurrent);
  const fetchGroundForecast = useSF(getGroundForecast);
  const fetchGroundGrid = useSF(getGroundGrid);
  const fetchAlerts = useSF(getGroundAlerts);
  const fetchAqi = useSF(getAqi);
  const fetchAirports = useSF(getAirports);
  const fetchWinds = useSF(getWindsAloft);
  const fetchCeiling = useSF(getCeiling);
  const fetchAvForecast = useSF(getAviationForecast);

  const fetchPorts = useSF(getPorts);
  const fetchWaves = useSF(getWaves);
  const fetchCyclones = useSF(getCyclones);
  const fetchGeocode = useSF(geocode);
  const fetchReverse = useSF(reverseGeocode);

  // Data state
  const [current, setCurrent] = useState<any>(null);
  const [forecast, setForecast] = useState<any>(null);
  const [aqi, setAqi] = useState<any>(null);
  const [cities, setCities] = useState<any[]>([]);
  const [airports, setAirports] = useState<any[]>([]);
  const [ports, setPorts] = useState<any[]>([]);
  const [winds, setWinds] = useState<any>(null);
  const [ceiling, setCeiling] = useState<any>(null);
  const [waves, setWaves] = useState<any>(null);
  const [avForecast, setAvForecast] = useState<any[] | null>(null);

  const [alerts, setAlerts] = useState<any[]>([]);
  const [cyclones, setCyclones] = useState<any[]>([]);

  // Load grids by mode
  useEffect(() => {
    if (mode === "ground") {
      fetchGroundGrid().then(setCities).catch(console.error);
      fetchAlerts({ data: { userKeys } }).then(setAlerts).catch(console.error);
    } else if (mode === "aviation") {
      fetchAirports().then(setAirports).catch(console.error);
    } else if (mode === "marine") {
      fetchPorts().then(setPorts).catch(console.error);
      fetchCyclones().then(setCyclones).catch(console.error);
    }
  }, [mode, userKeys.imdApiKey, userKeys.imdApiBaseUrl]);

  // Load point data on selection change
  useEffect(() => {
    if (!selected) return;
    const { lat, lon } = selected;
    if (mode === "ground") {
      fetchGroundCurrent({ data: { lat, lon } }).then(setCurrent).catch(console.error);
      fetchGroundForecast({ data: { lat, lon } }).then(setForecast).catch(console.error);
      fetchAqi({ data: { lat, lon, userKeys } }).then(setAqi).catch(console.error);
    } else if (mode === "aviation") {
      fetchWinds({ data: { lat, lon } }).then(setWinds).catch(console.error);
      fetchCeiling({ data: { lat, lon } }).then(setCeiling).catch(console.error);
      fetchAvForecast({ data: { lat, lon } }).then(setAvForecast).catch(console.error);
    } else if (mode === "marine") {
      fetchWaves({ data: { lat, lon } }).then(setWaves).catch(console.error);
    }
    fetchReverse({ data: { lat, lon, userKeys } })
      .then((r) => r && setPlaceName(r.name || r.displayName.split(",")[0]))
      .catch(() => {});
  }, [selected, mode, userKeys.googleMapsApiKey, userKeys.waqiToken]);

  // Winds aloft at aircraft live position (during sim/actual flight)
  useEffect(() => {
    if (!flightMode || !livePos) {
      setLiveWinds(null);
      return;
    }
    fetchWinds({ data: { lat: livePos.lat, lon: livePos.lon } })
      .then(setLiveWinds)
      .catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightMode, Math.round((livePos?.lat ?? 0) * 10), Math.round((livePos?.lon ?? 0) * 10)]);

  const handleSearch = async (q: string) => {
    if (q.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const r = await fetchGeocode({ data: { q, userKeys } });
      setResults(r);
    } finally {
      setSearching(false);
    }
  };

  const handleGPS = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setUserLoc({ lat, lon });
        setSelected({ lat, lon });
        setLocating(false);
      },
      (err) => {
        console.error(err);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const ModeIcon = MODE_META[mode].icon;
  const severeAlert = alerts.find((a) => a.severity === "severe") || cyclones[0];

  return (
    <div className="flex flex-col h-screen w-screen bg-background text-foreground overflow-hidden">
      {/* Top bar */}
      {headerOpen && (
        <header className="flex items-center gap-3 px-4 h-14 border-b border-border bg-panel backdrop-blur-md z-[1000]">
          <button
            onClick={() => setHeaderOpen(false)}
            title="Hide top bar"
            className="flex items-center justify-center h-9 w-9 rounded-md bg-secondary text-muted-foreground hover:text-foreground transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 mr-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-saffron via-white to-india-green">
              <Cloud className="h-4 w-4 text-slate-900" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight leading-none">Trilok</div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground leading-none mt-0.5">
                Weather Intelligence
              </div>
            </div>
          </div>

          {/* Mode switcher */}
          <nav className="flex items-center bg-secondary rounded-md p-1 gap-1">
            {(Object.keys(MODE_META) as Mode[]).map((m) => {
              const meta = MODE_META[m];
              const Icon = meta.icon;
              const active = m === mode;
              return (
                <Link
                  key={m}
                  to={meta.path}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-all ${
                    active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                  style={active ? { boxShadow: `0 0 0 1px ${meta.color}55, 0 0 12px ${meta.color}33` } : {}}
                >
                  <Icon className="h-3.5 w-3.5" style={{ color: active ? meta.color : undefined }} />
                  {meta.label}
                </Link>
              );
            })}
          </nav>

          {/* Search */}
          <div className="relative flex-1 max-w-md ml-auto">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                handleSearch(e.target.value);
              }}
              placeholder="Search a city, port, airport in India…"
              className="w-full pl-8 pr-8 h-9 rounded-md bg-input border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {searching && (
              <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />
            )}
            {results.length > 0 && (
              <div className="absolute top-full mt-1 left-0 right-0 bg-popover border border-border rounded-md shadow-xl max-h-80 overflow-auto panel-scroll z-50">
                {results.map((r, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setSelected({ lat: r.lat, lon: r.lon });
                      setResults([]);
                      setQuery(r.name);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-accent text-sm border-b border-border/50 last:border-0"
                  >
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{r.displayName}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleGPS}
            disabled={locating}
            className="flex items-center gap-1.5 px-3 h-9 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
          >
            {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
            My Location
          </button>

          <Link
            to="/settings"
            title="API key settings"
            className="flex items-center justify-center h-9 w-9 rounded-md bg-secondary text-muted-foreground hover:text-foreground transition"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </header>
      )}
      {!headerOpen && (
        <button
          onClick={() => setHeaderOpen(true)}
          title="Show top bar"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-[1100] h-9 w-9 flex items-center justify-center rounded-md bg-panel backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition"
        >
          <Menu className="h-4 w-4" />
        </button>
      )}

      {/* Alert banner */}
      {severeAlert && (
        <div className="flex items-center gap-2 px-4 py-2 bg-severe/20 border-b border-severe/40 text-sm">
          <AlertTriangle className="h-4 w-4 text-severe shrink-0" />
          <span className="font-medium text-severe">IMD Alert:</span>
          <span className="truncate text-foreground/90">{severeAlert.title}</span>
        </div>
      )}

      {/* Main */}
      <main className="flex-1 flex relative min-h-0">
        {/* Left sidebar */}
        <aside
          className={`${leftOpen ? "w-[320px]" : "hidden"} shrink-0 border-r border-border bg-panel backdrop-blur-md p-4 overflow-y-auto panel-scroll text-base font-serif font-thin text-slate-400 bg-slate-600 relative`}
        >
          <button
            onClick={() => setLeftOpen(false)}
            title="Collapse panel"
            className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-md bg-secondary text-muted-foreground hover:text-foreground transition z-10"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-1">
              <ModeIcon className="h-4 w-4" style={{ color: MODE_META[mode].color }} />
              <h2 className="text-xs uppercase tracking-widest text-muted-foreground">{MODE_META[mode].label} mode</h2>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{placeName}</h1>
            <div className="text-xs font-num text-muted-foreground mt-0.5">
              {selected ? `${toDMS(selected.lat, true)}, ${toDMS(selected.lon, false)}` : "—"}
            </div>
          </div>

          {mode === "ground" && current && (
            <div className="space-y-4">
              <div className="rounded-lg bg-card p-4 border border-border">
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-num font-semibold">{Math.round(current.temperature)}</span>
                  <span className="text-xl text-muted-foreground">°C</span>
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  Feels like <span className="font-num">{Math.round(current.apparentTemperature)}°</span> ·{" "}
                  {WEATHER_LABELS[current.weatherCode] ?? "—"}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Stat
                  label="Wind"
                  value={`${current.windSpeed?.toFixed(1)} m/s`}
                  sub={`${Math.round(current.windDirection)}°`}
                />
                <Stat label="Humidity" value={`${Math.round(current.humidity)}%`} />
                <Stat label="Pressure" value={`${Math.round(current.pressure)}`} sub="hPa" />
                <Stat label="Clouds" value={`${Math.round(current.cloudCover)}%`} />
                <Stat label="Visibility" value={`${(current.visibility / 1000).toFixed(1)}`} sub="km" />
                <Stat label="UV" value={`${current.uvIndex?.toFixed(1) ?? "—"}`} />
              </div>

              {aqi && (
                <div className="rounded-lg bg-card p-3 border border-border">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground">Air Quality</span>
                    <span className="text-lg font-num font-semibold">{aqi.aqi}</span>
                  </div>
                  <div className="text-xs text-muted-foreground font-num">
                    PM2.5 {aqi.pm25?.toFixed(1)} · PM10 {aqi.pm10?.toFixed(1)} · NO₂ {aqi.no2?.toFixed(1)}
                  </div>
                </div>
              )}
            </div>
          )}

          {mode === "aviation" &&
            (winds || ceiling) &&
            (() => {
              const nearAirport = selected
                ? AVIATION_STATIONS.map((a) => ({
                    a,
                    d: Math.hypot(a.lat - selected.lat, a.lon - selected.lon),
                  })).sort((x, y) => x.d - y.d)[0]
                : null;
              const matched = airports.find((x: any) => nearAirport && x.icao === nearAirport.a.icao);
              const showAirport = nearAirport && nearAirport.d < 0.3; // ~30km
              return (
                <div className="space-y-4">
                  {showAirport && nearAirport && (
                    <div className="rounded-lg bg-card p-3 border border-border">
                      <div className="flex items-center justify-between mb-1">
                        <div>
                          <div className="text-sm font-semibold">
                            {nearAirport.a.icao} · {nearAirport.a.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground">{nearAirport.a.city}</div>
                        </div>
                        {matched && (
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded"
                            style={{
                              background:
                                ({ VFR: "#22c55e", MVFR: "#3b82f6", IFR: "#ef4444", LIFR: "#a855f7" } as any)[
                                  matched.category
                                ] + "30",
                              color: ({ VFR: "#22c55e", MVFR: "#3b82f6", IFR: "#ef4444", LIFR: "#a855f7" } as any)[
                                matched.category
                              ],
                            }}
                          >
                            {matched.category}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[11px] font-num mt-2">
                        <div>
                          Elev: <b>{nearAirport.a.elevation ?? "—"}</b> ft
                        </div>
                        <div>
                          Rwy: <b>{nearAirport.a.runways?.join(", ") ?? "—"}</b>
                        </div>
                        <div className="col-span-2">
                          Terminals: <b>{nearAirport.a.terminals?.join(", ") ?? "—"}</b>
                        </div>
                        {matched && (
                          <div>
                            Wind: <b>{Math.round(matched.windSpeed)}</b>kt @ {Math.round(matched.windDirection)}°
                          </div>
                        )}
                        {matched && (
                          <div>
                            Vis: <b>{matched.visibility?.toFixed(1)}</b>mi
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {winds && (
                    <div className="rounded-lg bg-card p-4 border border-border">
                      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                        Winds Aloft (by altitude)
                      </div>
                      <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-2 gap-y-1 text-[11px] font-num">
                        <div className="text-muted-foreground">ALT</div>
                        <div className="text-muted-foreground">DIR</div>
                        <div className="text-muted-foreground text-right">SPD</div>
                        <div className="text-muted-foreground text-right">TEMP</div>
                        {(winds.altitudes ?? []).map((a: any) => (
                          <Fragment key={a.altitudeFt}>
                            <div className="font-semibold">{a.altitudeFt.toLocaleString()}ft</div>
                            <div className="flex items-center gap-1">
                              <span className="inline-block" style={{ transform: `rotate(${a.direction}deg)` }}>
                                ↑
                              </span>
                              <span>{Math.round(a.direction)}°</span>
                            </div>
                            <div className="text-right">{Math.round(a.speed)}kt</div>
                            <div className="text-right">{Math.round(a.temperature)}°C</div>
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                  {ceiling && (
                    <div className="grid grid-cols-2 gap-2">
                      <Stat label="Visibility" value={`${(ceiling.visibility / 1000).toFixed(1)}`} sub="km" />
                      <Stat label="Freezing Lvl" value={`${Math.round(ceiling.freezingLevel)}`} sub="m" />
                      <Stat label="Clouds Low" value={`${Math.round(ceiling.cloudLow)}%`} />
                      <Stat label="Dew Point" value={`${Math.round(ceiling.dewPoint)}°C`} />
                    </div>
                  )}

                  {avForecast && avForecast.length > 0 && (
                    <div className="rounded-lg bg-card p-3 border border-border">
                      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Next 12 Hours</div>
                      <div className="space-y-1 max-h-64 overflow-y-auto panel-scroll">
                        {avForecast.map((f, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between text-[11px] font-num border-b border-border/30 last:border-0 py-1"
                          >
                            <span className="w-10 text-muted-foreground">
                              {new Date(f.time).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              })}
                            </span>
                            <span className="w-12">{Math.round(f.temperature)}°C</span>
                            <span className="w-20">
                              {Math.round(f.windSpeed)}kt {Math.round(f.windDirection)}°
                            </span>
                            <span className="w-14">{(f.visibility / 1609).toFixed(1)}mi</span>
                            <span
                              className="w-10 text-right"
                              style={{ color: f.cloudLow > 60 ? "#ef4444" : f.cloudLow > 30 ? "#eab308" : "#22c55e" }}
                            >
                              {Math.round(f.cloudCover)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

          {mode === "marine" && waves && (
            <div className="space-y-4">
              <div className="rounded-lg bg-card p-4 border border-border">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-num font-semibold">{waves.waveHeight?.toFixed(1)}</span>
                  <span className="text-lg text-muted-foreground">m</span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Wave dir {Math.round(waves.waveDirection)}° · Period {waves.wavePeriod?.toFixed(1)}s
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Stat
                  label="Swell"
                  value={`${waves.swellHeight?.toFixed(1)} m`}
                  sub={`${Math.round(waves.swellDirection)}°`}
                />
                <Stat label="Wind wave" value={`${waves.windWaveHeight?.toFixed(1)} m`} />
                <Stat label="Sea temp" value={`${waves.sst?.toFixed(1)}°C`} />
                <Stat label="Swell period" value={`${waves.swellPeriod?.toFixed(1)}s`} />
              </div>
            </div>
          )}

          {mode === "ground" && alerts.length > 0 && (
            <div className="mt-4">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                IMD Alerts ({alerts.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto panel-scroll">
                {alerts.slice(0, 5).map((a, i) => (
                  <div key={i} className="text-xs p-2 rounded bg-card border border-border">
                    <div className="font-medium truncate">{a.title}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
        {!leftOpen && (
          <button
            onClick={() => setLeftOpen(true)}
            title="Open panel"
            className="absolute top-3 left-3 z-[500] h-9 w-9 flex items-center justify-center rounded-md bg-panel backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        {/* Map */}
        <div
          className="flex-1 relative"
          ref={mapContainerRef}
          onClick={(e) => {
            // Close popup if clicking outside of it
            const target = e.target as HTMLElement;
            if (!target.closest("[data-map-popup]")) setMapClickPopup(null);
          }}
        >
          <ClientOnly
            fallback={
              <div className="h-full w-full flex items-center justify-center text-muted-foreground">Loading map…</div>
            }
          >
            <Suspense
              fallback={
                <div className="h-full w-full flex items-center justify-center text-muted-foreground">Loading map…</div>
              }
            >
              <MapShell
                mode={mode}
                userLocation={userLoc}
                selected={selected}
                onSelect={(p, pixelEvent) => {
                  if (fpPickMode) {
                    fp.addWaypoint({
                      ident: "USER",
                      name: `User ${fp.waypoints.length + 1}`,
                      lat: p.lat,
                      lon: p.lon,
                      type: "user",
                    });
                    setFpPickMode(false);
                  } else {
                    setSelected(p);
                    if (mode === "aviation") {
                      const container = mapContainerRef.current;
                      if (container && pixelEvent) {
                        const rect = container.getBoundingClientRect();
                        const px = pixelEvent.clientX - rect.left;
                        const py = pixelEvent.clientY - rect.top;
                        setMapClickPopup({ lat: p.lat, lon: p.lon, px, py });
                      } else {
                        setMapClickPopup({ lat: p.lat, lon: p.lon, px: 400, py: 300 });
                      }
                    }
                  }
                }}
                cityData={cities}
                airportData={airports}
                portData={ports}
                googleMapsApiKey={userKeys.googleMapsApiKey}
                owmApiKey={userKeys.owmApiKey}
                routeWaypoints={mode === "aviation" ? fp.waypoints : undefined}
                livePosition={flightMode ? livePos : null}
                liveHeading={liveHdg}
                proximityTargets={
                  flightMode
                    ? proxAlerts.map((a) => ({ id: a.id, ident: a.ident, lat: a.lat, lon: a.lon, kind: a.kind }))
                    : undefined
                }
                onPoiClick={flightMode ? restoreProx : undefined}
              />
            </Suspense>
          </ClientOnly>

          {/* Selected point info overlay — collapsible to icon */}
          {selected &&
            (() => {
              const flying = mode === "aviation" && !!flightMode && !!livePos;
              const activeWinds = flying ? liveWinds : winds;
              const displayLat = flying ? livePos!.lat : selected.lat;
              const displayLon = flying ? livePos!.lon : selected.lon;
              const displayName = flying ? "Aircraft position" : `📍 ${placeName}`;

              if (windsCollapsed) {
                return (
                  <button
                    onClick={() => setWindsCollapsed(false)}
                    title={flying ? "Show winds at aircraft" : "Show point info"}
                    className="absolute bottom-3 left-3 z-[500] h-9 w-9 flex items-center justify-center rounded-full bg-panel/95 backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition"
                  >
                    <Wind className="h-4 w-4" />
                  </button>
                );
              }
              return (
                <div className="absolute bottom-3 left-3 z-[500] max-w-[280px] rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-lg p-3 text-xs">
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <span className="font-semibold truncate">
                      {flying ? "✈ " : ""}
                      {displayName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] font-num text-muted-foreground">
                        {displayLat.toFixed(3)}, {displayLon.toFixed(3)}
                      </span>
                      <button
                        onClick={() => setWindsCollapsed(true)}
                        title="Collapse"
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <EyeOff className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {mode === "ground" && current && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-num">
                      <div>🌡 {Math.round(current.temperature)}°C</div>
                      <div>
                        💨 {current.windSpeed?.toFixed(1)} m/s · {Math.round(current.windDirection)}°
                      </div>
                      <div>💧 {Math.round(current.humidity)}%</div>
                      <div>📊 {Math.round(current.pressure)} hPa</div>
                      <div>☁ {Math.round(current.cloudCover)}%</div>
                      <div>👁 {(current.visibility / 1000).toFixed(1)} km</div>
                    </div>
                  )}
                  {mode === "aviation" && activeWinds?.altitudes && (
                    <div className="space-y-0.5 font-num">
                      {flying && (
                        <div className="text-[10px] uppercase tracking-wider text-aviation/80 mb-0.5">
                          Winds at aircraft
                        </div>
                      )}
                      <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-2 text-[10px] text-muted-foreground uppercase">
                        <span>Alt</span>
                        <span>Dir</span>
                        <span className="text-right">Spd</span>
                        <span className="text-right">T</span>
                      </div>
                      {activeWinds.altitudes.map((a: any) => (
                        <div key={a.altitudeFt} className="grid grid-cols-[auto_1fr_auto_auto] gap-x-2">
                          <span className="font-semibold">{a.altitudeFt.toLocaleString()}ft</span>
                          <span>{Math.round(a.direction)}°</span>
                          <span className="text-right">{Math.round(a.speed)}kt</span>
                          <span className="text-right">{Math.round(a.temperature)}°</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {mode === "aviation" && flying && !activeWinds && (
                    <div className="text-[10px] text-muted-foreground italic">Fetching winds at aircraft…</div>
                  )}
                  {mode === "marine" && waves && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-num">
                      <div>🌊 {waves.waveHeight?.toFixed(1)} m</div>
                      <div>↗ {Math.round(waves.waveDirection)}°</div>
                      <div>⏱ {waves.wavePeriod?.toFixed(1)} s</div>
                      <div>🌡 {waves.sst?.toFixed(1)}°C</div>
                    </div>
                  )}
                </div>
              );
            })()}

          {/* ── Map click pin popup (aviation) ── */}
          {mode === "aviation" && mapClickPopup && (
            <div
              data-map-popup="true"
              className="absolute z-[600]"
              style={{
                left: mapClickPopup.px,
                top: mapClickPopup.py,
                transform: "translate(-50%, calc(-100% - 12px))",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-lg bg-panel/97 backdrop-blur-md border border-border shadow-2xl p-3 w-[240px] text-xs">
                {/* Header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-aviation" />
                    <span className="font-semibold text-[11px] uppercase tracking-wider text-aviation">
                      Selected Point
                    </span>
                  </div>
                  <button
                    onClick={() => setMapClickPopup(null)}
                    className="h-5 w-5 flex items-center justify-center rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                {/* DMS Coordinates */}
                <div className="font-mono text-[10px] text-muted-foreground mb-2 space-y-0.5 bg-card/60 rounded px-2 py-1.5 border border-border/40">
                  <div>{toDMS(mapClickPopup.lat, true)}</div>
                  <div>{toDMS(mapClickPopup.lon, false)}</div>
                </div>
                {/* Action buttons */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      const deg = Math.floor(Math.abs(mapClickPopup.lat));
                      const ident = `${deg}${mapClickPopup.lat >= 0 ? "N" : "S"}${Math.floor(Math.abs(mapClickPopup.lon))}${mapClickPopup.lon >= 0 ? "E" : "W"}`;
                      fp.addWaypoint({
                        ident,
                        name: `Direct ${ident}`,
                        lat: mapClickPopup.lat,
                        lon: mapClickPopup.lon,
                        type: "user",
                      });
                      setFpOpen(true);
                      setMapClickPopup(null);
                    }}
                    className="h-8 rounded bg-aviation text-slate-900 font-semibold text-[11px] flex items-center justify-center gap-1 hover:opacity-90 transition"
                  >
                    <Plane className="h-3 w-3" />
                    Direct To
                  </button>
                  <button
                    onClick={() => {
                      setPendingMarkerCoords({ lat: mapClickPopup.lat, lon: mapClickPopup.lon });
                      setFpOpen(true);
                      setMapClickPopup(null);
                    }}
                    className="h-8 rounded bg-pink-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1 hover:opacity-90 transition"
                  >
                    <MapPin className="h-3 w-3" />
                    Mark Point
                  </button>
                </div>
                <div className="mt-1.5 text-[9px] text-muted-foreground text-center">
                  Direct To → adds to route · Mark → save waypoint
                </div>
              </div>
              {/* Triangle pointer */}
              <div className="mx-auto w-0 h-0 border-l-[7px] border-r-[7px] border-t-[7px] border-l-transparent border-r-transparent border-t-border/80" />
            </div>
          )}

          {/* Layer legend overlay */}
          <MapLegend />

          {/* Proximity alerts overlay (during sim or actual flight) */}
          {mode === "aviation" && flightMode && (
            <ProximityPanel
              alerts={proxAlerts}
              dismissed={dismissedProx}
              onDismiss={dismissProx}
              onRestore={restoreProx}
              aircraftPos={livePos}
            />
          )}
        </div>

        {/* Right panel — forecast (ground only) */}
        {mode === "ground" && forecast && rightOpen && (
          <aside className="w-[280px] shrink-0 border-l border-border bg-panel backdrop-blur-md p-4 overflow-y-auto panel-scroll relative">
            <button
              onClick={() => setRightOpen(false)}
              title="Collapse panel"
              className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-md bg-secondary text-muted-foreground hover:text-foreground transition z-10"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3 pr-8">7-day forecast</div>
            <div className="space-y-1.5">
              {forecast.time.map((day: string, i: number) => (
                <div
                  key={day}
                  className="flex items-center justify-between rounded-md bg-card p-2.5 border border-border"
                >
                  <div>
                    <div className="text-sm font-medium">
                      {new Date(day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {WEATHER_LABELS[forecast.weatherCode[i]] ?? "—"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-num text-sm">
                      <span className="font-semibold">{Math.round(forecast.tempMax[i])}°</span>
                      <span className="text-muted-foreground"> / {Math.round(forecast.tempMin[i])}°</span>
                    </div>
                    {forecast.precipitation[i] > 0 && (
                      <div className="text-[10px] text-primary font-num">{forecast.precipitation[i].toFixed(1)}mm</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
        {/* Unified top-right menu (3-dot) — holds forecast / flight plan / HUD toggle */}
        {(() => {
          const showForecast = mode === "ground" && forecast && !rightOpen;
          const showFlightPlan = mode === "aviation" && !fpOpen && !flightMode;
          const showHud = mode === "aviation" && !!flightMode && !hudOpen;
          if (!showForecast && !showFlightPlan && !showHud) return null;
          return (
            <div className="absolute top-3 right-3 z-[900] flex flex-col items-end gap-2">
              <button
                onClick={() => setTopMenuOpen((v) => !v)}
                title="Actions"
                className="h-9 w-9 flex items-center justify-center rounded-md bg-panel/95 backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition"
              >
                {topMenuOpen ? <X className="h-4 w-4" /> : <MoreVertical className="h-4 w-4" />}
              </button>
              {topMenuOpen && (
                <div className="flex flex-col gap-1.5 rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-xl p-1.5">
                  {showFlightPlan && (
                    <button
                      onClick={() => {
                        setFpOpen(true);
                        setTopMenuOpen(false);
                      }}
                      className="h-9 px-3 flex items-center gap-2 rounded-md bg-aviation text-slate-900 text-xs font-semibold hover:opacity-90 transition"
                    >
                      <Plane className="h-3.5 w-3.5" />
                      Flight Plan
                    </button>
                  )}
                  {showHud && (
                    <button
                      onClick={() => {
                        setHudOpen(true);
                        setTopMenuOpen(false);
                      }}
                      className="h-9 px-3 flex items-center gap-2 rounded-md bg-slate-900/90 border border-cyan-500/50 text-cyan-300 hover:text-white text-xs font-semibold transition"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                      Flight HUD
                    </button>
                  )}
                  {showForecast && (
                    <button
                      onClick={() => {
                        setRightOpen(true);
                        setTopMenuOpen(false);
                      }}
                      className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition"
                    >
                      <PanelRightOpen className="h-3.5 w-3.5" />
                      Forecast
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {mode === "aviation" && fpOpen && !flightMode && (
          <Suspense fallback={null}>
            <FlightPlanPanel
              fp={fp}
              addPickMode={fpPickMode}
              onTogglePickMode={() => setFpPickMode((v) => !v)}
              onStartFlight={(m) => {
                setFlightMode(m);
                setFpOpen(false);
                setDismissedProx(new Set());
              }}
              onClose={() => setFpOpen(false)}
              onAircraftChange={(params) => setActiveAircraftParams(params)}
              currentPosition={livePos}
              pendingMarkerCoords={pendingMarkerCoords}
              onPendingMarkerConsumed={() => setPendingMarkerCoords(null)}
            />
          </Suspense>
        )}
        {mode === "aviation" && flightMode === "sim" && (
          <Suspense fallback={null}>
            <LiveFlightHUD
              fp={fp}
              aircraftOverride={activeAircraftParams}
              onPosition={(p, h) => {
                setLivePos(p);
                setLiveHdg(h);
              }}
              onExit={() => {
                setFlightMode(null);
                setLivePos(null);
                setLiveGs(0);
                setHudOpen(false);
                setLiveWx(null);
              }}
              hudOpen={hudOpen}
              onHudToggle={() => setHudOpen((v) => !v)}
            />
          </Suspense>
        )}
        {mode === "aviation" && flightMode === "actual" && (
          <Suspense fallback={null}>
            <ActualFlightHUD
              fp={fp}
              aircraftOverride={activeAircraftParams}
              onPosition={(p, h, gs) => {
                setLivePos(p);
                setLiveHdg(h);
                setLiveGs(gs);
              }}
              onExit={() => {
                setFlightMode(null);
                setLivePos(null);
                setLiveGs(0);
                setHudOpen(false);
                setLiveWx(null);
              }}
              hudOpen={hudOpen}
              onHudToggle={() => setHudOpen((v) => !v)}
            />
          </Suspense>
        )}

        {/* ── Flight HUD overlays — rendered in WeatherApp so z-index is correct ── */}
        {mode === "aviation" && flightMode && (
          <>
            {/* HUD toggle now lives inside the top-right 3-dot menu */}

            {/* Live wind widget — bottom left, collapsible */}
            <div className="fixed bottom-4 left-3 z-[800] font-mono text-xs">
              {wxCollapsed ? (
                <button
                  onClick={() => setWxCollapsed(false)}
                  className="h-9 w-9 flex items-center justify-center rounded-full bg-slate-900/95 border border-cyan-500/50 text-cyan-300 hover:text-white shadow-xl transition"
                  title="Show live wind"
                >
                  <Wind className="h-4 w-4" />
                </button>
              ) : (
                <div className="rounded-lg bg-slate-900/95 border border-cyan-500/30 shadow-xl p-2.5 min-w-[170px]">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-cyan-400/70">
                      <Wind className="h-2.5 w-2.5" />
                      {flightMode === "actual" ? "Live GPS wind" : "Sim position wind"}
                    </div>
                    <button onClick={() => setWxCollapsed(true)} className="text-cyan-400/50 hover:text-cyan-300 ml-2">
                      <EyeOff className="h-3 w-3" />
                    </button>
                  </div>
                  {liveWx ? (
                    <>
                      <div className="text-sm font-bold text-cyan-100">
                        {liveWx.dir}° / {Math.round(liveWx.spd)}kt
                        {liveWx.gust > liveWx.spd + 5 && (
                          <span className="text-amber-400 ml-1">G{Math.round(liveWx.gust)}</span>
                        )}
                      </div>
                      <div className="text-[10px] text-cyan-300/70 mt-0.5">
                        {liveWx.tempC}°C · {liveWx.desc}
                      </div>
                      <div className="text-[9px] text-cyan-400/40 mt-0.5">
                        {new Date(liveWx.fetchedAt).toLocaleTimeString()}
                      </div>
                    </>
                  ) : (
                    <div className="text-[10px] text-cyan-400/50 italic">Waiting for position…</div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md bg-card p-2.5 border border-border">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-num text-base font-semibold mt-0.5">
        {value} {sub && <span className="text-xs text-muted-foreground font-normal">{sub}</span>}
      </div>
    </div>
  );
}

const LEGENDS: Record<string, { label: string; unit: string; stops: Array<{ v: string; c: string }> }> = {
  temp: {
    label: "Temperature",
    unit: "°C",
    stops: [
      { v: "-20", c: "#3b4cca" },
      { v: "0", c: "#22d3ee" },
      { v: "15", c: "#22c55e" },
      { v: "25", c: "#eab308" },
      { v: "35", c: "#f97316" },
      { v: "45", c: "#ef4444" },
    ],
  },
  wind: {
    label: "Wind speed",
    unit: "kt",
    stops: [
      { v: "0", c: "#1e3a8a" },
      { v: "10", c: "#3b82f6" },
      { v: "20", c: "#22c55e" },
      { v: "30", c: "#eab308" },
      { v: "40", c: "#f97316" },
      { v: "60+", c: "#ef4444" },
    ],
  },
  precip: {
    label: "Precipitation",
    unit: "mm/h",
    stops: [
      { v: "0.1", c: "#bae6fd" },
      { v: "1", c: "#38bdf8" },
      { v: "5", c: "#0ea5e9" },
      { v: "15", c: "#1e40af" },
      { v: "30+", c: "#7e22ce" },
    ],
  },
  clouds: {
    label: "Cloud cover",
    unit: "%",
    stops: [
      { v: "20", c: "#e2e8f0" },
      { v: "50", c: "#94a3b8" },
      { v: "80", c: "#475569" },
      { v: "100", c: "#1e293b" },
    ],
  },
  pressure: {
    label: "Pressure",
    unit: "hPa",
    stops: [
      { v: "980", c: "#7e22ce" },
      { v: "1000", c: "#3b82f6" },
      { v: "1013", c: "#22c55e" },
      { v: "1025", c: "#eab308" },
      { v: "1040", c: "#ef4444" },
    ],
  },
};

function MapLegend() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<keyof typeof LEGENDS>("temp");
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        title="Show legend"
        className="absolute bottom-3 right-3 z-[500] h-9 px-3 flex items-center gap-1.5 rounded-md bg-panel/95 backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition text-xs font-semibold"
      >
        🎚 Legend
      </button>
    );
  }
  const cur = LEGENDS[active];
  return (
    <div className="absolute bottom-3 right-3 z-[500] w-[240px] rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-lg p-3 text-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold">Layer legend</span>
        <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
          ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {(Object.keys(LEGENDS) as Array<keyof typeof LEGENDS>).map((k) => (
          <button
            key={k}
            onClick={() => setActive(k)}
            className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider transition ${
              k === active
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {LEGENDS[k].label.split(" ")[0]}
          </button>
        ))}
      </div>
      <div className="font-medium mb-1">
        {cur.label} <span className="text-muted-foreground font-normal">({cur.unit})</span>
      </div>
      <div className="flex h-3 rounded overflow-hidden">
        {cur.stops.map((s, i) => (
          <div key={i} className="flex-1" style={{ background: s.c }} />
        ))}
      </div>
      <div className="flex justify-between mt-1 font-num text-[10px] text-muted-foreground">
        {cur.stops.map((s, i) => (
          <span key={i}>{s.v}</span>
        ))}
      </div>
    </div>
  );
}
