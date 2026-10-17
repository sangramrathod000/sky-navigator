import { useCallback, useEffect, useState } from "react";
import { DEFAULT_MAP_STYLE_ID, type ActiveOverlays } from "./mapStyles";

const STYLE_KEY = "wx.mapStyleId";
const OVERLAYS_KEY = "wx.mapOverlays";
const EVENT_NAME = "wx-map-prefs-change";
const AVIATION_PREFS_KEY = "wx.aviationMapPrefs";

export interface SatelliteOpacity {
  vis: number;
  ir: number;
  wv: number;
}

export interface AviationMapPrefs {
  followMode: string; // "free", "follow", "lock_center", "lock_current"
  orientationMode: string; // "north", "track", "heading", "course"
  autoRecenter: string; // "off", "10", "30", "60", "120"
  brightness: number; // 0 - 100
  nightMode: string; // "auto", "day", "night", "twilight"
  mapTheme: string; // "light", "dark", "satellite", "terrain", "hybrid", "aeronautical"
  terrainIntensity: number; // 0 - 100
  terrainAlertSensitivity: string; // "low", "medium", "high", "extreme"
  
  // Weather Opacity
  radarOpacity: number;
  cloudOpacity: number;
  windOpacity: number;
  lightningOpacity: number;
  sigmetOpacity: number;
  airmetOpacity: number;
  showSigmets: boolean;
  showAirmets: boolean;

  // Airspace display
  showClassA: boolean;
  showClassB: boolean;
  showClassC: boolean;
  showClassD: boolean;
  showRestricted: boolean;
  showDanger: boolean;
  showProhibited: boolean;
  showMilitary: boolean;
  showFir: boolean;
  showAdiz: boolean;

  // Airport display
  showAirports: boolean;
  showHeliports: boolean;
  showSeaports: boolean;
  showRunways: boolean;
  showTaxiways: boolean;
  showAprons: boolean;
  showAirportLabels: boolean;
  showFlightRules: boolean;

  // Navigation aids
  showVor: boolean;
  showDme: boolean;
  showNdb: boolean;
  showTacan: boolean;
  showWaypoints: boolean;
  showIntersections: boolean;
  showAirways: boolean;
  showRnavFixes: boolean;

  // Route display
  routeWidth: number;
  routeColor: string;
  routeOpacity: number;

  // Drawings display
  drawingColor: string;
  drawingOpacity: number;
  drawingBorderWidth: number;
  drawingLabelVisibility: boolean;

  // Range rings
  showRangeRings: string; // "off", "5", "10", "25", "50", "100", "200"

  // Centerline
  showCenterline: string; // "off", "1", "5", "10", "25", "50", "100"

  // Aircraft symbol
  aircraftSize: string; // "small", "medium", "large", "xlarge"
  aircraftTrailLength: string; // "30s", "1m", "5m", "10m", "30m"

  // Info & Legend display
  showPointInfo: boolean;
  showLegend: boolean;

  // Terrain contour lines with height labels (advisory, SRTM-derived)
  showContours: boolean;
  contourInterval: string; // "auto" or a number-as-string in the display height unit
  contourLabels: boolean;
}

const DEFAULT_OPACITY: SatelliteOpacity = { vis: 0.5, ir: 0.6, wv: 0.4 };

export const DEFAULT_AVIATION_PREFS: AviationMapPrefs = {
  followMode: "free",
  orientationMode: "north",
  autoRecenter: "off",
  brightness: 100,
  nightMode: "day",
  mapTheme: "aeronautical",
  terrainIntensity: 50,
  terrainAlertSensitivity: "medium",
  radarOpacity: 75,
  cloudOpacity: 60,
  windOpacity: 50,
  lightningOpacity: 80,
  sigmetOpacity: 70,
  airmetOpacity: 60,
  showSigmets: false,
  showAirmets: false,
  showClassA: false,
  showClassB: false,
  showClassC: false,
  showClassD: false,
  showRestricted: false,
  showDanger: false,
  showProhibited: false,
  showMilitary: false,
  showFir: false,
  showAdiz: false,
  showAirports: false,
  showHeliports: false,
  showSeaports: false,
  showRunways: false,
  showTaxiways: false,
  showAprons: false,
  showAirportLabels: false,
  showFlightRules: false,
  showVor: false,
  showDme: false,
  showNdb: false,
  showTacan: false,
  showWaypoints: false,
  showIntersections: false,
  showAirways: false,
  showRnavFixes: false,
  routeWidth: 4,
  routeColor: "#ec4899",
  routeOpacity: 90,
  drawingColor: "#ec4899",
  drawingOpacity: 30,
  drawingBorderWidth: 3,
  drawingLabelVisibility: true,
  showRangeRings: "off",
  showCenterline: "off",
  aircraftSize: "medium",
  aircraftTrailLength: "5m",
  showPointInfo: true,
  showLegend: false,
  showContours: false,
  contourInterval: "auto",
  contourLabels: true,
};

