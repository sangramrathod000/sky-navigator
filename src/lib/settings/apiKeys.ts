import { useEffect, useState, useCallback } from "react";

export interface UserApiKeys {
  imdApiKey?: string;
  imdApiBaseUrl?: string;
  googleMapsApiKey?: string;
  waqiToken?: string;
  owmApiKey?: string;
  maplibreStyleUrl?: string;
  // Aviation Data
  aviationProvider?: "noaa" | "avwx" | "checkwx" | "aerodatabox";
  avwxToken?: string;
  checkwxApiKey?: string;
  rapidApiKey?: string;
  openaipKey?: string;
  // NASA GIBS satellite overlays configuration
  gibsSatellite?: "terra" | "aqua" | "viirs";
  gibsDate?: string;
  gibsBaseUrl?: string;
}


const STORAGE_KEY = "wx.apiKeys";
const EVENT_NAME = "wx-apikeys-change";

function readFromStorage(): UserApiKeys {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as UserApiKeys;
    return {};
  } catch {
    return {};
  }
}

export function getApiKeys(): UserApiKeys {
  return readFromStorage();
}

export function saveApiKeys(next: UserApiKeys) {
  if (typeof window === "undefined") return;
  // strip empty strings
  const cleaned: UserApiKeys = {};
  for (const [k, v] of Object.entries(next)) {
    if (typeof v === "string" && v.trim().length > 0) {
      (cleaned as any)[k] = v.trim();
    }
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function clearAllApiKeys() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function useUserKeys(): UserApiKeys {
  const [keys, setKeys] = useState<UserApiKeys>(() => readFromStorage());
  useEffect(() => {
    const handler = () => setKeys(readFromStorage());
    window.addEventListener(EVENT_NAME, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(EVENT_NAME, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);
  return keys;
}

export function useApiKeysEditor() {
  const keys = useUserKeys();
  const update = useCallback((patch: UserApiKeys) => {
    saveApiKeys({ ...readFromStorage(), ...patch });
  }, []);
  const clearOne = useCallback((name: keyof UserApiKeys) => {
    const next = { ...readFromStorage() };
    delete next[name];
    saveApiKeys(next);
  }, []);
  return { keys, update, clearOne, clearAll: clearAllApiKeys };
}
