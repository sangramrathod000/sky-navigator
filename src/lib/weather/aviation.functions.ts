import { createServerFn, fetchT } from "../clientFn";
import { z } from "zod";
import { AVIATION_STATIONS } from "./config";
import {
  haversineNm,
  initialBearing,
  interpolate,
  destinationPoint,
  type Pt,
} from "./flightMath";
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
      temperature: h.temperature_2m?.[i] ?? null,
      windSpeed: h.wind_speed_10m?.[i] ?? null,
      windDirection: h.wind_direction_10m?.[i] ?? null,
      windGust: h.wind_gusts_10m?.[i] ?? null,
      visibility: h.visibility?.[i] ?? null,
      cloudCover: h.cloud_cover?.[i] ?? null,
      cloudLow: h.cloud_cover_low?.[i] ?? null,
      precipitation: h.precipitation?.[i] ?? null,
      weatherCode: h.weather_code?.[i] ?? null,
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
      speed: c[`wind_speed_${hPa}hPa`] ?? null,
      direction: c[`wind_direction_${hPa}hPa`] ?? null,
      temperature: c[`temperature_${hPa}hPa`] ?? null,
    }));
    // Convert 10m kn -> m/s for legacy fields (kept for backward compatibility)
    const knToMs = (v: number | null | undefined) => v == null ? null : v * 0.514444;
    return {
      surface: { speed: knToMs(c.wind_speed_10m), direction: c.wind_direction_10m ?? null },
      low: { speed: knToMs(c.wind_speed_80m), direction: c.wind_direction_80m ?? null },
      mid: { speed: knToMs(c.wind_speed_120m), direction: c.wind_direction_120m ?? null },
      high: { speed: knToMs(c.wind_speed_180m), direction: c.wind_direction_180m ?? null },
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
        speedKts: c[`wind_speed_${hPa}hPa`] ?? null,
        dirFromTrue: c[`wind_direction_${hPa}hPa`] ?? null,
        tempC: c[`temperature_${hPa}hPa`] ?? null,
      };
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
      cloudLow: c.cloud_cover_low ?? null,
      cloudMid: c.cloud_cover_mid ?? null,
      cloudHigh: c.cloud_cover_high ?? null,
      visibility: c.visibility ?? null,
      freezingLevel: c.freezing_level_height ?? null,
      dewPoint: c.dew_point_2m ?? null,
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
    if (!res.ok) return { cape: null, liftedIndex: null };
    const j: any = await res.json();
    const c = j.current ?? {};
    return { cape: c.cape ?? null, liftedIndex: c.lifted_index ?? null };
  });

export const getMetar = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ icao: z.string().regex(/^[A-Z]{4}$/) }).parse(d))
  .handler(async ({ data }) => {
    // SRV-01 FIX: only a REAL observation from NOAA AWC is ever returned as METAR.
    // No synthesised METAR text, no humidity-derived cloud groups, no hard-coded VFR fallback.
    // Result contract: { status: "observed" | "unavailable", source, raw?, observation?, obsTimeUtc?, ageMin?, reason? }
    try {
      const res = await fetchT(`${AVWX_BASE}/metar?ids=${data.icao}&format=json&taf=false`);
      if (!res.ok) {
        return { status: "unavailable" as const, source: "NOAA AWC", raw: undefined, observation: undefined, reason: `HTTP ${res.status}` };
      }
      const j: any = await res.json();
      const first = Array.isArray(j) ? j[0] : j;
      if (first && first.rawOb) {
        const obsMs = typeof first.obsTime === "number" ? first.obsTime * 1000 : Date.parse(first.reportTime ?? "");
        const ageMin = Number.isFinite(obsMs) ? Math.max(0, Math.round((Date.now() - obsMs) / 60000)) : undefined;
        return {
          status: "observed" as const,
          source: "NOAA AWC",
          raw: first.rawOb as string,
          observation: first,
          obsTimeUtc: Number.isFinite(obsMs) ? new Date(obsMs).toISOString() : undefined,
          ageMin,
          reason: undefined,
        };
      }
      return { status: "unavailable" as const, source: "NOAA AWC", raw: undefined, observation: undefined, reason: "No METAR reported for this station" };
    } catch (e) {
      return { status: "unavailable" as const, source: "NOAA AWC", raw: undefined, observation: undefined, reason: e instanceof Error ? e.message : "Network error" };
    }
  });

