// Client-side replacement for TanStack `createServerFn` (owner decision: client-side SPA, no server).
// Same chain API as before: createServerFn({method}).inputValidator(fn).handler(fn), so every existing
// call site `await getX({ data })` keeps working, but the handler now runs in the app (WebView/browser).
// All upstream APIs must be called over HTTPS (cleartext is disabled in the Android manifest).
// With CapacitorHttp enabled in capacitor.config.ts, fetch() goes through native HTTP on Android (no CORS limits).

type Ctx<D> = { data: D };

export const FETCH_TIMEOUT_MS = 10_000;

/** fetch with a hard timeout so a dead network never hangs the UI (SRV-07). */
export async function fetchT(input: RequestInfo | URL, init: RequestInit = {}, ms = FETCH_TIMEOUT_MS) {
  const ctl = new AbortController();
  const id = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: init.signal ?? ctl.signal });
  } finally {
    clearTimeout(id);
  }
}

export function createServerFn(_opts?: { method?: "GET" | "POST" }) {
  return {
    inputValidator<I, O>(validate: (d: I) => O) {
      return {
        handler<R>(h: (ctx: Ctx<O>) => Promise<R> | R) {
          return (opts: { data: I }): Promise<R> =>
            Promise.resolve().then(() => h({ data: validate(opts?.data as I) }));
        },
      };
    },
    handler<R>(h: (ctx: Ctx<undefined>) => Promise<R> | R) {
      return (_opts?: unknown): Promise<R> => Promise.resolve().then(() => h({ data: undefined }));
    },
  };
}

/** Compatibility: `useServerFn(fn)` used to wrap a server fn for components; now identity. */
export function useServerFn<T>(fn: T): T {
  return fn;
}
