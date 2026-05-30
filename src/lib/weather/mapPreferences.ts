import { useCallback, useEffect, useState } from "react";
import { DEFAULT_MAP_STYLE_ID, type ActiveOverlays } from "./mapStyles";

const STYLE_KEY = "wx.mapStyleId";
const OVERLAYS_KEY = "wx.mapOverlays";
const EVENT_NAME = "wx-map-prefs-change";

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

export function useMapPreferences() {
  const [styleId, setStyleIdState] = useState(readStyleId);
  const [overlays, setOverlaysState] = useState<ActiveOverlays>(readOverlays);

  useEffect(() => {
    const sync = () => {
      setStyleIdState(readStyleId());
      setOverlaysState(readOverlays());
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

  return { styleId, setStyleId, overlays, toggleOverlay, clearOverlays };
}
