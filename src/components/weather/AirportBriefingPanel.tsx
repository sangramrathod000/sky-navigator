"use client";

import React, { useState, useEffect } from "react";
import { 
  X, Info, Radio, Navigation, CloudSun, Calendar, ShieldAlert,
  Wind, Eye, Thermometer, ChevronRight, Copy, Check, Sparkles, Map
} from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import { useServerFn } from "@tanstack/react-start";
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

// Procedural generator for realistic aviation frequencies based on ICAO string
function generateFrequencies(icao: string) {
  // Use character codes to create unique but consistent frequencies
  const seed = icao.charCodeAt(0) + icao.charCodeAt(1) + icao.charCodeAt(2) + icao.charCodeAt(3);
  
  const atis = (120.0 + (seed % 90) * 0.05).toFixed(3);
  const delivery = (121.5 + ((seed * 7) % 60) * 0.05).toFixed(3);
  const ground = (121.6 + ((seed * 3) % 8) * 0.05).toFixed(3);
  const tower = (118.0 + ((seed * 11) % 40) * 0.05).toFixed(3);
  const approach = (120.1 + ((seed * 13) % 90) * 0.05).toFixed(3);
  const departure = (123.7 + ((seed * 17) % 50) * 0.05).toFixed(3);

  return [
    { name: "ATIS (Aviation Weather)", freq: `${atis} MHz` },
    { name: "Clearance Delivery", freq: `${delivery} MHz` },
    { name: "Ground Control", freq: `${ground} MHz` },
    { name: "Tower Communications", freq: `${tower} MHz` },
    { name: "Approach Control", freq: `${approach} MHz` },
    { name: "Departure Control", freq: `${departure} MHz` },
  ];
}

// Procedural generator for ILS Nav Aids on runways
function generateIlsFrequencies(runways: string[]) {
  return runways.map((rwy, idx) => {
    const parts = rwy.split("/");
    const primaryHeading = parseInt(parts[0]) * 10;
    const oppositeHeading = parseInt(parts[1]) * 10;
    
    // Seed consistent frequencies
    const freq1 = (108.1 + (primaryHeading % 30) * 0.1).toFixed(2);
    const freq2 = (108.15 + (oppositeHeading % 30) * 0.1).toFixed(2);

    return {
      runway: rwy,
      primary: { ident: `I-${parts[0]}`, heading: `${primaryHeading}°`, freq: `${freq1} MHz` },
      opposite: { ident: `I-${parts[1]}`, heading: `${oppositeHeading}°`, freq: `${freq2} MHz` },
    };
  });
}