export const getSigmets = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const res = await fetch("https://aviationweather.gov/api/data/isigmet?format=json");
    if (!res.ok) throw new Error(`SIGMET feed error ${res.status}`);
    const body: unknown = await res.json();
    if (!Array.isArray(body)) throw new Error("Invalid SIGMET feed response");

    const nowSeconds = Date.now() / 1000;
    const indiaFirs = new Set(["VABF", "VIDF", "VECF", "VOMF"]);
    const items = body.filter((item: any) => {
      if (!indiaFirs.has(String(item?.firId ?? "").toUpperCase())) return false;
      const validTo = Number(item?.validTimeTo);
      return Number.isFinite(validTo) && validTo >= nowSeconds;
    });
    return { status: "ok" as const, fetchedAt: new Date().toISOString(), items };
  } catch {
    return { status: "error" as const, fetchedAt: new Date().toISOString(), items: [] };
  }
});

function sampleCorridorPoints(from: Pt, to: Pt, corridorNm: number): Pt[] {
  const track = initialBearing(from, to);
  const perpL = track - 90;
  const perpR = track + 90;
  const pts: Pt[] = [from, to];
  for (let i = 1; i <= 5; i++) {
    const p = interpolate(from, to, i / 6);
    pts.push(p);
    pts.push(destinationPoint(p, perpL, corridorNm * 0.6));
    pts.push(destinationPoint(p, perpR, corridorNm * 0.6));
  }
  const mid = interpolate(from, to, 0.5);
  pts.push(destinationPoint(mid, perpL, corridorNm));
  pts.push(destinationPoint(mid, perpR, corridorNm));
  return pts;
}

