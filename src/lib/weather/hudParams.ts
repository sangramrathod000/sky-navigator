"use client";
import { useEffect, useState } from "react";

export type HudParamKey = "nextWp" | "core" | "wind" | "destWp" | "timer" | "pos";

export interface HudParams {
  nextWp: boolean;
  core: boolean;
  wind: boolean;
  destWp: boolean;
  timer: boolean;
  pos: boolean;
}

export const HUD_PARAM_META: Record<HudParamKey, { label: string; description: string }> = {
  core: { label: "✈️ Core GPS", description: "Ground speed, heading, and altitude" },
  nextWp: { label: "🎯 Next Waypoint", description: "Distance, bearing, and ETE to next waypoint" },
  destWp: { label: "🏁 Destination Info", description: "Distance, ETE, and ETA to final destination" },
  wind: { label: "💨 Wind Components", description: "Winds aloft, headwind and crosswind components" },
  timer: { label: "⏱️ Flight EET Timer", description: "Stopwatch of elapsed flight time since start" },
  pos: { label: "📡 Position & VS", description: "GPS coordinates and vertical speed (VS)" },
};

export const DEFAULT_HUD_PARAMS: HudParams = {
  nextWp: true,
  core: true,
  wind: true,
  destWp: true,
  timer: true,
  pos: true,
};

const KEY = "skyNav_hudParams";

function read(): HudParams {
  if (typeof window === "undefined") return DEFAULT_HUD_PARAMS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_HUD_PARAMS;
    return { ...DEFAULT_HUD_PARAMS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_HUD_PARAMS;
  }
}

export function useHudParams(): [HudParams, (p: Partial<HudParams>) => void] {
  const [params, setParams] = useState<HudParams>(DEFAULT_HUD_PARAMS);

  useEffect(() => {
    setParams(read());
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setParams(read());
    };
    const onCustom = () => setParams(read());
    window.addEventListener("storage", onStorage);
    window.addEventListener("skyNav_hudParams_changed", onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("skyNav_hudParams_changed", onCustom);
    };
  }, []);

  const update = (patch: Partial<HudParams>) => {
    setParams((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("skyNav_hudParams_changed"));
      } catch {}
      return next;
    });
  };

  return [params, update];
}
