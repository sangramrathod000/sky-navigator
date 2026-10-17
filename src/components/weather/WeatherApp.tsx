import { useState, useEffect, lazy, Suspense, Fragment, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { ClientOnly, Link } from "@tanstack/react-router";
import { useServerFn as useSF } from "@/lib/clientFn";
import { toast } from "sonner";
import {
  useOfflineStatus,
  saveRouteOfflineCache,
  getOfflineCache,
  clearOfflineCache,
  hasOfflineCache,
  getCoordKey,
  type OfflineRouteCache,
  type CachedStation,
  type CachedWeather
} from "@/lib/offline/routeCache";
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
  getDirectToBriefing,
  getStability,
  getSigmets,
  type DirectToBriefing,
} from "@/lib/weather/aviation.functions";
import { getPorts, getWaves, getCyclones } from "@/lib/weather/marine.functions";
import { geocode, reverseGeocode } from "@/lib/weather/geo.functions";
import { INDIA_BOUNDS, AVIATION_STATIONS } from "@/lib/weather/config";

import type { Mode } from "@/lib/weather/types";
import type { CustomMarker } from "./FlightPlanPanel";
import { useUserKeys, saveApiKeys } from "@/lib/settings/apiKeys";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePersistedState } from "@/lib/weather/usePersistedState";
import { useMapPreferences } from "@/lib/weather/mapPreferences";
import type { MapStyle } from "@/lib/weather/mapStyles";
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
  Sliders,
  BookOpen,
  History,
  Palette,
  Radio,
  BookmarkCheck,
  ShieldAlert,
} from "lucide-react";
import { AlertsBottomSheet } from "./AlertsBottomSheet";

const MapShell = lazy(() => import("./MapShell"));
const WeatherLayerPanel = lazy(() => import("./WeatherLayerPanel"));
const FlightPlanPanel = lazy(() => import("./FlightPlanPanel"));
const LiveFlightHUD = lazy(() => import("./LiveFlightHUD"));
const ActualFlightHUD = lazy(() => import("./ActualFlightHUD"));
const FlightSetupPanel = lazy(() => import("./FlightSetupPanel").then(m => ({ default: m.FlightSetupPanel })));
const AirportBriefingPanel = lazy(() => import("./AirportBriefingPanel").then(m => ({ default: m.AirportBriefingPanel })));
const ManualsPanel = lazy(() => import("./ManualsPanel").then(m => ({ default: m.ManualsPanel })));
const FlightHistoryPanel = lazy(() => import("./FlightHistoryPanel").then(m => ({ default: m.FlightHistoryPanel })));
const DrawingsPanel = lazy(() => import("./DrawingsPanel"));
const MapSettingsPanel = lazy(() => import("./MapSettingsPanel"));
const SatelliteStatusPanel = lazy(() => import("./SatelliteStatusPanel"));
const MarkedItemsPanel = lazy(() => import("./MarkedItemsPanel"));


import { useFlightPlan } from "@/lib/weather/flightPlan";
import { DataBadge } from "@/components/ui/DataBadge";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import { RouteActionsPopup } from "./RouteActionsPopup";
import { haversineNm, initialBearing, type Pt, isPointInPolygon, isPointInCircle } from "@/lib/weather/flightMath";
import type { DrawingShape } from "./MapShell";
import { listTracks, addTrack, type FlightTrack } from "@/lib/weather/tracks";
import { remainingRouteLegs, cbRiskFromStability } from "@/lib/weather/routeUtils";
import { getCurrentPositionReliable, isGeolocationSupported } from "@/lib/geolocation";
import ProximityPanel, { useProximityAlerts } from "./ProximityAlerts";
import DirectToPanel from "./DirectToPanel";
import InFlightWeatherPanel from "./InFlightWeatherPanel";
import { AircraftParametersPanel } from "./AircraftParametersPanel";
import FlightParamStrip from "./FlightParamStrip";
import { fetchElevationProfile, type ElevationPoint } from "@/utils/elevationService";
import { fetchObstacles, type Obstacle } from "@/utils/obstacleService";
import { analyzeObstructions, type ObstructionResult } from "@/utils/obstructionAnalysis";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import SplashScreen from "./SplashScreen";
const PermissionGate = lazy(() => import("@/components/native/PermissionGate"));
import NetworkBanner from "./NetworkBanner";
import TopProgress from "./TopProgress";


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

function hasCachedValue(value: unknown): boolean {
  if (value == null) return false;
  if (Array.isArray(value)) return value.some(hasCachedValue);
  if (typeof value === "object") return Object.values(value).some(hasCachedValue);
  return true;
}