async function batchMaxElevationFt(points: Pt[]): Promise<number | null> {
  const uniq = points.slice(0, 40);
  const locs = uniq.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join("|");
  try {
    const res = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${locs}`);
    if (!res.ok) return null;
    const data = await res.json();
    const elevs = (data?.results ?? []).map((r: { elevation?: number }) => r.elevation).filter((v: unknown): v is number => typeof v === "number" && Number.isFinite(v));
    if (!elevs.length) return null;
    return Math.round(Math.max(...elevs) * 3.28084);
  } catch {
    return null;
  }
}

async function fetchWindsAt(lat: number, lon: number): Promise<WindsAloft> {
  const heightVars = [
    "wind_speed_10m",
    "wind_direction_10m",
    "wind_speed_80m",
    "wind_direction_80m",
    "wind_speed_120m",
    "wind_direction_120m",
    "wind_speed_180m",
    "wind_direction_180m",
  ];
  const pressureVars = ALT_LEVELS.flatMap(({ hPa }) => [
    `wind_speed_${hPa}hPa`,
    `wind_direction_${hPa}hPa`,
    `temperature_${hPa}hPa`,
  ]);
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: [...heightVars, ...pressureVars].join(","),
    wind_speed_unit: "kn",
  });
  const res = await fetch(`${OPEN_METEO}?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
  const j: any = await res.json();
  const c = j.current ?? {};
  const knToMs = (v: number | null | undefined) => v == null ? null : v * 0.514444;
  return {
    surface: { speed: knToMs(c.wind_speed_10m), direction: c.wind_direction_10m ?? null },
    low: { speed: knToMs(c.wind_speed_80m), direction: c.wind_direction_80m ?? null },
    mid: { speed: knToMs(c.wind_speed_120m), direction: c.wind_direction_120m ?? null },
    high: { speed: knToMs(c.wind_speed_180m), direction: c.wind_direction_180m ?? null },
    altitudes: ALT_LEVELS.map(({ ft, hPa }) => ({
      altitudeFt: ft,
        speed: c[`wind_speed_${hPa}hPa`] ?? null,
        direction: c[`wind_direction_${hPa}hPa`] ?? null,
        temperature: c[`temperature_${hPa}hPa`] ?? null,
    })),
  };
}

const directToSchema = z.object({
  from: latLonSchema,
  to: latLonSchema,
  cruiseAltFt: z.number().int(),
  corridorNm: z.number().min(1).max(25).default(10),
});

export interface DirectToBriefing {
  distanceNm: number;
  trueBearing: number;
  winds: WindsAloft;
  ceiling: AviationCeiling;
  stability: AviationStability;
  maxTerrainFt: number | null;
  terrainClearanceFt: number | null;
  cautions: string[];
  surface: {
    windKts: number | null;
    windDir: number | null;
    tempC: number | null;
    weatherCode: number | null;
    desc: string;
  };
  cbRisk: "unknown" | "low" | "moderate" | "high";
}

const WMO: Record<number, string> = {
  0: "Clear",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  61: "Rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Snow",
  95: "Thunderstorm",
  96: "T-storm + hail",
  99: "Severe T-storm",
};

export const getDirectToBriefing = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => directToSchema.parse(d))
  .handler(async ({ data }): Promise<DirectToBriefing> => {
    const from: Pt = { lat: data.from.lat, lon: data.from.lon };
    const to: Pt = { lat: data.to.lat, lon: data.to.lon };
    const distanceNm = haversineNm(from, to);
    const trueBearing = Math.round(initialBearing(from, to));

    const corridor = sampleCorridorPoints(from, to, data.corridorNm);
    const [winds, ceilingRes, stabilityRes, maxTerrainFt, surfaceRes] = await Promise.all([
      fetchWindsAt(to.lat, to.lon),
      (async (): Promise<AviationCeiling> => {
        const params = new URLSearchParams({
          latitude: String(to.lat),
          longitude: String(to.lon),
          current: "cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,freezing_level_height,dew_point_2m",
        });
        const res = await fetch(`${OPEN_METEO}?${params}`);
        if (!res.ok)
          return { cloudLow: null, cloudMid: null, cloudHigh: null, visibility: null, freezingLevel: null, dewPoint: null };
        const j: any = await res.json();
        const c = j.current ?? {};
        return {
          cloudLow: c.cloud_cover_low ?? null,
          cloudMid: c.cloud_cover_mid ?? null,
          cloudHigh: c.cloud_cover_high ?? null,
          visibility: c.visibility ?? null,
          freezingLevel: c.freezing_level_height ?? null,
          dewPoint: c.dew_point_2m ?? null,
        };
      })(),
      (async (): Promise<AviationStability> => {
        const params = new URLSearchParams({
          latitude: String(to.lat),
          longitude: String(to.lon),
          current: "cape,lifted_index",
        });
        const res = await fetch(`${OPEN_METEO}?${params}`);
        if (!res.ok) return { cape: null, liftedIndex: null };
        const j: any = await res.json();
        const c = j.current ?? {};
        return { cape: c.cape ?? null, liftedIndex: c.lifted_index ?? null };
      })(),
      batchMaxElevationFt(corridor),
      (async () => {
        const params = new URLSearchParams({
          latitude: String(to.lat),
          longitude: String(to.lon),
          current: "temperature_2m,windspeed_10m,winddirection_10m,weathercode",
          wind_speed_unit: "kn",
        });
        const res = await fetch(`${OPEN_METEO}?${params}`);
        if (!res.ok) return { windKts: null, windDir: null, tempC: null, weatherCode: null, desc: "NO DATA" };
        const j: any = await res.json();
        const c = j.current ?? {};
        const code = c.weathercode ?? null;
        return {
          windKts: c.windspeed_10m ?? null,
          windDir: c.winddirection_10m ?? null,
          tempC: c.temperature_2m ?? null,
          weatherCode: code,
          desc: WMO[code] ?? "—",
        };
      })(),
    ]);

    const terrainClearanceFt = maxTerrainFt == null ? null : data.cruiseAltFt - maxTerrainFt;
    const cbRisk: DirectToBriefing["cbRisk"] =
      stabilityRes.cape == null || stabilityRes.liftedIndex == null ? "unknown" :
      stabilityRes.cape > 2500 || stabilityRes.liftedIndex < -4
        ? "high"
        : stabilityRes.cape > 1000 || stabilityRes.liftedIndex < -2
          ? "moderate"
          : "low";

    const cautions: string[] = [];
    if (terrainClearanceFt == null) cautions.push("TERRAIN DATA UNAVAILABLE — do not rely on this briefing for terrain clearance");
    else if (terrainClearanceFt < 1000)
      cautions.push(`Terrain: highest ~${maxTerrainFt} ft within ${data.corridorNm} nm — clearance ${terrainClearanceFt} ft at cruise`);
    if (cbRisk === "high") cautions.push("High CB / convective risk at destination (CAPE elevated)");
    else if (cbRisk === "moderate") cautions.push("Moderate convective potential — monitor CB development");
    if (ceilingRes.cloudLow != null && ceilingRes.cloudLow > 70) cautions.push(`Low clouds ${Math.round(ceilingRes.cloudLow)}% — IFR conditions possible`);
    if (ceilingRes.visibility != null && ceilingRes.visibility < 5000)
      cautions.push(`Visibility ~${(ceilingRes.visibility / 1000).toFixed(1)} km at destination`);
    if (surfaceRes.weatherCode != null && surfaceRes.weatherCode >= 95) cautions.push("Thunderstorm reported at destination");
    if (distanceNm > 300) cautions.push(`Long leg: ${Math.round(distanceNm)} nm — verify fuel & alternates`);

    return {
      distanceNm,
      trueBearing,
      winds,
      ceiling: ceilingRes,
      stability: stabilityRes,
      maxTerrainFt,
      terrainClearanceFt,
      cautions,
      surface: surfaceRes,
      cbRisk,
    };
  });

