"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Clock, ShieldAlert, X, ChevronRight, CheckCircle2, EyeOff } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@/components/ui/drawer";

export interface SigmetItem {
  firId?: string;
  firName?: string;
  hazard?: string;
  qualifier?: string;
  validTimeFrom?: string | number;
  validTimeTo?: string | number;
  seriesId?: string;
  icaoId?: string;
  rawSigmet?: string;
  coords?: Array<{ lat: number; lon: number }>;
}

export interface SigmetFeedData {
  status: "ok" | "error";
  fetchedAt: string;
  items: SigmetItem[];
}

interface AlertsBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sigmetFeed: SigmetFeedData | null;
  onSelectSigmet?: (sigmet: SigmetItem) => void;
}

function formatUtcAndIst(secondsOrIso: string | number | undefined): { utc: string; ist: string } {
  if (!secondsOrIso) return { utc: "—", ist: "—" };
  const ms = typeof secondsOrIso === "number" || /^\d+$/.test(String(secondsOrIso))
    ? Number(secondsOrIso) * 1000
    : new Date(secondsOrIso).getTime();

  if (Number.isNaN(ms)) return { utc: "—", ist: "—" };

  const d = new Date(ms);
  const utcHours = String(d.getUTCHours()).padStart(2, "0");
  const utcMins = String(d.getUTCMinutes()).padStart(2, "0");
  const utcDay = String(d.getUTCDate()).padStart(2, "0");
  const utcMonth = String(d.getUTCMonth() + 1).padStart(2, "0");

  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(ms + istOffsetMs);
  const istHours = String(istDate.getUTCHours()).padStart(2, "0");
  const istMins = String(istDate.getUTCMinutes()).padStart(2, "0");

  return {
    utc: `${utcDay}/${utcMonth} ${utcHours}:${utcMins}Z`,
    ist: `${istHours}:${istMins} IST`,
  };
}

