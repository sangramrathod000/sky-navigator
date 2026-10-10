import { createServerFn } from "../clientFn";
import { z } from "zod";
import { XMLParser } from "fast-xml-parser";
import { COASTAL_POINTS, beaufort } from "./config";
import type { MarineWaves, PortStatus, Alert } from "./types";

const latLonSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const MARINE = "https://marine-api.open-meteo.com/v1/marine";
const FORECAST = "https://api.open-meteo.com/v1/forecast";

export const getWaves = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }): Promise<MarineWaves> => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: [
        "wave_height",
        "wave_direction",
        "wave_period",
        "wind_wave_height",
        "swell_wave_height",
        "swell_wave_direction",
        "swell_wave_period",
        "sea_surface_temperature",
      ].join(","),
    });
    const res = await fetch(`${MARINE}?${params}`);
    if (!res.ok) throw new Error(`Marine API error ${res.status}`);
    const j: any = await res.json();
    const c = j.current ?? {};
    return {
      waveHeight: c.wave_height ?? null,
      waveDirection: c.wave_direction ?? null,
      wavePeriod: c.wave_period ?? null,
      windWaveHeight: c.wind_wave_height ?? null,
      swellHeight: c.swell_wave_height ?? null,
      swellDirection: c.swell_wave_direction ?? null,
      swellPeriod: c.swell_wave_period ?? null,
      sst: c.sea_surface_temperature ?? null,
    };
  });

export const getOceanCurrent = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => latLonSchema.parse(d))
  .handler(async ({ data }) => {
    const params = new URLSearchParams({
      latitude: String(data.lat),
      longitude: String(data.lon),
      current: "ocean_current_velocity,ocean_current_direction",
    });
    const res = await fetch(`${MARINE}?${params}`);
    if (!res.ok) return { velocity: null, direction: null };
    const j: any = await res.json();
    const c = j.current ?? {};
    return {
      velocity: c.ocean_current_velocity ?? null,
      direction: c.ocean_current_direction ?? null,
    };
  });

export const getPorts = createServerFn({ method: "GET" }).handler(
  async (): Promise<PortStatus[]> => {
    const lats = COASTAL_POINTS.map((p) => p.lat).join(",");
    const lons = COASTAL_POINTS.map((p) => p.lon).join(",");

    // Wind from forecast API
    const windParams = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: "wind_speed_10m,wind_direction_10m",
      wind_speed_unit: "ms",
    });
    const windRes = await fetch(`${FORECAST}?${windParams}`);
    const windJ: any = windRes.ok ? await windRes.json() : [];
    const windList = Array.isArray(windJ) ? windJ : [windJ];

    // Waves from marine
    const waveParams = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: "wave_height",
    });
    const waveRes = await fetch(`${MARINE}?${waveParams}`);
    const waveJ: any = waveRes.ok ? await waveRes.json() : [];
    const waveList = Array.isArray(waveJ) ? waveJ : [waveJ];

    return COASTAL_POINTS.map((port, i) => {
      const w = windList[i]?.current ?? {};
      const wv = waveList[i]?.current ?? {};
      const speed = w.wind_speed_10m ?? null;
      const waveHeight = wv.wave_height ?? null;
      const bf = speed == null ? null : beaufort(speed);
      return {
        name: port.name,
        lat: port.lat,
        lon: port.lon,
        windSpeed: speed,
        windDirection: w.wind_direction_10m ?? null,
        waveHeight,
        beaufort: bf?.force ?? null,
        beaufortLabel: bf?.label ?? "NO DATA",
      };
    });
  },
);

export const getCyclones = createServerFn({ method: "GET" }).handler(
  async (): Promise<Alert[]> => {
    try {
      const res = await fetch("https://mausam.imd.gov.in/responsive/rss/CyclonewarningRSS.xml", {
        headers: { "user-agent": "weather-app/1.0" },
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const parser = new XMLParser({ ignoreAttributes: false });
      const j: any = parser.parse(xml);
      const items: any[] = j?.rss?.channel?.item ?? [];
      const arr = Array.isArray(items) ? items : [items];
      return arr.slice(0, 10).map((it: any) => ({
        title: String(it.title ?? "Cyclone bulletin"),
        description: String(it.description ?? ""),
        severity: "severe" as const,
        pubDate: it.pubDate,
      }));
    } catch {
      return [];
    }
  },
);

export const getTides = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ port: z.string() }).parse(d))
  .handler(async ({ data }) => {
    // Open-Meteo doesn't ship tides; return stub structure for now
    return { port: data.port, predictions: [] as Array<{ time: string; height: number; type: "H" | "L" }> };
  });
