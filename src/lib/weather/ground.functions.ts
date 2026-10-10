import { createServerFn } from "../clientFn";
import { z } from "zod";
import { XMLParser } from "fast-xml-parser";
import { INDIA_CITIES } from "./config";
import { pm25ToAqi } from "./scales";
import type { GroundCurrent, DailyForecast, AqiData, Alert } from "./types";

const latLonSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY = "https://air-quality-api.open-meteo.com/v1/air-quality";

export const getGroundCurrent = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<GroundCurrent> => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: [
        "temperature_2m",
        "apparent_temperature",
        "relative_humidity_2m",
        "precipitation",
        "wind_speed_10m",
        "wind_direction_10m",
        "surface_pressure",
        "cloud_cover",
        "visibility",
        "uv_index",
        "weather_code",
      ].join(","),
      wind_speed_unit: "ms",
      timezone: "auto",
    });
    let c: any = {};
    try {
      const res = await fetch(`${OPEN_METEO}?${params}`);
      if (res.ok) {
        const j: any = await res.json();
        c = j.current ?? {};
      }
    } catch {
      // Missing observations stay null; do not preserve plausible prior defaults.
    }
    return {
      lat: data.lat,
      lon: data.lon,
      temperature: c.temperature_2m ?? null,
      apparentTemperature: c.apparent_temperature ?? null,
      humidity: c.relative_humidity_2m ?? null,
      precipitation: c.precipitation ?? null,
      windSpeed: c.wind_speed_10m ?? null,
      windDirection: c.wind_direction_10m ?? null,
      pressure: c.surface_pressure ?? null,
      cloudCover: c.cloud_cover ?? null,
      visibility: c.visibility ?? null,
      uvIndex: c.uv_index ?? null,
      weatherCode: c.weather_code ?? null,
      time: c.time ?? null,
    };
  });

export const getGroundForecast = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<DailyForecast> => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      daily: [
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_sum",
        "wind_speed_10m_max",
        "weather_code",
        "uv_index_max",
        "sunrise",
        "sunset",
      ].join(","),
      wind_speed_unit: "ms",
      timezone: "auto",
      forecast_days: "7",
    });
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
    const j: any = await res.json();
    const d2 = j.daily ?? {};
    return {
      time: d2.time ?? [],
      tempMax: d2.temperature_2m_max ?? [],
      tempMin: d2.temperature_2m_min ?? [],
      precipitation: d2.precipitation_sum ?? [],
      windSpeedMax: d2.wind_speed_10m_max ?? [],
      weatherCode: d2.weather_code ?? [],
      uvIndexMax: d2.uv_index_max ?? [],
      sunrise: d2.sunrise ?? [],
      sunset: d2.sunset ?? [],
    };
  });

export interface CityWeather {
  name: string;
  state?: string;
  lat: number;
  lon: number;
  temperature: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  weatherCode: number | null;
  precipitation: number | null;
}

export const getGroundGrid = createServerFn({ method: "GET" }).handler(
  async (): Promise<CityWeather[]> => {
    // Open-Meteo supports comma-separated lat/lon for batched requests
    const lats = INDIA_CITIES.map((c) => c.lat).join(",");
    const lons = INDIA_CITIES.map((c) => c.lon).join(",");
    const params = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: "temperature_2m,wind_speed_10m,wind_direction_10m,weather_code,precipitation",
      wind_speed_unit: "ms",
      timezone: "auto",
    });
    let arr: any = [];
    try {
      const res = await fetch(`${OPEN_METEO}?${params}`);
      if (res.ok) arr = await res.json();
    } catch {
      // Each city below will carry null metrics when the feed is unavailable.
    }
    const list = Array.isArray(arr) ? arr : [arr];
    return INDIA_CITIES.map((city, i) => {
      const c = list[i]?.current ?? {};
      return {
        name: city.name,
        state: city.state,
        lat: city.lat,
        lon: city.lon,
        temperature: c.temperature_2m ?? null,
        windSpeed: c.wind_speed_10m ?? null,
        windDirection: c.wind_direction_10m ?? null,
        weatherCode: c.weather_code ?? null,
        precipitation: c.precipitation ?? null,
      };
    });
  },
);