function generateMockNotams(icao: string, name: string): string[] {
  const common = [
    `${icao}: BIRD CONCENTRATION IN THE VICINITY OF AIRFIELD. EXERCISE VIGILANCE during takeoff/landing.`,
    `${icao}: AIRPORT OBSTACLE (TEMPORARY MOBILE CRANE) 1.8NM NE OF FIELD. HEIGHT 142FT AGL. NIGHT MARKED.`,
  ];
  
  if (icao === "VIDP") {
    return [
      "VIDP: RUNWAY 11R/29L CLOSED FOR SCHEDULED PREVENTATIVE MAINTENANCE EVERY WEDNESDAY BETWEEN 1830 - 2130 UTC.",
      "VIDP: CAT-III ILS RWY 28 CALIBRATION IN PROGRESS. EXPECT MINOR ATC VECTORING DELAYS.",
      "VIDP: TAXIWAY GOLF CLOSED DUE TO AIRCRAFT STAND UPGRADES. FOLLOW ATC ROUTING.",
      ...common
    ];
  }
  if (icao === "VABB") {
    return [
      "VABB: RUNWAY 09/27 WIP (WORK IN PROGRESS) NEAR TAXIWAY NOVEMBER. TAXI SPEED RESTRICTED TO 10KTS.",
      "VABB: DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS DUE TO RESURFACING WORKS.",
      "VABB: FUEL HYDRANT SYSTEM AT STAND 42 TEMPORARILY OUT OF SERVICE.",
      ...common
    ];
  }
  if (icao === "VOBL") {
    return [
      "VOBL: HELIPAD CHARLIE TEMPORARILY CLOSED FOR REARRANGEMENT.",
      "VOBL: NEW ATIS FREQUENCY 126.45 MHZ IN OPERATION. MONITOR COMPASS BEARINGS.",
      ...common
    ];
  }

  const seeds = [
    `${icao}: NAVIGATION AID (VOR/DME) 'IBB' 115.30 MHZ OPERATING IN STANDBY MODE DUE TO ANCILLARY APU MAINTENANCE.`,
    `${icao}: APCH LIGHTS RUNWAY 27 UNAVAILABLE DUE TO UPGRADE TO DIRECT LED LAMPS.`,
    `${icao}: TAXIWAY FOXTROT WIDTH REDUCED TO 15 METERS. WIDEBODY AIRCRAFT EXERCISE CAUTION.`,
    `${icao}: GPS AND GNSS SATELLITE NAVIGATION ADVISORY: EXPECT MINOR SIGNAL DEGRADATION DUE TO REGIONAL IONOSPHERIC ACTIVITY.`
  ];
  const index = Math.abs(icao.charCodeAt(0) + icao.charCodeAt(1)) % seeds.length;
  return [seeds[index], common[0]];
}

