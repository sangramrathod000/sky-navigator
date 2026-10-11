"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Sliders,
  Plane,
  AlertTriangle,
  RotateCcw,
  Smartphone,
  Gauge,
  Weight,
  Fuel,
  X,
  CheckCircle2,
  ShieldAlert,
  Compass,
  ArrowUpRight,
  Activity,
  Layers,
} from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";

interface AircraftPreset {
  name: string;
  vne: number; // knots
  mtow: number; // lbs
  auw: number; // lbs
  fuelCapacity: number; // gal
  fuelBurnRate: number; // gal/hr
  ratedPower: number; // HP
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
  },
  "bell-407": {
    name: "Bell 407 (Helicopter)",
    vne: 140,
    mtow: 5250,
    auw: 4500,
    fuelCapacity: 127,
    fuelBurnRate: 39.0,
    ratedPower: 813,
  },
  custom: {
    name: "Custom Experimental Aircraft",
    vne: 120,
    mtow: 1800,
    auw: 1400,
    fuelCapacity: 30,
    fuelBurnRate: 6.0,
    ratedPower: 115,
  },
};

interface AircraftParametersPanelProps {
  onClose: () => void;
}

type PanelTab = "live" | "perf" | "config";

export function AircraftParametersPanel({ onClose }: AircraftParametersPanelProps) {
  const { units } = useMeasurementUnits();
  const [activeTab, setActiveTab] = useState<PanelTab>("live");

  // --- 1. AIRCRAFT SPECIFICATIONS ---
  const [presetKey, setPresetKey] = useState<string>("cessna-172");
  const [aircraftModel, setAircraftModel] = useState<string>(AIRCRAFT_PRESETS["cessna-172"].name);
  const [vne, setVne] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].vne);
  const [mtow, setMtow] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].mtow);
  const [auw, setAuw] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].auw);
  const [fuelCapacity, setFuelCapacity] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].fuelCapacity);
  const [fuelOnBoard, setFuelOnBoard] = useState<number>(
    Math.round(AIRCRAFT_PRESETS["cessna-172"].fuelCapacity * 0.85 * 10) / 10
  );
  const [fuelBurnRate, setFuelBurnRate] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].fuelBurnRate);
  const [ratedPower, setRatedPower] = useState<number>(AIRCRAFT_PRESETS["cessna-172"].ratedPower);
  const [aircraftSymbol, setAircraftSymbol] = useState<"fixed-wing" | "rotary-wing" | "other">("fixed-wing");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("trilok.aircraftSymbol");
      if (stored === "fixed-wing" || stored === "rotary-wing" || stored === "other") {
        setAircraftSymbol(stored as any);
      }
    }
  }, []);

  // --- 2. LIVE HARDWARE / GPS SENSORS (REAL DATA ONLY) ---
  const [speed, setSpeed] = useState<number | null>(null); // knots
  const [altitude, setAltitude] = useState<number | null>(null); // feet MSL
  const [vsi, setVsi] = useState<number | null>(null); // ft/min
  const [heading, setHeading] = useState<number | null>(null); // degrees
  const [pitch, setPitch] = useState<number | null>(null); // degrees
  const [roll, setRoll] = useState<number | null>(null); // degrees
  const [gForce, setGForce] = useState<number | null>(null); // G
  const [gpsActive, setGpsActive] = useState<boolean>(false);
  const [ahrsActive, setAhrsActive] = useState<boolean>(false);

  // Watch Real GPS Position & Hardware Motion
  useEffect(() => {
    let watchId: number | null = null;
    let lastAlt: number | null = null;
    let lastTime: number | null = null;

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsActive(true);
          const coords = pos.coords;

          if (coords.speed !== null && coords.speed !== undefined && !isNaN(coords.speed)) {
            setSpeed(Math.round(coords.speed * 1.94384));
          }

          if (coords.heading !== null && coords.heading !== undefined && !isNaN(coords.heading)) {
            setHeading(Math.round(coords.heading));
          }

          if (coords.altitude !== null && coords.altitude !== undefined && !isNaN(coords.altitude)) {
            const altFt = coords.altitude * 3.28084;
            setAltitude(Math.round(altFt));

            const now = Date.now();
            if (lastAlt !== null && lastTime !== null) {
              const dtMin = (now - lastTime) / 60000;
              if (dtMin > 0.001) {
                const dvsi = (altFt - lastAlt) / dtMin;
                setVsi((prev) => Math.round((prev ?? 0) * 0.65 + dvsi * 0.35));
              }
            } else {
              setVsi(0);
            }
            lastAlt = altFt;
            lastTime = now;
          }
        },
        () => setGpsActive(false),
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 5000 }
      );
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      setAhrsActive(true);
      const isLandscape = typeof window !== "undefined" && window.innerWidth > window.innerHeight;
      const p = isLandscape ? (e.gamma ? -e.gamma : 0) : e.beta ? e.beta - 45 : 0;
      const r = isLandscape ? (e.beta ? e.beta : 0) : e.gamma ? e.gamma : 0;
      setPitch(Math.round(Math.max(-30, Math.min(30, p))));
      setRoll(Math.round(Math.max(-60, Math.min(60, r))));
      if (e.alpha !== null && heading === null) {
        setHeading(Math.round(e.alpha));
      }
    };

    const handleMotion = (e: DeviceMotionEvent) => {
      if (e.accelerationIncludingGravity) {
        const { x, y, z } = e.accelerationIncludingGravity;
        if (x !== null && y !== null && z !== null) {
          const g = Math.sqrt(x * x + y * y + z * z) / 9.80665;
          setGForce(Math.round(g * 100) / 100);
        }
      }
    };

    window.addEventListener("deviceorientation", handleOrientation);
    window.addEventListener("devicemotion", handleMotion);

    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      window.removeEventListener("deviceorientation", handleOrientation);
      window.removeEventListener("devicemotion", handleMotion);
    };
  }, []);

  const handlePresetChange = (key: string) => {
    setPresetKey(key);
    const preset = AIRCRAFT_PRESETS[key];
    if (preset) {
      setAircraftModel(preset.name);
      setVne(preset.vne);
      setMtow(preset.mtow);
      setAuw(preset.auw);
      setFuelCapacity(preset.fuelCapacity);
      setFuelOnBoard(Math.round(preset.fuelCapacity * 0.85 * 10) / 10);
      setFuelBurnRate(preset.fuelBurnRate);
      setRatedPower(preset.ratedPower);
      const sym = key === "bell-407" ? "rotary-wing" : "fixed-wing";
      setAircraftSymbol(sym);
      localStorage.setItem("trilok.aircraftSymbol", sym);
    }
  };

  const handleReset = () => {
    handlePresetChange("cessna-172");
  };

  // --- 3. REALISTIC AIRCRAFT PERFORMANCE CALCULATIONS ---
  // Speed & VNE Margin
  const speedUnitLabel = units.speed === "kmh" ? "KM/H" : units.speed === "mph" ? "MPH" : "KTS";
  const speedFactor = units.speed === "kmh" ? 1.852 : units.speed === "mph" ? 1.15078 : 1;
  const displaySpeed = speed !== null ? Math.round(speed * speedFactor) : null;
  const displayVne = Math.round(vne * speedFactor);
  const vneMargin = speed !== null ? vne - speed : null;
  const isOverspeed = vneMargin !== null && vneMargin <= 0;

  // Altitude & Clearance
  const heightUnitLabel = units.height === "m" ? "M" : "FT";
  const heightFactor = units.height === "m" ? 0.3048 : 1;
  const displayAltitude = altitude !== null ? Math.round(altitude * heightFactor) : null;
  const displayVsi = vsi !== null ? Math.round(vsi * (units.height === "m" ? 0.00508 : 1)) : null;
  const vsiUnitLabel = units.height === "m" ? "M/S" : "FPM";

  // Weight & Structural Load
  const weightUnitLabel = units.weight === "kg" ? "KG" : "LBS";
  const weightFactor = units.weight === "kg" ? 0.453592 : 1;
  const displayAuw = Math.round(auw * weightFactor);
  const displayMtow = Math.round(mtow * weightFactor);
  const weightPercent = mtow > 0 ? (auw / mtow) * 100 : 100;
  const isOverweight = auw > mtow;
  const usefulLoadRemaining = Math.max(0, Math.round((mtow - auw) * weightFactor));

  // Fuel Endurance & Reserve (Standard Cruise)
  const fuelUnitLabel = units.fuel === "ltr" ? "L" : units.fuel === "kg" ? "KG" : "GAL";
  const fuelFactor = units.fuel === "ltr" ? 3.78541 : units.fuel === "kg" ? 2.72 : 1;
  const displayFuelOnBoard = Math.round(fuelOnBoard * fuelFactor * 10) / 10;
  const displayFuelCapacity = Math.round(fuelCapacity * fuelFactor * 10) / 10;
  const displayBurnRate = Math.round(fuelBurnRate * fuelFactor * 10) / 10;

  const fuelHoursRemaining = fuelBurnRate > 0 ? fuelOnBoard / fuelBurnRate : 0;
  const enduranceH = Math.floor(fuelHoursRemaining);
  const enduranceM = Math.floor((fuelHoursRemaining - enduranceH) * 60);
  const isLowFuelReserve = fuelHoursRemaining < 0.75; // FAA/DGCA 45 min reserve

  // Aerodynamic Stall Speed Estimate: Vs = Vs0 * sqrt(AUW / Wref)
  const baseVs0 = presetKey === "bell-407" ? 0 : 48; // Helicopters have no fixed wing stall
  const estStallSpeed =
    baseVs0 > 0 ? Math.round(baseVs0 * Math.sqrt(Math.max(0.5, auw / 2300)) * speedFactor) : 0;
  const stallMargin = displaySpeed !== null && estStallSpeed > 0 ? displaySpeed - estStallSpeed : null;
  const isStallWarning = stallMargin !== null && stallMargin < 10;

  // Weight-to-Power Ratio
  const weightPowerRatio = ratedPower > 0 ? Math.round((auw / ratedPower) * 10) / 10 : 0;

  // Active Warnings
  const activeAlerts: string[] = [];
  if (isOverspeed) {
    activeAlerts.push(`CRITICAL OVERSPEED: ${displaySpeed} ${speedUnitLabel} exceeds VNE (${displayVne} ${speedUnitLabel})!`);
  }
  if (isOverweight) {
    activeAlerts.push(`AIRCRAFT OVERWEIGHT: AUW (${displayAuw} ${weightUnitLabel}) exceeds MTOW (${displayMtow} ${weightUnitLabel})!`);
  }
  if (isLowFuelReserve) {
    activeAlerts.push(`LOW FUEL RESERVE: ${enduranceH}h ${enduranceM}m remaining (Under 45m safe reserve)!`);
  }
  if (isStallWarning) {
    activeAlerts.push(`STALL WARNING: Ground speed near estimated stall speed (${estStallSpeed} ${speedUnitLabel})!`);
  }

  // Cardinal Heading Helper
  const getCardinal = (deg: number | null): string => {
    if (deg === null) return "—";
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    const idx = Math.round(deg / 22.5) % 16;
    return `${deg}° ${dirs[idx]}`;
  };

  return (
    <div className="fixed inset-0 z-[2500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 select-none animate-in fade-in">
      <div className="w-full max-w-xl max-h-[92dvh] bg-slate-950 border border-border/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-xs text-foreground font-display">
        {/* --- HEADER --- */}
        <div className="flex items-center justify-between px-3.5 py-3 border-b border-border/40 bg-secondary/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-aviation/10 border border-aviation/30 flex items-center justify-center shrink-0">
              <Sliders className="h-4 w-4 text-aviation" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-xs uppercase tracking-wider truncate">
                  Aircraft Parameters
                </h2>
                <span className="text-[10px] bg-aviation/15 border border-aviation/35 text-aviation px-1.5 py-0.2 rounded font-mono font-semibold shrink-0">
                  {presetKey === "bell-407" ? "HELI" : presetKey === "custom" ? "EXP" : "C172"}
                </span>
              </div>
              <div className="text-[10.5px] text-muted-foreground truncate">
                {aircraftModel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {gpsActive ? (
              <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-1 rounded-md">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                GPS LIVE
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2 py-1 rounded-md">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                NO GPS
              </span>
            )}
            <button
              onClick={onClose}
              className="h-8 w-8 flex items-center justify-center rounded-lg bg-secondary/80 hover:bg-secondary text-muted-foreground hover:text-foreground transition"
              title="Close Panel [Esc]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* --- ACTIVE ALERTS BANNER --- */}
        {activeAlerts.length > 0 && (
          <div className="bg-red-950/40 border-b border-red-500/30 px-3.5 py-2 flex items-start gap-2 shrink-0 animate-pulse">
            <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-red-300 font-mono space-y-0.5 leading-snug">
              {activeAlerts.map((a, i) => (
                <div key={i} className="font-semibold">
                  • {a}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* --- ANDROID-FIRST TABS --- */}
        <div className="flex border-b border-border/40 bg-secondary/10 shrink-0 p-1 gap-1">
          <button
            onClick={() => setActiveTab("live")}
            className={`flex-1 py-1.5 px-2 text-center text-xs font-semibold rounded-lg transition ${
              activeTab === "live"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            Live Data (Numbers)
          </button>
          <button
            onClick={() => setActiveTab("perf")}
            className={`flex-1 py-1.5 px-2 text-center text-xs font-semibold rounded-lg transition ${
              activeTab === "perf"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            Performance & Limits
          </button>
          <button
            onClick={() => setActiveTab("config")}
            className={`flex-1 py-1.5 px-2 text-center text-xs font-semibold rounded-lg transition ${
              activeTab === "config"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
            }`}
          >
            Aircraft Specs
          </button>
        </div>

        {/* --- TAB CONTENT BODY --- */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 panel-scroll">
          {/* ================= TAB 1: LIVE DATA (NUMBERS ONLY) ================= */}
          {activeTab === "live" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {/* 1. Ground Speed */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Ground Speed
                  </div>
                  <div className="my-1">
                    <span className={`text-2xl font-bold font-num leading-none ${
                      isOverspeed ? "text-red-400" : "text-foreground"
                    }`}>
                      {displaySpeed !== null ? displaySpeed : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {speedUnitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground flex items-center justify-between">
                    <span>VNE: {displayVne}</span>
                    <span className={`font-semibold ${isOverspeed ? "text-red-400" : "text-emerald-400"}`}>
                      {isOverspeed ? "EXCEEDED" : "NORMAL"}
                    </span>
                  </div>
                </div>

                {/* 2. GPS Altitude */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Altitude MSL
                  </div>
                  <div className="my-1">
                    <span className="text-2xl font-bold font-num text-foreground leading-none">
                      {displayAltitude !== null ? displayAltitude.toLocaleString() : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {heightUnitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    {gpsActive ? "Live GPS sensor" : "Waiting for fix"}
                  </div>
                </div>

                {/* 3. Vertical Speed (VSI) */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Vertical Speed
                  </div>
                  <div className="my-1">
                    <span className={`text-2xl font-bold font-num leading-none ${
                      displayVsi !== null && displayVsi > 100
                        ? "text-emerald-400"
                        : displayVsi !== null && displayVsi < -100
                        ? "text-amber-400"
                        : "text-foreground"
                    }`}>
                      {displayVsi !== null ? (displayVsi > 0 ? `+${displayVsi}` : displayVsi) : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {vsiUnitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    Rate of climb/descent
                  </div>
                </div>

                {/* 4. Track / Heading */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Track / Heading
                  </div>
                  <div className="my-1">
                    <span className="text-2xl font-bold font-num text-foreground leading-none">
                      {heading !== null ? `${heading}°` : "—"}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground truncate">
                    {getCardinal(heading)}
                  </div>
                </div>

                {/* 5. G-Force Accelerometer */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Load Factor
                  </div>
                  <div className="my-1">
                    <span className={`text-2xl font-bold font-num leading-none ${
                      gForce !== null && (gForce > 1.8 || gForce < 0.6)
                        ? "text-amber-400"
                        : "text-foreground"
                    }`}>
                      {gForce !== null ? gForce.toFixed(2) : "1.00"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">G</span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    {gForce !== null ? "Hardware accelerometer" : "Default 1.0G"}
                  </div>
                </div>

                {/* 6. Pitch & Roll */}
                <div className="p-3 rounded-xl bg-card border border-border flex flex-col justify-between">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Pitch & Roll
                  </div>
                  <div className="my-1 flex items-baseline gap-2">
                    <div className="font-num text-sm">
                      <span className="text-muted-foreground text-[10px]">P:</span>{" "}
                      <span className="font-bold text-foreground">{pitch !== null ? `${pitch}°` : "0°"}</span>
                    </div>
                    <div className="font-num text-sm">
                      <span className="text-muted-foreground text-[10px]">R:</span>{" "}
                      <span className="font-bold text-foreground">{roll !== null ? `${roll}°` : "0°"}</span>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    {ahrsActive ? "Device gyro active" : "Level attitude"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: PERFORMANCE & LIMITS ================= */}
          {activeTab === "perf" && (
            <div className="space-y-3">
              {/* Row 1: Structural Weight & Safety Margins */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Weight Loading Card */}
                <div className="p-3.5 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                      Structural Weight Limit
                    </span>
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isOverweight
                        ? "bg-red-500/20 text-red-400 border border-red-500/30"
                        : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    }`}>
                      {weightPercent.toFixed(0)}% MTOW
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <div className="text-lg font-bold font-num text-foreground">
                        {displayAuw} <span className="text-xs text-muted-foreground font-normal">{weightUnitLabel}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">Actual AUW</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold font-num text-muted-foreground">
                        {displayMtow} <span className="text-xs text-muted-foreground font-normal">{weightUnitLabel}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">MTOW Limit</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        isOverweight ? "bg-red-500" : "bg-aviation"
                      }`}
                      style={{ width: `${Math.min(100, weightPercent)}%` }}
                    />
                  </div>

                  <div className="text-[10px] font-mono text-muted-foreground flex justify-between pt-1 border-t border-border/30">
                    <span>Useful payload remaining:</span>
                    <span className="font-semibold text-foreground">{usefulLoadRemaining} {weightUnitLabel}</span>
                  </div>
                </div>

                {/* Fuel Endurance Card */}
                <div className="p-3.5 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                      Fuel Endurance & Reserve
                    </span>
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isLowFuelReserve
                        ? "bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse"
                        : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    }`}>
                      {isLowFuelReserve ? "UNDER 45M" : "RESERVE OK"}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <div className="text-lg font-bold font-num text-foreground">
                        {enduranceH}h {enduranceM}m
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">Flight Endurance</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold font-num text-foreground">
                        {displayFuelOnBoard} <span className="text-xs text-muted-foreground font-normal">{fuelUnitLabel}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">Fuel On Board</div>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        isLowFuelReserve ? "bg-red-500" : "bg-emerald-400"
                      }`}
                      style={{
                        width: `${Math.min(100, (displayFuelOnBoard / Math.max(1, displayFuelCapacity)) * 100)}%`,
                      }}
                    />
                  </div>

                  <div className="text-[10px] font-mono text-muted-foreground flex justify-between pt-1 border-t border-border/30">
                    <span>Cruise Burn Rate:</span>
                    <span className="font-semibold text-foreground">{displayBurnRate} {fuelUnitLabel}/hr</span>
                  </div>
                </div>
              </div>

              {/* Row 2: Aerodynamic Safety Margins */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* VNE Safety Margin */}
                <div className="p-3 rounded-xl bg-card border border-border">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    VNE Margin
                  </div>
                  <div className="my-1">
                    <span className={`text-xl font-bold font-num leading-none ${
                      vneMargin !== null && vneMargin < 15 ? "text-red-400" : "text-foreground"
                    }`}>
                      {vneMargin !== null ? (vneMargin > 0 ? `+${Math.round(vneMargin * speedFactor)}` : Math.round(vneMargin * speedFactor)) : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {speedUnitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    Buffer below redline
                  </div>
                </div>

                {/* Stall Speed & Margin */}
                <div className="p-3 rounded-xl bg-card border border-border">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Stall Margin
                  </div>
                  <div className="my-1">
                    <span className={`text-xl font-bold font-num leading-none ${
                      isStallWarning ? "text-amber-400" : "text-foreground"
                    }`}>
                      {stallMargin !== null && estStallSpeed > 0 ? (stallMargin > 0 ? `+${stallMargin}` : stallMargin) : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {speedUnitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    Vs est: {estStallSpeed > 0 ? `${estStallSpeed} ${speedUnitLabel}` : "N/A (Heli)"}
                  </div>
                </div>

                {/* Power-to-Weight Ratio */}
                <div className="p-3 rounded-xl bg-card border border-border">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Power Loading
                  </div>
                  <div className="my-1">
                    <span className="text-xl font-bold font-num text-foreground leading-none">
                      {weightPowerRatio > 0 ? weightPowerRatio : "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground ml-1">
                      {weightUnitLabel}/HP
                    </span>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    {ratedPower} HP rated power
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: AIRCRAFT SETUP ================= */}
          {activeTab === "config" && (
            <div className="space-y-3">
              {/* Preset Selector */}
              <div className="p-3 rounded-xl bg-card border border-border space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">
                    Aircraft Preset
                  </label>
                  <button
                    onClick={handleReset}
                    className="flex items-center gap-1 text-[10px] text-aviation hover:underline font-mono"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset to C172
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(AIRCRAFT_PRESETS) as Array<keyof typeof AIRCRAFT_PRESETS>).map((key) => (
                    <button
                      key={key}
                      onClick={() => handlePresetChange(key)}
                      className={`py-1.5 px-2 rounded-lg text-center text-xs font-semibold transition border ${
                        presetKey === key
                          ? "bg-aviation/20 border-aviation text-aviation"
                          : "bg-secondary/40 border-border/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {key === "cessna-172" ? "Cessna 172" : key === "bell-407" ? "Bell 407" : "Custom"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Form Grid */}
              <div className="p-3.5 rounded-xl bg-card border border-border space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Model Name */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">Model / Name</label>
                    <input
                      type="text"
                      value={aircraftModel}
                      onChange={(e) => {
                        setAircraftModel(e.target.value);
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* Map Icon */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">Map Symbol</label>
                    <select
                      value={aircraftSymbol}
                      onChange={(e) => {
                        const val = e.target.value as "fixed-wing" | "rotary-wing" | "other";
                        setAircraftSymbol(val);
                        localStorage.setItem("trilok.aircraftSymbol", val);
                      }}
                      className="w-full h-8 px-2 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    >
                      <option value="fixed-wing">✈ Fixed Wing</option>
                      <option value="rotary-wing">🚁 Rotary Wing</option>
                      <option value="other">🧭 Pointer / Other</option>
                    </select>
                  </div>

                  {/* VNE */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      VNE Never Exceed ({speedUnitLabel})
                    </label>
                    <input
                      type="number"
                      value={displayVne}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 100;
                        setVne(Math.round(val / speedFactor));
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* MTOW */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      Max Takeoff Weight MTOW ({weightUnitLabel})
                    </label>
                    <input
                      type="number"
                      value={displayMtow}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 1000;
                        setMtow(Math.round(val / weightFactor));
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* Actual AUW */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      Actual Loaded AUW ({weightUnitLabel})
                    </label>
                    <input
                      type="number"
                      value={displayAuw}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 500;
                        setAuw(Math.round(val / weightFactor));
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* Fuel On Board */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      Fuel on Board ({fuelUnitLabel})
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={displayFuelOnBoard}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setFuelOnBoard(Math.round((val / fuelFactor) * 10) / 10);
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* Fuel Burn Rate */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      Cruise Fuel Burn ({fuelUnitLabel}/hr)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={displayBurnRate}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 1;
                        setFuelBurnRate(Math.round((val / fuelFactor) * 10) / 10);
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>

                  {/* Rated Power */}
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-mono text-muted-foreground">
                      Rated Power (HP)
                    </label>
                    <input
                      type="number"
                      value={ratedPower}
                      onChange={(e) => {
                        setRatedPower(parseInt(e.target.value) || 100);
                        setPresetKey("custom");
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground focus:outline-none focus:border-aviation"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* --- FOOTER --- */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-t border-border/40 bg-secondary/20 shrink-0">
          <span className="text-[10.5px] text-muted-foreground font-mono">
            {presetKey === "bell-407" ? "Rotorcraft Performance" : "Fixed-Wing Safety Specs"}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-aviation hover:bg-aviation/90 text-slate-950 font-bold text-xs transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
