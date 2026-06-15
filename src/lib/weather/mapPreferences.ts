import { useCallback, useEffect, useState } from "react";
import { DEFAULT_MAP_STYLE_ID, type ActiveOverlays } from "./mapStyles";

const STYLE_KEY = "wx.mapStyleId";
const OVERLAYS_KEY = "wx.mapOverlays";
const EVENT_NAME = "wx-map-prefs-change";

export interface SatelliteOpacity {
  vis: number;
  ir: number;
  wv: number;
}

const DEFAULT_OPACITY: SatelliteOpacity = { vis: 0.5, ir: 0.6, wv: 0.4 };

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

export function useMapPreferences() {
  const [styleId, setStyleIdState] = useState(readStyleId);
  const [overlays, setOverlaysState] = useState<ActiveOverlays>(readOverlays);
  const [satelliteLock, setSatelliteLockState] = useState(readSatelliteLock);
  const [satelliteOpacity, setSatelliteOpacityState] = useState<SatelliteOpacity>(readSatelliteOpacity);

  useEffect(() => {
    const sync = () => {
      setStyleIdState(readStyleId());
      setOverlaysState(readOverlays());
      setSatelliteLockState(readSatelliteLock());
      setSatelliteOpacityState(readSatelliteOpacity());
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
  };
}

