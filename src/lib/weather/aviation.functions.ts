import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AVIATION_STATIONS, categorizeFlight } from "./config";
import type {
  WindsAloft,
  AviationCeiling,
  AviationStability,
  AirportStatus,
} from "./types";

const latLonSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const AVWX_BASE = "https://aviationweather.gov/api/data";

export const getAviationForecast = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }) => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      hourly: [
        "temperature_2m",
        "wind_speed_10m",
        "wind_direction_10m",
        "wind_gusts_10m",
        "visibility",
        "cloud_cover",
        "cloud_cover_low",
        "precipitation",
        "weather_code",
      ].join(","),
      wind_speed_unit: "kn",
      forecast_hours: "12",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const j: any = await res.json();
    const h = j.hourly ?? {};
    const times: string[] = h.time ?? [];
    return times.map((t: string, i: number) => ({
      time: t,
      temperature: h.temperature_2m?.[i] ?? 0,
      windSpeed: h.wind_speed_10m?.[i] ?? 0,
      windDirection: h.wind_direction_10m?.[i] ?? 0,
      windGust: h.wind_gusts_10m?.[i] ?? 0,
      visibility: h.visibility?.[i] ?? 0,
      cloudCover: h.cloud_cover?.[i] ?? 0,
      cloudLow: h.cloud_cover_low?.[i] ?? 0,
      precipitation: h.precipitation?.[i] ?? 0,
      weatherCode: h.weather_code?.[i] ?? 0,
    }));
  });


// Altitude (ft) -> nearest Open-Meteo pressure level (hPa) per ISA
const ALT_LEVELS: Array<{ ft: number; hPa: number }> = [
  { ft: 500, hPa: 1000 },
  { ft: 1000, hPa: 975 },
  { ft: 2000, hPa: 950 },
  { ft: 3000, hPa: 925 },
  { ft: 5000, hPa: 850 },
  { ft: 8000, hPa: 750 },
  { ft: 10000, hPa: 700 },
];

export const getWindsAloft = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<WindsAloft> => {
    const heightVars = [
      "wind_speed_10m", "wind_direction_10m",
      "wind_speed_80m", "wind_direction_80m",
      "wind_speed_120m", "wind_direction_120m",
      "wind_speed_180m", "wind_direction_180m",
    ];
    const pressureVars = ALT_LEVELS.flatMap(({ hPa }) => [
      `wind_speed_${hPa}hPa`,
      `wind_direction_${hPa}hPa`,
      `temperature_${hPa}hPa`,
    ]);
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: [...heightVars, ...pressureVars].join(","),
      wind_speed_unit: "kn",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const j: any = await res.json();
    const c = j.current ?? {};
    const altitudes = ALT_LEVELS.map(({ ft, hPa }) => ({
      altitudeFt: ft,
      speed: c[`wind_speed_${hPa}hPa`] ?? 0,
      direction: c[`wind_direction_${hPa}hPa`] ?? 0,
      temperature: c[`temperature_${hPa}hPa`] ?? 0,
    }));
    // Convert 10m kn -> m/s for legacy fields (kept for backward compatibility)
    const knToMs = (v: number) => v * 0.514444;
    return {
      surface: { speed: knToMs(c.wind_speed_10m ?? 0), direction: c.wind_direction_10m ?? 0 },
      low: { speed: knToMs(c.wind_speed_80m ?? 0), direction: c.wind_direction_80m ?? 0 },
      mid: { speed: knToMs(c.wind_speed_120m ?? 0), direction: c.wind_direction_120m ?? 0 },
      high: { speed: knToMs(c.wind_speed_180m ?? 0), direction: c.wind_direction_180m ?? 0 },
      altitudes,
    };
  });

const ALT_TO_PRESSURE: Record<number, number> = {
  500: 1000, 1000: 975, 2000: 950, 3000: 925,
  5000: 850, 8000: 750, 10000: 700,
};

const routeWindsSchema = z.object({
  altitudeFt: z.number().int(),
  legs: z.array(z.object({ lat: z.number(), lon: z.number() })).min(2).max(50),
});

