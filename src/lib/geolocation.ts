/**
 * Cross-browser geolocation with fallbacks.
 * Navigation requests use fresh high-accuracy GPS fixes. Coarse IP location is
 * kept as a separately labeled fallback for non-navigation map/weather use.
 */

export interface GeoPosition {
  lat: number;
  lon: number;
  accuracyM?: number;
  altitudeM?: number;
  /** Browser fix time in epoch milliseconds; absent for network approximation. */
  timestampMs?: number;
  /** true when position came from IP lookup, not device GPS */
  approximate?: boolean;
}

export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export function geolocationErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case GeolocationPositionError.PERMISSION_DENIED:
      return "Location permission denied. Allow location for this site in your browser settings.";
    case GeolocationPositionError.POSITION_UNAVAILABLE:
      return "Device location unavailable. Enable OS location services or use approximate network location.";
    case GeolocationPositionError.TIMEOUT:
      return "Location request timed out. Check your connection and try again.";
    default:
      return err.message || "Could not determine your location.";
  }
}

/** Navigation-safe presets: never accept cached fixes or request coarse accuracy. */
const GET_PRESETS: PositionOptions[] = [
  { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
  { enableHighAccuracy: true, timeout: 30_000, maximumAge: 2_000 },
];

function getCurrentPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function positionFromResult(pos: GeolocationPosition): GeoPosition {
  return {
    lat: pos.coords.latitude,
    lon: pos.coords.longitude,
    accuracyM: pos.coords.accuracy,
    altitudeM: pos.coords.altitude ?? undefined,
    timestampMs: pos.timestamp,
    approximate: false,
  };
}

/** Last-resort coarse position (no permission required). */
async function fetchJsonWithTimeout(url: string, ms: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getApproximateLocationFromNetwork(): Promise<GeoPosition> {
  const urls = ["https://ipwho.is/", "https://ipapi.co/json/"];

  for (const url of urls) {
    try {
      const j = (await fetchJsonWithTimeout(url, 8_000)) as Record<string, unknown>;
      const lat = j.latitude ?? j.lat;
      const lon = j.longitude ?? j.lon;
      if (typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          accuracyM: 50_000,
          approximate: true,
        };
      }
    } catch {
      /* try next provider */
    }
  }
  throw new Error("Network location lookup failed.");
}

export type GetPositionOptions = {
  /** If true, try IP-based approximate location after GPS fails (not on permission deny). */
  allowNetworkFallback?: boolean;
};

/**
 * Resolve current position using multiple geolocation strategies.
 */
export async function getCurrentPositionReliable(
  opts: GetPositionOptions = {},
): Promise<GeoPosition> {
  const { allowNetworkFallback = true } = opts;

  if (!isGeolocationSupported()) {
    if (allowNetworkFallback) return getApproximateLocationFromNetwork();
    throw new Error("Geolocation is not available in this browser.");
  }

  let lastErr: GeolocationPositionError | null = null;

  for (const options of GET_PRESETS) {
    try {
      const pos = await getCurrentPositionOnce(options);
      if (!Number.isFinite(pos.coords.latitude) || !Number.isFinite(pos.coords.longitude)) {
        continue;
      }
      const ageMs = Date.now() - pos.timestamp;
      if (!Number.isFinite(pos.timestamp) || ageMs < -1_000 || ageMs > 10_000) {
        continue;
      }
      return positionFromResult(pos);
    } catch (e) {
      if (e instanceof GeolocationPositionError) {
        lastErr = e;
        if (e.code === GeolocationPositionError.PERMISSION_DENIED) break;
      }
    }
  }

  if (allowNetworkFallback && lastErr?.code !== GeolocationPositionError.PERMISSION_DENIED) {
    try {
      return await getApproximateLocationFromNetwork();
    } catch {
      /* fall through to error below */
    }
  }

  if (lastErr) {
    throw new Error(geolocationErrorMessage(lastErr));
  }
  throw new Error("Could not determine your location.");
}

/** Options for watchPosition — start with network-friendly settings. */
export const GEO_WATCH_STANDARD: PositionOptions = {
  enableHighAccuracy: false,
  maximumAge: 5_000,
  timeout: 25_000,
};

export const GEO_WATCH_ACCURATE: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 2_000,
  timeout: 20_000,
};