function withCacheTimeout<T>(request: Promise<T>, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Cache request timed out")), timeoutMs);
    request.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

function pointAlongRoute(from: Pt, to: Pt, fraction: number): Pt {
  const distance = (haversineNm(from, to) / 3440.065) * fraction;
  const bearing = (initialBearing(from, to) * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lon1 = (from.lon * Math.PI) / 180;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(distance) + Math.cos(lat1) * Math.sin(distance) * Math.cos(bearing));
  const lon2 = lon1 + Math.atan2(
    Math.sin(bearing) * Math.sin(distance) * Math.cos(lat1),
    Math.cos(distance) - Math.sin(lat1) * Math.sin(lat2),
  );
  return { lat: (lat2 * 180) / Math.PI, lon: ((((lon2 * 180) / Math.PI) + 540) % 360) - 180 };
}

export function WeatherApp({ mode }: { mode: Mode }) {
  const isOnline = useOfflineStatus();
  const [offlineCacheAgeMin, setOfflineCacheAgeMin] = useState<number | null>(null);
  const [offlinePointSource, setOfflinePointSource] = useState<{
    name: string;
    lat: number;
    lon: number;
    distanceNm: number;
    ageMin: number;
  } | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Clear cache and show toast on reconnection
  useEffect(() => {
    if (isOnline) {
      const cache = getOfflineCache();
      if (cache) {
        clearOfflineCache();
        toast.success(`⚡ Internet Reconnected: Offline caches for Route "${cache.routeId}" have been successfully synchronized & cleared!`, {
          duration: 6000,
        });
      }
    }
  }, [isOnline]);

  // Default load location (null in aviation so initial map is clean without overlapping cards)
  const [selected, setSelected] = useState<{ lat: number; lon: number } | null>(
    mode === "aviation" ? null : { lat: 27.5575, lon: 78.6597 }
  );
  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ name: string; displayName: string; lat: number; lon: number }>>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsApproximate, setGpsApproximate] = useState(false);
  const [gpsConsentOpen, setGpsConsentOpen] = useState(false);
  const [placeName, setPlaceName] = useState<string>("India");
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [headerOpen, setHeaderOpen] = useState(true);
  const [modeDropdownOpen, setModeDropdownOpen] = useState(false);

  // Flight planning state
  const fp = useFlightPlan();
  const routeLegProgressRef = useRef({ signature: "", index: 0 });
  const routeSignature = fp.waypoints.map((waypoint) => waypoint.id).join("|");
  const [fpOpen, setFpOpen] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [fpPickMode, setFpPickMode] = useState(false);
  const [flightMode, setFlightMode] = useState<"sim" | "actual" | null>(null);
  const [livePos, setLivePos] = useState<Pt | null>(null);
  const [simPos, setSimPos] = useState<Pt | null>(null);
  const [liveHdg, setLiveHdg] = useState(0);
  const [simHdg, setSimHdg] = useState(0);
  const [liveGs, setLiveGs] = useState(0);
  const [flightStartTime, setFlightStartTime] = useState<number | null>(null);
  const [liveAlt, setLiveAlt] = useState<number | null>(null);
  const [stripHeight, setStripHeight] = useState(0);
  const [hudOpen, setHudOpen] = useState(false);
  const [stripExpanded, setStripExpanded] = useState(true);
  const [manualsOpen, setManualsOpen] = useState(false);
  const [flightHistoryOpen, setFlightHistoryOpen] = useState(false);
  const [mapSettingsOpen, setMapSettingsOpen] = useState(false);
  const [satelliteStatusOpen, setSatelliteStatusOpen] = useState(false);
  const [markedItemsOpen, setMarkedItemsOpen] = useState(false);
  const [flightSetupOpen, setFlightSetupOpen] = useState(false);
  const [flightSetupMode, setFlightSetupMode] = useState<"sim" | "actual" | null>(null);
  const [autoOpenAircraftSettings, setAutoOpenAircraftSettings] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  // Flight history track states
  const [activeTrack, setActiveTrack] = useState<Pt[]>([]);
  const [historyTracks, setHistoryTracks] = useState<FlightTrack[]>([]);
  const [hiddenTrackIds, setHiddenTrackIds] = useState<Set<string>>(new Set());
  const activeTrackRef = useRef<Pt[]>([]);

  // Custom marker states (saved user waypoints in memory)
  const [customMarkers, setCustomMarkers] = useState<CustomMarker[]>([]);

  // Obstruction detection states
  const [showObstructions, setShowObstructions] = useState(false);
  const [highestObstruction, setHighestObstruction] = useState<ObstructionResult | null>(null);
  const [allObstacles, setAllObstacles] = useState<Obstacle[]>([]);
  const [elevationProfile, setElevationProfile] = useState<ElevationPoint[]>([]);

  // Map Drawings states
  const [drawingsOpen, setDrawingsOpen] = useState(false);
  const [drawings, setDrawings] = useState<DrawingShape[]>([]);
  const [drawingMode, setDrawingMode] = useState<"freehand" | "polygon" | "circle" | "triangle" | null>(null);
  const [activeColor, setActiveColor] = useState("#ec4899");
  const [activeWeight, setActiveWeight] = useState(3);
  const [activeFill, setActiveFill] = useState(false);
  const [circleRadiusNm, setCircleRadiusNm] = useState(5);
  const [activeDrawingPoints, setActiveDrawingPoints] = useState<Array<{ lat: number; lon: number; ident?: string }>>([]);
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);

  // Within-area check: check if the aircraft is inside any active shape
  const aircraftInsideAreaIds = useMemo(() => {
    if (!livePos) return [];
    const insideIds: string[] = [];
    for (const d of drawings) {
      if (!d.isActive) continue;
      if (d.type === "circle" && d.center) {
        if (isPointInCircle(livePos, d.center, d.radius ?? 5)) {
          insideIds.push(d.id);
        }
      } else if ((d.type === "polygon" || d.type === "triangle") && d.points.length >= 3) {
        if (isPointInPolygon(livePos, d.points)) {
          insideIds.push(d.id);
        }
      }
    }
    return insideIds;
  }, [livePos, drawings]);

  useEffect(() => {
    activeTrackRef.current = activeTrack;
  }, [activeTrack]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHistoryTracks(listTracks());
      try {
        const raw = localStorage.getItem("skyNavigator_customMarkers");
        if (raw) setCustomMarkers(JSON.parse(raw));
      } catch (e) {
        console.error("Failed to load custom markers in WeatherApp", e);
      }
      try {
        const rawDrawings = localStorage.getItem("skyNavigator_drawings");
        if (rawDrawings) setDrawings(JSON.parse(rawDrawings));
      } catch (e) {
        console.error("Failed to load drawings in WeatherApp", e);
      }
    }
  }, []);

  const handleDrawingsChange = (updated: DrawingShape[]) => {
    setDrawings(updated);
    try {
      localStorage.setItem("skyNavigator_drawings", JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to save drawings in WeatherApp", e);
    }
  };

  // Monitor flight simulation/live position coordinate breadcrumbs
  useEffect(() => {
    if (!flightMode || !livePos) return;
    setActiveTrack((prev) => {
      const pointWithTime = { ...livePos, timestamp: Date.now() };
      if (prev.length === 0) return [pointWithTime];
      const last = prev[prev.length - 1];
      const dist = haversineNm(last, livePos);
      if (dist >= 0.03) {
        return [...prev, pointWithTime];
      }
      return prev;
    });
  }, [livePos, flightMode]);

  useEffect(() => {
    if (flightMode) {
      if (!flightStartTime) {
        setFlightStartTime(Date.now());
        setActiveTrack([]);
      }
    } else {
      // Transition from active to null - save the track!
      const trackPoints = activeTrackRef.current;
      if (trackPoints.length >= 2) {
        let distanceNm = 0;
        for (let i = 1; i < trackPoints.length; i++) {
          distanceNm += haversineNm(trackPoints[i - 1], trackPoints[i]);
        }

        const dateStr = new Date().toLocaleString();
        const name = fp.waypoints.length >= 2
          ? `${fp.waypoints[0].ident} ➔ ${fp.waypoints[fp.waypoints.length - 1].ident} (${dateStr})`
          : `Flight (${dateStr})`;

        const newTrack: FlightTrack = {
          id: Math.random().toString(36).substring(2, 9),
          startTime: flightStartTime || Date.now(),
          endTime: Date.now(),
          name,
          points: trackPoints,
          distanceNm,
        };

        addTrack(newTrack);
        toast.success(`✈️ Flight track saved: ${name} (${distanceNm.toFixed(1)} nm)`);
        setHistoryTracks(listTracks());
      }

      setFlightStartTime(null);
      setLiveAlt(null);
      setStripHeight(0);
      setActiveTrack([]);
    }
  }, [flightMode]);


  const stripOffset = mode === "aviation" && !!flightMode ? stripHeight : 0;
  const [activeAirportBriefing, setActiveAirportBriefing] = useState<string | null>(null);
  const [wxCollapsed, setWxCollapsed] = usePersistedState<boolean>("trilok.inflightWxCollapsed", false);
  const [layersCollapsed, setLayersCollapsed] = usePersistedState<boolean>("trilok.layersCollapsed", true);
  const [windsCollapsed, setWindsCollapsed] = usePersistedState<boolean>("trilok.windsCollapsed", false);
  const [windsPanelWidth, setWindsPanelWidth] = useState(260);
  const [windsPanelHeight, setWindsPanelHeight] = useState(180);
  const [layersPanelHeight, setLayersPanelHeight] = useState(300);
  // Independent positioning: Layers at bottom-left, Point Info/Winds at top-left
  const baseBottom = stripOffset + 12;
  const layersBtnBottom = baseBottom;
  const layersPanelOpen = !layersCollapsed;
  const windsTop = leftOpen ? 12 : 56;
  const windsLeft = leftOpen ? 336 : 12;
  const isMobile = useIsMobile();
  const [topMenuOpen, setTopMenuOpen] = useState(false);

  // Close all floating panels and drawers to prevent overlap
  const closeAllSecondaryPanels = useCallback(() => {
    setFpOpen(false);
    setParamsOpen(false);
    setManualsOpen(false);
    setFlightHistoryOpen(false);
    setDrawingsOpen(false);
    setMapSettingsOpen(false);
    setSatelliteStatusOpen(false);
    setMarkedItemsOpen(false);
    setTopMenuOpen(false);
    setModeDropdownOpen(false);
    setMapClickPopup(null);
    setRouteMenu(null);
    setLayersCollapsed(true);
  }, []);

  // Strict mutual exclusion: only ONE major panel can be open at a time
  useEffect(() => {
    if (paramsOpen) {
      setFpOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [paramsOpen]);

  useEffect(() => {
    if (fpOpen) {
      setParamsOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [fpOpen]);

  useEffect(() => {
    if (manualsOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [manualsOpen]);

  useEffect(() => {
    if (flightHistoryOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setManualsOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [flightHistoryOpen]);

  useEffect(() => {
    if (drawingsOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [drawingsOpen]);

  useEffect(() => {
    if (mapSettingsOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setSatelliteStatusOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [mapSettingsOpen]);

  useEffect(() => {
    if (satelliteStatusOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setMarkedItemsOpen(false);
      setTopMenuOpen(false);
    }
  }, [satelliteStatusOpen]);

  useEffect(() => {
    if (markedItemsOpen) {
      setFpOpen(false);
      setParamsOpen(false);
      setManualsOpen(false);
      setFlightHistoryOpen(false);
      setDrawingsOpen(false);
      setMapSettingsOpen(false);
      setSatelliteStatusOpen(false);
      setTopMenuOpen(false);
    }
  }, [markedItemsOpen]);

  // Global Escape key handler to dismiss any active panel, popup or point info
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeAllSecondaryPanels();
        setLeftOpen(false);
        setRightOpen(false);
        if (!flightMode) {
          setSelected(null);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeAllSecondaryPanels, flightMode]);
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
  // Menu opened by tapping the route line (leg) or a route waypoint
  const [routeMenu, setRouteMenu] = useState<
    | { kind: "leg"; lat: number; lon: number; legIdx: number; x: number; y: number }
    | { kind: "wp"; id: string; x: number; y: number }
    | null
  >(null);
  // Signal FlightPlanPanel to open marker modal pre-filled with these coords
  const [pendingMarkerCoords, setPendingMarkerCoords] = useState<{
    lat: number;
    lon: number;
    addToRoute?: boolean;
  } | null>(null);
  const [directToBriefing, setDirectToBriefing] = useState<DirectToBriefing | null>(null);
  const [directToLoading, setDirectToLoading] = useState(false);
  const [directToError, setDirectToError] = useState<string | null>(null);
  const [inFlightDirectToPick, setInFlightDirectToPick] = useState(false);
  const [inFlightMarkPick, setInFlightMarkPick] = useState(false);
  const [liveCeiling, setLiveCeiling] = useState<any>(null);
  const [liveCbRisk, setLiveCbRisk] = useState<"unknown" | "low" | "moderate" | "high" | null>(null);
  const [inflightWxLoading, setInflightWxLoading] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const fetchRouteWinds = useSF(getRouteWinds);
  const fetchDirectToBriefing = useSF(getDirectToBriefing);
  const fetchStability = useSF(getStability);

  // Proximity alerts when flying (sim or actual)
  const proxAlerts = useProximityAlerts(flightMode === "actual" ? livePos : null, liveGs || fp.aircraft.cruiseKts, dismissedProx);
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

  const selectedBriefingData = useMemo(() => {
    if (!activeAirportBriefing) return null;
    return AVIATION_STATIONS.find((s) => s.icao === activeAirportBriefing) || null;
  }, [activeAirportBriefing]);

  const resolveOrigin = (): { lat: number; lon: number; label: string } | null => {
    if (flightMode && livePos) return { lat: livePos.lat, lon: livePos.lon, label: "Aircraft position" };
    if (userLoc) return { lat: userLoc.lat, lon: userLoc.lon, label: "GPS position" };
    return null;
  };

  const activateDirectToRoute = (dest: { lat: number; lon: number }) => {
    const origin = resolveOrigin();
    if (!origin) return;
    // Edge case: Direct-To REPLACES the whole plan. Never do that silently when a route already exists.
    if (fp.waypoints.length > 1 && typeof window !== "undefined" && !window.confirm(`This replaces your current route (${fp.waypoints.length} waypoints) with a direct route. Continue?`)) {
      return;
    }
    const deg = Math.floor(Math.abs(dest.lat));
    const ident = `${deg}${dest.lat >= 0 ? "N" : "S"}${Math.floor(Math.abs(dest.lon))}${dest.lon >= 0 ? "E" : "W"}`;
    fp.setRoute([
      {
        ident: origin.label.startsWith("Aircraft") ? "ACFT" : "HERE",
        name: origin.label,
        lat: origin.lat,
        lon: origin.lon,
        type: "user",
      },
      {
        ident,
        name: `Direct ${ident}`,
        lat: dest.lat,
        lon: dest.lon,
        type: "user",
      },
    ]);
    setSelected(dest);
    setMapClickPopup(null);
    setDirectToBriefing(null);
    setInFlightDirectToPick(false);
    setFpOpen(true);
  };

  // Briefing for map-click Direct To popup
  useEffect(() => {
    if (!mapClickPopup || mode !== "aviation") return;
    const origin = resolveOrigin();
    if (!origin) {
      setDirectToBriefing(null);
      setDirectToError(null);
      return;
    }
    let cancelled = false;
    setDirectToLoading(true);
    setDirectToError(null);
    fetchDirectToBriefing({
      data: {
        from: { lat: origin.lat, lon: origin.lon },
        to: { lat: mapClickPopup.lat, lon: mapClickPopup.lon },
        cruiseAltFt: fp.cruiseAltFt,
        corridorNm: 10,
      },
    })
      .then((b) => {
        if (!cancelled) setDirectToBriefing(b);
      })
      .catch((e) => {
        if (!cancelled) setDirectToError(e?.message ?? "Briefing failed");
      })
      .finally(() => {
        if (!cancelled) setDirectToLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapClickPopup?.lat, mapClickPopup?.lon, userLoc?.lat, userLoc?.lon, livePos?.lat, livePos?.lon, flightMode, fp.cruiseAltFt]);

  // Dynamic route winds + ceiling/CB as aircraft moves during flight
  useEffect(() => {
    let cancelled = false;
    setLiveCeiling(null);
    setLiveCbRisk(null);
    if (!flightMode || !livePos || fp.waypoints.length < 2) return () => { cancelled = true; };
    if (routeLegProgressRef.current.signature !== routeSignature) {
      routeLegProgressRef.current = { signature: routeSignature, index: 0 };
    }
    const routeProgress = remainingRouteLegs(livePos, fp.waypoints, routeLegProgressRef.current.index);
    routeLegProgressRef.current.index = routeProgress.startLegIndex;
    const legs = routeProgress.points;
    if (legs.length < 2) return () => { cancelled = true; };
    fp.setModelLegWinds({});
    setInflightWxLoading(true);
    Promise.all([
      fetchRouteWinds({ data: { altitudeFt: fp.cruiseAltFt, legs } }),
      fetchCeiling({ data: { lat: livePos.lat, lon: livePos.lon } }),
      fetchStability({ data: { lat: livePos.lat, lon: livePos.lon } }),
    ])
      .then(([windRows, ceil, stab]) => {
        if (cancelled) return;
        const fetchedAtUtc = new Date().toISOString();
        const map: Record<number, { speedKts: number; dirFromTrue: number; tempC: number; source: "model"; fetchedAtUtc: string }> = {};
        windRows.forEach((r: any, i: number) => {
          const legIndex = routeProgress.startLegIndex + i;
          if (legIndex < fp.waypoints.length - 1 && r?.speedKts != null && r?.dirFromTrue != null) {
            map[legIndex] = { ...r, source: "model", fetchedAtUtc };
          }
        });
        fp.setModelLegWinds(map);
        setLiveCeiling(ceil);
        setLiveCbRisk(cbRiskFromStability(stab.cape, stab.liftedIndex));
      })
      .catch(() => {
        if (!cancelled) {
          setLiveCeiling(null);
          setLiveCbRisk(null);
        }
      })
      .finally(() => {
        if (!cancelled) setInflightWxLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    flightMode,
    Math.round((livePos?.lat ?? 0) * 20),
    Math.round((livePos?.lon ?? 0) * 20),
    fp.waypoints,
    fp.cruiseAltFt,
    routeSignature,
  ]);

  // Fetch winds for each leg whenever route or cruise alt changes (planning)
  useEffect(() => {
    if (flightMode) return;
    let cancelled = false;
    if (fp.waypoints.length < 2) return () => { cancelled = true; };
    fp.setModelLegWinds({});
    fetchRouteWinds({
      data: {
        altitudeFt: fp.cruiseAltFt,
        legs: fp.waypoints.map((w) => ({ lat: w.lat, lon: w.lon })),
      },
    })
      .then((rows) => {
        if (cancelled) return;
        const fetchedAtUtc = new Date().toISOString();
        const map: Record<number, { speedKts: number; dirFromTrue: number; tempC: number; source: "model"; fetchedAtUtc: string }> = {};
        rows.forEach((r: any, i: number) => {
          if (r?.speedKts != null && r?.dirFromTrue != null) map[i] = { ...r, source: "model", fetchedAtUtc };
        });
        fp.setModelLegWinds(map);
      })
      .catch(() => { });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fp.waypoints, fp.cruiseAltFt]);

  // Debounced fetch of terrain elevation and aeronautical obstacles along the active route
  useEffect(() => {
    if (mode !== "aviation" || fp.waypoints.length < 2) {
      setElevationProfile([]);
      setAllObstacles([]);
      setHighestObstruction(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const [elevationData, obstaclesData] = await Promise.all([
          fetchElevationProfile(fp.waypoints).catch((err) => {
            console.error("Failed to fetch elevation profile", err);
            return [];
          }),
          fetchObstacles(fp.waypoints).catch((err) => {
            console.error("Failed to fetch obstacles", err);
            return [];
          }),
        ]);

        setElevationProfile(elevationData);
        setAllObstacles(obstaclesData);

        const analysis = analyzeObstructions(elevationData, obstaclesData);
        setHighestObstruction(analysis);
      } catch (err) {
        console.error("Obstruction analysis failed:", err);
        setElevationProfile([]);
        setAllObstacles([]);
        setHighestObstruction(null);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [fp.waypoints, mode]);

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
      .catch(() => { });
    // throttle: only refetch when position changes by ~0.1 deg (~10km)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.round((livePos?.lat ?? 0) * 10), Math.round((livePos?.lon ?? 0) * 10), flightMode]);

  const userKeys = useUserKeys();
  const {
    styleId,
    setStyleId,
    overlays,
    toggleOverlay,
    clearOverlays,
    satelliteOpacity,
    setSatelliteOpacity,
    aviationPrefs,
    setAviationPrefs,
  } = useMapPreferences();
  const [rvReady, setRvReady] = useState({ radar: false, satellite: false });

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
  const fetchSigmets = useSF(getSigmets);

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
  const [sigmetFeed, setSigmetFeed] = useState<{ status: "ok" | "error"; fetchedAt: string; items: any[] } | null>(null);

  const [alerts, setAlerts] = useState<any[]>([]);
  const [cyclones, setCyclones] = useState<any[]>([]);
  const [alertsUnavailable, setAlertsUnavailable] = useState(false);
  const [cyclonesUnavailable, setCyclonesUnavailable] = useState(false);

  // Load grids by mode
  useEffect(() => {
    let active = true;
    setCities([]);
    setAirports([]);
    setPorts([]);
    if (!isOnline) {
      if (mode === "aviation") setSigmetFeed({ status: "error", fetchedAt: new Date().toISOString(), items: [] });
      if (mode === "ground") { setAlerts([]); setAlertsUnavailable(true); }
      if (mode === "marine") { setCyclones([]); setCyclonesUnavailable(true); }
      const cache = getOfflineCache();
      if (cache) {
        setOfflineCacheAgeMin(Math.max(0, Math.floor((Date.now() - cache.cachedAt) / 60000)));
        if (mode === "ground") {
          setCities(Object.values(cache.stations).filter(s => !s.icao && s.city !== "port").map(c => ({
            name: c.name,
            lat: c.lat,
            lon: c.lon,
            temperature: null,
            windSpeed: null,
            windDirection: null,
            weatherCode: null
          })));
        } else if (mode === "aviation") {
          setAirports(Object.values(cache.stations).filter(s => s.icao).map(a => ({
            icao: a.icao,
            name: a.name,
            lat: a.lat,
            lon: a.lon,
            category: null,
            windSpeed: null,
            windDirection: null,
            visibility: null,
            ceiling: null
          })));
        } else if (mode === "marine") {
          setPorts(Object.values(cache.stations).filter(s => s.city === "port").map(p => ({
            name: p.name,
            lat: p.lat,
            lon: p.lon,
            beaufort: null,
            beaufortLabel: "NO DATA"
          })));
        }
      }
      if (!cache) setOfflineCacheAgeMin(null);
      return () => { active = false; };
    }

    setOfflineCacheAgeMin(null);

    if (mode === "ground") {
      setAlerts([]);
      setAlertsUnavailable(false);
      fetchGroundGrid().then((result) => { if (active) setCities(result); }).catch(() => { if (active) setCities([]); });
      fetchAlerts({ data: { userKeys } }).then((result) => { if (active) { setAlerts(result); setAlertsUnavailable(false); } }).catch(() => { if (active) { setAlerts([]); setAlertsUnavailable(true); } });
    } else if (mode === "aviation") {
      fetchAirports().then((result) => { if (active) setAirports(result); }).catch(() => { if (active) setAirports([]); });
      fetchSigmets().then((result) => { if (active) setSigmetFeed(result); }).catch(() => { if (active) setSigmetFeed({ status: "error", fetchedAt: new Date().toISOString(), items: [] }); });
    } else if (mode === "marine") {
      setCyclones([]);
      setCyclonesUnavailable(false);
      fetchPorts().then((result) => { if (active) setPorts(result); }).catch(() => { if (active) setPorts([]); });
      fetchCyclones().then((result) => { if (active) { setCyclones(result); setCyclonesUnavailable(false); } }).catch(() => { if (active) { setCyclones([]); setCyclonesUnavailable(true); } });
    }
    return () => { active = false; };
  }, [mode, userKeys.imdApiKey, userKeys.imdApiBaseUrl, isOnline]);

  // Reset aviation-specific states when leaving aviation mode
  useEffect(() => {
    if (mode !== "aviation") {
      setActiveAirportBriefing(null);
      setFlightMode(null);
      setLivePos(null);
      setLiveHdg(0);
      setLiveGs(0);
      setHudOpen(false);
      setFpOpen(false);
      setParamsOpen(false);
      setFpPickMode(false);
      setPendingMarkerCoords(null);
      setDirectToBriefing(null);
      setInFlightDirectToPick(false);
      setInFlightMarkPick(false);
      setManualsOpen(false);
    }
  }, [mode]);

  // Load point data on selection change
  useEffect(() => {
    setOfflinePointSource(null);
    if (!selected) {
      setCurrent(null);
      setForecast(null);
      setAqi(null);
      setWinds(null);
      setCeiling(null);
      setAvForecast(null);
      setWaves(null);
      setPlaceName("No point selected");
      return;
    }
    const { lat, lon } = selected;
    let active = true;
    setCurrent(null);
    setForecast(null);
    setAqi(null);
    setWinds(null);
    setCeiling(null);
    setAvForecast(null);
    setWaves(null);
    setPlaceName(`Point ${lat.toFixed(3)}, ${lon.toFixed(3)}`);

    if (!isOnline) {
      const cache = getOfflineCache();
      if (cache) {
        const cachedKeys = Object.keys(cache.weatherByCoord);
        let closestKey = "";
        let minD = Infinity;
        cachedKeys.forEach(k => {
          const [klat, klon] = k.split(",").map(Number);
          const distanceNm = haversineNm({ lat, lon }, { lat: klat, lon: klon });
          if (distanceNm < minD && distanceNm < 15) {
            minD = distanceNm;
            closestKey = k;
          }
        });

        if (closestKey) {
          const cw = cache.weatherByCoord[closestKey];
          const [sampleLat, sampleLon] = closestKey.split(",").map(Number);
          const closestStation = Object.values(cache.stations)
            .map((station) => ({ station, distanceNm: haversineNm({ lat: sampleLat, lon: sampleLon }, { lat: station.lat, lon: station.lon }) }))
            .sort((a, b) => a.distanceNm - b.distanceNm)[0];
          const sampleName = closestStation && closestStation.distanceNm <= 15 ? closestStation.station.name : "cached route sample";
          setOfflinePointSource({
            name: sampleName,
            lat: sampleLat,
            lon: sampleLon,
            distanceNm: minD,
            ageMin: Math.max(0, Math.floor((Date.now() - cache.cachedAt) / 60000)),
          });
          if (mode === "ground") {
            setCurrent(cw.current);
            setForecast(cw.forecast);
            setAqi(cw.aqi);
          } else if (mode === "aviation") {
            setWinds(cw.winds);
            setCeiling(cw.ceiling);
            setAvForecast(cw.avForecast ?? null);
          } else if (mode === "marine") {
            setWaves(cw.waves);
          }

          const nearStation = Object.values(cache.stations)
            .map((station) => ({ station, distanceNm: haversineNm({ lat, lon }, { lat: station.lat, lon: station.lon }) }))
            .filter((item) => item.distanceNm < 15)
            .sort((a, b) => a.distanceNm - b.distanceNm)[0]?.station;
          if (nearStation) {
            setPlaceName(`Selected point near ${nearStation.name}`);
          } else {
            setPlaceName(`Point ${lat.toFixed(3)}, ${lon.toFixed(3)}`);
          }
        } else {
          setCurrent(null);
          setForecast(null);
          setAqi(null);
          setWinds(null);
          setCeiling(null);
          setAvForecast(null);
          setWaves(null);
          setPlaceName(`Point ${lat.toFixed(3)}, ${lon.toFixed(3)}`);
        }
      } else {
        setCurrent(null);
        setForecast(null);
        setAqi(null);
        setWinds(null);
        setCeiling(null);
        setAvForecast(null);
        setWaves(null);
      }
      return () => { active = false; };
    }

    const applyResult = (request: Promise<any>, setter: (value: any) => void) => {
      request.then((value) => { if (active) setter(value); }).catch(() => { if (active) setter(null); });
    };

    if (mode === "ground") {
      applyResult(fetchGroundCurrent({ data: { lat, lon } }), setCurrent);
      applyResult(fetchGroundForecast({ data: { lat, lon } }), setForecast);
      applyResult(fetchAqi({ data: { lat, lon, userKeys } }), setAqi);
    } else if (mode === "aviation") {
      applyResult(fetchWinds({ data: { lat, lon } }), setWinds);
      applyResult(fetchCeiling({ data: { lat, lon } }), setCeiling);
      applyResult(fetchAvForecast({ data: { lat, lon } }), setAvForecast);
    } else if (mode === "marine") {
      applyResult(fetchWaves({ data: { lat, lon } }), setWaves);
    }
    fetchReverse({ data: { lat, lon, userKeys } })
      .then((r) => { if (active && r) setPlaceName(r.name || r.displayName.split(",")[0]); })
      .catch(() => { });
    return () => { active = false; };
  }, [selected, mode, userKeys.googleMapsApiKey, userKeys.waqiToken, isOnline]);

  // Winds aloft at aircraft live position (during sim/actual flight)
  useEffect(() => {
    let active = true;
    setLiveWinds(null);
    if (!flightMode || !livePos) {
      return () => { active = false; };
    }
    fetchWinds({ data: { lat: livePos.lat, lon: livePos.lon } })
      .then((result) => { if (active) setLiveWinds(result); })
      .catch(() => { if (active) setLiveWinds(null); });
    return () => { active = false; };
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

  const requestGps = useCallback(async (opts?: { panMap?: boolean }) => {
    setLocating(true);
    setGpsError(null);
    try {
      const pos = await getCurrentPositionReliable({ allowNetworkFallback: true });
      setUserLoc({ lat: pos.lat, lon: pos.lon });
      setGpsApproximate(Boolean(pos.approximate));
      if (opts?.panMap !== false) setSelected({ lat: pos.lat, lon: pos.lon });
      setGpsConsentOpen(false);
    } catch (e) {
      console.error(e);
      setGpsApproximate(false);
      setGpsError(e instanceof Error ? e.message : "Could not get GPS position.");
    } finally {
      setLocating(false);
    }
  }, []);

  const handleGPS = () => requestGps({ panMap: true });

  // Prompt for GPS when flight plan opens (needed for Direct To origin)
  useEffect(() => {
    if (!fpOpen || mode !== "aviation") return;
    if (resolveOrigin()) {
      setGpsConsentOpen(false);
      return;
    }
    setGpsConsentOpen(true);
  }, [fpOpen, mode, userLoc, livePos, flightMode]);

  const ModeIcon = MODE_META[mode].icon;
  const severeAlert = alerts.find((a) => a.severity === "severe") || cyclones[0];

  const activeFlightLeg = useMemo(() => {
    if (!flightMode || !livePos || !fp.legs.length) return null;
    return fp.legs.reduce((best, leg) =>
      haversineNm(livePos, leg.from) < haversineNm(livePos, best.from) ? leg : best,
    );
  }, [flightMode, livePos, fp.legs]);

  const hasRouteOrigin = Boolean(resolveOrigin());

  const renderMenuOptions = () => {
    const showForecast = mode === "ground" && forecast && !rightOpen;
    const showAviationMenu = mode === "aviation";
    const showHud = mode === "aviation" && !!flightMode && !hudOpen;

    return (
      <>
        <button
          onClick={() => {
            closeAllSecondaryPanels();
            setMarkedItemsOpen(true);
          }}
          className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start shrink-0"
        >
          <BookmarkCheck className="h-3.5 w-3.5 text-aviation" />
          <span>Marked Items ({fp.waypoints.length + customMarkers.length + drawings.length})</span>
        </button>
        <button
          onClick={() => {
            closeAllSecondaryPanels();
            setDrawingsOpen(true);
          }}
          className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start shrink-0"
        >
          <Palette className="h-3.5 w-3.5 text-aviation" />
          Drawings & Bounds
        </button>
        {showAviationMenu && (
          <div className="flex flex-col gap-1 w-full shrink-0">
            {!fpOpen && !flightMode && (
              <button
                onClick={() => {
                  closeAllSecondaryPanels();
                  setFpOpen(true);
                }}
                className="h-9 px-3 flex items-center gap-2 rounded-md bg-aviation text-slate-900 text-xs font-semibold hover:opacity-90 transition w-full text-left justify-start"
              >
                <Plane className="h-3.5 w-3.5" />
                Flight Plan
              </button>
            )}
            {flightMode && (
              <button
                onClick={() => {
                  setFlightMode(null);
                  setLivePos(null);
                  setLiveGs(0);
                  setHudOpen(false);
                  setLiveWx(null);
                  setInFlightDirectToPick(false);
                  setFpOpen(true);
                  setTopMenuOpen(false);
                }}
                className="h-9 px-3 flex items-center gap-2 rounded-md bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition w-full text-left justify-start"
              >
                🛑 End Flight & Plan
              </button>
            )}
            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setParamsOpen(true);
              }}
              className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start"
            >
              <Sliders className="h-3.5 w-3.5 text-aviation" />
              Parameters
            </button>
            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setManualsOpen(true);
              }}
              className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start"
            >
              <BookOpen className="h-3.5 w-3.5 text-aviation" />
              Manuals / Charts
            </button>
            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setFlightHistoryOpen(true);
              }}
              className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start"
            >
              <History className="h-3.5 w-3.5 text-aviation" />
              Flight History
            </button>
            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setMapSettingsOpen(true);
              }}
              className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start"
            >
              <Settings className="h-3.5 w-3.5 text-aviation" />
              Map
            </button>
            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setSatelliteStatusOpen(true);
              }}
              className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition w-full text-left justify-start"
            >
              <Radio className="h-3.5 w-3.5 text-aviation" />
              Satellite Status
            </button>
          </div>
        )}
        {showHud && (
          <button
            onClick={() => {
              setHudOpen(true);
              setTopMenuOpen(false);
            }}
            className="h-9 px-3 flex items-center gap-2 rounded-md bg-slate-900/90 border border-cyan-500/50 text-cyan-300 hover:text-white text-xs font-semibold transition shrink-0"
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
            className="h-9 px-3 flex items-center gap-2 rounded-md bg-secondary text-foreground text-xs font-semibold hover:bg-accent transition shrink-0"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            Forecast
          </button>
        )}
      </>
    );
  };

  return (
    <ErrorBoundary label="Trilok">
      <div
        className="flex flex-col h-[100dvh] w-screen bg-background text-foreground overflow-hidden"
        style={{
          paddingLeft: "var(--sal)",
          paddingRight: "var(--sar)",
          paddingBottom: "var(--sab)",
          paddingTop: headerOpen ? undefined : "var(--sat)",
        }}
      >
        <SplashScreen />
        <ClientOnly fallback={null}>
          <Suspense fallback={null}>
            <PermissionGate />
          </Suspense>
        </ClientOnly>
        <NetworkBanner />
        <TopProgress />
        {/* Offline Status Banner */}
        {!isOnline && (
          <div className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-[11px] uppercase tracking-wider shadow-lg animate-pulse z-[2000] shrink-0 border-b border-amber-600">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Offline: cached data may be stale; weather alerts are unavailable. Verify official sources.</span>
          </div>
        )}
        {flightMode === "actual" && fp.legs.some((leg: any) => !leg.wind) && (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-[2200] max-w-[95vw] rounded border border-severe bg-severe/95 px-3 py-2 text-center text-xs font-bold text-white shadow-lg"
            style={{ top: headerOpen ? "calc(3.5rem + var(--sat) + 0.5rem)" : "calc(var(--sat) + 0.5rem)" }}
          >
            NO WIND DATA — actual-flight route estimates are incomplete. Verify current winds and do not rely on calm-wind ETE/fuel values.
          </div>
        )}

        {/* GPS consent — shown when opening flight plan without a position */}
        {gpsConsentOpen &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed inset-0 z-[2500] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
              <div className="w-full max-w-sm rounded-xl bg-panel border border-border shadow-2xl p-4 text-sm">
                <div className="flex items-center gap-2 mb-2">
                  <MapPin className="h-5 w-5 text-aviation shrink-0" />
                  <h3 className="font-semibold text-base">Enable GPS for flight planning</h3>
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed mb-4">
                  Direct To routes start from your current position. Choose <b>Allow GPS</b> and accept the browser
                  prompt. If device GPS is unavailable (common on desktop), we use an approximate network location
                  so you can still activate routes.
                </p>
                {!isGeolocationSupported() && (
                  <p className="mb-3 text-[11px] text-muted-foreground">
                    GPS not supported here — we will use approximate network location if you continue.
                  </p>
                )}
                {gpsError && (
                  <div className="mb-3 text-[11px] text-destructive bg-destructive/10 border border-destructive/30 rounded px-2 py-1.5">
                    {gpsError}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setGpsConsentOpen(false)}
                    className="flex-1 h-9 rounded-md bg-secondary text-muted-foreground hover:text-foreground text-xs font-medium"
                  >
                    Not now
                  </button>
                  <button
                    type="button"
                    onClick={() => requestGps({ panMap: true })}
                    disabled={locating}
                    className="flex-1 h-9 rounded-md bg-aviation text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                  >
                    {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
                    {locating ? "Locating…" : "Allow GPS"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}

        {/* Top bar */}
        {headerOpen && (
          <header className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 h-[calc(3.5rem+var(--sat))] pt-[var(--sat)] border-b border-border bg-panel backdrop-blur-md z-[1000]">


            {/* Logo icon + responsive text */}
            <div className="flex items-center gap-1.5 sm:gap-2 mr-1 sm:mr-4 shrink-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-saffron via-white to-india-green shrink-0">
                <Cloud className="h-4 w-4 text-slate-900" />
              </div>
              <div className="hidden sm:block">
                <div className="text-sm font-semibold tracking-tight leading-none">Trilok</div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground leading-none mt-0.5">
                  Weather Intelligence
                </div>
              </div>
            </div>

            {/* Mode switcher (Responsive) */}
            <div className="relative shrink-0">
              {/* Desktop Horizontal Tabs */}
              <nav className="hidden md:flex items-center bg-secondary rounded-md p-1 gap-1">
                {(Object.keys(MODE_META) as Mode[]).map((m) => {
                  const meta = MODE_META[m];
                  const Icon = meta.icon;
                  const active = m === mode;
                  return (
                    <Link
                      key={m}
                      to={meta.path}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-all ${active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                        }`}
                      style={active ? { boxShadow: `0 0 0 1px ${meta.color}55, 0 0 12px ${meta.color}33` } : {}}
                    >
                      <Icon className="h-3.5 w-3.5" style={{ color: active ? meta.color : undefined }} />
                      {meta.label}
                    </Link>
                  );
                })}
              </nav>

              {/* Mobile Dropdown Button (only the active mode symbol remains) */}
              <div className="md:hidden">
                <button
                  onClick={() => setModeDropdownOpen((v) => !v)}
                  className="flex items-center justify-center h-9 w-9 rounded-md bg-secondary text-foreground border border-border/50 hover:bg-accent transition"
                  style={{ boxShadow: `0 0 8px ${MODE_META[mode].color}33` }}
                  title={`Active Mode: ${MODE_META[mode].label} (Tap to change)`}
                >
                  {(() => {
                    const ActiveIcon = MODE_META[mode].icon;
                    return <ActiveIcon className="h-4 w-4" style={{ color: MODE_META[mode].color }} />;
                  })()}
                </button>

                {modeDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-[1050]" onClick={() => setModeDropdownOpen(false)} />
                    <div className="absolute left-0 mt-1.5 w-36 bg-popover border border-border rounded-md shadow-xl z-[1100] py-1">
                      {(Object.keys(MODE_META) as Mode[]).map((m) => {
                        const meta = MODE_META[m];
                        const Icon = meta.icon;
                        const active = m === mode;
                        return (
                          <Link
                            key={m}
                            to={meta.path}
                            onClick={() => setModeDropdownOpen(false)}
                            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors hover:bg-accent ${active ? "text-foreground bg-accent/40" : "text-muted-foreground hover:text-foreground"
                              }`}
                          >
                            <Icon className="h-3.5 w-3.5" style={{ color: meta.color }} />
                            {meta.label}
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Hazard Alert Chip (S1 / MAPUX-01 Fix) */}
            {mode === "aviation" && sigmetFeed && (
              sigmetFeed.status === "error" ? (
                <button
                  onClick={() => setAlertsOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-semibold hover:bg-amber-500/30 transition shrink-0 ml-1"
                  title="SIGMET Feed Alert — tap for details"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden xs:inline">Feed Alert</span>
                </button>
              ) : sigmetFeed.items.length > 0 ? (
                <button
                  onClick={() => setAlertsOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-semibold hover:bg-rose-500/30 transition shrink-0 ml-1 animate-pulse"
                  title={`${sigmetFeed.items.length} Active India FIR SIGMETs (Tap to view)`}
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                  <span>{sigmetFeed.items.length} <span className="hidden xs:inline">SIGMET{sigmetFeed.items.length === 1 ? "" : "s"}</span></span>
                </button>
              ) : null
            )}

            {/* Search */}
            <div className="relative flex-1 max-w-[140px] xs:max-w-[180px] sm:max-w-md sm:ml-auto ml-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  handleSearch(e.target.value);
                }}
                placeholder={
                  mode === "aviation"
                    ? "Search airport/city..."
                    : mode === "marine"
                      ? "Search port/city..."
                      : "Search city..."
                }
                className="w-full pl-8 pr-8 h-9 rounded-md bg-input border border-border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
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
              className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 shrink-0"
              title="My Location"
            >
              {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">My Location</span>
            </button>

            <button
              onClick={() => {
                closeAllSecondaryPanels();
                setMarkedItemsOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 px-2 sm:px-2.5 h-9 rounded-md bg-secondary text-foreground hover:bg-accent border border-border/50 text-xs font-semibold transition shrink-0"
              title="Marked Items (Routes, Waypoints, Areas, Tracks)"
            >
              <BookmarkCheck className="h-4 w-4 text-aviation" />
              <span className="hidden md:inline">Marked</span>
              <span className="text-[10px] font-mono px-1 rounded bg-aviation/15 text-aviation font-bold">
                {fp.waypoints.length + customMarkers.length + drawings.length}
              </span>
            </button>

            <Link
              to="/settings"
              title="API key settings"
              className="flex items-center justify-center h-9 w-9 rounded-md bg-secondary text-muted-foreground hover:text-foreground transition shrink-0"
            >
              <Settings className="h-4 w-4" />
            </Link>

            {(() => {
              const showForecast = mode === "ground" && forecast && !rightOpen;
              const showAviationMenu = mode === "aviation";
              const showHud = mode === "aviation" && !!flightMode && !hudOpen;
              if (!showForecast && !showAviationMenu && !showHud) return null;

              return (
                <div className="relative shrink-0 z-[1100]">
                  <button
                    onClick={() => setTopMenuOpen((v) => !v)}
                    title="Actions"
                    className="h-9 w-9 flex items-center justify-center rounded-md bg-secondary text-foreground hover:bg-accent transition border border-border/50"
                  >
                    {topMenuOpen ? <X className="h-4 w-4" /> : <MoreVertical className="h-4 w-4" />}
                  </button>
                  {topMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-[1050]" onClick={() => setTopMenuOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-52 flex flex-col gap-1.5 rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-xl p-1.5 max-h-[calc(100dvh-120px)] overflow-y-auto panel-scroll z-[1100]">
                        {renderMenuOptions()}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
          </header>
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
            className={`${leftOpen ? "w-[320px] max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:left-0 max-[1099px]:z-[1300] max-[1099px]:w-[min(340px,92vw)] max-[1099px]:shadow-2xl" : "hidden"} shrink-0 border-r border-border bg-panel/95 backdrop-blur-md p-4 overflow-y-auto panel-scroll relative`}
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
              {!isOnline && selected && (offlinePointSource ? (
                <div className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] leading-relaxed text-amber-200">
                  Cache sample: {offlinePointSource.name} ({offlinePointSource.distanceNm.toFixed(1)} NM away; {offlinePointSource.ageMin} min old). Coordinates: {offlinePointSource.lat.toFixed(3)}, {offlinePointSource.lon.toFixed(3)}. These values are from the sample location, not this selected point.
                </div>
              ) : (
                <div className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] text-amber-200">
                  NO CACHE SAMPLE WITHIN 15 NM · selected-point weather is unavailable.
                </div>
              ))}
            </div>

            {mode === "ground" && current && (
              <div className="space-y-4">
                <DataBadge source={isOnline ? "Open-Meteo" : "Offline cache"} kind={isOnline ? "MODEL" : "CACHED"} ageMin={isOnline ? undefined : offlineCacheAgeMin} />
                <div className="rounded-lg bg-card p-4 border border-border">
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl font-num font-semibold">{current.temperature == null ? "NO DATA" : Math.round(current.temperature)}</span>
                    {current.temperature != null && <span className="text-xl text-muted-foreground">°C</span>}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Feels like <span className="font-num">{current.apparentTemperature == null ? "NO DATA" : `${Math.round(current.apparentTemperature)}°`}</span> ·{" "}
                    {current.weatherCode == null ? "NO DATA" : WEATHER_LABELS[current.weatherCode] ?? "NO DATA"}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Stat
                    label="Wind"
                    value={current.windSpeed == null ? "NO DATA" : `${current.windSpeed.toFixed(1)} m/s`}
                    sub={current.windDirection == null ? undefined : `${Math.round(current.windDirection)}°`}
                  />
                  <Stat label="Humidity" value={current.humidity == null ? "NO DATA" : `${Math.round(current.humidity)}%`} />
                  <Stat label="Pressure" value={current.pressure == null ? "NO DATA" : `${Math.round(current.pressure)}`} sub={current.pressure == null ? undefined : "hPa"} />
                  <Stat label="Clouds" value={current.cloudCover == null ? "NO DATA" : `${Math.round(current.cloudCover)}%`} />
                  <Stat label="Visibility" value={current.visibility == null ? "NO DATA" : `${(current.visibility / 1000).toFixed(1)}`} sub={current.visibility == null ? undefined : "km"} />
                  <Stat label="UV" value={current.uvIndex == null ? "NO DATA" : current.uvIndex.toFixed(1)} />
                </div>

                {aqi && (
                  <div className="rounded-lg bg-card p-3 border border-border">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs uppercase tracking-wider text-muted-foreground">Air Quality</span>
                      <DataBadge source={isOnline ? "Air-quality feed" : "Offline cache"} kind={isOnline ? "MODEL" : "CACHED"} ageMin={isOnline ? undefined : offlineCacheAgeMin} />
                      <span className="text-lg font-num font-semibold">{aqi.aqi == null ? "NO DATA" : aqi.aqi}</span>
                    </div>
                    <div className="text-xs text-muted-foreground font-num">
                      PM2.5 {aqi.pm25 == null ? "NO DATA" : aqi.pm25.toFixed(1)} · PM10 {aqi.pm10 == null ? "NO DATA" : aqi.pm10.toFixed(1)} · NO₂ {aqi.no2 == null ? "NO DATA" : aqi.no2.toFixed(1)}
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
                    distanceNm: haversineNm(a, selected),
                  })).sort((x, y) => x.distanceNm - y.distanceNm)[0]
                  : null;
                const matched = airports.find((x: any) => nearAirport && x.icao === nearAirport.a.icao);
                const showAirport = nearAirport && nearAirport.distanceNm <= 15;
                const freshCategory = matched?.category && matched.ageMin != null && matched.ageMin <= 90
                  ? matched.category
                  : null;
                const categoryColors: Record<string, string> = { VFR: "#22c55e", MVFR: "#3b82f6", IFR: "#ef4444", LIFR: "#a855f7" };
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
                            <div className="text-[10px] text-muted-foreground">{nearAirport.distanceNm.toFixed(1)} NM from selected point</div>
                          </div>
                          {matched && (
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded"
                              style={{
                                background: freshCategory ? `${categoryColors[freshCategory] ?? "#64748b"}30` : "#64748b30",
                                color: freshCategory ? categoryColors[freshCategory] ?? "#64748b" : "#94a3b8",
                              }}
                            >
                              {freshCategory ?? "NO OBS"}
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
                              Wind: <b>{matched.windSpeed == null ? "NO DATA" : Math.round(matched.windSpeed)}</b>{matched.windSpeed != null && "kt"} @ {matched.windDirection == null ? "NO DATA" : `${Math.round(matched.windDirection)}°`}
                            </div>
                          )}
                          {matched && (
                            <div>
                              Vis: <b>{matched.visibility == null ? "NO DATA" : (matched.visibility * 1.60934).toFixed(1)}</b>{matched.visibility != null && " km"}
                            </div>
                          )}
                          {matched?.raw && <DataBadge source="NOAA AWC" kind="OBSERVED" ageMin={matched.ageMin} />}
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
                                {a.direction != null && <span className="inline-block" style={{ transform: `rotate(${a.direction}deg)` }}>↑</span>}
                                <span>{a.direction == null ? "NO DATA" : `${Math.round(a.direction)}°`}</span>
                              </div>
                              <div className="text-right">{a.speed == null ? "NO DATA" : `${Math.round(a.speed)}kt`}</div>
                              <div className="text-right">{a.temperature == null ? "NO DATA" : `${Math.round(a.temperature)}°C`}</div>
                            </Fragment>
                          ))}
                        </div>
                      </div>
                    )}
                    {ceiling && (
                      <div className="grid grid-cols-2 gap-2">
                        <DataBadge source="Open-Meteo" kind="MODEL" />
                        <Stat label="Visibility" value={ceiling.visibility == null ? "NO DATA" : `${(ceiling.visibility / 1000).toFixed(1)}`} sub={ceiling.visibility == null ? undefined : "km"} />
                        <Stat label="Freezing Lvl" value={ceiling.freezingLevel == null ? "NO DATA" : `${Math.round(ceiling.freezingLevel * 3.28084)}`} sub={ceiling.freezingLevel == null ? undefined : "ft"} />
                        <Stat label="Clouds Low" value={ceiling.cloudLow == null ? "NO DATA" : `${Math.round(ceiling.cloudLow)}%`} />
                        <Stat label="Dew Point" value={ceiling.dewPoint == null ? "NO DATA" : `${Math.round(ceiling.dewPoint)}°C`} />
                      </div>
                    )}

                    {avForecast && avForecast.length > 0 && (
                      <div className="rounded-lg bg-card p-3 border border-border">
                        <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Next 12 Hours · °C · kt · km visibility <DataBadge source="Open-Meteo" kind="MODEL" /></div>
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
                              <span className="w-12">{f.temperature == null ? "NO DATA" : `${Math.round(f.temperature)}°C`}</span>
                              <span className="w-20">
                                {f.windSpeed == null || f.windDirection == null ? "NO DATA" : `${Math.round(f.windSpeed)}kt ${Math.round(f.windDirection)}°`}
                              </span>
                              <span className="w-14">{f.visibility == null ? "NO DATA" : `${(f.visibility / 1000).toFixed(1)} km`}</span>
                              <span
                                className="w-10 text-right"
                                style={{ color: f.cloudLow == null ? "#94a3b8" : f.cloudLow > 60 ? "#ef4444" : f.cloudLow > 30 ? "#eab308" : "#22c55e" }}
                              >
                                {f.cloudCover == null ? "NO DATA" : `${Math.round(f.cloudCover)}%`}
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
                <DataBadge source="Open-Meteo Marine" kind="MODEL" />
                <div className="rounded-lg bg-card p-4 border border-border">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-num font-semibold">{waves.waveHeight == null ? "NO DATA" : waves.waveHeight.toFixed(1)}</span>
                    {waves.waveHeight != null && <span className="text-lg text-muted-foreground">m</span>}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Wave dir {waves.waveDirection == null ? "NO DATA" : `${Math.round(waves.waveDirection)}°`} · Period {waves.wavePeriod == null ? "NO DATA" : `${waves.wavePeriod.toFixed(1)}s`}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Stat
                    label="Swell"
                    value={waves.swellHeight == null ? "NO DATA" : `${waves.swellHeight.toFixed(1)} m`}
                    sub={waves.swellDirection == null ? "NO DATA" : `${Math.round(waves.swellDirection)}°`}
                  />
                  <Stat label="Wind wave" value={waves.windWaveHeight == null ? "NO DATA" : `${waves.windWaveHeight.toFixed(1)} m`} />
                  <Stat label="Sea temp" value={waves.sst == null ? "NO DATA" : `${waves.sst.toFixed(1)}°C`} />
                  <Stat label="Swell period" value={waves.swellPeriod == null ? "NO DATA" : `${waves.swellPeriod.toFixed(1)}s`} />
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
            {isOnline && mode === "ground" && alertsUnavailable && (
              <div className="mt-3 rounded border border-warning/30 bg-warning/5 p-2 text-[11px] text-muted-foreground">
                IMD alerts could not be loaded. Check current official advisories.
              </div>
            )}
            {isOnline && mode === "marine" && cyclonesUnavailable && (
              <div className="mt-3 rounded border border-warning/30 bg-warning/5 p-2 text-[11px] text-muted-foreground">
                Cyclone advisories could not be loaded. Check current official advisories.
              </div>
            )}
            {!isOnline && (mode === "ground" || mode === "marine") && (
              <div className="mt-3 rounded border border-warning/30 bg-warning/5 p-2 text-[11px] text-muted-foreground">
                {mode === "ground" ? "IMD alerts are unavailable offline." : "Cyclone advisories are unavailable offline."} Check current official advisories.
              </div>
            )}
          </aside>
          {!leftOpen && (
            <button
              onClick={() => setLeftOpen(true)}
              title="Open panel"
              className={`absolute top-3 ${headerOpen ? "left-3" : "left-14"} z-[500] h-9 w-9 flex items-center justify-center rounded-md bg-panel backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition`}
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {/* Map */}
          <div
            className="flex-1 relative"
            ref={mapContainerRef}
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest(".leaflet-container")) return;
              if (!target.closest("[data-map-popup]")) setMapClickPopup(null);
            }}
          >
            {isMounted ? (
              <Suspense
                fallback={
                  <div className="h-full w-full flex items-center justify-center text-muted-foreground">Loading map…</div>
                }
              >
                <MapShell
                  mode={mode}
                  userLocation={userLoc}
                  selected={selected}
                  onSelect={(p) => {
                    setRouteMenu(null);
                    setSelected(p);
                  }}
                  onLongPress={(p, pixelEvent) => {
                    setRouteMenu(null);
                    if (inFlightDirectToPick && livePos) {
                      activateDirectToRoute(p);
                      return;
                    }
                    if (inFlightMarkPick) {
                      setPendingMarkerCoords({ lat: p.lat, lon: p.lon, addToRoute: true });
                      setFpOpen(true);
                      setInFlightMarkPick(false);
                      return;
                    }
                    if (fpPickMode) {
                      setPendingMarkerCoords({ lat: p.lat, lon: p.lon, addToRoute: true });
                      setFpOpen(true);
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
                  onMapClick={() => {
                    setRouteMenu(null);
                    setTopMenuOpen(false);
                    setModeDropdownOpen(false);
                    setMapClickPopup(null);
                    if (inFlightDirectToPick || inFlightMarkPick || fpPickMode) {
                      return;
                    }
                    closeAllSecondaryPanels();
                    if (!flightMode) {
                      setSelected(null);
                    }
                  }}
                  isPickingMode={!!(inFlightDirectToPick || inFlightMarkPick || fpPickMode)}
                  cityData={cities}
                  airportData={airports}
                  portData={ports}
                  mapStyleId={styleId}
                  googleMapsApiKey={userKeys.googleMapsApiKey}
                  maplibreStyleUrl={userKeys.maplibreStyleUrl}
                  owmApiKey={userKeys.owmApiKey}
                  activeOverlays={overlays}
                  onRainViewerReady={setRvReady}
                  routeWaypoints={mode === "aviation" ? fp.waypoints : undefined}
                  onRouteClick={(i) => {
                    const r = mapContainerRef.current?.getBoundingClientRect();
                    setMapClickPopup(null);
                    setRouteMenu({ kind: "leg", lat: i.lat, lon: i.lon, legIdx: i.legIdx, x: i.clientX - (r?.left ?? 0), y: i.clientY - (r?.top ?? 0) });
                  }}
                  onRouteWaypointClick={(i) => {
                    const r = mapContainerRef.current?.getBoundingClientRect();
                    setMapClickPopup(null);
                    setRouteMenu({ kind: "wp", id: i.id, x: i.clientX - (r?.left ?? 0), y: i.clientY - (r?.top ?? 0) });
                  }}
                  customMarkers={customMarkers}
                  livePosition={flightMode === "sim" ? simPos : flightMode === "actual" ? livePos : null}
                  livePositionMode={flightMode ?? undefined}
                  liveHeading={flightMode === "sim" ? simHdg : liveHdg}
                  proximityTargets={
                    flightMode
                      ? proxAlerts.map((a) => ({ id: a.id, ident: a.ident, lat: a.lat, lon: a.lon, kind: a.kind }))
                      : undefined
                  }
                  onPoiClick={flightMode ? restoreProx : undefined}
                  onSelectAirport={setActiveAirportBriefing}
                  gibsSatellite={userKeys.gibsSatellite}
                  gibsDate={userKeys.gibsDate}
                  gibsBaseUrl={userKeys.gibsBaseUrl}
                  satelliteOpacity={satelliteOpacity}
                  activeTrack={activeTrack}
                  historyTracks={
                    overlays["history"]
                      ? historyTracks.filter((t) => !hiddenTrackIds.has(t.id))
                      : []
                  }
                  drawings={drawings}
                  drawingMode={drawingMode}
                  activeColor={activeColor}
                  activeWeight={activeWeight}
                  activeFill={activeFill}
                  circleRadiusNm={circleRadiusNm}
                  activeDrawingPoints={activeDrawingPoints}
                  setActiveDrawingPoints={setActiveDrawingPoints}
                  editingShapeId={editingShapeId}
                  onDrawingCompleted={(completedShape) => {
                    if ((window as any).skyNav_onDrawingCompleted) {
                      (window as any).skyNav_onDrawingCompleted(completedShape);
                    }
                  }}
                  aviationPrefs={aviationPrefs}
                  showObstructions={showObstructions}
                  highestObstruction={highestObstruction}
                  allObstacles={allObstacles}
                  elevationProfile={elevationProfile}
                />
              </Suspense>
            ) : (
              <div className="h-full w-full flex items-center justify-center text-muted-foreground">Loading map…</div>
            )}

            <Suspense fallback={null}>
              <WeatherLayerPanel
                mode={mode}
                activeStyleId={styleId}
                onStyleChange={(s: MapStyle) => setStyleId(s.id)}
                activeOverlays={overlays}
                onToggleOverlay={toggleOverlay}
                onClearOverlays={clearOverlays}
                maplibreStyleUrl={userKeys.maplibreStyleUrl ?? ""}
                onSaveKeys={(maplibreStyleUrl) => saveApiKeys({ ...userKeys, maplibreStyleUrl })}
                rvRadarReady={rvReady.radar}
                rvSatReady={rvReady.satellite}
                gibsSatellite={userKeys.gibsSatellite}
                gibsDate={userKeys.gibsDate}
                gibsBaseUrl={userKeys.gibsBaseUrl}
                satelliteOpacity={satelliteOpacity}
                onUpdateSatelliteOpacity={setSatelliteOpacity}
                bottomOffsetPx={layersBtnBottom}
                leftOffsetPx={0}
                onSizeChange={(s) => setLayersPanelHeight(s.height)}
                collapsed={layersCollapsed}
                onToggleCollapsed={() => setLayersCollapsed((v) => !v)}
              />
            </Suspense>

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
                    <div
                      className="absolute z-[900] flex items-center rounded-xl bg-panel/95 border border-border backdrop-blur-md shadow-xl text-xs font-semibold overflow-hidden"
                      style={{ top: windsTop, left: windsLeft }}
                    >
                      <button
                        onClick={() => setWindsCollapsed(false)}
                        title={flying ? "Show winds at aircraft" : "Show point info"}
                        className="flex items-center gap-1.5 px-3 h-9 text-muted-foreground hover:text-foreground transition"
                      >
                        <Wind className="h-4 w-4" />
                        <span className="hidden sm:inline font-sans">{flying ? "Winds Aloft" : "Point Wx"}</span>
                      </button>
                      <button
                        onClick={() => setSelected(null)}
                        title="Close"
                        className="px-2 h-9 text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition border-l border-border/40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                }
                return (
                  <DraggablePanel
                    id="selected-point-info"
                    defaultWidth={260}
                    minWidth={240}
                    maxWidth={360}
                    minHeight={100}
                    maxHeight={380}
                    onSizeChange={(s) => { setWindsPanelWidth(s.width); setWindsPanelHeight(s.height); }}
                    className="absolute z-[900] rounded-xl bg-panel/95 backdrop-blur-md border border-border shadow-2xl text-xs overflow-hidden"
                    style={{ top: windsTop, left: windsLeft, maxHeight: "calc(100dvh - 140px)" }}
                  >
                    <div className="p-3 flex-1 flex flex-col min-h-0 text-xs">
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
                            className="text-muted-foreground hover:text-foreground p-0.5 rounded hover:bg-secondary/60 transition"
                          >
                            <EyeOff className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setSelected(null)}
                            title="Close point info"
                            className="text-muted-foreground hover:text-foreground p-0.5 rounded hover:bg-secondary/60 transition"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {mode === "ground" && current && (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-num">
                          <DataBadge source={isOnline ? "Open-Meteo" : "Offline cache"} kind={isOnline ? "MODEL" : "CACHED"} ageMin={isOnline ? undefined : offlineCacheAgeMin} />
                          <div>🌡 {current.temperature == null ? "NO DATA" : `${Math.round(current.temperature)}°C`}</div>
                          <div>
                            💨 {current.windSpeed == null ? "NO DATA" : `${current.windSpeed.toFixed(1)} m/s`} · {current.windDirection == null ? "NO DATA" : `${Math.round(current.windDirection)}°`}
                          </div>
                          <div>💧 {current.humidity == null ? "NO DATA" : `${Math.round(current.humidity)}%`}</div>
                          <div>📊 {current.pressure == null ? "NO DATA" : `${Math.round(current.pressure)} hPa`}</div>
                          <div>☁ {current.cloudCover == null ? "NO DATA" : `${Math.round(current.cloudCover)}%`}</div>
                          <div>👁 {current.visibility == null ? "NO DATA" : `${(current.visibility / 1000).toFixed(1)} km`}</div>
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
                        <>
                          <DataBadge source="Open-Meteo Marine" kind="MODEL" />
                          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-num">
                            <div>🌊 {waves.waveHeight == null ? "NO DATA" : `${waves.waveHeight.toFixed(1)} m`}</div>
                            <div>↗ {waves.waveDirection == null ? "NO DATA" : `${Math.round(waves.waveDirection)}°`}</div>
                            <div>⏱ {waves.wavePeriod == null ? "NO DATA" : `${waves.wavePeriod.toFixed(1)} s`}</div>
                            <div>🌡 {waves.sst == null ? "NO DATA" : `${waves.sst.toFixed(1)}°C`}</div>
                          </div>
                        </>
                      )}
                    </div>
                  </DraggablePanel>
                );
              })()}

            {/* ── Route / route-waypoint action menu (aviation) ── */}
            {mode === "aviation" && routeMenu && (() => {
              const wps = fp.waypoints;
              if (routeMenu.kind === "leg") {
                const a = wps[routeMenu.legIdx];
                const b = wps[routeMenu.legIdx + 1];
                if (!a || !b) return null;
                const leg = fp.legs[routeMenu.legIdx];
                const deg = Math.floor(Math.abs(routeMenu.lat));
                const ident = `${deg}${routeMenu.lat >= 0 ? "N" : "S"}${Math.floor(Math.abs(routeMenu.lon))}${routeMenu.lon >= 0 ? "E" : "W"}`;
                return (
                  <RouteActionsPopup
                    x={routeMenu.x}
                    y={routeMenu.y}
                    title={`Leg ${routeMenu.legIdx + 1}: ${a.ident} \u2192 ${b.ident}`}
                    subtitle={leg ? `${leg.distanceNm.toFixed(0)} NM` : undefined}
                    onClose={() => setRouteMenu(null)}
                    actions={[
                      {
                        label: "Insert waypoint here",
                        tone: "primary",
                        hint: "Adds a point on this leg, then opens Flight Plan",
                        onClick: () => {
                          fp.insertWaypoint(routeMenu.legIdx + 1, { ident, name: `User point ${ident}`, lat: routeMenu.lat, lon: routeMenu.lon, type: "user" });
                          setRouteMenu(null);
                          setFpOpen(true);
                        },
                      },
                      { label: "Edit route in Flight Plan", onClick: () => { setRouteMenu(null); setFpOpen(true); } },
                      {
                        label: "Direct To here",
                        hint: "Replaces the route (asks first)",
                        onClick: () => { setRouteMenu(null); activateDirectToRoute({ lat: routeMenu.lat, lon: routeMenu.lon }); },
                      },
                      {
                        label: "Clear whole route",
                        tone: "danger",
                        onClick: () => {
                          if (window.confirm(`Clear the whole route (${wps.length} waypoints)?`)) {
                            fp.clearPlan();
                            setRouteMenu(null);
                          }
                        },
                      },
                    ]}
                  />
                );
              }
              const idx = wps.findIndex((w) => w.id === routeMenu.id);
              const w = wps[idx];
              if (!w) return null;
              return (
                <RouteActionsPopup
                  x={routeMenu.x}
                  y={routeMenu.y}
                  title={`#${idx + 1} \u00b7 ${w.ident}`}
                  subtitle={w.name}
                  onClose={() => setRouteMenu(null)}
                  actions={[
                    { label: "Edit in Flight Plan", tone: "primary", onClick: () => { setRouteMenu(null); setFpOpen(true); } },
                    ...(idx > 0 ? [{ label: "Move earlier in route", onClick: () => fp.moveWaypoint(w.id, -1) }] : []),
                    ...(idx < wps.length - 1 ? [{ label: "Move later in route", onClick: () => fp.moveWaypoint(w.id, 1) }] : []),
                    {
                      label: "Remove this waypoint",
                      tone: "danger" as const,
                      onClick: () => {
                        if (window.confirm(`Remove ${w.ident} from the route?`)) {
                          fp.removeWaypoint(w.id);
                          setRouteMenu(null);
                        }
                      },
                    },
                  ]}
                />
              );
            })()}

            {/* ── Map click pin popup (aviation) ── */}
            {mode === "aviation" && mapClickPopup && (
              <DirectToPanel
                lat={mapClickPopup.lat}
                lon={mapClickPopup.lon}
                px={mapClickPopup.px}
                py={mapClickPopup.py}
                originLabel={resolveOrigin()?.label ?? null}
                briefing={directToBriefing}
                loading={directToLoading}
                error={directToError}
                cruiseAltFt={fp.cruiseAltFt}
                onActivate={() => activateDirectToRoute({ lat: mapClickPopup.lat, lon: mapClickPopup.lon })}
                onMarkPointOnly={() => {
                  setPendingMarkerCoords({
                    lat: mapClickPopup.lat,
                    lon: mapClickPopup.lon,
                    addToRoute: false,
                  });
                  setFpOpen(true);
                  setMapClickPopup(null);
                  setDirectToBriefing(null);
                }}
                onMarkAndAddRoute={() => {
                  setPendingMarkerCoords({
                    lat: mapClickPopup.lat,
                    lon: mapClickPopup.lon,
                    addToRoute: true,
                  });
                  setFpOpen(true);
                  setMapClickPopup(null);
                  setDirectToBriefing(null);
                }}
                onClose={() => {
                  setMapClickPopup(null);
                  setDirectToBriefing(null);
                }}
                onRequestGps={() => {
                  if (!hasRouteOrigin) setGpsConsentOpen(true);
                  requestGps({ panMap: false });
                }}
              />
            )}

            {/* Layer legend overlay */}
            <MapLegend />

            {/* Offline Cache Widget */}
            <OfflineCacheWidget
              isOnline={isOnline}
              fp={fp}
              selected={selected}
              cities={cities}
              airports={airports}
              ports={ports}
              userKeys={userKeys}
              fetchGroundCurrent={fetchGroundCurrent}
              fetchGroundForecast={fetchGroundForecast}
              fetchAqi={fetchAqi}
              fetchWinds={fetchWinds}
              fetchCeiling={fetchCeiling}
              fetchAvForecast={fetchAvForecast}
              fetchWaves={fetchWaves}
            />

            {/* Proximity alerts overlay (during sim or actual flight) */}
            {mode === "aviation" && flightMode && (
              <ProximityPanel
                alerts={proxAlerts}
                dismissed={dismissedProx}
                onDismiss={dismissProx}
                onRestore={restoreProx}
                aircraftPos={livePos}
                className={`absolute ${headerOpen ? "top-[108px]" : "top-[60px]"} md:top-3 right-3 z-[600] w-[300px] sm:w-[320px] max-h-[calc(100dvh-180px)] overflow-y-auto panel-scroll pointer-events-auto flex flex-col gap-2`}
              />
            )}

            {/* Bottom flight-parameter strip (sim or actual flight) */}
            {mode === "aviation" && flightMode && (
              <FlightParamStrip
                fp={fp}
                pos={livePos}
                hdg={liveHdg}
                gsKts={liveGs}
                altFt={liveAlt}
                altitudeIsGpsEllipsoid={flightMode === "actual"}
                winds={liveWinds ?? winds}
                expanded={stripExpanded}
                onToggle={() => setStripExpanded((v) => !v)}
                flightStartTime={flightStartTime}
                onHeightChange={setStripHeight}
              />
            )}

            {/* Floating simulation status banner */}
            {mode === "aviation" && flightMode && (
              <div
                className={`absolute ${headerOpen ? "top-16" : "top-4"} left-1/2 -translate-x-1/2 z-[1050] flex items-center gap-3 px-4 py-2 rounded-full bg-slate-950/95 border border-rose-500/50 backdrop-blur-md shadow-2xl text-xs font-semibold text-white transition-all duration-300`}
              >
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                </span>
                <span className="uppercase tracking-wider text-rose-300 font-bold text-[10px]">
                  {flightMode === "sim" ? "Simulation Active" : "Live GPS Active"}
                </span>
                <span className="text-slate-600">|</span>
                <button
                  onClick={() => {
                    setFlightMode(null);
                    setLivePos(null);
                    setLiveGs(0);
                    setHudOpen(false);
                    setLiveWx(null);
                    setInFlightDirectToPick(false);
                    setFpOpen(true);
                  }}
                  className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] uppercase transition-all duration-250 flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-md shadow-rose-950/40"
                >
                  🛑 End Flight & Plan
                </button>
              </div>
            )}
          </div>

          {/* Right panel — forecast (ground only) */}
          {mode === "ground" && forecast && rightOpen && (
            <aside className="w-[280px] max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:right-0 max-[1099px]:z-[1300] max-[1099px]:w-[min(320px,92vw)] max-[1099px]:shadow-2xl shrink-0 border-l border-border bg-panel backdrop-blur-md p-4 overflow-y-auto panel-scroll relative">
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
            if (headerOpen) return null; // Rendered inline inside the header instead!

            const showForecast = mode === "ground" && forecast && !rightOpen;
            const showAviationMenu = mode === "aviation";
            const showHud = mode === "aviation" && !!flightMode && !hudOpen;
            if (!showForecast && !showAviationMenu && !showHud) return null;

            // Calculate right offset to avoid overlapping with right side panels on desktop
            // On mobile, hide it completely if a right panel is open
            const isRightPanelOpen = fpOpen || !!flightMode || (mode === "ground" && forecast && rightOpen);

            return (
              <div
                className={`absolute top-3 z-[900] flex flex-col items-end gap-2 transition-all duration-300
                ${isRightPanelOpen ? "hidden md:flex" : "flex"}
                ${fpOpen || !!flightMode
                    ? "right-[352px]"
                    : (mode === "ground" && forecast && rightOpen)
                      ? "right-[292px]"
                      : "right-3"
                  }
              `}
              >
                <button
                  onClick={() => setTopMenuOpen((v) => !v)}
                  title="Actions"
                  className="h-9 w-9 flex items-center justify-center rounded-md bg-panel/95 backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition"
                  style={{ boxShadow: `0 0 10px ${MODE_META[mode].color}33` }}
                >
                  {topMenuOpen ? <X className="h-4 w-4" /> : <MoreVertical className="h-4 w-4" />}
                </button>
                {topMenuOpen && (
                  <div className="w-52 flex flex-col gap-1.5 rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-xl p-1.5 max-h-[calc(100dvh-120px)] overflow-y-auto panel-scroll z-[1100]">
                    {renderMenuOptions()}
                  </div>
                )}
              </div>
            );
          })()}

          {mode === "aviation" && fpOpen && (
            <>
              <div
                className="fixed inset-0 z-[1250] bg-black/40 min-[1100px]:hidden"
                onClick={() => {
                  setFpOpen(false);
                  setGpsConsentOpen(false);
                }}
              />
              <Suspense fallback={null}>
                <FlightPlanPanel
                  fp={fp}
                  addPickMode={fpPickMode}
                  onTogglePickMode={() => setFpPickMode((v) => !v)}
                  onStartFlight={(m) => {
                    setFlightSetupMode(m);
                    setFlightSetupOpen(true);
                  }}
                  onClose={() => {
                    setFpOpen(false);
                    setGpsConsentOpen(false);
                  }}
                  onAircraftChange={(params) => setActiveAircraftParams(params)}
                  currentPosition={livePos ?? userLoc}
                  hasRouteOrigin={hasRouteOrigin}
                  gpsLocating={locating}
                  gpsError={gpsError}
                  gpsApproximate={gpsApproximate}
                  onRequestGps={() => requestGps({ panMap: false })}
                  pendingMarkerCoords={pendingMarkerCoords}
                  onPendingMarkerConsumed={() => setPendingMarkerCoords(null)}
                  customMarkers={customMarkers}
                  onCustomMarkersChange={setCustomMarkers}
                  autoOpenSettings={autoOpenAircraftSettings}
                  onSettingsClosed={() => setAutoOpenAircraftSettings(false)}
                  showObstructions={showObstructions}
                  onToggleObstructions={() => setShowObstructions((v) => !v)}
                  highestObstruction={highestObstruction}
                />
              </Suspense>
            </>
          )}
          {mode === "aviation" && flightSetupOpen && (
            <Suspense fallback={null}>
              <FlightSetupPanel
                fp={fp}
                activeParams={activeAircraftParams || {
                  id: fp.aircraft.id,
                  name: fp.aircraft.name,
                  category: fp.aircraft.category,
                  aircraftSymbol: fp.aircraft.category === "Helo" ? "rotary-wing" : "fixed-wing",
                  cruiseKts: fp.aircraft.cruiseKts,
                  vneKts: fp.aircraft.vneKts,
                  vnoKts: fp.aircraft.vneKts - 10,
                  fuelBurnGph: fp.aircraft.fuelBurnGph,
                  fuelCapacityGal: fp.aircraft.fuelCapacityGal,
                  rangeNm: fp.aircraft.rangeNm,
                  serviceCeilingFt: fp.aircraft.serviceCeilingFt,
                  maxCrosswindKts: fp.aircraft.maxCrosswindKts,
                }}
                onEditAircraft={() => {
                  setFlightSetupOpen(false);
                  setFpOpen(true);
                  setAutoOpenAircraftSettings(true);
                }}
                onStartFlight={(m, variables) => {
                  localStorage.setItem("skyNav_flightSetupVariables", JSON.stringify(variables));
                  setFlightMode(m);
                  setFlightSetupOpen(false);
                  setFpOpen(false);
                  setHudOpen(true);
                  setDismissedProx(new Set());
                }}
                onCancel={() => {
                  setFlightSetupOpen(false);
                }}
              />
            </Suspense>
          )}
          {mode === "aviation" && paramsOpen && (
            <AircraftParametersPanel onClose={() => setParamsOpen(false)} />
          )}
          {mode === "aviation" && manualsOpen && (
            <Suspense fallback={null}>
              <ManualsPanel onClose={() => setManualsOpen(false)} />
            </Suspense>
          )}
          {mode === "aviation" && flightHistoryOpen && (
            <Suspense fallback={null}>
              <FlightHistoryPanel
                onClose={() => setFlightHistoryOpen(false)}
                hiddenTrackIds={hiddenTrackIds}
                onToggleTrackVisibility={(id: string) => {
                  setHiddenTrackIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) {
                      next.delete(id);
                    } else {
                      next.add(id);
                    }
                    return next;
                  });
                }}
                onFocusTrack={(points) => {
                  const event = new CustomEvent("skyNav.map.fitBounds", { detail: points });
                  window.dispatchEvent(event);
                }}
                onTracksChanged={() => {
                  setHistoryTracks(listTracks());
                }}
              />
            </Suspense>
          )}
          {drawingsOpen && (
            <Suspense fallback={null}>
              <DrawingsPanel
                onClose={() => setDrawingsOpen(false)}
                drawings={drawings}
                onDrawingsChange={handleDrawingsChange}
                drawingMode={drawingMode}
                setDrawingMode={setDrawingMode}
                activeColor={activeColor}
                setActiveColor={setActiveColor}
                activeWeight={activeWeight}
                setActiveWeight={setActiveWeight}
                activeFill={activeFill}
                setActiveFill={setActiveFill}
                circleRadiusNm={circleRadiusNm}
                setCircleRadiusNm={setCircleRadiusNm}
                activeDrawingPoints={activeDrawingPoints}
                setActiveDrawingPoints={setActiveDrawingPoints}
                routeWaypoints={fp.waypoints}
                aircraftInsideAreaIds={aircraftInsideAreaIds}
                customMarkers={customMarkers}
                editingShapeId={editingShapeId}
                setEditingShapeId={setEditingShapeId}
              />
            </Suspense>
          )}
          {mapSettingsOpen && (
            <Suspense fallback={null}>
              <MapSettingsPanel onClose={() => setMapSettingsOpen(false)} />
            </Suspense>
          )}
          {satelliteStatusOpen && (
            <Suspense fallback={null}>
              <SatelliteStatusPanel onClose={() => setSatelliteStatusOpen(false)} />
            </Suspense>
          )}
          {markedItemsOpen && (
            <Suspense fallback={null}>
              <MarkedItemsPanel
                onClose={() => setMarkedItemsOpen(false)}
                customMarkers={customMarkers}
                onCustomMarkersChange={(updated: CustomMarker[]) => {
                  setCustomMarkers(updated);
                  try {
                    localStorage.setItem("skyNavigator_customMarkers", JSON.stringify(updated));
                  } catch { }
                }}
                fp={fp}
                drawings={drawings}
                onDrawingsChange={handleDrawingsChange}
                historyTracks={historyTracks}
                hiddenTrackIds={hiddenTrackIds}
                onToggleTrackVisibility={(id: string) => {
                  setHiddenTrackIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  });
                }}
                onTracksChanged={() => {
                  setHistoryTracks(listTracks());
                }}
                userLocation={livePos ?? userLoc}
              />
            </Suspense>
          )}
          {mode === "aviation" && flightMode === "sim" && (
            <Suspense fallback={null}>
              <LiveFlightHUD
                fp={fp}
                aircraftOverride={activeAircraftParams}
                onPosition={(p, h, gs, alt) => {
                  setSimPos(p);
                  setSimHdg(h);
                  setLiveGs(gs);
                  setLiveAlt(alt);
                }}
                onExit={() => {
                  setFlightMode(null);
                  setSimPos(null);
                  setLiveGs(0);
                  setHudOpen(false);
                  setLiveWx(null);
                  setInFlightDirectToPick(false);
                  setFpOpen(true);
                }}
                hudOpen={hudOpen}
                onHudToggle={() => setHudOpen((v) => !v)}
                onDirectToPick={() => {
                  setInFlightMarkPick(false);
                  setInFlightDirectToPick((v) => !v);
                }}
                onMarkOnMap={() => {
                  setInFlightDirectToPick(false);
                  setInFlightMarkPick((v) => !v);
                }}
                inFlightDirectToActive={inFlightDirectToPick}
                inFlightMarkActive={inFlightMarkPick}
                insideAreaNames={drawings.filter((d) => aircraftInsideAreaIds.includes(d.id)).map((d) => d.name)}
                showObstructions={showObstructions}
                onToggleObstructions={() => setShowObstructions((v) => !v)}
                highestObstruction={highestObstruction}
              />
            </Suspense>
          )}
          {mode === "aviation" && flightMode === "actual" && (
            <Suspense fallback={null}>
              <ActualFlightHUD
                fp={fp}
                aircraftOverride={activeAircraftParams}
                onPosition={(p, h, gs, alt) => {
                  setLivePos(p);
                  setLiveHdg(h);
                  setLiveGs(gs);
                  setLiveAlt(alt);
                }}
                onExit={() => {
                  setFlightMode(null);
                  setLivePos(null);
                  setLiveGs(0);
                  setHudOpen(false);
                  setLiveWx(null);
                  setInFlightDirectToPick(false);
                  setFpOpen(true);
                }}
                hudOpen={hudOpen}
                onHudToggle={() => setHudOpen((v) => !v)}
                onDirectToPick={() => {
                  setInFlightMarkPick(false);
                  setInFlightDirectToPick((v) => !v);
                }}
                onMarkOnMap={() => {
                  setInFlightDirectToPick(false);
                  setInFlightMarkPick((v) => !v);
                }}
                inFlightDirectToActive={inFlightDirectToPick}
                inFlightMarkActive={inFlightMarkPick}
                insideAreaNames={drawings.filter((d) => aircraftInsideAreaIds.includes(d.id)).map((d) => d.name)}
                showObstructions={showObstructions}
                onToggleObstructions={() => setShowObstructions((v) => !v)}
                highestObstruction={highestObstruction}
              />
            </Suspense>
          )}

          {/* ── Flight HUD overlays — rendered in WeatherApp so z-index is correct ── */}
          {mode === "aviation" && flightMode && (
            <>
              {/* HUD toggle now lives inside the top-right 3-dot menu */}

              {/* Live weather — bottom left, updates as aircraft moves */}
              <div
                className="fixed z-[800] font-mono text-xs"
                style={{
                  bottom: `calc(${stripOffset + 16}px + var(--sab))`,
                  left: "calc(0.75rem + var(--sal))",
                }}
              >
                <InFlightWeatherPanel
                  collapsed={wxCollapsed}
                  onToggleCollapsed={() => setWxCollapsed((v) => !v)}
                  flightMode={flightMode}
                  liveWx={liveWx}
                  liveWinds={liveWinds}
                  liveCeiling={liveCeiling}
                  cbRisk={liveCbRisk}
                  cruiseAltFt={fp.cruiseAltFt}
                  legWind={activeFlightLeg?.wind ?? null}
                  legLabel={
                    activeFlightLeg
                      ? `${activeFlightLeg.from.ident}→${activeFlightLeg.to.ident}`
                      : undefined
                  }
                  loading={inflightWxLoading}
                />
              </div>
            </>
          )}
          {activeAirportBriefing && selectedBriefingData && (
            <Suspense fallback={null}>
              <AirportBriefingPanel
                icao={activeAirportBriefing}
                refData={selectedBriefingData}
                onClose={() => setActiveAirportBriefing(null)}
              />
            </Suspense>
          )}
          <AlertsBottomSheet
            open={alertsOpen}
            onOpenChange={setAlertsOpen}
            sigmetFeed={sigmetFeed}
          />
        </main>
      </div>
    </ErrorBoundary>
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
        className="absolute bottom-3 right-16 z-[500] h-9 px-3 flex items-center gap-1.5 rounded-md bg-panel/95 backdrop-blur-md border border-border text-foreground shadow-lg hover:bg-secondary transition text-xs font-semibold"
      >
        🎚 Legend
      </button>
    );
  }
  const cur = LEGENDS[active];
  return (
    <DraggablePanel
      id="map-legend"
      defaultWidth={240}
      minWidth={200}
      maxWidth={350}
      minHeight={150}
      maxHeight={300}
      className="absolute bottom-3 right-16 z-[500] rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-lg text-xs overflow-hidden"
    >
      <div className="p-3 flex-1 flex flex-col min-h-0 text-xs">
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
              className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider transition ${k === active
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
    </DraggablePanel>
  );
}

function OfflineCacheWidget({
  isOnline,
  fp,
  selected,
  cities,
  airports,
  ports,
  userKeys,
  fetchGroundCurrent,
  fetchGroundForecast,
  fetchAqi,
  fetchWinds,
  fetchCeiling,
  fetchAvForecast,
  fetchWaves
}: {
  isOnline: boolean;
  fp: any;
  selected: any;
  cities: any[];
  airports: any[];
  ports: any[];
  userKeys: any;
  fetchGroundCurrent: any;
  fetchGroundForecast: any;
  fetchAqi: any;
  fetchWinds: any;
  fetchCeiling: any;
  fetchAvForecast: any;
  fetchWaves: any;
}) {
  const [open, setOpen] = useState(false);
  const [caching, setCaching] = useState(false);
  const [cacheStatus, setCacheStatus] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState("");
  const cancelCacheRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const cache = getOfflineCache();
      if (cache) {
        const ageMin = Math.max(0, Math.floor((Date.now() - cache.cachedAt) / 60000));
        const unavailable = Object.values(cache.weatherByCoord).flatMap((item) => item.unavailable ?? []);
        const missingSummary = unavailable.slice(0, 4).join(", ");
        setCacheStatus(`Route "${cache.routeId}" cached (${Object.keys(cache.weatherByCoord).length} weather samples; ${ageMin} min old; ${unavailable.length} unavailable${missingSummary ? `: ${missingSummary}` : ""})`);
      } else {
        setCacheStatus(null);
      }
    }
  }, [caching, open]);

  const handleStartCache = async () => {
    cancelCacheRef.current = false;
    setCaching(true);
    setProgressMsg("Scanning route corridor...");

    try {
      const stationsToCache: Record<string, CachedStation> = {};
      const weatherToCache: Record<string, CachedWeather> = {};
      const unavailableItems = new Set<string>();

      const routeId = fp.waypoints.length > 0
        ? `${fp.waypoints[0].ident} to ${fp.waypoints[fp.waypoints.length - 1].ident}`
        : selected
          ? `Point ${selected.lat.toFixed(2)}, ${selected.lon.toFixed(2)}`
          : "Standard Grid";

      cities.forEach(c => {
        stationsToCache[c.name] = {
          name: c.name,
          lat: c.lat,
          lon: c.lon
        };
      });

      airports.forEach(a => {
        stationsToCache[a.icao] = {
          icao: a.icao,
          name: a.name,
          lat: a.lat,
          lon: a.lon,
          category: a.category,
        };
      });

      ports.forEach(p => {
        stationsToCache[p.name] = {
          name: p.name,
          lat: p.lat,
          lon: p.lon,
          city: "port"
        };
      });

      const routePoints = [...fp.waypoints] as Array<Pt & { ident: string; name?: string }>;
      const pointsToFetch: Array<Pt & { ident: string; name?: string }> = [];
      if (routePoints.length > 1) {
        for (let legIndex = 0; legIndex < routePoints.length - 1; legIndex++) {
          const from = routePoints[legIndex];
          const to = routePoints[legIndex + 1];
          const samples = Math.max(1, Math.ceil(haversineNm(from, to) / 12));
          for (let sample = 0; sample < samples; sample++) {
            const point = pointAlongRoute(from, to, sample / samples);
            pointsToFetch.push({ ...point, ident: `${from.ident}-${to.ident}`, name: "Route corridor" });
          }
        }
        pointsToFetch.push(routePoints[routePoints.length - 1]);
      } else if (routePoints.length === 1) {
        pointsToFetch.push(routePoints[0]);
      } else if (selected) {
        pointsToFetch.push({ ...selected, ident: "SEL", name: "Selected Location" });
      }

      for (let i = 0; i < pointsToFetch.length; i++) {
        if (cancelCacheRef.current) {
          toast.info("Cache creation cancelled. The previous cache was kept.");
          return;
        }
        const pt = pointsToFetch[i];
        setProgressMsg(`Caching weather for ${pt.ident}...`);

        const lat = pt.lat;
        const lon = pt.lon;
        const coordKey = getCoordKey(lat, lon);

        const labels = ["current", "forecast", "air quality", "winds", "ceiling", "aviation forecast", "waves"];
        const settled = await Promise.allSettled([
          withCacheTimeout(fetchGroundCurrent({ data: { lat, lon } })),
          withCacheTimeout(fetchGroundForecast({ data: { lat, lon } })),
          withCacheTimeout(fetchAqi({ data: { lat, lon, userKeys } })),
          withCacheTimeout(fetchWinds({ data: { lat, lon } })),
          withCacheTimeout(fetchCeiling({ data: { lat, lon } })),
          withCacheTimeout(fetchAvForecast({ data: { lat, lon } })),
          withCacheTimeout(fetchWaves({ data: { lat, lon } })),
        ]);
        const values = settled.map((result, index) => {
          if (result.status === "rejected" || !hasCachedValue(result.value)) {
            unavailableItems.add(`${pt.ident}: ${labels[index]}`);
            return null;
          }
          return result.value;
        });

        weatherToCache[coordKey] = {
          current: values[0],
          forecast: values[1],
          aqi: values[2],
          winds: values[3],
          ceiling: values[4],
          avForecast: values[5],
          waves: values[6],
          unavailable: labels.filter((_, index) => values[index] == null),
        };
      }

      if (cancelCacheRef.current) {
        toast.info("Cache creation cancelled. The previous cache was kept.");
        return;
      }

      const cachePayload: OfflineRouteCache = {
        routeId,
        mode: fp.waypoints.length > 0 ? "aviation" : "ground",
        waypoints: fp.waypoints,
        weatherByCoord: weatherToCache,
        stations: stationsToCache,
        cachedAt: Date.now()
      };

      if (!saveRouteOfflineCache(cachePayload)) throw new Error("Could not save the cache to device storage");
      const missingSummary = [...unavailableItems].slice(0, 4).join(", ");
      const status = `Route "${routeId}" cached (${Object.keys(weatherToCache).length} corridor samples at 12 NM spacing; ${unavailableItems.size} unavailable readings${missingSummary ? `: ${missingSummary}` : ""})`;
      setCacheStatus(status);
      if (unavailableItems.size) toast.warning(`Cache saved with ${unavailableItems.size} unavailable readings. Review the cache before relying on it offline.`);
      else toast.success("Route cache saved. Verify coverage and freshness before relying on it offline.");
    } catch (err: any) {
      toast.error(`Caching failed: ${err.message}`);
    } finally {
      setCaching(false);
      setOpen(false);
    }
  };

  const handleClear = () => {
    clearOfflineCache();
    setCacheStatus(null);
    toast.info("Offline route cache cleared.");
  };

  return (
    <>
      <div className="absolute bottom-14 right-16 z-[500] flex flex-col items-end">
        <button
          onClick={() => setOpen(true)}
          title="Offline Cache Configurator"
          className="h-9 px-3 flex items-center gap-1.5 rounded-md bg-slate-900/95 border border-cyan-500/50 backdrop-blur-md text-cyan-300 hover:text-white shadow-lg transition text-xs font-semibold cursor-pointer"
        >
          📥 Cache
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[2500] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-xl bg-panel border border-border shadow-2xl p-5 text-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-border/40 pb-3">
              <Cloud className="h-5 w-5 text-cyan-400 shrink-0" />
              <div>
                <h3 className="font-semibold text-sm text-foreground font-display">Offline Cache Manager</h3>
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5 font-display">Route & Weather Caching</p>
              </div>
            </div>

            {caching ? (
              <div className="flex flex-col items-center justify-center py-6 space-y-3">
                <Loader2 className="h-8 w-8 text-cyan-400 animate-spin" />
                <span className="text-xs text-muted-foreground animate-pulse font-display">{progressMsg}</span>
              </div>
            ) : (
              <div className="space-y-3">
                {cacheStatus ? (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded p-2.5 text-xs text-emerald-400 space-y-1 font-display">
                    <div className="font-semibold">Cached data available for review</div>
                    <div className="text-[11px] text-muted-foreground leading-tight">{cacheStatus}</div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground leading-relaxed font-display">
                    Cache current weather data for route waypoints. Missing feeds remain unavailable; verify cache age and coverage before flight.
                  </p>
                )}

                <div className="space-y-1.5 pt-1 font-display">
                  <div className="flex items-center justify-between text-[11px] border-b border-border/20 pb-1">
                    <span className="text-muted-foreground">Active Route:</span>
                    <span className="font-semibold text-foreground font-num">
                      {fp.waypoints.length > 0
                        ? `${fp.waypoints[0].ident} → ${fp.waypoints[fp.waypoints.length - 1].ident} (${fp.waypoints.length} waypoints)`
                        : selected
                          ? `${selected.lat.toFixed(3)}, ${selected.lon.toFixed(3)}`
                          : "None (Selected Point Only)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] border-b border-border/20 pb-1">
                    <span className="text-muted-foreground">Pre-fetch Scope:</span>
                    <span className="font-semibold text-foreground">Weather at listed points</span>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (caching) cancelCacheRef.current = true;
                      else setOpen(false);
                    }}
                    className="flex-1 h-9 rounded-md bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold cursor-pointer font-display"
                  >
                    {caching ? "Cancel after current requests" : "Close"}
                  </button>

                  {cacheStatus && (
                    <button
                      type="button"
                      onClick={handleClear}
                      className="h-9 px-3 rounded-md bg-destructive/20 border border-destructive/30 hover:bg-destructive/30 text-destructive text-xs font-semibold transition cursor-pointer font-display"
                    >
                      Clear
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleStartCache}
                    disabled={!isOnline}
                    className="flex-1 h-9 rounded-md bg-cyan-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer font-display"
                  >
                    📥 Cache Now
                  </button>
                </div>
                {!isOnline && (
                  <p className="text-[10px] text-amber-500 text-center font-medium animate-pulse font-display">
                    ⚠️ Must be online to build route cache
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
