import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { toast } from "sonner";

export interface UserApiKeys {
  imdApiKey?: string;
  imdApiBaseUrl?: string;
  googleMapsApiKey?: string;
  waqiToken?: string;
  owmApiKey?: string;
  maplibreStyleUrl?: string;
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
let memoryKeys: UserApiKeys = {};
let loadPromise: Promise<UserApiKeys> | null = null;
let revision = 0;
let storageLoaded = false;

function parseKeys(raw: string | null): UserApiKeys {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as UserApiKeys : {};
  } catch {
    return {};
  }
}

function emitKeysChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

function removeLegacyWebStorage() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable in private mode; memory-only operation still works.
  }
}

async function loadStoredKeys(): Promise<UserApiKeys> {
  if (typeof window === "undefined") return {};
  const loadRevision = revision;

  if (!Capacitor.isNativePlatform()) {
    // Browser builds keep credentials only for this page session; never persist them in localStorage.
    removeLegacyWebStorage();
    return memoryKeys;
  }

  try {
    const stored = await Preferences.get({ key: STORAGE_KEY });
    if (stored.value) return parseKeys(stored.value);

    // One-time migration from the former plaintext localStorage slot to app-private native Preferences.
    let legacy: UserApiKeys = {};
    try { legacy = parseKeys(window.localStorage.getItem(STORAGE_KEY)); } catch { /* continue without migration */ }
    if (Object.keys(legacy).length > 0) {
      await Preferences.set({ key: STORAGE_KEY, value: JSON.stringify(legacy) });
    }
    removeLegacyWebStorage();
    return legacy;
  } catch {
    toast.error("Saved keys could not be loaded. They remain session-only until storage is available.");
    removeLegacyWebStorage();
    return memoryKeys;
  }
}

function ensureLoaded(): Promise<UserApiKeys> {
  if (!loadPromise) {
    loadPromise = loadStoredKeys().then((keys) => {
      storageLoaded = true;
      if (revision === 0) {
        memoryKeys = keys;
        emitKeysChanged();
      }
      return keys;
    }).finally(() => { loadPromise = null; });
  }
  return loadPromise;
}

/** Synchronous access is intentionally memory-only; call sites must not read secrets from web storage. */
export function getApiKeys(): UserApiKeys {
  return memoryKeys;
}

/** Updates in-memory state immediately and persists only on native platforms. */
export function saveApiKeys(next: UserApiKeys): boolean {
  const cleaned: UserApiKeys = {};
  for (const [key, value] of Object.entries(next)) {
    if (typeof value === "string" && value.trim().length > 0) (cleaned as any)[key] = value.trim();
    else if (typeof value === "boolean" || (typeof value === "string" && value.length > 0)) (cleaned as any)[key] = value;
  }

  memoryKeys = cleaned;
  revision++;
  const saveRevision = revision;
  emitKeysChanged();
  removeLegacyWebStorage();

  if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
    const persist = (value: UserApiKeys) => (Object.keys(value).length
      ? Preferences.set({ key: STORAGE_KEY, value: JSON.stringify(value) })
      : Preferences.remove({ key: STORAGE_KEY }));
    if (!storageLoaded && Object.keys(cleaned).length > 0) {
      void ensureLoaded().then((stored) => {
        if (revision !== saveRevision) return;
        memoryKeys = { ...stored, ...cleaned };
        revision++;
        emitKeysChanged();
        return persist(memoryKeys);
      }).catch(() => toast.error("Keys are active for this session but could not be saved."));
    } else {
      void persist(cleaned).catch(() => toast.error("Keys are active for this session but could not be saved."));
    }
  }
  return true;
}

export function clearAllApiKeys(): boolean {
  return saveApiKeys({});
}

export function useUserKeys(): UserApiKeys {
  const [keys, setKeys] = useState<UserApiKeys>({});
  useEffect(() => {
    let active = true;
    const handler = () => setKeys(getApiKeys());
    window.addEventListener(EVENT_NAME, handler);
    window.addEventListener("storage", handler);
    void ensureLoaded().then((stored) => { if (active) setKeys(stored); });
    return () => {
      active = false;
      window.removeEventListener(EVENT_NAME, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);
  return keys;
}

export function useApiKeysEditor() {
  const keys = useUserKeys();
  const [ready, setReady] = useState(false);
  useEffect(() => { void ensureLoaded().then(() => setReady(true)); }, []);
  const update = useCallback((patch: UserApiKeys) => {
    saveApiKeys({ ...getApiKeys(), ...patch });
  }, []);
  const clearOne = useCallback((name: keyof UserApiKeys) => {
    const next = { ...getApiKeys() };
    delete next[name];
    saveApiKeys(next);
  }, []);
  return { keys, ready, update, clearOne, clearAll: clearAllApiKeys };
}
