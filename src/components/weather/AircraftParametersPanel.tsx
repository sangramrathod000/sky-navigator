"use client";

import React, { useState, useEffect, useRef } from "react";
import { Sliders, Eye, EyeOff, Compass, Plane, AlertTriangle, RotateCcw, Maximize2, Minimize2, Signal, Info, Gauge, Weight, Settings } from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";

interface AircraftPreset {
  name: string;
  vne: number;
  mtow: number;
  auw: number;
  fuelCapacity: number;
  fuelBurnRate: number;
  ratedPower: number;
  fuelMassKgPerGal?: number;
}

const AIRCRAFT_PRESETS: Record<string, AircraftPreset> = {
  "cessna-172": {
    name: "Cessna 172SP Skyhawk (Fixed Wing)",
    vne: 163,
    mtow: 2550,
    auw: 2200,
    fuelCapacity: 56,
    fuelBurnRate: 8.5,
    ratedPower: 180,
    fuelMassKgPerGal: 2.72,
  },
  "bell-407": {
    name: "Bell 407 (Helicopter)",
    vne: 140,
    mtow: 5250,
    auw: 4500,
    fuelCapacity: 127,
    fuelBurnRate: 39.0,
    ratedPower: 813,
    fuelMassKgPerGal: 3.03,
  },
  "custom": {
    name: "Custom Experimental Aircraft",
    vne: 120,
    mtow: 1800,
    auw: 1400,
    fuelCapacity: 30,
    fuelBurnRate: 6.0,
    ratedPower: 115,
  }
};

const polarToCartesian = (centerX: number, centerY: number, radius: number, angleInDegrees: number) => {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
};

const describeArc = (x: number, y: number, radius: number, startAngle: number, endAngle: number) => {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return [
    "M", start.x, start.y,
    "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y
  ].join(" ");
};

interface AircraftParametersPanelProps {
  onClose: () => void;
}

