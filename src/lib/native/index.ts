/** Helpers around Capacitor that never throw into React. */

export async function isNativePlatform(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function getPlatform(): Promise<"web" | "android" | "ios"> {
  if (typeof window === "undefined") return "web";
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.getPlatform() as "web" | "android" | "ios";
  } catch {
    return "web";
  }
}

/** Wraps any Capacitor call so a rejection becomes a typed result. */
export async function safeCall<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const value = await fn();
    return { ok: true, value };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn(`[native:${label}]`, msg);
    return { ok: false, error: msg };
  }
}
