import { createServerFn } from "../clientFn";
import { z } from "zod";

const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const MARINE = "https://marine-api.open-meteo.com/v1/marine";

const inputSchema = z.object({
  variable: z.enum([
    "temperature_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "precipitation",
    "relative_humidity_2m",
    "surface_pressure",
    "cloud_cover",
    "uv_index",
    "wave_height",
    "sea_surface_temperature",
    "cape",
  ]),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]), // [latMin, lonMin, latMax, lonMax]
  resolution: z.number().min(0.25).max(5).default(1.5),
});

// in-memory LRU cache (per-isolate; fine for low traffic)
const cache = new Map<string, { ts: number; data: any }>();
const TTL_MS = 10 * 60 * 1000;
const MAX = 50;

function cacheGet(key: string) {
  const v = cache.get(key);
  if (!v) return null;
  if (Date.now() - v.ts > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return v.data;
}
function cacheSet(key: string, data: any) {
  if (cache.size >= MAX) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, { ts: Date.now(), data });
}

export interface GridPoint {
  lat: number;
  lon: number;
  value: number | null;
  // For wind: also direction
  direction?: number | null;
}

export interface GridResponse {
  variable: string;
  bbox: [number, number, number, number];
  resolution: number;
  points: GridPoint[];
}

export const getOverlayGrid = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => inputSchema.parse(d))
  .handler(async ({ data }): Promise<GridResponse> => {
    const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
    const cacheKey = `${data.variable}|${data.bbox.join(",")}|${data.resolution}|${hourBucket}`;
    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const [latMin, lonMin, latMax, lonMax] = data.bbox;
    const lats: number[] = [];
    const lons: number[] = [];
    for (let lat = latMin; lat <= latMax; lat += data.resolution) {
      for (let lon = lonMin; lon <= lonMax; lon += data.resolution) {
        lats.push(Number(lat.toFixed(3)));
        lons.push(Number(lon.toFixed(3)));
      }
    }
    // Cap to keep payload sane
    if (lats.length > 400) {
      const stride = Math.ceil(lats.length / 400);
      const sLats: number[] = [];
      const sLons: number[] = [];
      for (let i = 0; i < lats.length; i += stride) {
        sLats.push(lats[i]);
        sLons.push(lons[i]);
      }
      lats.length = 0;
      lons.length = 0;
      lats.push(...sLats);
      lons.push(...sLons);
    }

    const isMarine = data.variable === "wave_height" || data.variable === "sea_surface_temperature";
    const isWind = data.variable === "wind_speed_10m";

    const currentVars = isWind ? "wind_speed_10m,wind_direction_10m" : data.variable;

    const base = isMarine ? MARINE : OPEN_METEO;
    const params = new URLSearchParams({
      latitude: lats.join(","),
      longitude: lons.join(","),
      current: currentVars,
      ...(isWind ? { wind_speed_unit: "ms" } : {}),
    });

    const res = await fetch(`${base}?${params}`);
    if (!res.ok) throw new Error(`Grid API error ${res.status}`);
    const arr: any = await res.json();
    const list = Array.isArray(arr) ? arr : [arr];

    const points: GridPoint[] = lats.map((lat, i) => {
      const c = list[i]?.current ?? {};
      if (isWind) {
        return {
          lat,
          lon: lons[i],
          value: c.wind_speed_10m ?? null,
          direction: c.wind_direction_10m ?? null,
        };
      }
      return { lat, lon: lons[i], value: c[data.variable] ?? null };
    });

    const result: GridResponse = {
      variable: data.variable,
      bbox: data.bbox,
      resolution: data.resolution,
      points,
    };
    cacheSet(cacheKey, result);
    return result;
  });