export function AircraftParametersPanel({ onClose }: AircraftParametersPanelProps) {
  const { units } = useMeasurementUnits();
  // --- 1. AIRCRAFT SPECIFICATIONS (USER CUSTOMIZABLE) ---
  const [presetKey, setPresetKey] = useState<string>("cessna-172");
  const [aircraftModel, setAircraftModel] = useState<string>(AIRCRAFT_PRESETS["cessna-172"].name);
  const [vne, setVne] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].vne); // Velocity Never Exceed (Knots)
  const [mtow, setMtow] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].mtow); // Max Takeoff Weight (lbs)
  const [auw, setAuw] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].auw); // All Up Weight (lbs)
  const [fuelCapacity, setFuelCapacity] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].fuelCapacity); // US Gallons
  const [fuelBurnRate, setFuelBurnRate] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].fuelBurnRate); // Gallons per Hour (at 75% power)
  const [ratedPower, setRatedPower] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].ratedPower); // Horsepower (HP)
  const [aircraftSymbol, setAircraftSymbol] = useState<"fixed-wing" | "rotary-wing" | "other">("fixed-wing");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("trilok.aircraftSymbol");
      if (stored === "fixed-wing" || stored === "rotary-wing" || stored === "other") {
        setAircraftSymbol(stored as any);
      }
    }
  }, []);

  // --- 2. LIVE SIMULATED PARAMETERS (USER SLIDERS / SENSORS) ---
  const [pitch, setPitch] = useState<number>(3.5); // degrees
  const [roll, setRoll] = useState<number>(5); // degrees
  const [speed, setSpeed] = useState<number>(115); // knots
  const [altitude, setAltitude] = useState<number>(4500); // feet
  const [vsi, setVsi] = useState<number>(200); // ft/min (vertical speed)
  const [heading, setHeading] = useState<number>(180); // Heading degrees
  const [power, setPower] = useState<number>(75); // throttle / engine power %
  const [gForce, setGForce] = useState<number>(1.0); // G-forces active

  // --- 3. DYNAMIC SIMULATED STATE ---
  const [fuelMassKgPerGal, setFuelMassKgPerGal] = useState<number | null>(2.72);
  const [alive, setAlive] = useState<boolean>(true); // Auto-oscillations active

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handlePresetChange = (key: string) => {
    setPresetKey(key);
    const preset = AIRCRAFT_PRESETS[key];
    if (preset) {
      setAircraftModel(preset.name);
      setVne(preset.vne);
      setMtow(preset.mtow);
      setAuw(preset.auw);
      setFuelCapacity(preset.fuelCapacity);
      setFuelBurnRate(preset.fuelBurnRate);
      setRatedPower(preset.ratedPower);
      setFuelMassKgPerGal(preset.fuelMassKgPerGal ?? null);

      const sym = key === "bell-407" ? "rotary-wing" : "fixed-wing";
      setAircraftSymbol(sym);
      localStorage.setItem("trilok.aircraftSymbol", sym);
    }
  };

  // Auto-simulate flight oscillations for the demo panel
  useEffect(() => {
    if (!alive) return;
    const interval = setInterval(() => {
      setPitch((p) => Math.max(-20, Math.min(20, p + (Math.random() - 0.5) * 0.3)));
      setRoll((r) => Math.max(-40, Math.min(40, r + (Math.random() - 0.5) * 0.5)));
      setSpeed((s) => Math.max(50, Math.min(vne + 15, s + (Math.random() - 0.5) * 0.2)));
      setAltitude((a) => Math.max(0, Math.min(16000, a + (vsi / 60) * 0.1 + (Math.random() - 0.5) * 1.5)));
      setHeading((h) => (h + (Math.random() - 0.5) * 0.1 + 360) % 360);
      setGForce((g) => Math.max(0.7, Math.min(2.2, 1.0 + (pitch * 0.02) + (Math.abs(roll) * 0.015) + (Math.random() - 0.5) * 0.05)));
    }, 100);
    return () => clearInterval(interval);
  }, [alive, vsi, vne, pitch, roll]);

  const handleReset = () => {
    setPitch(0);
    setRoll(0);
    setSpeed(100);
    setAltitude(3000);
    setVsi(0);
    setHeading(360);
    setPower(70);
    setGForce(1.0);
    setPresetKey("cessna-172");
    const preset = AIRCRAFT_PRESETS["cessna-172"];
    setAircraftModel(preset.name);
    setVne(preset.vne);
    setMtow(preset.mtow);
    setAuw(preset.auw);
    setFuelCapacity(preset.fuelCapacity);
    setFuelBurnRate(preset.fuelBurnRate);
    setRatedPower(preset.ratedPower);
    setFuelMassKgPerGal(preset.fuelMassKgPerGal ?? null);
    setAircraftSymbol("fixed-wing");
    localStorage.setItem("trilok.aircraftSymbol", "fixed-wing");
    setAlive(true);
  };

  // --- 4. PERFORMANCE MATHEMATICAL CALCULATIONS & ADVISORIES ---
  // VNE Redline Marker logic

  // Weight limits warnings
  const weightWarning = auw > mtow;
  const weightPercent = (auw / mtow) * 100;

  // --- Dynamic Measurement Units Conversions ---
  const speedUnitLabel = units.speed === "kmh" ? "KM/H" : units.speed === "mph" ? "MPH" : "KTS";
  const speedFactor = units.speed === "kmh" ? 1.852 : units.speed === "mph" ? 1.15078 : 1;
  const displaySpeed = Math.round(speed * speedFactor);
  const displayVne = Math.round(vne * speedFactor);

  const heightUnitLabel = units.height === "m" ? "M" : "FT";
  const heightFactor = units.height === "m" ? 0.3048 : 1;
  const displayAltitude = Math.round(altitude * heightFactor);
  const displayVsi = vsi * (units.height === "m" ? 0.00508 : 1); // 1 fpm = 0.00508 m/s
  const vsiUnitLabel = units.height === "m" ? "M/S" : "FPM";

  const weightUnitLabel = units.weight === "kg" ? "KG" : "LBS";
  const weightFactor = units.weight === "kg" ? 0.453592 : 1;
  const displayAuw = Math.round(auw * weightFactor);
  const displayMtow = Math.round(mtow * weightFactor);

  const fuelUnitLabel = units.fuel === "ltr" ? "L" : units.fuel === "kg" ? (fuelMassKgPerGal ? "KG" : "NO DATA") : "GAL";
  const fuelFactor = units.fuel === "ltr" ? 3.78541 : units.fuel === "kg" ? (fuelMassKgPerGal ?? 0) : 1;
  const displayFuelCapacity = fuelFactor > 0 ? fuelCapacity * fuelFactor : null;
  const displayFuelBurnRate = fuelFactor > 0 ? fuelBurnRate * fuelFactor : null;

  // Warnings collection
  const warningsList: Array<{ type: "warn" | "danger"; msg: string }> = [];
  if (weightWarning) {
    warningsList.push({ type: "danger", msg: `LIMIT EXCEEDED: AIRCRAFT OVERWEIGHT (AUW ${displayAuw} ${weightUnitLabel} > MTOW ${displayMtow} ${weightUnitLabel}) — Severe aerodynamic degradation, high stall speed, and potential structural failure!` });
  }
  if (gForce > 2.0) {
    warningsList.push({ type: "warn", msg: `HIGH G-LOAD ADVISORY: Pulling ${gForce.toFixed(2)} Gs. Structural loading heightened.` });
  }
  if (gForce < 0.5) {
    warningsList.push({ type: "warn", msg: `LOW G-LOAD WARNING: Negative G-load (${gForce.toFixed(2)} Gs). Avoid rapid cyclic stick deflections.` });
  }

  return (
    <div className="fixed inset-0 z-[2500] w-screen h-screen bg-slate-950/98 backdrop-blur-md flex flex-col p-5 overflow-y-auto animate-in fade-in select-none font-display">
      <div className="shrink-0 mb-2 rounded border-2 border-red-500 bg-red-950 px-3 py-2 text-center text-sm font-bold tracking-widest text-red-200">
        SIMULATION ONLY · NOT FOR FLIGHT
      </div>
      
      {/* 1. TOP ROW: GLASS COCKPIT CONTROLS BAR */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-border bg-slate-950/50 gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <Plane className="h-6 w-6 text-aviation animate-pulse" />
          <div>
            <h1 className="font-bold text-sm uppercase tracking-widest text-foreground flex items-center gap-2">
              Integrated Avionics Glass Cockpit Dashboard
              <span className="text-[10px] bg-sky-950 border border-aviation/35 text-aviation px-2 py-0.5 rounded font-mono font-semibold">
                {aircraftModel}
              </span>
            </h1>
            <p className="text-[9.5px] text-muted-foreground font-mono">
              Secondary interactive Primary Flight Display (PFD) & Engine Indication System (EIS) Panel
            </p>
          </div>
        </div>

        {/* Action Button Row */}
        <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end">
          <button
            onClick={() => setAlive(!alive)}
            className={`px-3 py-1 rounded text-xs font-semibold transition h-8 ${
              alive ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {alive ? "Simulation Live" : "Simulation Frozen"}
          </button>
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition h-8 border border-transparent hover:border-border"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset State
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1 rounded bg-aviation hover:bg-cyan-500 text-slate-950 font-bold text-xs h-8 border border-cyan-400/30 hover:shadow-[0_0_12px_rgba(34,211,238,0.3)] transition"
          >
            Exit PFD HUD [Esc]
          </button>
        </div>
      </div>

      {/* 2. DYNAMIC BROADCAST WARNING BAR */}
      {warningsList.length > 0 && (
        <div className="mt-3 bg-red-950/20 border border-red-500/20 rounded-xl p-2.5 flex items-start gap-2.5 shrink-0 animate-pulse">
          <AlertTriangle className="h-4.5 w-4.5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-[10px] text-red-300 font-mono space-y-1 max-h-[50px] overflow-y-auto panel-scroll leading-normal">
            {warningsList.map((warn, i) => (
              <div key={i} className={`flex items-center gap-1.5 ${warn.type === "danger" ? "text-red-400 font-bold" : "text-amber-400"}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                {warn.msg}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. MAIN DASHBOARD: 3-COLUMN AVIONICS LAYOUT */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[460px_1fr_310px] gap-4 mt-4 min-h-0">
        
        {/* ================== COLUMN A: THE PRIMARY FLIGHT DISPLAY (PFD) ================== */}
        <div className="flex flex-col gap-3 min-h-0 bg-slate-950/45 p-1 rounded-xl border border-border/20">
          
          {/* Glass PFD Panel Frame */}
          <div className="relative h-[310px] rounded-xl border border-border/60 bg-slate-950 overflow-hidden shadow-inner flex shrink-0">
            
            {/* A.1 Artificial Horizon (Attitude Indicator) - Sky & Ground */}
            <div className="absolute inset-0 z-0 overflow-hidden flex items-center justify-center pointer-events-none">
              <div
                className="absolute w-[800px] h-[800px] transition-transform duration-100 ease-out"
                style={{
                  transform: `rotate(${-roll}deg) translateY(${pitch * 3.4}px)`,
                }}
              >
                {/* Sky */}
                <div className="h-[400px] bg-gradient-to-b from-[#111e2d] via-[#1a334d] to-[#2b537a]" />
                {/* Horizon */}
                <div className="h-0.5 bg-white/70 w-full" />
                {/* Ground */}
                <div className="h-[400px] bg-gradient-to-t from-[#08130a] via-[#0f2414] to-[#1e3e26]" />

                {/* Pitch Ladder */}
                <div className="absolute inset-0 flex flex-col justify-center items-center text-white/50 text-[8px] font-mono select-none pointer-events-none">
                  {[-20, -10, 10, 20].map((deg) => {
                    const offset = -deg * 3.4;
                    return (
                      <div
                        key={deg}
                        className="absolute flex items-center justify-center gap-3 w-28"
                        style={{ transform: `translateY(${offset}px)` }}
                      >
                        <span className="w-4 text-right">{deg}</span>
                        <div className="w-16 h-[1px] bg-white/30 relative">
                          <div className="absolute top-0 left-0 w-2.5 h-1 border-l border-t border-white/50" />
                          <div className="absolute top-0 right-0 w-2.5 h-1 border-r border-t border-white/50" />
                        </div>
                        <span className="w-4 text-left">{deg}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* A.2 Stationary Aircraft Indicator wingbars overlay */}
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              {/* Roll angle arc ticks */}
              <svg width="280" height="280" viewBox="0 0 220 220" className="absolute text-white/20">
                <path
                  d="M50 110 A60 60 0 0 1 170 110"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="2,4"
                />
                {[-30, -20, -10, 0, 10, 20, 30].map((t) => {
                  const angle = t + 90;
                  const r = 60;
                  const x1 = 110 + r * Math.cos((angle * Math.PI) / 180);
                  const y1 = 110 - r * Math.sin((angle * Math.PI) / 180);
                  const x2 = 110 + (r + 4) * Math.cos((angle * Math.PI) / 180);
                  const y2 = 110 - (r + 4) * Math.sin((angle * Math.PI) / 180);
                  return (
                    <line
                      key={t}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={t === 0 ? "var(--aviation)" : "currentColor"}
                      strokeWidth={t === 0 ? "2" : "1"}
                    />
                  );
                })}
              </svg>

              {/* Glowing Amber Center Wings */}
              <div className={`relative h-6 flex items-center justify-between filter drop-shadow-[0_0_4px_rgba(251,191,36,0.9)] transition-all w-36`}>
                <div className="w-14 h-1.5 bg-amber-400 rounded-full relative">
                  <div className="absolute right-0 bottom-[-3px] w-2 h-4 bg-amber-400 rounded" />
                </div>
                <div className="w-3 h-3 bg-amber-400 rounded-full border border-black/50" />
                <div className="w-14 h-1.5 bg-amber-400 rounded-full relative">
                  <div className="absolute left-0 bottom-[-3px] w-2 h-4 bg-amber-400 rounded" />
                </div>
              </div>
            </div>

            {/* A.3 Simulated speed readout */}
            <div className="absolute top-0 left-0 bottom-0 w-13 z-20 bg-slate-950/80 border-r border-white/10 backdrop-blur-[1.5px] flex flex-col justify-center items-center text-white text-[9px] font-mono">
              {/* Speed Pointer */}
              <div className="absolute left-0 right-1 h-6.5 bg-slate-900 border-y border-r border-sky-400/85 flex items-center justify-end px-1.5 z-30 filter drop-shadow-[0_0_2px_rgba(56,189,248,0.4)]">
                <span className="font-bold font-num text-[11px] text-sky-300">{displaySpeed}</span>
              </div>
              {/* Ribbon Tape */}
              <div
                className="absolute flex flex-col items-end w-full pr-1.5 transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateY(${(speed - 120) * 0.75}px)` }}
              >
                {[220, 200, 180, 160, 140, 120, 100, 80, 60, 40].map((s) => {
                  return (
                    <div key={s} className="h-[30px] flex items-center justify-end gap-1.5 w-full relative">
                      <div className="w-1.5 h-[1px] bg-white/40" />
                      <span className="text-white/60">
                        {Math.round(s * speedFactor)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="absolute top-1.5 left-1 text-[7px] text-white/40 font-semibold tracking-wider">
                SIM ({speedUnitLabel})
              </div>
            </div>

            {/* A.4 Altitude Ribbon (Right) */}
            <div className="absolute top-0 right-0 bottom-0 w-16 z-20 bg-slate-950/80 border-l border-white/10 backdrop-blur-[1.5px] flex flex-col justify-center items-center text-white text-[9px] font-mono">
              <div className="absolute right-0 left-1 h-6.5 bg-slate-900 border-y border-l border-sky-400/85 flex items-center justify-start px-2 z-30 filter drop-shadow-[0_0_2px_rgba(56,189,248,0.4)]">
                <span className="font-bold text-sky-300 font-num text-[10px]">{displayAltitude}</span>
              </div>
              <div
                className="absolute flex flex-col items-start w-full pl-1.5 transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateY(${(altitude - 5000) * 0.03}px)` }}
              >
                {[7000, 6500, 6000, 5500, 5000, 4500, 4000, 3500, 3000, 2500, 2000].map((alt) => (
                  <div key={alt} className="h-[30px] flex items-center gap-1.5 w-full">
                    <div className="w-1.5 h-[1px] bg-white/40" />
                    <span className="text-white/60 font-num">{Math.round(alt * heightFactor)}</span>
                  </div>
                ))}
              </div>
              <div className="absolute top-1.5 right-1.5 text-[7px] text-white/40 font-semibold tracking-wider">
                ALT ({heightUnitLabel})
              </div>
            </div>

            {/* A.5 Compass Strip (Top) */}
            <div className="absolute top-0 left-13 right-16 h-5.5 z-20 bg-slate-950/85 border-b border-white/10 backdrop-blur-[1px] flex items-center justify-center text-white text-[9px] font-mono overflow-hidden">
              <div className="absolute top-0 bottom-0 w-0.5 bg-sky-400/85 z-30 filter drop-shadow-[0_0_2px_rgba(56,189,248,0.4)]" />
              <div className="absolute top-0.5 bg-slate-900 border border-sky-400/30 px-1 rounded text-[8px] font-bold text-sky-300 z-30 font-num">
                {Math.round(heading)}°
              </div>
              <div
                className="absolute flex transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateX(${(heading - 240) * 0.9}px)` }}
              >
                {[180, 210, 240, 270, 300, 330, 360].map((deg) => {
                  const val = deg === 360 ? "N" : deg === 180 ? "S" : deg === 270 ? "W" : deg;
                  return (
                    <div key={deg} className="w-[54px] flex flex-col items-center shrink-0">
                      <span className="font-semibold text-white/70">{val}</span>
                      <div className="w-[1px] h-1.5 bg-white/30 mt-0.5" />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* A.6 VSI tape needle */}
            <div className="absolute right-16 top-5 bottom-0 w-3.5 z-20 bg-slate-950/50 flex flex-col justify-between items-center text-[7px] font-mono text-white/40">
              <div className="text-emerald-400/60 font-semibold">▲</div>
              <div
                className={`absolute left-0 right-0 h-1.5 transition-all duration-150 rounded ${
                  vsi > 100
                    ? "bg-emerald-400/80 shadow-[0_0_3px_#34d399]"
                    : vsi < -100
                    ? "bg-amber-400/80 shadow-[0_0_3px_#fbbf24]"
                    : "bg-white/30"
                }`}
                style={{
                  top: `calc(50% - 3px - ${(vsi / 2000) * 90}px)`,
                }}
              />
              <div className="text-amber-400/60 font-semibold">▼</div>
            </div>

            {/* A.7 G-Force Scale (Left Overlay overlay) */}
            <div className="absolute left-13 top-5 bottom-0 w-3.5 z-20 bg-slate-950/50 flex flex-col justify-between items-center text-[7.5px] font-mono text-white/40">
              <span>2.5G</span>
              <div
                className={`absolute left-0.5 right-0.5 h-1.5 rounded transition-all duration-200 ${
                  gForce > 1.4 ? "bg-amber-400" : gForce < 0.6 ? "bg-red-400" : "bg-aviation"
                }`}
                style={{
                  top: `calc(50% - 3px - ${(gForce - 1.0) * 45}px)`,
                }}
              />
              <span>0.5G</span>
            </div>
          </div>

          {/* G-Force Panel and Rate of climb details */}
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-xl border border-border bg-card p-3 flex flex-col justify-between shadow-sm">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-aviation" />
                VSI ({vsiUnitLabel})
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                <span className={`text-lg font-bold font-num ${vsi > 50 ? "text-emerald-400" : vsi < -50 ? "text-amber-400" : "text-foreground"}`}>
                  {vsi > 50 ? "+" : ""}{displayVsi.toFixed(units.height === "m" ? 1 : 0)}
                </span>
                <span className="text-[9px] text-muted-foreground">{vsiUnitLabel}</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3 flex flex-col justify-between shadow-sm">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Signal className="h-3.5 w-3.5 text-aviation" />
                Simulated G-Load
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                <span className={`text-lg font-bold font-num ${gForce > 1.6 || gForce < 0.6 ? "text-amber-400 animate-pulse" : "text-foreground"}`}>
                  {gForce.toFixed(2)}
                </span>
                <span className="text-[9px] text-muted-foreground">G</span>
              </div>
            </div>
          </div>

        </div>

        {/* ================== COLUMN B: ENGINE INDICATION SYSTEM (EIS) & ADVISORY ================== */}
        <div className="flex flex-col gap-3 min-h-0 bg-slate-950/45 p-4 rounded-xl border border-border/20">
          
          <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold flex items-center gap-1.5 border-b border-border/40 pb-2">
            <Gauge className="h-4 w-4 text-aviation animate-pulse" />
            Engine Indication System (EIS) & Power Performance
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 shrink-0">
            {/* Fuel quantity is not measured by this demo panel. */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Fuel Status
              </div>
              <div className="my-4 text-xl font-bold font-num text-muted-foreground">NO DATA</div>
              <div className="text-[9px] text-muted-foreground border-t border-border/20 pt-1.5">
                No measured, time-stamped fuel quantity. No reserve or divert advisory is available.
              </div>
            </div>

            {/* ENGINE HP & POWER UTILIZATION */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-4 w-4 text-aviation" />
                  Throttle Control · Simulation
                </span>
              </div>

              {/* Circular Gauge Representation */}
              <div className="flex items-center justify-center my-2 relative h-20">
                <svg width="90" height="90" viewBox="0 0 100 100" className="transform -rotate-90">
                  {/* Outer circle track */}
                  <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border)" strokeWidth="4" />
                  {/* Active arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="var(--aviation)"
                    strokeWidth="5"
                    strokeDasharray={263.8}
                    strokeDashoffset={263.8 - (263.8 * power) / 100}
                    className="transition-all duration-300"
                  />
                </svg>
                {/* Digits inside the circle */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-lg font-bold font-num leading-none">{power}%</div>
                  <span className="text-[8.5px] text-muted-foreground mt-0.5 uppercase tracking-wider">Throttle</span>
                </div>
              </div>

              <div className="text-[9px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 text-center">
                Control input only; no engine output or performance calculation.
              </div>
            </div>

            {/* SIMULATED SPEED — no aircraft operating limits are inferred */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-4 w-4 text-aviation animate-pulse" />
                  Simulated Airspeed
                </span>
              </div>

              <div className="flex items-center justify-center my-2.5 relative h-20">
                {/* SVG Dial */}
                <svg width="90" height="90" viewBox="0 0 100 100">
                  {/* Dial Plate Background */}
                  <circle cx="50" cy="50" r="44" fill="rgba(15,23,42,0.85)" stroke="var(--border)" strokeWidth="1" />
                  
                  {/* Dynamic Speed Needle */}
                  {(() => {
                    const needleAngle = 140 + (Math.min(220, Math.max(0, speed)) / 220) * 280;
                    const rad = ((needleAngle - 90) * Math.PI) / 180;
                    const nx = 50 + 36 * Math.cos(rad);
                    const ny = 50 + 36 * Math.sin(rad);
                    return (
                      <>
                        {/* Needle shadow */}
                        <line x1="50" y1="50" x2={nx} y2={ny} stroke="rgba(0,0,0,0.5)" strokeWidth="3" />
                        {/* Needle */}
                        <line
                          x1="50"
                          y1="50"
                          x2={nx}
                          y2={ny}
                          stroke="#22d3ee"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </>
                    );
                  })()}

                  {/* Needle Cap */}
                  <circle cx="50" cy="50" r="4.5" fill="#1e293b" stroke="var(--aviation)" strokeWidth="1.5" />
                  
                  {/* Outer ticks */}
                  {[0, 40, 80, 120, 160, 200, 220].map((s) => {
                    const angle = 140 + (s / 220) * 280;
                    const rad = ((angle - 90) * Math.PI) / 180;
                    const tX1 = 50 + 39 * Math.cos(rad);
                    const tY1 = 50 + 39 * Math.sin(rad);
                    const tX2 = 50 + 43 * Math.cos(rad);
                    const tY2 = 50 + 43 * Math.sin(rad);
                    
                    const lblRad = ((angle - 90) * Math.PI) / 180;
                    const lblX = 50 + 29 * Math.cos(lblRad);
                    const lblY = 50 + 29 * Math.sin(lblRad) + 2.5;
                    
                    return (
                      <g key={s}>
                        <line x1={tX1} y1={tY1} x2={tX2} y2={tY2} stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                        {s !== 0 && s !== 220 && (
                          <text x={lblX} y={lblY} fill="rgba(255,255,255,0.5)" fontSize="6.5" fontFamily="monospace" textAnchor="middle">
                            {s}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Digital speed readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 pointer-events-none">
                  <span className="text-[7.5px] font-semibold text-muted-foreground uppercase tracking-widest">
                    {speedUnitLabel} · SIM
                  </span>
                </div>
              </div>

              <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                <span>Simulation value: <b className="font-num text-foreground">{displaySpeed} {speedUnitLabel}</b></span>
              </div>
            </div>

            {/* WEIGHT & ALL UP WEIGHT PROFILE */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Weight className="h-4 w-4 text-aviation" />
                  Structural Mass
                </span>
                {weightWarning && (
                  <span className="text-[8px] font-bold text-red-400 bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 rounded animate-pulse">
                    ● OVERWEIGHT
                  </span>
                )}
              </div>

              <div className="space-y-2.5 my-3">
                {/* Progress bar showing AUW against MTOW */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[9.5px] font-mono">
                    <span className="text-muted-foreground">All Up Weight:</span>
                    <span className={`font-semibold ${weightWarning ? "text-red-400 font-bold" : "text-foreground font-num"}`}>{displayAuw} / {displayMtow} {weightUnitLabel}</span>
                  </div>
                  <div className="h-2 bg-slate-900 border border-border/40 rounded-full overflow-hidden relative">
                    <div
                      className={`h-full transition-all duration-300 ${weightWarning ? "bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]" : "bg-aviation"}`}
                      style={{ width: `${Math.min(100, weightPercent)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                <span>Ratio: <b className="text-foreground font-num">{weightPercent.toFixed(1)}%</b></span>
                <span>Status: <b className={`${weightWarning ? "text-red-400 font-bold" : "text-emerald-400"}`}>{weightWarning ? "OVERWEIGHT" : "STRUCTURAL OK"}</b></span>
              </div>
            </div>

            {/* PERFORMANCE CALCULATION METRICS */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-aviation" />
                Performance Data
              </div>

              <div className="text-[10px] font-mono my-2.5 text-muted-foreground">
                <div className="font-semibold">NO DATA</div>
                <div>Validated POH/RFM performance tables and operating conditions are not available.</div>
              </div>
            </div>
          </div>

          {/* Advisory alert logs */}
          <div className="flex-1 rounded-xl border border-border bg-card/60 p-3.5 flex flex-col min-h-[100px]">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider pb-1.5 border-b border-border/40 shrink-0">
              Avionics Master Caution Log
            </div>
            <div className="flex-1 overflow-y-auto panel-scroll pr-1 mt-2 text-[9.5px] space-y-1.5 font-mono leading-normal">
              {warningsList.length === 0 ? (
                <div className="text-emerald-400/80 italic flex items-center gap-1.5 h-full justify-center">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  All avionics channels operating within green thresholds.
                </div>
              ) : (
                warningsList.map((warn, i) => (
                  <div
                    key={i}
                    className={`pl-2 py-0.5 border-l-2 leading-tight ${warn.type === "danger" ? "border-red-500 text-red-300" : "border-amber-400 text-amber-300"}`}
                  >
                    {warn.msg}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ================== COLUMN C: AIRCRAFT SPECIFICATIONS & CONTROLS ================== */}
        <div className="flex flex-col gap-3 min-h-0 bg-slate-950/45 p-4 rounded-xl border border-border/20">
          
          <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold flex items-center gap-1.5 border-b border-border/40 pb-2 shrink-0">
            <Settings className="h-4 w-4 text-aviation" />
            Avionics Configurator
          </h2>

          <div className="flex-1 overflow-y-auto panel-scroll pr-1.5 space-y-4 text-xs">
            
            {/* C.1 Dynamic Aircraft Profile parameters */}
            <div className="space-y-3 p-3 bg-secondary/15 rounded-xl border border-border/30">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-aviation">Aircraft Specifications Profile</div>
              
              {/* Preset Aircraft Selector */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Select Preset Profile:</label>
                <select
                  value={presetKey}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="w-full h-8 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                >
                  <option value="cessna-172">Cessna 172SP Skyhawk (Fixed Wing)</option>
                  <option value="bell-407">Bell 407 (Helicopter)</option>
                  <option value="custom">Custom Experimental Aircraft</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Map Symbol Type:</label>
                <select
                  value={aircraftSymbol}
                  onChange={(e) => {
                    const val = e.target.value as "fixed-wing" | "rotary-wing" | "other";
                    setAircraftSymbol(val);
                    localStorage.setItem("trilok.aircraftSymbol", val);
                  }}
                  className="w-full h-8 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                >
                  <option value="fixed-wing">✈ Fixed Wing</option>
                  <option value="rotary-wing">🚁 Rotary Wing</option>
                  <option value="other">🧭 Other / Pointer</option>
                </select>
              </div>

              {/* Aircraft Model */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Model / Ident:</label>
                <input
                  type="text"
                  value={aircraftModel}
                  onChange={(e) => {
                    setAircraftModel(e.target.value);
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* VNE Limit */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">VNE Never Exceed ({speedUnitLabel}):</label>
                <input
                  type="number"
                  value={displayVne}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 100;
                    setVne(Math.round(val / speedFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* MTOW limit */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Max Takeoff Weight MTOW ({weightUnitLabel}):</label>
                <input
                  type="number"
                  value={displayMtow}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 1000;
                    setMtow(Math.round(val / weightFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* AUW input */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Actual Load Weight AUW ({weightUnitLabel}):</label>
                <input
                  type="number"
                  value={displayAuw}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 500;
                    setAuw(Math.round(val / weightFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* Fuel capacity */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Fuel Tank Capacity ({fuelUnitLabel}):</label>
                <input
                  type="number"
                  value={displayFuelCapacity != null ? Math.round(displayFuelCapacity) : ""}
                  disabled={fuelFactor <= 0}
                  placeholder={fuelFactor <= 0 ? "NO DATA" : undefined}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 10;
                    if (fuelFactor > 0) setFuelCapacity(Math.round(val / fuelFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* Fuel Burn Rate */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Fuel Burn Rate ({fuelUnitLabel}/H):</label>
                <input
                  type="number"
                  step="0.1"
                  value={displayFuelBurnRate != null ? displayFuelBurnRate.toFixed(1) : ""}
                  disabled={fuelFactor <= 0}
                  placeholder={fuelFactor <= 0 ? "NO DATA" : undefined}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 1.0;
                    if (fuelFactor > 0) setFuelBurnRate(val / fuelFactor);
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>

              {/* Engine Horsepower */}
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Rated Engine Power (HP):</label>
                <input
                  type="number"
                  value={ratedPower}
                  onChange={(e) => {
                    setRatedPower(parseInt(e.target.value) || 50);
                    setPresetKey("custom");
                  }}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-aviation/50"
                />
              </div>
            </div>

            {/* C.2 Interactive Manual Flight controls (Sliders) */}
            <div className="space-y-3 p-3 bg-secondary/15 rounded-xl border border-border/30">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-aviation">Simulated Flight Controls</div>

              {/* Pitch Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Pitch Control:</span>
                  <span className="font-semibold text-foreground font-num">{pitch.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min="-20"
                  max="20"
                  step="0.5"
                  value={pitch}
                  onChange={(e) => {
                    setPitch(parseFloat(e.target.value));
                    setAlive(false);
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Roll Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Roll (Bank):</span>
                  <span className="font-semibold text-foreground font-num">{roll.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min="-40"
                  max="40"
                  step="0.5"
                  value={roll}
                  onChange={(e) => {
                    setRoll(parseFloat(e.target.value));
                    setAlive(false);
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Speed Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Airspeed:</span>
                  <span className="font-semibold text-foreground font-num">{displaySpeed} {speedUnitLabel}</span>
                </div>
                <input
                  type="range"
                  min="40"
                  max={vne + 20}
                  value={speed}
                  onChange={(e) => {
                    setSpeed(parseInt(e.target.value));
                    setAlive(false);
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Altitude Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Altitude:</span>
                  <span className="font-semibold text-foreground font-num">{displayAltitude} {heightUnitLabel}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="12000"
                  step="50"
                  value={altitude}
                  onChange={(e) => {
                    setAltitude(parseInt(e.target.value));
                    setAlive(false);
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* VSI Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Vertical Speed:</span>
                  <span className="font-semibold text-foreground font-num">{displayVsi.toFixed(units.height === "m" ? 1 : 0)} {vsiUnitLabel}</span>
                </div>
                <input
                  type="range"
                  min="-1500"
                  max="1500"
                  step="50"
                  value={vsi}
                  onChange={(e) => {
                    setVsi(parseInt(e.target.value));
                    setAlive(false);
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Engine Throttle Power Slider */}
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Throttle Power setting:</span>
                  <span className="font-semibold text-foreground font-num">{power}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={power}
                  onChange={(e) => {
                    setPower(parseInt(e.target.value));
                  }}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