export const getAirports = createServerFn({ method: "GET" }).handler(
  async (): Promise<AirportStatus[]> => {
    let observations = new Map<string, any>();
    try {
      const ids = AVIATION_STATIONS.map((a) => a.icao).join(",");
      const res = await fetchT(`${AVWX_BASE}/metar?ids=${encodeURIComponent(ids)}&format=json&taf=false`);
      if (res.ok) {
        const body: any = await res.json();
        const rows = Array.isArray(body) ? body : body ? [body] : [];
        observations = new Map(rows.filter((row: any) => row?.icaoId && row?.rawOb).map((row: any) => [String(row.icaoId).toUpperCase(), row]));
      }
    } catch {
      // Every station below remains NO DATA when the observation feed is unavailable.
    }
    return AVIATION_STATIONS.map((a) => {
      const obs = observations.get(a.icao);
      const obsMs = typeof obs?.obsTime === "number" ? obs.obsTime * 1000 : NaN;
      return {
        icao: a.icao,
        name: a.name,
        lat: a.lat,
        lon: a.lon,
        category: obs?.fltCat ?? null,
        windSpeed: obs?.wspd ?? null,
        windDirection: obs?.wdir ?? null,
        visibility: obs?.visib != null && Number.isFinite(Number.parseFloat(String(obs.visib))) ? Number.parseFloat(String(obs.visib)) : null,
        ceiling: null,
        raw: obs?.rawOb,
        obsTimeUtc: Number.isFinite(obsMs) ? new Date(obsMs).toISOString() : undefined,
        ageMin: Number.isFinite(obsMs) ? Math.max(0, Math.round((Date.now() - obsMs) / 60000)) : undefined,
      };
    });
  },
);

const bboxSchema = z.object({
  minLat: z.number(),
  minLon: z.number(),
  maxLat: z.number(),
  maxLon: z.number(),
});

let globalFirCache: any = null;

export const getGlobalFirs = createServerFn({ method: "GET" })
  .handler(async () => {
    if (globalFirCache) return globalFirCache;
    try {
      const res = await fetch("https://raw.githubusercontent.com/LC43/fir.geojson/master/fir.geojson");
      if (!res.ok) throw new Error("Failed to fetch FIR boundaries");
      const data = await res.json();
      globalFirCache = data;
      return data;
    } catch (e) {
      console.error("Error fetching global FIRs", e);
      return { type: "FeatureCollection", features: [] };
    }
  });

export const getRealSigmets = createServerFn({ method: "GET" })
  .handler(async () => {
    try {
      const [isigmetRes, airsigmetRes] = await Promise.all([
        fetch("https://aviationweather.gov/api/data/isigmet?format=geojson"),
        fetch("https://aviationweather.gov/api/data/airsigmet?format=geojson")
      ]);
      const isigmet = isigmetRes.ok ? await isigmetRes.json() : { type: "FeatureCollection", features: [] };
      const airsigmet = airsigmetRes.ok ? await airsigmetRes.json() : { type: "FeatureCollection", features: [] };
      return { isigmet, airsigmet };
    } catch (e) {
      console.error("Error fetching real SIGMETs/AIRMETs", e);
      return { isigmet: { type: "FeatureCollection", features: [] }, airsigmet: { type: "FeatureCollection", features: [] } };
    }
  });

