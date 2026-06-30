/**
 * Android runtime-permission helpers. Each function is safe on the web
 * (where it resolves with `granted: true` because the browser handles its
 * own permission prompts inline).
 */

import { safeCall, isNativePlatform } from "./index";

export type PermissionKey =
  | "location"
  | "backgroundLocation"
  | "notifications"
  | "storage";

export interface PermissionStatus {
  key: PermissionKey;
  granted: boolean;
  denied: boolean;
  prompt: boolean;
  blocked: boolean;
}

const ok = (key: PermissionKey, granted = true): PermissionStatus => ({
  key,
  granted,
  denied: !granted,
  prompt: false,
  blocked: false,
});

export async function checkPermission(key: PermissionKey): Promise<PermissionStatus> {
  const native = await isNativePlatform();
  if (!native) return ok(key, true);

  switch (key) {
    case "location":
    case "backgroundLocation": {
      const r = await safeCall("geo.check", async () => {
        const { Geolocation } = await import("@capacitor/geolocation");
        return Geolocation.checkPermissions();
      });
      if (!r.ok) return ok(key, false);
      const state = r.value.location;
      return {
        key,
        granted: state === "granted",
        denied: state === "denied",
        prompt: state === "prompt" || state === "prompt-with-rationale",
        blocked: state === "denied",
      };
    }
    case "notifications": {
      const r = await safeCall("notif.check", async () => {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        return LocalNotifications.checkPermissions();
      });
      if (!r.ok) return ok(key, false);
      const state = r.value.display;
      return {
        key,
        granted: state === "granted",
        denied: state === "denied",
        prompt: state === "prompt" || state === "prompt-with-rationale",
        blocked: state === "denied",
      };
    }
    case "storage": {
      // Filesystem on Android uses scoped storage by default; no runtime prompt needed
      // for app-private dirs. Treat as granted unless we hit a write failure later.
      return ok("storage", true);
    }
  }
}

export async function requestPermission(key: PermissionKey): Promise<PermissionStatus> {
  const native = await isNativePlatform();
  if (!native) return ok(key, true);

  switch (key) {
    case "location": {
      const r = await safeCall("geo.req", async () => {
        const { Geolocation } = await import("@capacitor/geolocation");
        return Geolocation.requestPermissions({ permissions: ["location"] });
      });
      if (!r.ok) return ok(key, false);
      const state = r.value.location;
      return ok(key, state === "granted");
    }
    case "backgroundLocation": {
      // Requires the user to grant foreground first; Android 10+ shows a
      // separate "Allow all the time" dialog routed through the same plugin.
      const r = await safeCall("geo.req.bg", async () => {
        const { Geolocation } = await import("@capacitor/geolocation");
        return Geolocation.requestPermissions({ permissions: ["coarseLocation", "location"] });
      });
      if (!r.ok) return ok(key, false);
      return ok(key, r.value.location === "granted");
    }
    case "notifications": {
      const r = await safeCall("notif.req", async () => {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        return LocalNotifications.requestPermissions();
      });
      if (!r.ok) return ok(key, false);
      return ok(key, r.value.display === "granted");
    }
    case "storage":
      return ok("storage", true);
  }
}

export const PERMISSION_META: Record<
  PermissionKey,
  { title: string; purpose: string; required: boolean }
> = {
  location: {
    title: "Location",
    purpose: "Show your aircraft on the chart and fetch winds at your position.",
    required: true,
  },
  backgroundLocation: {
    title: "Background location",
    purpose: "Keep tracking your flight when the screen is off. Optional.",
    required: false,
  },
  notifications: {
    title: "Notifications",
    purpose: "Alert you about nearby waypoints and adverse weather.",
    required: false,
  },
  storage: {
    title: "Files & media",
    purpose: "Save approach plates, photos, and flight backups on this device.",
    required: false,
  },
};
