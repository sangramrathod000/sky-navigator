import { createServerFn } from "../clientFn";
import { z } from "zod";
import type { GeocodeResult } from "./types";

const userKeysSchema = z
  .object({
    googleMapsApiKey: z.string().min(1).max(200).optional(),
  })
  .optional();

async function googleGeocode(q: string, key: string): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    address: q,
    regionCode: "IN",
  });
  const res = await fetch(
    `https://geocode.googleapis.com/v4/geocode/address?${params}`,
    { headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "results.formattedAddress,results.location,results.addressComponents" } },
  );
  if (!res.ok) return [];
  const j: any = await res.json();
  if (!Array.isArray(j.results)) return [];
  return j.results.filter((r: any) => Number.isFinite(r.location?.latitude) && Number.isFinite(r.location?.longitude)).slice(0, 8).map((r: any) => ({
    name:
      r.addressComponents?.find((c: any) =>
        c.types?.includes("locality") || c.types?.includes("administrative_area_level_2"),
      )?.longText ?? r.formattedAddress?.split(",")[0] ?? "",
    displayName: r.formattedAddress ?? "",
    lat: r.location.latitude,
    lon: r.location.longitude,
  }));
}

async function nominatimGeocode(q: string): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q,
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
}

export const geocode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        q: z.string().min(1).max(200),
        userKeys: userKeysSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<GeocodeResult[]> => {
    if (data.userKeys?.googleMapsApiKey) {
      try {
        const r = await googleGeocode(data.q, data.userKeys.googleMapsApiKey);
        if (r.length > 0) return r;
      } catch {
        /* fall through */
      }
    }
    return nominatimGeocode(data.q);
  });

export const reverseGeocode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        lat: z.number(),
        lon: z.number(),
        userKeys: userKeysSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<GeocodeResult | null> => {
    if (data.userKeys?.googleMapsApiKey) {
      try {
        const res = await fetch(
          `https://geocode.googleapis.com/v4/geocode/location/${data.lat},${data.lon}`,
          { headers: { "X-Goog-Api-Key": data.userKeys.googleMapsApiKey, "X-Goog-FieldMask": "results.formattedAddress,results.addressComponents" } },
        );
        if (res.ok) {
          const j: any = await res.json();
          const first = j.results?.[0];
          if (first) {
            const locality = first.addressComponents?.find((c: any) =>
              c.types?.includes("locality") || c.types?.includes("administrative_area_level_2"),
            );
            return {
              name: locality?.longText ?? first.formattedAddress?.split(",")[0] ?? "",
              displayName: first.formattedAddress ?? "",
              lat: data.lat,
              lon: data.lon,
            };
          }
        }
      } catch {
        /* fall through */
      }
    }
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