export const getRealAirports = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => bboxSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const bbox = `${data.minLat},${data.minLon},${data.maxLat},${data.maxLon}`;
      const url = `https://aviationweather.gov/api/data/station?bbox=${bbox}&format=geojson`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      const features = json.features ?? [];
      return features.map((f: any) => ({
        icao: f.properties.id || f.properties.icao,
        name: f.properties.name || f.properties.id,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        elev: f.properties.elev || f.properties.elevation || 0,
        country: f.properties.country,
        state: f.properties.state,
        type: f.properties.type,
      }));
    } catch (e) {
      console.error("Error fetching real airports", e);
      return [];
    }
  });

export const getRealNavaids = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => bboxSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const bbox = `${data.minLat},${data.minLon},${data.maxLat},${data.maxLon}`;
      const url = `https://aviationweather.gov/api/data/navaid?bbox=${bbox}&format=geojson`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      const features = json.features ?? [];
      return features.map((f: any) => ({
        ident: f.properties.id || f.properties.ident,
        name: f.properties.name || f.properties.id,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        type: f.properties.type || "VOR",
        freq: f.properties.freq,
      }));
    } catch (e) {
      console.error("Error fetching real navaids", e);
      return [];
    }
  });

export const getRealFixes = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => bboxSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const bbox = `${data.minLat},${data.minLon},${data.maxLat},${data.maxLon}`;
      const url = `https://aviationweather.gov/api/data/fix?bbox=${bbox}&format=geojson`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      const features = json.features ?? [];
      const limitedFeatures = features.slice(0, 300);
      return limitedFeatures.map((f: any) => ({
        ident: f.properties.id || f.properties.ident,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        type: f.properties.type || "FIX",
      }));
    } catch (e) {
      console.error("Error fetching real fixes", e);
      return [];
    }
  });

