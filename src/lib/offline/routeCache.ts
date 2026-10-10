import { useState, useEffect } from "react";

export interface CachedWeather {
  current?: any;
  forecast?: any;
  avForecast?: any;
  winds?: any;
  ceiling?: any;
  stability?: any;
  aqi?: any;
  waves?: any;
  unavailable?: string[];
}

export interface CachedStation {
  icao?: string;
  name: string;
  lat: number;
  lon: number;
  city?: string;
  elevation?: number;
  runways?: string[];
  terminals?: string[];
  category?: string;
  metar?: string;
}

export interface OfflineRouteCache {
  routeId: string;
  mode: "ground" | "aviation" | "marine";
  waypoints: Array<{
    id?: string;
    ident: string;
    name: string;
    lat: number;
    lon: number;
    type?: string;
  }>;
  weatherByCoord: Record<string, CachedWeather>; // keyed by "roundedLat,roundedLon"
  stations: Record<string, CachedStation>; // keyed by ICAO code or Port name or City name
  cachedAt: number;
}

const CACHE_KEY = "sky_navigator_offline_route_cache";

export function saveRouteOfflineCache(cache: OfflineRouteCache): boolean {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    return true;
  } catch (e) {
    console.error("Failed to save offline route cache", e);
    return false;
  }
}

export function getOfflineCache(): OfflineRouteCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw) as OfflineRouteCache;
    let hadGeneratedBriefings = false;
    for (const station of Object.values(cache.stations ?? {}) as Array<CachedStation & { notams?: unknown; warnings?: unknown }>) {
      if (station.notams || station.warnings || (!station.icao && station.elevation != null)) hadGeneratedBriefings = true;
      delete station.notams;
      delete station.warnings;
      // Older cache versions stored city temperature and port Beaufort in elevation.
      if (!station.icao || station.city === "port") delete station.elevation;
    }
    if (hadGeneratedBriefings) localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    return cache;
  } catch {
    return null;
  }
}

export function clearOfflineCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch (e) {
    console.error("Failed to clear offline cache", e);
  }
}

export function hasOfflineCache(): boolean {
  return localStorage.getItem(CACHE_KEY) !== null;
}

// Rounds a float to 2 decimal places to match near coordinates (approx 1.1km precision)
export function getCoordKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

export function useOfflineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof window !== "undefined" ? window.navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