const userKeysSchema = z
  .object({
    imdApiKey: z.string().min(1).max(500).optional(),
    imdApiBaseUrl: z.string().url().max(500).optional(),
    waqiToken: z.string().min(1).max(200).optional(),
  })
  .optional();

export const getAqi = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
        userKeys: userKeysSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<AqiData> => {
    // WAQI authenticates with a URL token, so do not call it; use key-free Open-Meteo data below.
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: "pm2_5,pm10,nitrogen_dioxide,carbon_monoxide,ozone",
      timezone: "auto",
    });
    let c: any = {};
    try {
      const res = await fetch(`${AIR_QUALITY}?${params}`);
      if (res.ok) {
        const j: any = await res.json();
        c = j.current ?? {};
      }
    } catch {
      // Return explicit nulls for every unavailable pollutant.
    }
    const pm25 = c.pm2_5 ?? null;
    return {
      pm25,
      pm10: c.pm10 ?? null,
      no2: c.nitrogen_dioxide ?? null,
      co: c.carbon_monoxide ?? null,
      o3: c.ozone ?? null,
      aqi: pm25 == null ? null : pm25ToAqi(pm25),
    };
  });

async function fetchImdApi(key: string, baseUrl?: string): Promise<Alert[] | null> {
  // Generic JSON IMD endpoint — users can override base URL.
  // Expected shape (best-effort): { warnings: [{ title, description, severity, pubDate }] }
  const base = (baseUrl ?? "https://api.imd.gov.in/v1/warnings").replace(/\/+$/, "");
  try {
    const res = await fetch(base, {
      headers: {
        Authorization: `Bearer ${key}`,
        "X-API-Key": key,
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const j: any = await res.json();
    const arr: any[] = j?.warnings ?? j?.data ?? j?.items ?? (Array.isArray(j) ? j : []);
    if (!Array.isArray(arr)) return null;
    return arr.slice(0, 20).map((it: any) => {
      const sev = String(it.severity ?? it.color ?? "").toLowerCase();
      const severity: Alert["severity"] =
        sev.includes("red") || sev.includes("severe") ? "severe"
        : sev.includes("orange") || sev.includes("warning") ? "warning"
        : "info";
      return {
        title: String(it.title ?? it.headline ?? it.event ?? "IMD Warning"),
        description: String(it.description ?? it.desc ?? it.message ?? ""),
        severity,
        pubDate: it.pubDate ?? it.issued ?? it.timestamp,
      };
    });
  } catch {
    return null;
  }
}

export const getGroundAlerts = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ userKeys: userKeysSchema }).parse(d ?? {}),
  )
  .handler(async ({ data }): Promise<Alert[]> => {
    // Prefer private IMD API if user supplied a key
    if (data.userKeys?.imdApiKey) {
      const r = await fetchImdApi(data.userKeys.imdApiKey, data.userKeys.imdApiBaseUrl);
      if (r && r.length > 0) return r;
    }
    // Fallback: public IMD RSS
    try {
      const res = await fetch("https://mausam.imd.gov.in/responsive/rss/AllIndiaWarningsRSS.xml", {
        headers: { "user-agent": "weather-app/1.0" },
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const parser = new XMLParser({ ignoreAttributes: false });
      const j: any = parser.parse(xml);
      const items: any[] = j?.rss?.channel?.item ?? [];
      const arr = Array.isArray(items) ? items : [items];
      return arr.slice(0, 20).map((it: any) => {
        const text = String(it.description ?? "").toLowerCase();
        const severity: Alert["severity"] =
          text.includes("red") || text.includes("severe") ? "severe"
          : text.includes("orange") || text.includes("warning") ? "warning"
          : "info";
        return {
          title: String(it.title ?? "IMD Warning"),
          description: String(it.description ?? ""),
          severity,
          pubDate: it.pubDate,
        };
      });
    } catch {
      return [];
    }
  });