function readStyleId(): string {
  if (typeof window === "undefined") return DEFAULT_MAP_STYLE_ID;
  try {
    return window.localStorage.getItem(STYLE_KEY) || DEFAULT_MAP_STYLE_ID;
  } catch {
    return DEFAULT_MAP_STYLE_ID;
  }
}

function readOverlays(): ActiveOverlays {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OVERLAYS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as ActiveOverlays) : {};
  } catch {
    return {};
  }
}

function readSatelliteLock(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem("wx.satelliteLock");
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function readSatelliteOpacity(): SatelliteOpacity {
  if (typeof window === "undefined") return DEFAULT_OPACITY;
  try {
    const raw = window.localStorage.getItem("wx.satelliteOpacity");
    if (!raw) return DEFAULT_OPACITY;
    const parsed = JSON.parse(raw);
    return {
      vis: typeof parsed.vis === "number" ? parsed.vis : DEFAULT_OPACITY.vis,
      ir: typeof parsed.ir === "number" ? parsed.ir : DEFAULT_OPACITY.ir,
      wv: typeof parsed.wv === "number" ? parsed.wv : DEFAULT_OPACITY.wv,
    };
  } catch {
    return DEFAULT_OPACITY;
  }
}

export function readAviationMapPrefs(): AviationMapPrefs {
  if (typeof window === "undefined") return DEFAULT_AVIATION_PREFS;
  try {
    const raw = window.localStorage.getItem(AVIATION_PREFS_KEY);
    if (!raw) return DEFAULT_AVIATION_PREFS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_AVIATION_PREFS, ...parsed };
  } catch {
    return DEFAULT_AVIATION_PREFS;
  }
}

export function saveMapStyleId(id: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STYLE_KEY, id);
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function saveMapOverlays(overlays: ActiveOverlays) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(OVERLAYS_KEY, JSON.stringify(overlays));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function saveSatelliteLock(lock: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("wx.satelliteLock", String(lock));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function saveSatelliteOpacity(opacity: SatelliteOpacity) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("wx.satelliteOpacity", JSON.stringify(opacity));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function saveAviationMapPrefs(prefs: AviationMapPrefs) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AVIATION_PREFS_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function useMapPreferences() {
  const [styleId, setStyleIdState] = useState(readStyleId);
  const [overlays, setOverlaysState] = useState<ActiveOverlays>(readOverlays);
  const [satelliteLock, setSatelliteLockState] = useState(readSatelliteLock);
  const [satelliteOpacity, setSatelliteOpacityState] = useState<SatelliteOpacity>(readSatelliteOpacity);
  const [aviationPrefs, setAviationPrefsState] = useState<AviationMapPrefs>(readAviationMapPrefs);

  useEffect(() => {
    const sync = () => {
      setStyleIdState(readStyleId());
      setOverlaysState(readOverlays());
      setSatelliteLockState(readSatelliteLock());
      setSatelliteOpacityState(readSatelliteOpacity());
      setAviationPrefsState(readAviationMapPrefs());
    };
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setStyleId = useCallback((id: string) => {
    saveMapStyleId(id);
    setStyleIdState(id);
  }, []);

  const toggleOverlay = useCallback((id: string) => {
    setOverlaysState((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveMapOverlays(next);
      return next;
    });
  }, []);

  const clearOverlays = useCallback(() => {
    saveMapOverlays({});
    setOverlaysState({});
  }, []);

  const setSatelliteLock = useCallback((lock: boolean) => {
    saveSatelliteLock(lock);
    setSatelliteLockState(lock);
  }, []);

  const setSatelliteOpacity = useCallback((opacity: SatelliteOpacity) => {
    saveSatelliteOpacity(opacity);
    setSatelliteOpacityState(opacity);
  }, []);

  const setAviationPrefs = useCallback((prefs: Partial<AviationMapPrefs>) => {
    setAviationPrefsState((prev) => {
      const next = { ...prev, ...prefs };
      saveAviationMapPrefs(next);
      return next;
    });
  }, []);

  return {
    styleId,
    setStyleId,
    overlays,
    toggleOverlay,
    clearOverlays,
    satelliteLock,
    setSatelliteLock,
    satelliteOpacity,
    setSatelliteOpacity,
    aviationPrefs,
    setAviationPrefs,
  };
}