export const getRouteWinds = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => routeWindsSchema.parse(d))
  .handler(async ({ data }) => {
    const hPa = ALT_TO_PRESSURE[data.altitudeFt] ?? 850;
    // sample at midpoints of each leg
    const mids: Array<{ lat: number; lon: number }> = [];
    for (let i = 0; i < data.legs.length - 1; i++) {
      const a = data.legs[i], b = data.legs[i + 1];
      mids.push({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 });
    }
    if (mids.length === 0) return [];
    const params = new URLSearchParams({
      latitude: mids.map((m) => m.lat).join(","),
      longitude: mids.map((m) => m.lon).join(","),
      current: [`wind_speed_${hPa}hPa`, `wind_direction_${hPa}hPa`, `temperature_${hPa}hPa`].join(","),
      wind_speed_unit: "kn",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const j: any = await res.json();
    const list = Array.isArray(j) ? j : [j];
    return list.map((row: any) => {
      const c = row?.current ?? {};
      return {
        speedKts: c[`wind_speed_${hPa}hPa`] ?? 0,
        dirFromTrue: c[`wind_direction_${hPa}hPa`] ?? 0,
        tempC: c[`temperature_${hPa}hPa`] ?? 0,
      };
    });
  });
  });

export const getCeiling = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<AviationCeiling> => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: [
        "cloud_cover_low",
        "cloud_cover_mid",
        "cloud_cover_high",
        "visibility",
        "freezing_level_height",
        "dew_point_2m",
      ].join(","),
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const j: any = await res.json();
    const c = j.current ?? {};
    return {
      cloudLow: c.cloud_cover_low ?? 0,
      cloudMid: c.cloud_cover_mid ?? 0,
      cloudHigh: c.cloud_cover_high ?? 0,
      visibility: c.visibility ?? 0,
      freezingLevel: c.freezing_level_height ?? 0,
      dewPoint: c.dew_point_2m ?? 0,
    };
  });

export const getStability = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<AviationStability> => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: "cape,lifted_index",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) return { cape: 0, liftedIndex: 0 };
    const j: any = await res.json();
    const c = j.current ?? {};
    return { cape: c.cape ?? 0, liftedIndex: c.lifted_index ?? 0 };
  });

export const getMetar = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ icao: z.string().regex(/^[A-Z]{4}$/) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const res = await fetch(
        `${AVWX_BASE}/metar?ids=${data.icao}&format=json&taf=false`,
      );
      if (!res.ok) return { raw: null, error: `status ${res.status}` };
      const j: any = await res.json();
      const first = Array.isArray(j) ? j[0] : j;
      return { raw: first?.rawOb ?? null, observation: first ?? null };
    } catch (e: any) {
      return { raw: null, error: e?.message ?? "fetch failed" };
    }
  });

export const getSigmets = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const res = await fetch(`${AVWX_BASE}/airsigmet?format=json`);
    if (!res.ok) return [];
    const j: any = await res.json();
    const arr = Array.isArray(j) ? j : [];
    // Filter to India bbox roughly
    return arr.filter((s: any) => {
      const coords = s?.coords ?? s?.area ?? [];
      if (!Array.isArray(coords)) return false;
      return coords.some((p: any) => p?.lat >= 5 && p?.lat <= 38 && p?.lon >= 67 && p?.lon <= 98);
    });
  } catch {
    return [];
  }
});

export const getAirports = createServerFn({ method: "GET" }).handler(
  async (): Promise<AirportStatus[]> => {
    const lats = AVIATION_STATIONS.map((a) => a.lat).join(",");
    const lons = AVIATION_STATIONS.map((a) => a.lon).join(",");
    const params = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: "wind_speed_10m,wind_direction_10m,visibility,cloud_cover_low",
      wind_speed_unit: "kn",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const arr: any = await res.json();
    const list = Array.isArray(arr) ? arr : [arr];
    return AVIATION_STATIONS.map((a, i) => {
      const c = list[i]?.current ?? {};
      // Convert visibility (m) -> miles, derive ceiling ft from cloud cover (rough)
      const visM = c.visibility ?? 16000;
      const visMi = visM / 1609.34;
      const cloudLow = c.cloud_cover_low ?? 0;
      // Heuristic: if low clouds, ceiling ~ 1000ft * (1 - cloudLow/100) + 500
      const ceilingFt = cloudLow > 50 ? Math.max(300, 3000 * (1 - cloudLow / 100)) : 10000;
      return {
        icao: a.icao,
        name: a.name,
        lat: a.lat,
        lon: a.lon,
        category: categorizeFlight(ceilingFt, visMi),
        windSpeed: c.wind_speed_10m ?? 0,
        windDirection: c.wind_direction_10m ?? 0,
        visibility: visMi,
        ceiling: ceilingFt,
      };
    });
  },
);
