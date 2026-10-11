import { useEffect, useState } from "react";
import { Shield, MapPin, Bell, FolderOpen, Plane, Check, X } from "lucide-react";
import {
  checkPermission,
  requestPermission,
  PERMISSION_META,
  type PermissionKey,
  type PermissionStatus,
} from "@/lib/native/permissions";
import { isNativePlatform } from "@/lib/native";
import { kv } from "@/lib/db";

const ASKED_KEY = "native.permissions.bootstrapped";
const KEYS: PermissionKey[] = ["location", "notifications", "storage"];

const ICONS: Record<PermissionKey, typeof MapPin> = {
  location: MapPin,
  backgroundLocation: MapPin,
  notifications: Bell,
  storage: FolderOpen,
};

export default function PermissionGate() {
  const [visible, setVisible] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, PermissionStatus>>({});
  const [busy, setBusy] = useState<PermissionKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const native = await isNativePlatform();
      if (!native) return;
      const seen = await kv.get(ASKED_KEY);
      if (seen === "1") return;
      const out: Record<string, PermissionStatus> = {};
      for (const k of KEYS) out[k] = await checkPermission(k);
      if (cancelled) return;
      setStatuses(out);
      setVisible(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!visible) return null;

  async function request(key: PermissionKey) {
    setBusy(key);
    const s = await requestPermission(key);
    setStatuses((prev) => ({ ...prev, [key]: s }));
    setBusy(null);
  }

  async function dismiss() {
    await kv.set(ASKED_KEY, "1");
    setVisible(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[19000] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-cyan-500/30 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2">
          <Plane className="h-5 w-5 text-cyan-300" />
          <div>
            <div className="text-sm font-bold text-cyan-100">Welcome to Trilok</div>
            <div className="text-[11px] text-slate-400">
              Grant a few permissions so the app works fully offline.
            </div>
          </div>
        </div>
        <div className="p-3 space-y-2">
          {KEYS.map((k) => {
            const meta = PERMISSION_META[k];
            const s = statuses[k];
            const Icon = ICONS[k];
            const granted = s?.granted;
            return (
              <div
                key={k}
                className="flex items-start gap-3 p-3 rounded-lg bg-slate-800/60 border border-slate-700"
              >
                <Icon className="h-5 w-5 text-cyan-300 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    {meta.title}
                    {meta.required && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold tracking-wide">
                        REQUIRED
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{meta.purpose}</div>
                </div>
                {granted ? (
                  <div className="flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                    <Check className="h-4 w-4" /> On
                  </div>
                ) : (
                  <button
                    disabled={busy === k}
                    onClick={() => request(k)}
                    className="text-xs font-semibold px-3 h-8 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 transition disabled:opacity-50"
                  >
                    {busy === k ? "…" : "Allow"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="text-[10px] text-slate-500 flex items-center gap-1">
            <Shield className="h-3 w-3" /> Re-grant any time in Settings.
          </div>
          <button
            onClick={dismiss}
            className="text-xs font-semibold px-4 h-8 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 transition flex items-center gap-1"
          >
            Continue <X className="h-3 w-3 opacity-60" />
          </button>
        </div>
      </div>
    </div>
  );
}
