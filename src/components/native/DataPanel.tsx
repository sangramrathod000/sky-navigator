import { useEffect, useState } from "react";
import {
  Database,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import {
  getDbStats,
  vacuum,
  exportBackup,
  importBackup,
  crashLog,
  type DbStats,
  type CrashRow,
} from "@/lib/db";
import {
  checkPermission,
  requestPermission,
  PERMISSION_META,
  type PermissionKey,
  type PermissionStatus,
} from "@/lib/native/permissions";
import { toast } from "sonner";

const PERMS: PermissionKey[] = ["location", "notifications", "storage"];

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function DataPanel() {
  const [stats, setStats] = useState<DbStats | null>(null);
  const [perms, setPerms] = useState<Record<string, PermissionStatus>>({});
  const [crashes, setCrashes] = useState<CrashRow[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setStats(await getDbStats());
    setCrashes(await crashLog.list(20));
    const out: Record<string, PermissionStatus> = {};
    for (const k of PERMS) out[k] = await checkPermission(k);
    setPerms(out);
  };

  useEffect(() => {
    void refresh();
  }, []);

  async function onExport() {
    setBusy(true);
    try {
      const r = await exportBackup();
      if (!r.ok) {
        toast.error(`Export failed: ${r.error}`);
        return;
      }
      const blob = new Blob([r.value], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `trilok-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    } finally {
      setBusy(false);
    }
  }

  async function onImport(file: File) {
    setBusy(true);
    try {
      const text = await file.text();
      const r = await importBackup(text);
      if (!r.ok) {
        toast.error(`Import failed: ${r.error}`);
        return;
      }
      toast.success("Backup restored");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function onVacuum() {
    setBusy(true);
    const r = await vacuum();
    setBusy(false);
    if (r.ok) toast.success("Database compacted");
    else toast.error(`Vacuum failed: ${r.error}`);
    await refresh();
  }

  async function onClearCrashes() {
    await crashLog.clear();
    await refresh();
    toast.success("Crash log cleared");
  }

  async function grant(k: PermissionKey) {
    const s = await requestPermission(k);
    setPerms((p) => ({ ...p, [k]: s }));
  }

  return (
    <div className="space-y-6">
      {/* Database */}
      <section className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Database className="h-4 w-4 text-cyan-300" />
          <h3 className="text-sm font-bold text-slate-100">On-device database</h3>
          {stats?.ready ? (
            <span className="text-[10px] text-emerald-400 font-semibold ml-1">READY</span>
          ) : (
            <span className="text-[10px] text-amber-400 font-semibold ml-1">UNAVAILABLE</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono mb-3">
          {stats?.tables.map((t) => (
            <div key={t.name} className="flex justify-between bg-slate-800/50 px-2 py-1 rounded">
              <span className="text-slate-400">{t.name}</span>
              <span className="text-slate-200">{t.rows}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-xs font-semibold disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export backup
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Import backup
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImport(f);
                e.target.value = "";
              }}
            />
          </label>
          <button
            disabled={busy}
            onClick={onVacuum}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Vacuum
          </button>
        </div>
      </section>

      {/* Permissions */}
      <section className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="h-4 w-4 text-cyan-300" />
          <h3 className="text-sm font-bold text-slate-100">Permissions</h3>
        </div>
        <div className="space-y-2">
          {PERMS.map((k) => {
            const s = perms[k];
            const meta = PERMISSION_META[k];
            return (
              <div
                key={k}
                className="flex items-center gap-3 p-2.5 rounded bg-slate-800/60 border border-slate-700"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-100">{meta.title}</div>
                  <div className="text-[10px] text-slate-400">{meta.purpose}</div>
                </div>
                {s?.granted ? (
                  <span className="text-[10px] font-bold text-emerald-400">GRANTED</span>
                ) : (
                  <button
                    onClick={() => grant(k)}
                    className="text-[10px] font-semibold px-2.5 h-7 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200"
                  >
                    Grant
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Crash log */}
      <section className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold text-slate-100">Diagnostics</h3>
          <button
            onClick={onClearCrashes}
            className="ml-auto inline-flex items-center gap-1 px-2 h-7 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[11px] font-semibold"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
        {crashes.length === 0 ? (
          <div className="text-[11px] text-slate-500">No crashes recorded.</div>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {crashes.map((c) => (
              <div key={c.id} className="text-[10px] font-mono bg-slate-800/60 p-2 rounded">
                <div className="text-amber-300 font-semibold">
                  {new Date(c.at).toLocaleString()} · {c.label}
                </div>
                <div className="text-slate-300 break-words">{c.message}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
