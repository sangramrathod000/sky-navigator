"use client";

import React, { useState, useEffect } from "react";
import { 
  X, Info, Radio, Navigation, CloudSun,
  Wind, Eye, Thermometer, ChevronRight, Copy, Check, Sparkles, Map
} from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import { DataBadge } from "@/components/ui/DataBadge";
import { useServerFn } from "@/lib/clientFn";
import { getMetar, getCeiling } from "@/lib/weather/aviation.functions";
import { AttachmentManager } from "./AttachmentManager";
import { attachmentKeys } from "@/lib/weather/attachments";

interface AirportBriefingProps {
  icao: string;
  onClose: () => void;
  refData: {
    icao: string;
    name: string;
    city?: string;
    elevation?: number;
    runways?: string[];
    terminals?: string[];
    lat: number;
    lon: number;
  };
}

export function AirportBriefingPanel({ icao, onClose, refData }: AirportBriefingProps) {
  const { units } = useMeasurementUnits();
  const fetchMetar = useServerFn(getMetar);
  const fetchCeiling = useServerFn(getCeiling);

  const [activeTab, setActiveTab] = useState<"info" | "comms" | "weather">("info");
  const [metarRaw, setMetarRaw] = useState<string | null>(null);
  const [metarObs, setMetarObs] = useState<any>(null);
  const [metarMeta, setMetarMeta] = useState<{ source: string; obsTimeUtc?: string; ageMin?: number; reason?: string } | null>(null);
  const [ceilingData, setCeilingData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Load METAR & ceiling aviation data from API
  useEffect(() => {
    let active = true;
    const loadBriefingData = async () => {
      setLoading(true);
      setMetarRaw(null);
      setMetarObs(null);
      setMetarMeta(null);
      setCeilingData(null);
      try {
        const [metarRes, ceilingRes] = await Promise.all([
          fetchMetar({ data: { icao } }),
          fetchCeiling({ data: { lat: refData.lat, lon: refData.lon } })
        ]);

        if (!active) return;
        
        setMetarRaw(metarRes?.raw ?? null);
        setMetarObs(metarRes?.status === "observed" ? metarRes.observation : null);
        setMetarMeta({ source: metarRes?.source ?? "NOAA AWC", obsTimeUtc: metarRes?.obsTimeUtc, ageMin: metarRes?.ageMin, reason: metarRes?.reason });
        setCeilingData(ceilingRes);
      } catch (e) {
        console.warn("Failed loading live aviation weather briefing", e);
        if (active) {
          setMetarRaw(null);
          setMetarObs(null);
          setMetarMeta({ source: "NOAA AWC", reason: "METAR feed unavailable" });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadBriefingData();
    return () => {
      active = false;
    };
  }, [icao, refData.lat, refData.lon]);

  const copyMetar = () => {
    if (!metarRaw) return;
    navigator.clipboard.writeText(metarRaw);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Convert elevation
  const altFactor = units.height === "m" ? 0.3048 : 1;
  const altUnitLabel = units.height === "m" ? "M" : "FT";
  const displayElevation = refData.elevation != null ? Math.round(refData.elevation * altFactor) : null;

  // Flight category determination
  let flightCategory = "NO DATA";
  let catColor = "var(--muted-foreground)";
  const observedFlightCategory = metarObs?.fltCat ?? metarObs?.flightRules;
  if (observedFlightCategory) {
    flightCategory = observedFlightCategory;
    if (flightCategory === "IFR") catColor = "var(--severe)";
    else if (flightCategory === "LIFR") catColor = "#a855f7"; // purple
    else if (flightCategory === "MVFR") catColor = "var(--aviation)";
  }


  // SVG Runway Layout Diagram Calculator
  const renderRunwayDiagram = () => {
    const rwys = refData.runways ?? [];
    if (!rwys.length) return null;

    return (
      <svg viewBox="0 0 200 200" className="w-full h-full bg-slate-950/40 rounded-xl border border-border/20 max-w-[260px] mx-auto filter drop-shadow-md">
        {/* Compass Ring Background */}
        <circle cx="100" cy="100" r="85" fill="none" stroke="currentColor" className="text-border/20" strokeWidth="1" />
        <circle cx="100" cy="100" r="85" fill="none" stroke="currentColor" className="text-primary/10" strokeWidth="1" strokeDasharray="3, 7" />
        
        {/* Compass Cardinal Points */}
        <text x="100" y="28" textAnchor="middle" className="text-[10px] fill-muted-foreground font-mono font-bold">N</text>
        <text x="100" y="180" textAnchor="middle" className="text-[10px] fill-muted-foreground font-mono font-bold">S</text>
        <text x="175" y="103" textAnchor="middle" className="text-[10px] fill-muted-foreground font-mono font-bold">E</text>
        <text x="25" y="103" textAnchor="middle" className="text-[10px] fill-muted-foreground font-mono font-bold">W</text>

        {/* Center Dot */}
        <circle cx="100" cy="100" r="2.5" className="fill-primary animate-pulse" />

        {/* Render runway strips */}
        {rwys.map((rwy, idx) => {
          const parts = rwy.split("/");
          const angle = parseInt(parts[0]) * 10; // heading angle in degrees
          
          // Convert angle to radians for trigonometry (subtract 90 to match aviation north = up)
          const rad = ((angle - 90) * Math.PI) / 180;
          
          // Coordinates for line endpoints
          const length = 68;
          const x1 = 100 + length * Math.cos(rad);
          const y1 = 100 + length * Math.sin(rad);
          const x2 = 100 - length * Math.cos(rad);
          const y2 = 100 - length * Math.sin(rad);

          // Labels offsets
          const labelDist = length + 11;
          const lx1 = 100 + labelDist * Math.cos(rad);
          const ly1 = 100 + labelDist * Math.sin(rad) + 3;
          const lx2 = 100 - labelDist * Math.cos(rad);
          const ly2 = 100 - labelDist * Math.sin(rad) + 3;

          return (
            <g key={idx}>
              {/* Thick Runway asphalt block */}
              <line 
                x1={x2} y1={y2} x2={x1} y2={y1} 
                className="stroke-slate-800"
                strokeWidth="11" 
                strokeLinecap="butt"
              />
              {/* Inner concrete core */}
              <line 
                x1={x2} y1={y2} x2={x1} y2={y1} 
                className="stroke-slate-650"
                strokeWidth="7" 
                strokeLinecap="butt"
              />
              {/* Runway White Dashed Centerline */}
              <line 
                x1={x2} y1={y2} x2={x1} y2={y1} 
                className="stroke-white"
                strokeWidth="0.8" 
                strokeDasharray="4, 3"
              />
              
              {/* Runway threshold identifiers */}
              <text 
                x={lx1} y={ly1} 
                textAnchor="middle" 
                className="text-[9px] fill-foreground font-mono font-bold"
              >
                {parts[0]}
              </text>
              <text 
                x={lx2} y={ly2} 
                textAnchor="middle" 
                className="text-[9px] fill-foreground font-mono font-bold"
              >
                {parts[1]}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="fixed inset-0 z-[2300] w-screen h-[100dvh] bg-slate-950/98 backdrop-blur-md flex flex-col p-5 overflow-y-auto font-display text-slate-100 select-none animate-in fade-in">
      
      {/* HEADER SECTION */}
      <div className="flex items-center justify-between pb-3.5 border-b border-border bg-slate-950/50 shrink-0 gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-cyan-950/50 border border-primary/30 flex items-center justify-center">
            <Navigation className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="font-bold text-sm uppercase tracking-widest text-foreground flex items-center gap-2">
              Aeronautical Airport Briefing
              <span className="text-[10px] bg-cyan-950/50 border border-primary/45 text-primary px-2.5 py-0.5 rounded font-mono font-semibold">
                {icao}
              </span>
            </h1>
            <p className="text-[9.5px] text-muted-foreground font-mono">
              Live meteorological observations, Nav Aids, Communication frequencies, and Airport diagrams
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="px-4 py-1.5 rounded bg-primary hover:opacity-90 text-primary-foreground font-bold text-xs shadow-md transition"
        >
          Close Briefing [Esc]
        </button>
      </div>

      {/* DOCK COLUMN GRID */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 mt-4 min-h-0">
        
        {/* LEFT COLUMN: STATIC QUICK-SPECS CARD */}
        <div className="flex flex-col gap-4 min-h-0 bg-slate-900/40 p-4 rounded-xl border border-border/20">
          
          <div className="text-center py-2 border-b border-border/40 space-y-1">
            <div className="text-2xl font-black text-foreground tracking-tight">{icao}</div>
            <div className="text-xs text-muted-foreground font-semibold truncate px-2">{refData.name}</div>
            <div className="text-[10px] text-muted-foreground font-mono">{refData.city || "Reference Airport"}</div>
          </div>

          <div className="space-y-4 text-xs">
            {/* Spec items */}
            <div className="space-y-2">
              <div className="flex justify-between border-b border-border/10 pb-1.5">
                <span className="text-muted-foreground font-mono">Elevation:</span>
                <span className="font-bold text-foreground font-num">
                  {displayElevation != null ? `${displayElevation} ${altUnitLabel}` : "—"}
                  {refData.elevation != null && altUnitLabel === "M" && (
                    <span className="text-[9px] text-muted-foreground font-normal ml-1">({refData.elevation} FT)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between border-b border-border/10 pb-1.5">
                <span className="text-muted-foreground font-mono">Coordinates:</span>
                <span className="font-bold text-foreground font-num text-[10.5px]">
                  {refData.lat.toFixed(4)}°N, {refData.lon.toFixed(4)}°E
                </span>
              </div>
              <div className="flex justify-between border-b border-border/10 pb-1.5">
                <span className="text-muted-foreground font-mono">Runways count:</span>
                <span className="font-bold text-foreground font-num">{refData.runways?.length ?? 0}</span>
              </div>
              <div className="flex justify-between border-b border-border/10 pb-1.5">
                <span className="text-muted-foreground font-mono">Terminals:</span>
                <span className="font-bold text-foreground truncate max-w-[140px] block text-right">
                  {refData.terminals?.join(", ") ?? "—"}
                </span>
              </div>
            </div>

            {/* Flight Category banner */}
            <div 
              className="rounded-lg p-3 border flex flex-col items-center justify-center text-center gap-1.5 shadow-sm"
              style={{
                backgroundColor: catColor + "15",
                borderColor: catColor + "45",
                color: catColor
              }}
            >
              <span className="text-[10px] uppercase tracking-widest font-mono font-bold">Flight Operations Rules</span>
              <span className="text-2xl font-black tracking-wider font-num">{flightCategory}</span>
              <span className="text-[9px] text-foreground/80 leading-normal font-medium max-w-[200px]">
                {flightCategory === "NO DATA" ? "No observed METAR flight category is available." : `Reported METAR flight category: ${flightCategory}.`}
              </span>
            </div>

            {/* SVG Runway Diagram display */}
            <div className="space-y-1.5 border-t border-border/20 pt-3">
              <div className="text-[9.5px] uppercase tracking-wider text-muted-foreground font-bold font-mono text-center">
                Aeronautical Airport Diagram
              </div>
              {renderRunwayDiagram()}
            </div>

          </div>
        </div>

        {/* RIGHT COLUMN: DETAILED TABS BRIEFING */}
        <div className="flex flex-col gap-4 min-h-0 bg-slate-900/40 p-5 rounded-xl border border-border/20">
          
          {/* TAB CONTROL HEADERS */}
          <div className="flex flex-wrap gap-1 border-b border-border/40 pb-2.5 shrink-0">
            <button
              onClick={() => setActiveTab("info")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === "info"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              <Info className="h-4 w-4" />
              Aerodrome & Runway Info
            </button>
            <button
              onClick={() => setActiveTab("comms")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === "comms"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              <Radio className="h-4 w-4" />
              Radio Frequencies
            </button>
            <button
              onClick={() => setActiveTab("weather")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition relative ${
                activeTab === "weather"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              <CloudSun className="h-4 w-4" />
              METAR Weather
              {loading && <span className="absolute -top-1 -right-1 flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-450 opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span></span>}
            </button>
          </div>

          {/* TAB CONTENTS PANEL */}
          <div className="flex-1 overflow-y-auto panel-scroll pr-1.5 min-h-0 text-xs">
            
            {/* TAB 1: RUNWAYS & NAV AIDS INFO */}
            {activeTab === "info" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                
                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-3">
                  <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5 border-b border-border/20 pb-2">
                    <Sparkles className="h-4 w-4" />
                    Airport Runway Specifications
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {refData.runways?.map((rwy, i) => {
                      const parts = rwy.split("/");
                      return (
                        <div key={i} className="p-3.5 bg-secondary/15 rounded-xl border border-border/30 space-y-2">
                          <div className="text-sm font-bold text-foreground flex items-center justify-between font-mono">
                            <span>RUNWAY {rwy}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-y-1.5 font-mono text-[10.5px] text-muted-foreground pt-1 border-t border-border/15">
                            <div>Primary Heading: <b className="text-foreground">{parseInt(parts[0]) * 10}°</b></div>
                            <div>Opposite Heading: <b className="text-foreground">{parseInt(parts[1]) * 10}°</b></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 text-[11px] text-muted-foreground">
                  ILS availability, identifiers, and frequencies are not provided here. Verify runway-specific approach information in the current AIP and official briefing.
                </div>

              </div>
            )}

            {/* TAB 2: RADIO FREQUENCIES */}
            {activeTab === "comms" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-3">
                  <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5 border-b border-border/20 pb-2">
                    <Radio className="h-4 w-4 animate-pulse" />
                    Radio Communication Frequencies
                  </h3>
                  <p className="text-[11px] text-muted-foreground leading-normal">
                    Radio frequencies are not available in this app. Verify current frequencies in the applicable AIP and official briefing before use.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 3: METAR & WEATHER DETAILS */}
            {activeTab === "weather" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                
                {/* Raw METAR block */}
                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-border/20 pb-2">
                    <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5">
                      <CloudSun className="h-4 w-4" />
                      METAR Weather Briefing
                    </h3>
                    {metarRaw && (
                      <button
                        onClick={copyMetar}
                        className="h-7 px-2.5 rounded bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground font-mono text-[9px] flex items-center gap-1 transition"
                      >
                        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {copied ? "COPIED" : "COPY RAW"}
                      </button>
                    )}
                  </div>

                  {loading ? (
                    <div className="py-6 text-center text-muted-foreground font-mono">
                      <span className="inline-block animate-spin mr-2">⏳</span>
                      Contacting NOAA meteorological servers...
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="p-3.5 bg-black/40 border border-border/20 rounded-xl font-mono text-[10.5px] leading-relaxed text-cyan-300 select-all selection:bg-cyan-500 selection:text-slate-950 break-words">
                        {metarRaw ?? `NO DATA — ${metarMeta?.reason ?? "No METAR reported"}`}
                      </div>
                      {metarMeta && <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">{metarObs ? <DataBadge source={metarMeta.source} kind="OBSERVED" ageMin={metarMeta.ageMin} /> : "NO DATA"}{metarMeta.obsTimeUtc && `Observed ${metarMeta.obsTimeUtc}`}</div>}

                      {/* Decoded Telemetry details */}
                      {metarObs ? <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                        
                        {/* Wind */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Wind className="h-3.5 w-3.5 text-primary" />
                            Surface Wind
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.wspd != null ? `${Math.round(metarObs.wspd)} KTS` : "NO DATA"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            Direction: {metarObs?.wdir != null ? `${Math.round(metarObs.wdir)}°` : "NO DATA"}
                          </div>
                        </div>

                        {/* Visibility */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5 text-primary" />
                            Visibility
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.visib != null ? `${metarObs.visib} MI` : "NO DATA"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            {metarObs?.visib != null ? `${(Number(metarObs.visib) * 1.60934).toFixed(1)} KM` : "NO DATA"}
                          </div>
                        </div>

                        {/* Temp */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Thermometer className="h-3.5 w-3.5 text-primary" />
                            Air Temp
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.temp != null ? `${Math.round(metarObs.temp)}°C` : "NO DATA"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            Dew Point: {metarObs?.dewp != null ? `${Math.round(metarObs.dewp)}°C` : "NO DATA"}
                          </div>
                        </div>

                        {/* Altimeter */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Info className="h-3.5 w-3.5 text-primary" />
                            Altimeter QNH
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.altim != null ? `${(Number(metarObs.altim) / 33.8639).toFixed(2)} inHg` : "NO DATA"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono font-num">
                            {metarObs?.altim != null ? `${Math.round(Number(metarObs.altim))} hPa` : "NO DATA"}
                          </div>
                        </div>

                      </div> : <div className="pt-2 text-sm font-bold text-amber-300">NO DATA — decoded observation values unavailable.</div>}
                    </div>
                  )}
                </div>

              </div>
            )}

            <div className="mt-4 rounded-lg border border-warning/20 bg-warning/5 p-3 text-[11px] text-muted-foreground">
              NOTAMs are not available here. Obtain current NOTAMs from the official AAI source and briefing before flight.
            </div>

            {/* ── Approach Plates / Photos (local) ─────────────────────── */}
            <div className="space-y-4 mt-6">
              <AttachmentManager
                storageKey={attachmentKeys.airport(icao)}
                title="Approach Plates / Photos"
              />
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
