import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { GeocodeResult } from "./types";

export const geocode = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ q: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }): Promise<GeocodeResult[]> => {
    const params = new URLSearchParams({
      q: data.q,
      format: "json",
      countrycodes: "in",
      limit: "8",
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { "user-agent": "india-weather-platform/1.0" },
    });
    if (!res.ok) return [];
    const j: any = await res.json();
    return (Array.isArray(j) ? j : []).map((r: any) => ({
      name: r.display_name?.split(",")[0] ?? r.name ?? "",
      displayName: r.display_name ?? "",
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
    }));
  });

export const reverseGeocode = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z.object({ lat: z.number(), lon: z.number() }).parse(d),
  )
  .handler(async ({ data }): Promise<GeocodeResult | null> => {
    const params = new URLSearchParams({
      lat: String(data.lat),
      lon: String(data.lon),
      format: "json",
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      headers: { "user-agent": "india-weather-platform/1.0" },
    });
    if (!res.ok) return null;
    const j: any = await res.json();
    return {
      name: j?.address?.city ?? j?.address?.town ?? j?.address?.village ?? j?.name ?? "",
      displayName: j?.display_name ?? "",
      lat: data.lat,
      lon: data.lon,
    };
  });