export const getRealAirspaces = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => bboxSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      // 1. Fetch FAA ArcGIS Airspaces (US Only)
      const queryParams = new URLSearchParams({
        where: "1=1",
        geometryType: "esriGeometryEnvelope",
        geometry: `${data.minLon},${data.minLat},${data.maxLon},${data.maxLat}`,
        spatialRel: "esriSpatialRelIntersects",
        outFields: "*",
        returnGeometry: "true",
        f: "geojson",
      });

      const [classRes, specialRes] = await Promise.all([
        fetch(`https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/ArcGIS/rest/services/Class_Airspace/FeatureServer/0/query?${queryParams.toString()}`).catch(() => null),
        fetch(`https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/ArcGIS/rest/services/Special_Use_Airspace/FeatureServer/0/query?${queryParams.toString()}`).catch(() => null)
      ]);

      const classGeo = classRes && classRes.ok ? await classRes.json() : { type: "FeatureCollection", features: [] };
      const specialGeo = specialRes && specialRes.ok ? await specialRes.json() : { type: "FeatureCollection", features: [] };

      // Ensure features array exists
      if (!classGeo.features) classGeo.features = [];
      if (!specialGeo.features) specialGeo.features = [];

      // 2. Fetch OpenAIP Airspaces (Global) if API key is present
      const openaipKey = process.env.VITE_OPENAIP_KEY;
      if (openaipKey) {
        try {
          const bboxParam = `${data.minLon.toFixed(6)},${data.minLat.toFixed(6)},${data.maxLon.toFixed(6)},${data.maxLat.toFixed(6)}`;
          const openaipUrl = `https://api.core.openaip.net/api/airspaces?bbox=${bboxParam}&apiKey=${openaipKey}&limit=100`;
          
          const openaipRes = await fetch(openaipUrl, {
            method: "GET",
            headers: {
              "Accept": "application/json",
              "x-openaip-api-key": openaipKey
            }
          });

          if (openaipRes.ok) {
            const openaipData = await openaipRes.json();
            if (openaipData && Array.isArray(openaipData.items)) {
              const formatLimit = (limit: any) => {
                if (!limit) return "SFC";
                const { value, unit, referenceDatum } = limit;
                if (value === 0 && referenceDatum === 0) return "SFC";
                const suffix = referenceDatum === 1 ? " MSL" : referenceDatum === 2 ? " STD" : "";
                if (unit === 6) return `FL${value}${suffix}`;
                if (unit === 1) return `${value.toLocaleString()}ft${suffix}`;
                if (unit === 2) return `${Math.round(value * 3.28084).toLocaleString()}ft${suffix}`;
                return `${value}${suffix}`;
              };

              openaipData.items.forEach((item: any) => {
                const itemClass = item.icaoClass; // number 0-6, 8
                const itemType = item.type; // number 0-36
                const className = itemClass === 0 ? "A" : itemClass === 1 ? "B" : itemClass === 2 ? "C" : itemClass === 3 ? "D" : itemClass === 4 ? "E" : itemClass === 5 ? "F" : itemClass === 6 ? "G" : "";

                const feature = {
                  type: "Feature",
                  properties: {
                    name: item.name || "",
                    ident: item.identifier || "",
                    class: className,
                    type: itemType === 1 ? "RESTRICTED" : itemType === 2 ? "DANGER" : itemType === 3 ? "PROHIBITED" : [14, 16, 25, 30, 36].includes(itemType) ? "MILITARY" : itemType === 17 ? "ALERT" : itemType === 18 ? "WARNING" : "OTHER",
                    local_low_alt: formatLimit(item.lowerLimit),
                    local_high_alt: formatLimit(item.upperLimit),
                  },
                  geometry: item.geometry
                };

                // Deduplicate if name matches
                if (className === "A" || className === "B" || className === "C" || className === "D") {
                  if (!classGeo.features.some((f: any) => f.properties?.name === feature.properties.name)) {
                    classGeo.features.push(feature);
                  }
                } else {
                  if (!specialGeo.features.some((f: any) => f.properties?.name === feature.properties.name)) {
                    specialGeo.features.push(feature);
                  }
                }
              });
            }
          }
        } catch (err) {
          console.error("Error fetching/mapping OpenAIP airspaces:", err);
        }
      }

      return { classAirspace: classGeo, specialUseAirspace: specialGeo };
    } catch (e) {
      console.error("Error fetching real airspaces", e);
      return { classAirspace: { type: "FeatureCollection", features: [] }, specialUseAirspace: { type: "FeatureCollection", features: [] } };
    }
  });

export const getRealRunways = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => bboxSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const queryParams = new URLSearchParams({
        where: "1=1",
        geometryType: "esriGeometryEnvelope",
        geometry: `${data.minLon},${data.minLat},${data.maxLon},${data.maxLat}`,
        spatialRel: "esriSpatialRelIntersects",
        outFields: "*",
        returnGeometry: "true",
        f: "geojson",
      });
      const res = await fetch(`https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/ArcGIS/rest/services/Runways/FeatureServer/0/query?${queryParams.toString()}`);
      if (!res.ok) return { type: "FeatureCollection", features: [] };
      return await res.json();
    } catch (e) {
      console.error("Error fetching real runways", e);
      return { type: "FeatureCollection", features: [] };
    }
  });

export const saveOpenAipKeyToServer = createServerFn({ method: "POST" })
  .inputValidator((key: unknown) => {
    if (typeof key !== "string") throw new Error("Invalid key format");
    return key;
  })
  .handler(async ({ data: key }) => {
    try {
      const fs = await import("fs");
      const path = await import("path");
      const envPath = path.resolve(process.cwd(), ".env");
      let content = "";
      if (fs.existsSync(envPath)) {
        content = fs.readFileSync(envPath, "utf-8");
      }
      
      if (content.includes("VITE_OPENAIP_KEY=")) {
        content = content.replace(/VITE_OPENAIP_KEY=.*(\r?\n|$)/, `VITE_OPENAIP_KEY=${key}\n`);
      } else {
        content += `\nVITE_OPENAIP_KEY=${key}\n`;
      }
      
      fs.writeFileSync(envPath, content.trim() + "\n", "utf-8");
      console.log("Updated VITE_OPENAIP_KEY in .env file successfully!");
      return { success: true };
    } catch (e: any) {
      console.error("Failed to save OpenAIP key to .env:", e);
      throw new Error(`Failed to write key to .env: ${e.message}`);
    }
  });