export function AlertsBottomSheet({
  open,
  onOpenChange,
  sigmetFeed,
  onSelectSigmet,
}: AlertsBottomSheetProps) {
  const [selectedFir, setSelectedFir] = useState<string>("ALL");
  const [dismissedHashes, setDismissedHashes] = useState<Set<string>>(new Set());

  // Group and deduplicate SIGMETs by FIR and Hazard
  const groupedAlerts = useMemo(() => {
    if (!sigmetFeed?.items) return [];

    const map = new Map<string, {
      key: string;
      firId: string;
      firName: string;
      hazard: string;
      qualifier: string;
      latestValidTo: number;
      earliestValidFrom: number;
      count: number;
      items: SigmetItem[];
    }>();

    for (const item of sigmetFeed.items) {
      const fir = String(item.firName || item.firId || "UNKNOWN").toUpperCase();
      const hazard = String(item.hazard || "HAZARD").toUpperCase();
      const qual = String(item.qualifier || "").toUpperCase();
      const groupKey = `${fir}__${hazard}__${qual}`;

      const toSec = Number(item.validTimeTo) || 0;
      const fromSec = Number(item.validTimeFrom) || 0;

      const existing = map.get(groupKey);
      if (existing) {
        existing.count += 1;
        existing.items.push(item);
        if (toSec > existing.latestValidTo) existing.latestValidTo = toSec;
        if (fromSec > 0 && (existing.earliestValidFrom === 0 || fromSec < existing.earliestValidFrom)) {
          existing.earliestValidFrom = fromSec;
        }
      } else {
        map.set(groupKey, {
          key: groupKey,
          firId: String(item.firId || fir),
          firName: fir,
          hazard,
          qualifier: qual,
          latestValidTo: toSec,
          earliestValidFrom: fromSec,
          count: 1,
          items: [item],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.latestValidTo - a.latestValidTo);
  }, [sigmetFeed?.items]);

  const firList = useMemo(() => {
    const set = new Set<string>();
    groupedAlerts.forEach((g) => set.add(g.firName));
    return ["ALL", ...Array.from(set)];
  }, [groupedAlerts]);

  const filteredGroups = useMemo(() => {
    return groupedAlerts.filter((g) => {
      if (selectedFir !== "ALL" && g.firName !== selectedFir) return false;
      if (dismissedHashes.has(g.key)) return false;
      return true;
    });
  }, [groupedAlerts, selectedFir, dismissedHashes]);

  const dismissGroup = (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDismissedHashes((prev) => new Set([...prev, key]));
  };

  const restoreAll = () => {
    setDismissedHashes(new Set());
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85vh] bg-panel/95 backdrop-blur-xl border-t border-border flex flex-col focus:outline-none">
        <DrawerHeader className="px-4 pt-2 pb-3 border-b border-border/50 text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <DrawerTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
                  Active India FIR SIGMETs
                  {groupedAlerts.length > 0 && (
                    <span className="text-[11px] font-mono px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      {groupedAlerts.length}
                    </span>
                  )}
                </DrawerTitle>
                <DrawerDescription className="text-xs text-muted-foreground mt-0.5">
                  Official meteorological warnings for civil & helicopter aviation
                </DrawerDescription>
              </div>
            </div>
            <button
              onClick={() => onOpenChange(false)}
              className="h-10 w-10 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition"
              aria-label="Close alerts"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* FIR Filter Tabs */}
          {firList.length > 2 && (
            <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 scrollbar-none">
              {firList.map((fir) => (
                <button
                  key={fir}
                  onClick={() => setSelectedFir(fir)}
                  className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedFir === fir
                      ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                      : "bg-secondary/70 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  {fir}
                </button>
              ))}
              {dismissedHashes.size > 0 && (
                <button
                  onClick={restoreAll}
                  className="px-2.5 py-1 rounded-full text-xs font-medium text-amber-300 hover:text-amber-200 bg-amber-500/10 border border-amber-500/20 whitespace-nowrap ml-auto"
                >
                  Restore ({dismissedHashes.size})
                </button>
              )}
            </div>
          )}
        </DrawerHeader>

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 panel-scroll">
          {sigmetFeed?.status === "error" ? (
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-2 text-sm text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                SIGMET FEED UNAVAILABLE
              </div>
              <p>
                Could not retrieve live international SIGMET records. Verify all hazard advisories through an official AIS India briefing before departure.
              </p>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-foreground">
                {groupedAlerts.length === 0
                  ? "No Active India FIR SIGMETs"
                  : "All Filtered Hazards Cleared"}
              </div>
              <p className="text-xs max-w-sm mx-auto">
                No active convective or severe weather SIGMET polygons match your filter at this time.
              </p>
              {dismissedHashes.size > 0 && (
                <button
                  onClick={restoreAll}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary text-xs font-medium text-foreground hover:bg-accent"
                >
                  Show {dismissedHashes.size} dismissed hazard{dismissedHashes.size === 1 ? "" : "s"}
                </button>
              )}
            </div>
          ) : (
            filteredGroups.map((group) => {
              const fromFmt = formatUtcAndIst(group.earliestValidFrom);
              const toFmt = formatUtcAndIst(group.latestValidTo);

              return (
                <div
                  key={group.key}
                  onClick={() => onSelectSigmet?.(group.items[0])}
                  className="p-3.5 rounded-xl bg-card border border-rose-500/30 hover:border-rose-500/60 transition shadow-sm cursor-pointer space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          {group.firId}
                        </span>
                        <h4 className="text-sm font-bold text-foreground">
                          {group.hazard} {group.qualifier ? `(${group.qualifier})` : ""}
                        </h4>
                        {group.count > 1 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-secondary text-muted-foreground">
                            {group.count} zones
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        FIR: {group.firName}
                      </div>
                    </div>

                    <button
                      onClick={(e) => dismissGroup(group.key, e)}
                      title="Mute for this session"
                      className="h-8 w-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition"
                    >
                      <EyeOff className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/90 bg-secondary/40 p-2 rounded-lg">
                    <div className="flex items-center gap-1.5 font-mono">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>Valid until:</span>
                      <strong className="text-rose-300">{toFmt.utc}</strong>
                      <span className="text-muted-foreground">({toFmt.ist})</span>
                    </div>
                  </div>

                  {group.items[0]?.rawSigmet && (
                    <div className="text-[11px] font-mono text-muted-foreground bg-black/30 p-2 rounded overflow-x-auto whitespace-pre-wrap leading-relaxed">
                      {group.items[0].rawSigmet}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-[11px] text-primary">
                    <span className="hover:underline flex items-center gap-1">
                      Tap to highlight polygon on map
                      <ChevronRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DrawerFooter className="px-4 py-2 border-t border-border/40 bg-secondary/20">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Source: NOAA AWC / IMD</span>
            <span className="font-semibold text-foreground/80">Always verify with official AIS India briefing</span>
          </div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