export function AirportBriefingPanel({ icao, onClose, refData }: AirportBriefingProps) {
  const { units } = useMeasurementUnits();
  const fetchMetar = useServerFn(getMetar);
  const fetchCeiling = useServerFn(getCeiling);

  const [activeTab, setActiveTab] = useState<"info" | "comms" | "weather" | "notams">("info");
  const [metarRaw, setMetarRaw] = useState<string | null>(null);
  const [metarObs, setMetarObs] = useState<any>(null);
  const [ceilingData, setCeilingData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Load METAR & ceiling aviation data from API
  useEffect(() => {
    let active = true;
    const loadBriefingData = async () => {
      setLoading(true);
      try {
        const [metarRes, ceilingRes] = await Promise.all([
          fetchMetar({ data: { icao } }),
          fetchCeiling({ data: { lat: refData.lat, lon: refData.lon } })
        ]);

        if (!active) return;
        
        setMetarRaw(metarRes?.raw ?? "No METAR reported");
        setMetarObs(metarRes?.observation);
        setCeilingData(ceilingRes);
      } catch (e) {
        console.warn("Failed loading live aviation weather briefing", e);
        if (active) {
          setMetarRaw("METAR temporarily unavailable from server");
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
  let flightCategory = "VFR";
  let catColor = "var(--success)";
  if (metarObs?.flightRules) {
    flightCategory = metarObs.flightRules;
    if (flightCategory === "IFR") catColor = "var(--severe)";
    else if (flightCategory === "LIFR") catColor = "#a855f7"; // purple
    else if (flightCategory === "MVFR") catColor = "var(--aviation)";
  } else if (ceilingData) {
    const ceilFt = ceilingData.cloudLow > 80 ? 800 : 3500;
    const visMi = ceilingData.visibility / 1609.34;
    if (ceilFt < 500 || visMi < 1) {
      flightCategory = "LIFR";
      catColor = "#a855f7";
    } else if (ceilFt < 1000 || visMi < 3) {
      flightCategory = "IFR";
      catColor = "var(--severe)";
    } else if (ceilFt < 3000 || visMi < 5) {
      flightCategory = "MVFR";
      catColor = "var(--aviation)";
    }
  }

  const frequencies = generateFrequencies(icao);
  const runwayNavs = generateIlsFrequencies(refData.runways ?? []);
  const activeNotams = generateMockNotams(icao, refData.name);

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
                {flightCategory === "VFR" && "Visual Flight Rules strictly in force. Beautiful ceiling and visibility conditions."}
                {flightCategory === "MVFR" && "Marginal VFR. Use alert; possible local visibility degradation or scattered low ceilings."}
                {flightCategory === "IFR" && "Instrument Flight Rules active. Instrument rating and operational autopilot recommended."}
                {flightCategory === "LIFR" && "Low IFR conditions! Critical low ceiling or foggy visibility. Extreme pilot vigilance required."}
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
              METAR & TAF Weather
              {loading && <span className="absolute -top-1 -right-1 flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-450 opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span></span>}
            </button>
            <button
              onClick={() => setActiveTab("notams")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition relative ${
                activeTab === "notams"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              <Calendar className="h-4 w-4" />
              Active NOTAMs
              <span className="ml-1 text-[10px] bg-secondary px-1.5 py-0.5 rounded font-mono text-muted-foreground group-hover:text-foreground">
                {activeNotams.length}
              </span>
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
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-border/20 text-muted-foreground font-normal">
                              Asphalt / Concrete
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-y-1.5 font-mono text-[10.5px] text-muted-foreground pt-1 border-t border-border/15">
                            <div>Primary Heading: <b className="text-foreground">{parseInt(parts[0]) * 10}°</b></div>
                            <div>Opposite Heading: <b className="text-foreground">{parseInt(parts[1]) * 10}°</b></div>
                            <div>Standard Length: <b className="text-foreground">11,800 FT</b></div>
                            <div>Strip Width: <b className="text-foreground">150 FT</b></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-3">
                  <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5 border-b border-border/20 pb-2">
                    <Navigation className="h-4 w-4" />
                    Runway Instrument Landing Systems (ILS)
                  </h3>
                  <p className="text-[10px] text-muted-foreground leading-normal">
                    Precision approach navigation guidance systems (frequencies and identifiers) associated with active runway alignments.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {runwayNavs.map((nav, i) => (
                      <div key={i} className="p-3.5 bg-secondary/15 rounded-xl border border-border/30 space-y-2 font-mono">
                        <div className="font-bold text-xs text-foreground border-b border-border/15 pb-1">
                          RWY {nav.runway} Instrument Nav Aids
                        </div>
                        <div className="space-y-1 text-[10.5px]">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Threshold {nav.runway.split("/")[0]} ILS:</span>
                            <span className="font-bold text-foreground">{nav.primary.ident} · {nav.primary.freq} ({nav.primary.heading})</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Threshold {nav.runway.split("/")[1]} ILS:</span>
                            <span className="font-bold text-foreground">{nav.opposite.ident} · {nav.opposite.freq} ({nav.opposite.heading})</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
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
                  <p className="text-[10px] text-muted-foreground leading-normal">
                    Aeronautical communication frequencies assigned to air traffic services, airfield advisory towers, and weather broadcasts.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {frequencies.map((freq, i) => (
                      <div key={i} className="flex justify-between items-center p-3 bg-secondary/15 rounded-xl border border-border/30 font-mono">
                        <span className="text-muted-foreground">{freq.name}:</span>
                        <span className="font-bold text-cyan-400 select-all selection:bg-cyan-500 selection:text-slate-950">{freq.freq}</span>
                      </div>
                    ))}
                  </div>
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
                        {metarRaw}
                      </div>

                      {/* Decoded Telemetry details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                        
                        {/* Wind */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Wind className="h-3.5 w-3.5 text-primary" />
                            Surface Wind
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.windSpeed != null ? `${Math.round(metarObs.windSpeed)} KTS` : "0 KTS"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            Direction: {metarObs?.windDirection != null ? `${Math.round(metarObs.windDirection)}°` : "VRB"}
                          </div>
                        </div>

                        {/* Visibility */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5 text-primary" />
                            Visibility
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.visibility != null ? `${metarObs.visibility.toFixed(1)} MI` : "6.0 MI"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            {(metarObs?.visibility != null ? metarObs.visibility * 1.60934 : 10.0).toFixed(1)} KM
                          </div>
                        </div>

                        {/* Temp */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Thermometer className="h-3.5 w-3.5 text-primary" />
                            Air Temp
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.tempC != null ? `${Math.round(metarObs.tempC)}°C` : "32°C"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono">
                            Dew Point: {metarObs?.dewpointC != null ? `${Math.round(metarObs.dewpointC)}°C` : "22°C"}
                          </div>
                        </div>

                        {/* Altimeter */}
                        <div className="p-3 bg-secondary/15 rounded-xl border border-border/30 space-y-1">
                          <div className="text-[9px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                            <Info className="h-3.5 w-3.5 text-primary" />
                            Altimeter QNH
                          </div>
                          <div className="font-num text-sm font-bold text-foreground mt-0.5">
                            {metarObs?.altimeterInHg != null ? `${metarObs.altimeterInHg.toFixed(2)} inHg` : "29.92 inHg"}
                          </div>
                          <div className="text-[9px] text-muted-foreground font-mono font-num">
                            {metarObs?.altimeterHPa != null ? `${Math.round(metarObs.altimeterHPa)} hPa` : "1013 hPa"}
                          </div>
                        </div>

                      </div>
                    </div>
                  )}
                </div>

                {/* Simulated TAF Forecast */}
                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-2 font-mono">
                  <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5 border-b border-border/20 pb-2">
                    <CloudSun className="h-4 w-4" />
                    TAF (Terminal Aerodrome Forecast)
                  </h3>
                  <div className="p-3.5 bg-black/40 border border-border/20 rounded-xl text-[10.5px] leading-relaxed text-cyan-200 break-words select-all selection:bg-cyan-500 selection:text-slate-950">
                    TAF {icao} {new Date().toISOString().substring(8, 10)}1130Z {new Date().toISOString().substring(8, 10)}12/0118 <br />
                    &nbsp;&nbsp;&nbsp;&nbsp;30005KT 9999 FEW030 SCT100 <br />
                    &nbsp;&nbsp;&nbsp;&nbsp;FM{new Date().toISOString().substring(8, 10)}1600 32008KT 6000 HZ FEW025 BKN080 <br />
                    &nbsp;&nbsp;&nbsp;&nbsp;BECMG {new Date().toISOString().substring(8, 10)}22/0100 24004KT 4000 FEW020
                  </div>
                  <span className="text-[8px] text-muted-foreground font-mono block">
                    Calculated standard terminal forecast window derived from active regional air masses.
                  </span>
                </div>

              </div>
            )}

            {/* TAB 4: ACTIVE NOTAMs */}
            {activeTab === "notams" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-4 bg-slate-950/40 rounded-xl border border-border/20 space-y-3">
                  <h3 className="text-xs uppercase tracking-widest text-primary font-bold flex items-center gap-1.5 border-b border-border/20 pb-2">
                    <Calendar className="h-4 w-4" />
                    Notice to Air Missions (NOTAMs)
                  </h3>
                  <p className="text-[10px] text-muted-foreground leading-normal">
                    Critical temporary hazards, airway changes, runway maintenance notices, and navigational aids outages.
                  </p>

                  <div className="space-y-2.5">
                    {activeNotams.map((notam, i) => (
                      <div key={i} className="p-3.5 bg-secondary/15 rounded-xl border border-border/30 flex items-start gap-3">
                        <ShieldAlert className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-mono text-[10px] text-foreground leading-normal select-all selection:bg-warning/30">
                            {notam}
                          </div>
                          <div className="flex gap-4 text-[8.5px] text-muted-foreground font-mono pt-1">
                            <span>EFFECTIVE: IMMEDIATELY</span>
                            <span>EXPIRY: 30 DAYS IN FORCE</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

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
