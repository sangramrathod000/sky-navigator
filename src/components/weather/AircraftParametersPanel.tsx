"use client";

import React, { useState, useEffect, useRef } from "react";
import { Sliders, Eye, EyeOff, Compass, Plane, AlertTriangle, Mountain, RotateCcw, Maximize2, Minimize2, Smartphone, Signal, Info, Fuel, Gauge, Weight, Settings, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";

interface AircraftPreset {
  name: string;
  vne: number;
  mtow: number;
  auw: number;
  fuelCapacity: number;
  fuelBurnRate: number;
  ratedPower: number;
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
  const [activeView, setActiveView] = useState<"instruments" | "performance" | "aircraft">("instruments");
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [activeView]);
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

  // --- 2. LIVE FLIGHT PARAMETERS (REAL HARDWARE SENSORS ONLY) ---
  const [pitch, setPitch] = useState<number | null>(null); // degrees
  const [roll, setRoll] = useState<number | null>(null); // degrees
  const [speed, setSpeed] = useState<number | null>(null); // knots
  const [altitude, setAltitude] = useState<number | null>(null); // feet
  const [vsi, setVsi] = useState<number | null>(null); // ft/min (vertical speed)
  const [heading, setHeading] = useState<number | null>(null); // Heading degrees
  const [power, setPower] = useState<number>(75); // throttle / engine power %
  const [gForce, setGForce] = useState<number | null>(null); // G-forces active

  // --- 3. DYNAMIC AIRCRAFT STATE ---
  const [fuelRemaining, setFuelRemaining] = useState<number>(42); // current gallons remaining
  const [terrainMode, setTerrainMode] = useState<boolean>(true); // Terrain awareness
  const [iosPermissionNeeded, setIosPermissionNeeded] = useState<boolean>(false);
  const [iosPermissionGranted, setIosPermissionGranted] = useState<boolean>(false);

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
      setFuelRemaining(Math.round(preset.fuelCapacity * 0.85 * 10) / 10);

      const sym = key === "bell-407" ? "rotary-wing" : "fixed-wing";
      setAircraftSymbol(sym);
      localStorage.setItem("trilok.aircraftSymbol", sym);
    }
  };

  // Initialize fuel remaining to 85% of capacity on load or capacity change
  useEffect(() => {
    setFuelRemaining(Math.round(fuelCapacity * 0.85 * 10) / 10);
  }, [fuelCapacity]);

  // Fuel consumption calculation (time-based totalizer using throttle)
  useEffect(() => {
    const interval = setInterval(() => {
      setFuelRemaining((prevFuel) => {
        if (prevFuel <= 0) return 0;
        const burnRateMultiplier = power / 75;
        const fuelBurnedPerSec = (fuelBurnRate * burnRateMultiplier) / 3600;
        // 12x speedup to make fuel consumption visible for testing
        const simulationSpeedup = 12;
        const newFuel = prevFuel - (fuelBurnedPerSec * simulationSpeedup);
        return Math.max(0, Math.round(newFuel * 100) / 100);
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [fuelBurnRate, power]);

  // Check if iOS/Safari requires explicit orientation sensor permissions
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof DeviceOrientationEvent !== "undefined" &&
      // @ts-ignore
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      setIosPermissionNeeded(true);
    }
  }, []);

  // Automatic orientation, accelerometer motion, and GPS sensor registration
  useEffect(() => {
    // 1. Device Orientation (Attitude & Gyro Heading)
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      let p = 0;
      let r = 0;
      let h = e.alpha || 0;

      const isLandscape = typeof window !== "undefined" && window.innerWidth > window.innerHeight;

      if (isLandscape) {
        p = e.gamma ? -e.gamma : 0;
        r = e.beta ? e.beta : 0;
      } else {
        p = e.beta ? e.beta - 45 : 0;
        r = e.gamma ? e.gamma : 0;
      }

      setPitch(Math.max(-25, Math.min(25, p)));
      setRoll(Math.max(-50, Math.min(50, r)));
      if (e.alpha !== null) {
        setHeading(Math.round(h));
      }
    };

    // 2. Accelerometer Device Motion (G-Force calculation)
    const handleMotion = (e: DeviceMotionEvent) => {
      if (e.accelerationIncludingGravity) {
        const { x, y, z } = e.accelerationIncludingGravity;
        if (x !== null && y !== null && z !== null) {
          const g = Math.sqrt(x * x + y * y + z * z) / 9.80665;
          setGForce(Math.round(g * 100) / 100);
        }
      }
    };

    // Register orientation/motion listeners if permission is not required or has already been granted
    const registerAhrs = () => {
      window.addEventListener("deviceorientation", handleOrientation);
      window.addEventListener("devicemotion", handleMotion);
    };

    const requiresRequest =
      typeof window !== "undefined" &&
      typeof DeviceOrientationEvent !== "undefined" &&
      // @ts-ignore
      typeof DeviceOrientationEvent.requestPermission === "function";

    if (requiresRequest) {
      if (iosPermissionGranted) {
        registerAhrs();
      }
    } else {
      registerAhrs();
    }

    // 3. Geolocation Watch (GPS Speed, Altitude, and VSI rate calculation)
    let watchId: number | null = null;
    let lastAlt: number | null = null;
    let lastTime: number | null = null;

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const coords = pos.coords;
          
          if (coords.speed !== null && coords.speed !== undefined && !isNaN(coords.speed)) {
            setSpeed(Math.round(coords.speed * 1.94384));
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
        (err) => console.warn("Live GPS Sensor warning", err),
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 5000 }
      );
    }

    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
      window.removeEventListener("devicemotion", handleMotion);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [iosPermissionGranted]);

  const handleRequestIosPermission = async () => {
    if (
      typeof window !== "undefined" &&
      typeof DeviceOrientationEvent !== "undefined" &&
      // @ts-ignore
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      try {
        // @ts-ignore
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission === "granted") {
          setIosPermissionGranted(true);
          setIosPermissionNeeded(false);
        } else {
          alert("Orientation sensor permission was denied.");
        }
      } catch (e) {
        console.error("iOS sensors permission error", e);
        alert("Failed to get orientation permissions: " + e);
      }
    }
  };

  const handleReset = () => {
    setPresetKey("cessna-172");
    const preset = AIRCRAFT_PRESETS["cessna-172"];
    setAircraftModel(preset.name);
    setVne(preset.vne);
    setMtow(preset.mtow);
    setAuw(preset.auw);
    setFuelCapacity(preset.fuelCapacity);
    setFuelBurnRate(preset.fuelBurnRate);
    setRatedPower(preset.ratedPower);
    setFuelRemaining(Math.round(preset.fuelCapacity * 0.85 * 10) / 10);
    setAircraftSymbol("fixed-wing");
    localStorage.setItem("trilok.aircraftSymbol", "fixed-wing");
    setPower(75);
  };

  // --- 4. PERFORMANCE MATHEMATICAL CALCULATIONS & ADVISORIES ---
  const terrainHeight = 2400; // feet
  const clearance = altitude !== null ? altitude - terrainHeight : 0;
  const terrainWarning = altitude !== null && clearance < 1000;

  // VNE Redline Marker logic
  const vneWarning = speed !== null && speed >= vne;

  // Weight limits warnings
  const weightWarning = auw > mtow;
  const weightPercent = (auw / mtow) * 100;

  // Fuel depletion calculation
  const currentFuelBurnRate = (fuelBurnRate * (power / 75));
  const fuelHoursRemaining = currentFuelBurnRate > 0.1 ? fuelRemaining / currentFuelBurnRate : 99;
  const fuelHours = Math.floor(fuelHoursRemaining);
  const fuelMinutes = Math.floor((fuelHoursRemaining - fuelHours) * 60);
  const fuelPercent = (fuelRemaining / fuelCapacity) * 100;
  // Low fuel alert: under 15% capacity or under 45 minutes of cruise flight
  const lowFuelWarning = fuelPercent < 15 || fuelHoursRemaining < 0.75; 

  // Power margins
  // Available thrust factor based on air density (altitude) and weight load ratio
  const altitudeDensityLoss = ((altitude ?? 0) / 10000) * 8; // loses 8% power per 10k feet (naturally aspirated)
  const actualPowerHP = Math.round(ratedPower * (power / 100) * (1 - altitudeDensityLoss / 100));
  const weightPowerRatio = auw / actualPowerHP; // lbs per HP
  
  // Power Warning: High weight-to-power ratio or low throttle on high weight
  const weightRatio = auw / mtow;
  const minSafeThrottle = Math.max(45, Math.round(weightRatio * 65));
  const auwPowerWarning = vsi !== null && power < minSafeThrottle && vsi > -100;
  
  const lowPowerWarning = auwPowerWarning;
  const powerThrustDeficit = vsi !== null && weightPowerRatio > 18 && vsi < 100;

  // --- Dynamic Measurement Units Conversions ---
  const speedUnitLabel = units.speed === "kmh" ? "KM/H" : units.speed === "mph" ? "MPH" : "KTS";
  const speedFactor = units.speed === "kmh" ? 1.852 : units.speed === "mph" ? 1.15078 : 1;
  const displaySpeed = speed !== null ? Math.round(speed * speedFactor) : 0;
  const displayVne = Math.round(vne * speedFactor);

  const heightUnitLabel = units.height === "m" ? "M" : "FT";
  const heightFactor = units.height === "m" ? 0.3048 : 1;
  const displayAltitude = altitude !== null ? Math.round(altitude * heightFactor) : 0;
  const displayClearance = altitude !== null ? Math.round(clearance * heightFactor) : 0;
  const displayVsi = vsi !== null ? vsi * (units.height === "m" ? 0.00508 : 1) : 0; // 1 fpm = 0.00508 m/s
  const vsiUnitLabel = units.height === "m" ? "M/S" : "FPM";

  const weightUnitLabel = units.weight === "kg" ? "KG" : "LBS";
  const weightFactor = units.weight === "kg" ? 0.453592 : 1;
  const displayAuw = Math.round(auw * weightFactor);
  const displayMtow = Math.round(mtow * weightFactor);

  const fuelUnitLabel = units.fuel === "ltr" ? "L" : units.fuel === "kg" ? "KG" : "GAL";
  const fuelFactor = units.fuel === "ltr" ? 3.78541 : units.fuel === "kg" ? 2.72 : 1;
  const displayFuelRemaining = fuelRemaining * fuelFactor;
  const displayFuelCapacity = fuelCapacity * fuelFactor;
  const displayFuelBurnRate = currentFuelBurnRate * fuelFactor;

  // Warnings collection
  const warningsList: Array<{ type: "warn" | "danger"; msg: string }> = [];
  if (vneWarning) {
    warningsList.push({ type: "danger", msg: `CRITICAL VNE EXCEEDED: Flying at ${displaySpeed} ${speedUnitLabel} (>= VNE Limit ${displayVne} ${speedUnitLabel}) — RETARD THROTTLE IMMEDIATELY TO AVOID DANGEROUS STRUCTURAL FLUTTER & WING FAILURE!` });
  }
  if (weightWarning) {
    warningsList.push({ type: "danger", msg: `LIMIT EXCEEDED: AIRCRAFT OVERWEIGHT (AUW ${displayAuw} ${weightUnitLabel} > MTOW ${displayMtow} ${weightUnitLabel}) — Severe aerodynamic degradation, high stall speed, and potential structural failure!` });
  }
  if (lowFuelWarning) {
    warningsList.push({
      type: "danger",
      msg: `LOW FUEL ADVISORY: Only ${displayFuelRemaining.toFixed(1)} ${fuelUnitLabel} remaining (${Math.round(fuelPercent)}%). Flight endurance left: ${fuelHours}h ${fuelMinutes}m. Under safe FAA reserve threshold (45 mins)! DIVERT IMMEDIATELY!`
    });
  }
  if (terrainWarning) {
    warningsList.push({ type: "danger", msg: `TERRAIN WARN: CLEARANCE BELOW 1000 FT AGL (${displayClearance} ${heightUnitLabel}). INITIATE IMMEDIATE CLIMB.` });
  }
  if (auwPowerWarning) {
    if (weightWarning) {
      warningsList.push({
        type: "danger",
        msg: `CRITICAL POWER UNDER-THRUST: Aircraft is overweight (AUW ${displayAuw} ${weightUnitLabel}) and throttle is too low (${power}%). Recommended minimum power for overweight takeoff/climb is ${minSafeThrottle}%. INCREASE POWER TO MAX!`
      });
    } else {
      warningsList.push({
        type: "warn",
        msg: `LOW POWER WARNING: Low throttle (${power}%) for heavy aircraft payload (AUW ${displayAuw} ${weightUnitLabel}, ${weightPercent.toFixed(0)}% MTOW). Recommended safe power setting is >= ${minSafeThrottle}% to maintain flight stability.`
      });
    }
  }
  if (powerThrustDeficit && !vneWarning && !weightWarning && !auwPowerWarning) {
    warningsList.push({ type: "warn", msg: `CLIMB PERFORMANCE LIMITED: High density altitude and load ratio — monitor vertical speed closely.` });
  }
  if (gForce !== null && gForce > 2.0) {
    warningsList.push({ type: "warn", msg: `HIGH G-LOAD ADVISORY: Pulling ${gForce.toFixed(2)} Gs. Structural loading heightened.` });
  }
  if (gForce !== null && gForce < 0.5) {
    warningsList.push({ type: "warn", msg: `LOW G-LOAD WARNING: Negative G-load (${gForce.toFixed(2)} Gs). Avoid rapid cyclic stick deflections.` });
  }

  // Soothing aviation colors
  const primaryInstrumentColor = vneWarning ? "var(--severe)" : "var(--aviation)";

  return (
    <div role="dialog" aria-modal="true" aria-label="Aircraft parameters" className="aircraft-parameters fixed inset-0 z-[2500] h-[100dvh] w-full bg-background text-foreground flex flex-col overflow-hidden font-display">
      <header className="aircraft-panel-header shrink-0 border-b border-border bg-panel px-4 py-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-base font-semibold"><Plane className="h-5 w-5 shrink-0 text-aviation" />Aircraft parameters</h1>
            <div className="aircraft-panel-meta mt-1 grid min-w-0 gap-1 text-xs">
              <p className="min-w-0 truncate text-muted-foreground" title={aircraftModel}>{aircraftModel}</p>
              <span className={`flex min-w-0 items-center gap-1.5 ${pitch !== null || speed !== null ? "text-india-green" : "text-muted-foreground"}`}><Signal className="h-3.5 w-3.5 shrink-0" />{pitch !== null || speed !== null ? "Sensors online" : "Waiting for sensor data"}</span>
            </div>
          </div>
          <div className="flex shrink-0">
            <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={handleReset} aria-label="Reset aircraft configuration" title="Reset aircraft configuration"><RotateCcw /></Button>
            <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={onClose} aria-label="Close aircraft parameters" title="Close aircraft parameters"><X /></Button>
          </div>
        </div>
        {iosPermissionNeeded && <Button onClick={handleRequestIosPermission} className="mt-2 h-11"><Smartphone />Enable sensors</Button>}
        <div role="tablist" aria-label="Aircraft parameter views" className="mt-2 grid grid-cols-3 gap-1">
          {([
            { id: "instruments", label: "Instruments", icon: Compass },
            { id: "performance", label: "Performance", icon: Gauge },
            { id: "aircraft", label: "Aircraft", icon: Settings },
          ] as const).map(({ id, label, icon: Icon }) => (
            <Button key={id} id={`aircraft-tab-${id}`} role="tab" aria-selected={activeView === id} aria-controls={`aircraft-view-${id}`} variant={activeView === id ? "secondary" : "ghost"} onClick={() => setActiveView(id)} className={`h-11 min-w-0 gap-1 px-1 text-xs ${activeView === id ? "text-aviation" : "text-muted-foreground"}`}><Icon className="aircraft-tab-icon h-3.5 w-3.5 shrink-0" />{label}</Button>
          ))}
        </div>
      </header>
      <div ref={bodyRef} className="aircraft-panel-body flex-1 min-h-0 overflow-y-auto overscroll-contain panel-scroll px-3 py-3 sm:px-6">
      {/* 2. DYNAMIC BROADCAST WARNING BAR */}
      {warningsList.length > 0 && (
        <div className="mt-3 bg-destructive/20 border border-destructive/20 rounded-lg p-2.5 flex items-start gap-2.5 shrink-0 motion-safe:animate-pulse">
          <AlertTriangle className="h-4.5 w-4.5 text-destructive shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 text-xs text-destructive font-mono space-y-1 leading-normal">
            {warningsList.map((warn, i) => (
              <div key={i} className={`flex items-center gap-1.5 ${warn.type === "danger" ? "text-destructive font-bold" : "text-warning"}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                {warn.msg}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. MAIN DASHBOARD: 3-COLUMN AVIONICS LAYOUT */}
      <div className="mx-auto w-full max-w-[1100px]">
        
        {/* ================== COLUMN A: THE PRIMARY FLIGHT DISPLAY (PFD) ================== */}
        <div id="aircraft-view-instruments" role="tabpanel" aria-labelledby="aircraft-tab-instruments" hidden={activeView !== "instruments"} className={activeView === "instruments" ? "mx-auto flex max-w-[600px] flex-col gap-3" : "hidden"}>
          
          {/* Glass PFD Panel Frame */}
          <div className="aircraft-primary-display relative h-[310px] rounded-lg border border-border/60 bg-background overflow-hidden shadow-inner flex shrink-0">
                     {/* A.1 Artificial Horizon (Attitude Indicator) - Sky & Ground */}
            <div className="absolute inset-0 z-0 overflow-hidden flex items-center justify-center pointer-events-none">
              <div
                className="absolute w-[800px] h-[800px] transition-transform duration-100 ease-out"
                style={{
                  transform: `rotate(${-(roll ?? 0)}deg) translateY(${(pitch ?? 0) * 3.4}px)`,
                }}
              >
                {/* Sky */}
                <div className="h-[400px] bg-aviation/30" />
                {/* Horizon */}
                <div className="h-0.5 bg-foreground/70 w-full" />
                {/* Ground */}
                <div className="h-[400px] bg-india-green/20" />
 
                {/* Pitch Ladder */}
                <div className="absolute inset-0 flex flex-col justify-center items-center text-foreground/50 text-[8px] font-mono select-none pointer-events-none">
                  {[-20, -10, 10, 20].map((deg) => {
                    const offset = -deg * 3.4;
                    return (
                      <div
                        key={deg}
                        className="absolute flex items-center justify-center gap-3 w-28"
                        style={{ transform: `translateY(${offset}px)` }}
                      >
                        <span className="w-4 text-right">{deg}</span>
                        <div className="w-16 h-[1px] bg-foreground/30 relative">
                          <div className="absolute top-0 left-0 w-2.5 h-1 border-l border-t border-foreground/50" />
                          <div className="absolute top-0 right-0 w-2.5 h-1 border-r border-t border-foreground/50" />
                        </div>
                        <span className="w-4 text-left">{deg}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* A.1.FAIL AHRS FAIL OVERLAY */}
            {(pitch === null || roll === null) && (
              <div className="absolute inset-y-0 left-13 right-16 z-15 bg-background/95 flex flex-col items-center justify-center border-x border-foreground/5">
                <svg className="absolute inset-0 w-full h-full text-destructive/80 pointer-events-none" preserveAspectRatio="none">
                  <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="2.5" />
                  <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="2.5" />
                </svg>
                <div className="z-10 bg-background border border-destructive text-destructive font-bold font-mono px-3 py-1 rounded shadow-lg uppercase tracking-normal text-[11px] motion-safe:animate-pulse">
                  AHRS FAIL
                </div>
              </div>
            )}
 
            {/* A.2 Stationary Aircraft Indicator wingbars overlay */}
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              {/* Roll angle arc ticks */}
              <svg width="280" height="280" viewBox="0 0 220 220" className="absolute text-foreground/20">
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
              <div className={`relative h-6 flex items-center justify-between filter  transition-all w-36`}>
                <div className="w-14 h-1.5 bg-warning rounded-full relative">
                  <div className="absolute right-0 bottom-[-3px] w-2 h-4 bg-warning rounded" />
                </div>
                <div className="w-3 h-3 bg-warning rounded-full border border-background/50" />
                <div className="w-14 h-1.5 bg-warning rounded-full relative">
                  <div className="absolute left-0 bottom-[-3px] w-2 h-4 bg-warning rounded" />
                </div>
              </div>
            </div>
 
            {/* A.3 Airspeed Ribbon (Left) - with VNE marker */}
            <div className="absolute top-0 left-0 bottom-0 w-13 z-20 bg-background/80 border-r border-foreground/10 backdrop-blur-[1.5px] flex flex-col justify-center items-center text-foreground text-[9px] font-mono">
              {/* VNE exceeded flashing warning background */}
              {vneWarning && <div className="absolute inset-0 bg-destructive/10 z-0 motion-safe:animate-pulse pointer-events-none" />}
              {/* Speed Pointer */}
              <div className={`absolute left-0 right-1 h-6.5 bg-background border-y border-r flex items-center justify-end px-1.5 z-30 filter  ${vneWarning ? "border-destructive" : "border-aviation/85"}`}>
                <span className={`font-bold font-num text-[11px] ${vneWarning ? "text-destructive motion-safe:animate-pulse" : "text-aviation"}`}>{speed !== null ? displaySpeed : "—"}</span>
              </div>
              {/* Ribbon Tape */}
              <div
                className="absolute flex flex-col items-end w-full pr-1.5 transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateY(${((speed ?? 120) - 120) * 0.75}px)` }}
              >
                {[220, 200, 180, 160, 140, 120, 100, 80, 60, 40].map((s) => {
                  const isOverVne = s >= vne;
                  return (
                    <div key={s} className="h-[30px] flex items-center justify-end gap-1.5 w-full relative">
                      {/* VNE Redline Side Stripe */}
                      {isOverVne && <div className="absolute right-0 top-0 bottom-0 w-1 bg-destructive" />}
                      <div className="w-1.5 h-[1px] bg-foreground/40" />
                      <span className={`${isOverVne ? "text-destructive font-bold" : s < 65 ? "text-warning" : "text-foreground/60"}`}>
                        {Math.round(s * speedFactor)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="absolute top-1.5 left-1 text-[7px] text-foreground/40 font-semibold tracking-normal">
                ASI ({speedUnitLabel})
              </div>
              {/* Dynamic VNE Label Indicator */}
              <div className="absolute bottom-1.5 left-1 text-[8.5px] font-bold text-destructive font-mono">
                VNE {displayVne}
              </div>

              {/* Speed ADC Fail Overlay */}
              {speed === null && (
                <div className="absolute inset-0 z-40 bg-background/95 flex flex-col items-center justify-center p-1 text-center">
                  <svg className="absolute inset-0 w-full h-full text-destructive/70" preserveAspectRatio="none">
                    <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                    <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <div className="z-10 bg-background border border-destructive text-destructive font-bold font-mono px-1 py-0.5 rounded text-[8px] uppercase tracking-normal motion-safe:animate-pulse">
                    ADC FAIL
                  </div>
                </div>
              )}
            </div>
 
            {/* A.4 Altitude Ribbon (Right) */}
            <div className="absolute top-0 right-0 bottom-0 w-16 z-20 bg-background/80 border-l border-foreground/10 backdrop-blur-[1.5px] flex flex-col justify-center items-center text-foreground text-[9px] font-mono">
              <div className="absolute right-0 left-1 h-6.5 bg-background border-y border-l border-aviation/85 flex items-center justify-start px-2 z-30 filter ">
                <span className="font-bold text-aviation font-num text-[10px]">{altitude !== null ? displayAltitude : "—"}</span>
              </div>
              <div
                className="absolute flex flex-col items-start w-full pl-1.5 transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateY(${((altitude ?? 5000) - 5000) * 0.03}px)` }}
              >
                {[7000, 6500, 6000, 5500, 5000, 4500, 4000, 3500, 3000, 2500, 2000].map((alt) => (
                  <div key={alt} className="h-[30px] flex items-center gap-1.5 w-full">
                    <div className="w-1.5 h-[1px] bg-foreground/40" />
                    <span className="text-foreground/60 font-num">{Math.round(alt * heightFactor)}</span>
                  </div>
                ))}
              </div>
              <div className="absolute top-1.5 right-1.5 text-[7px] text-foreground/40 font-semibold tracking-normal">
                ALT ({heightUnitLabel})
              </div>

              {/* Altitude ADC Fail Overlay */}
              {altitude === null && (
                <div className="absolute inset-0 z-40 bg-background/95 flex flex-col items-center justify-center p-1 text-center">
                  <svg className="absolute inset-0 w-full h-full text-destructive/70" preserveAspectRatio="none">
                    <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                    <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <div className="z-10 bg-background border border-destructive text-destructive font-bold font-mono px-1 py-0.5 rounded text-[8px] uppercase tracking-normal motion-safe:animate-pulse">
                    ADC FAIL
                  </div>
                </div>
              )}
            </div>
 
            {/* A.5 Compass Strip (Top) */}
            <div className="absolute top-0 left-13 right-16 h-5.5 z-20 bg-background/85 border-b border-foreground/10 backdrop-blur-[1px] flex items-center justify-center text-foreground text-[9px] font-mono overflow-hidden">
              <div className="absolute top-0 bottom-0 w-0.5 bg-aviation/85 z-30 filter " />
              <div className="absolute top-0.5 bg-background border border-aviation/30 px-1 rounded text-[8px] font-bold text-aviation z-30 font-num">
                {heading !== null ? `${Math.round(heading)}°` : "—"}
              </div>
              <div
                className="absolute flex transition-transform duration-100 ease-out select-none"
                style={{ transform: `translateX(${((heading ?? 240) - 240) * 0.9}px)` }}
              >
                {[180, 210, 240, 270, 300, 330, 360].map((deg) => {
                  const val = deg === 360 ? "N" : deg === 180 ? "S" : deg === 270 ? "W" : deg;
                  return (
                    <div key={deg} className="w-[54px] flex flex-col items-center shrink-0">
                      <span className="font-semibold text-foreground/70">{val}</span>
                      <div className="w-[1px] h-1.5 bg-foreground/30 mt-0.5" />
                    </div>
                  );
                })}
              </div>

              {/* Heading Fail Overlay */}
              {heading === null && (
                <div className="absolute inset-0 z-40 bg-background/95 flex items-center justify-center">
                  <svg className="absolute inset-0 w-full h-full text-destructive/70" preserveAspectRatio="none">
                    <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                    <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <div className="z-10 text-destructive font-bold font-mono text-[8.5px] tracking-normal uppercase motion-safe:animate-pulse">
                    HDG FAIL
                  </div>
                </div>
              )}
            </div>
 
            {/* A.6 VSI tape needle */}
            <div className="absolute right-16 top-5 bottom-0 w-3.5 z-20 bg-background/50 flex flex-col justify-between items-center text-[7px] font-mono text-foreground/40">
              <div className="text-india-green/60 font-semibold">▲</div>
              <div
                className={`absolute left-0 right-0 h-1.5 transition-all duration-150 rounded ${
                  vsi !== null && vsi > 100
                    ? "bg-india-green/80 "
                    : vsi !== null && vsi < -100
                    ? "bg-warning/80 "
                    : "bg-foreground/30"
                }`}
                style={{
                  top: `calc(50% - 3px - ${((vsi ?? 0) / 2000) * 90}px)`,
                }}
              />
              <div className="text-warning/60 font-semibold">▼</div>

              {vsi === null && (
                <div className="absolute inset-0 z-40 bg-background/95 flex items-center justify-center text-destructive font-bold text-[8px] motion-safe:animate-pulse">
                  ❌
                </div>
              )}
            </div>
 
            {/* A.7 G-Force Scale (Left Overlay overlay) */}
            <div className="absolute left-13 top-5 bottom-0 w-3.5 z-20 bg-background/50 flex flex-col justify-between items-center text-[7.5px] font-mono text-foreground/40">
              <span>2.5G</span>
              <div
                className={`absolute left-0.5 right-0.5 h-1.5 rounded transition-all duration-200 ${
                  gForce !== null && gForce > 1.4 ? "bg-warning" : gForce !== null && gForce < 0.6 ? "bg-destructive" : "bg-aviation"
                }`}
                style={{
                  top: `calc(50% - 3px - ${((gForce ?? 1.0) - 1.0) * 45}px)`,
                }}
              />
              <span>0.5G</span>

              {gForce === null && (
                <div className="absolute inset-0 z-40 bg-background/95 flex items-center justify-center text-destructive font-bold text-[8px] motion-safe:animate-pulse">
                  ❌
                </div>
              )}
            </div>
          </div>
 
          {/* G-Force Panel and Rate of climb details */}
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-lg border border-border bg-card p-3 flex flex-col justify-between shadow-sm">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-aviation" />
                VSI ({vsiUnitLabel})
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                {vsi !== null ? (
                  <>
                    <span className={`text-lg font-bold font-num ${vsi > 50 ? "text-india-green" : vsi < -50 ? "text-warning" : "text-foreground"}`}>
                      {vsi > 50 ? "+" : ""}{displayVsi.toFixed(units.height === "m" ? 1 : 0)}
                    </span>
                    <span className="text-[9px] text-muted-foreground">{vsiUnitLabel}</span>
                  </>
                ) : (
                  <span className="text-xs font-bold text-destructive flex items-center gap-1">❌ ADC FAIL</span>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3 flex flex-col justify-between shadow-sm">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center gap-1.5">
                <Signal className="h-3.5 w-3.5 text-aviation" />
                Accelerometer (G-Load)
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                {gForce !== null ? (
                  <>
                    <span className={`text-lg font-bold font-num ${gForce > 1.6 || gForce < 0.6 ? "text-warning motion-safe:animate-pulse" : "text-foreground"}`}>
                      {gForce.toFixed(2)}
                    </span>
                    <span className="text-[9px] text-muted-foreground">G</span>
                  </>
                ) : (
                  <span className="text-xs font-bold text-destructive flex items-center gap-1">❌ G FAIL</span>
                )}
              </div>
            </div>
          </div>
 
          {/* Mini-Terrain awareness box */}
          {terrainMode && (
            <div className="rounded-lg border border-border bg-card/40 p-3.5 space-y-2.5 shadow-sm relative overflow-hidden flex-1 min-h-[100px]">
              <div className="flex items-center justify-between text-[10px] font-semibold text-muted-foreground uppercase tracking-normal">
                <span className="flex items-center gap-1.5">
                  <Mountain className="h-3.5 w-3.5 text-aviation" />
                  Egpws Terrain Scanner
                </span>
                <span className={`text-[8.5px] font-bold px-2 py-0.5 rounded ${altitude === null ? "bg-destructive/15 text-destructive border border-destructive" : terrainWarning ? "bg-destructive/20 text-destructive border border-destructive/30 motion-safe:animate-pulse" : "bg-india-green/20 text-india-green border border-india-green/30"}`}>
                  {altitude === null ? "FAIL" : terrainWarning ? "PULL UP" : "TERR OK"}
                </span>
              </div>
              <div className="relative h-16 bg-background/60 rounded-lg overflow-hidden border border-border/30">
                <svg width="100%" height="100%" viewBox="0 0 300 80" className="absolute inset-0">
                  <defs>
                    <linearGradient id="mGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={altitude === null ? "var(--background)" : terrainWarning ? "var(--destructive)" : "var(--india-green)"} stopOpacity="0.8" />
                      <stop offset="100%" stopColor="var(--background)" stopOpacity="0.9" />
                    </linearGradient>
                  </defs>
                  <polygon points="150,20 80,80 220,80" fill="var(--accent)" />
                  {altitude !== null && (
                    <path d="M 0 80 Q 50 62 90 70 T 180 45 T 260 72 T 300 65 L 300 80 L 0 80" fill="url(#mGrad)" stroke={terrainWarning ? "var(--destructive)" : "var(--india-green)"} strokeWidth="1.5" />
                  )}
                  <line x1="0" y1="28" x2="300" y2="28" stroke="var(--aviation)" strokeWidth="0.8" strokeDasharray="3,3" opacity="0.3" />
                  {roll !== null && (
                    <g transform={`translate(150, 20) rotate(${roll})`}>
                      <circle r="3.5" fill="var(--foreground)" stroke="var(--aviation)" strokeWidth="1" />
                      <line x1="-8" y1="0" x2="8" y2="0" stroke="var(--aviation)" strokeWidth="1.2" />
                    </g>
                  )}
                </svg>
                <div className="absolute bottom-1 left-2 text-[8px] text-foreground/30 font-mono">
                  AGL: {altitude !== null ? `${displayClearance} ${heightUnitLabel}` : "❌"}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ================== COLUMN B: ENGINE INDICATION SYSTEM (EIS) & ADVISORY ================== */}
        <div id="aircraft-view-performance" role="tabpanel" aria-labelledby="aircraft-tab-performance" hidden={activeView !== "performance"} className={activeView === "performance" ? "flex flex-col gap-3" : "hidden"}>
          
          <h2 className="text-xs uppercase tracking-normal text-muted-foreground font-semibold flex items-center gap-1.5 border-b border-border/40 pb-2">
            <Gauge className="h-4 w-4 text-aviation motion-safe:animate-pulse" />
            Engine Indication System (EIS) & Power Performance
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 shrink-0">
            {/* L & R FUEL TANK GAUGES */}
            <div className="rounded-lg border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Fuel className="h-4 w-4 text-aviation motion-safe:animate-pulse" />
                  Avionics Fuel Quantity ({fuelUnitLabel})
                </span>
                {lowFuelWarning && (
                  <span className="text-[8px] font-bold text-destructive bg-destructive/10 border border-destructive/30 px-1.5 py-0.5 rounded motion-safe:animate-pulse">
                    ● FUEL LOW
                  </span>
                )}
              </div>

              {/* Vertical Fuel Bars */}
              <div className="flex gap-4 items-end justify-center h-20 my-3.5 relative">
                {/* Left Tank */}
                <div className="flex flex-col items-center">
                  <div className="relative w-7 h-16 bg-background border border-border/40 rounded-md overflow-hidden flex items-end">
                    <div
                      className={`w-full transition-all duration-300 rounded-b-md ${lowFuelWarning ? "bg-destructive/80 motion-safe:animate-pulse " : "bg-india-green/80"}`}
                      style={{ height: `${fuelPercent}%` }}
                    />
                  </div>
                  <span className="text-[8.5px] font-bold text-muted-foreground font-mono mt-1">L TANK</span>
                </div>

                {/* Right Tank */}
                <div className="flex flex-col items-center">
                  <div className="relative w-7 h-16 bg-background border border-border/40 rounded-md overflow-hidden flex items-end">
                    <div
                      className={`w-full transition-all duration-300 rounded-b-md ${lowFuelWarning ? "bg-destructive/80 motion-safe:animate-pulse " : "bg-india-green/80"}`}
                      style={{ height: `${fuelPercent}%` }}
                    />
                  </div>
                  <span className="text-[8.5px] font-bold text-muted-foreground font-mono mt-1">R TANK</span>
                </div>

                {/* Fuel digits */}
                <div className="text-right flex flex-col justify-center ml-2">
                  <div className={`text-xl font-bold font-num leading-none ${lowFuelWarning ? "text-destructive" : "text-foreground"}`}>
                    {displayFuelRemaining.toFixed(1)}
                  </div>
                  <span className="text-[9.5px] text-muted-foreground mt-1">{fuelUnitLabel} REM</span>
                  <span className="text-[8.5px] text-muted-foreground font-mono font-medium">({Math.round(fuelPercent)}%)</span>
                </div>
              </div>

              {lowFuelWarning ? (
                <div className="text-[8px] text-destructive bg-destructive/20 border border-destructive/20 rounded p-1 text-center font-bold font-mono motion-safe:animate-pulse">
                  CRITICAL: FUEL UNDER SAFETY RESERVE!
                </div>
              ) : (
                <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                  <span>Burn: <b className="text-foreground font-num">{displayFuelBurnRate.toFixed(1)} {fuelUnitLabel}/H</b></span>
                  <span>Endur: <b className="text-foreground font-num">{fuelHours}h {fuelMinutes}m</b></span>
                </div>
              )}
            </div>

            {/* ENGINE HP & POWER UTILIZATION */}
            <div className="rounded-lg border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-4 w-4 text-aviation" />
                  Power Output & Thrust
                </span>
                {auwPowerWarning && (
                  <span className="text-[8px] font-bold text-warning bg-warning/10 border border-warning/30 px-1.5 py-0.5 rounded motion-safe:animate-pulse">
                    ● POWER CAUTION
                  </span>
                )}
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
                    stroke={auwPowerWarning ? "var(--severe)" : "var(--aviation)"}
                    strokeWidth="5"
                    strokeDasharray={263.8}
                    strokeDashoffset={263.8 - (263.8 * power) / 100}
                    className="transition-all duration-300"
                  />
                  {minSafeThrottle > 0 && minSafeThrottle <= 100 && (
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="var(--warning)"
                      strokeWidth="5"
                      strokeDasharray="2, 263.8"
                      strokeDashoffset={263.8 - (263.8 * minSafeThrottle) / 100}
                    >
                      <title>{`Minimum Safe Throttle setting for load is ${minSafeThrottle}%`}</title>
                    </circle>
                  )}
                </svg>
                {/* Digits inside the circle */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className={`text-lg font-bold font-num leading-none ${auwPowerWarning ? "text-warning" : ""}`}>{power}%</div>
                  <span className="text-[8.5px] text-muted-foreground mt-0.5 uppercase tracking-normal">Throttle</span>
                </div>
              </div>

              {auwPowerWarning ? (
                <div className="text-[8px] text-warning bg-warning/20 border border-warning/20 rounded p-1 text-center font-bold font-mono motion-safe:animate-pulse">
                  CAUTION: Safe throttle for load is &ge; {minSafeThrottle}%
                </div>
              ) : (
                <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                  <span>Calculated: <b className="text-foreground font-num">{actualPowerHP} HP</b></span>
                  <span>Rated: <b className="text-foreground font-num">{ratedPower} HP</b></span>
                </div>
              )}
            </div>

            {/* AIRSPEED INDICATOR (ASI) GAUGE WITH VNE */}
            <div className="rounded-lg border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-4 w-4 text-aviation motion-safe:animate-pulse" />
                  Airspeed Indicator (ASI)
                </span>
                {vneWarning && (
                  <span className="text-[8px] font-bold text-destructive bg-destructive/10 border border-destructive/30 px-1.5 py-0.5 rounded motion-safe:animate-pulse">
                    ● OVERSPEED
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center my-2.5 relative h-20">
                {/* SVG Dial */}
                <svg width="90" height="90" viewBox="0 0 100 100">
                  {/* Dial Plate Background */}
                  <circle cx="50" cy="50" r="44" fill="var(--background)" stroke="var(--border)" strokeWidth="1" />
                  
                  {/* Color Arc Arcs */}
                  {/* White arc (Flap range, e.g. 40 to 85 kts) */}
                  <path
                    d={describeArc(50, 50, 38, 140 + (40 / 220) * 280, 140 + (85 / 220) * 280)}
                    fill="none"
                    stroke="var(--foreground)"
                    strokeWidth="3.5"
                    opacity="0.6"
                  />
                  
                  {/* Green arc (Normal range, e.g. 50 to 120 kts) */}
                  <path
                    d={describeArc(50, 50, 38, 140 + (50 / 220) * 280, 140 + (120 / 220) * 280)}
                    fill="none"
                    stroke="var(--india-green)"
                    strokeWidth="3.5"
                    opacity="0.85"
                  />

                  {/* Yellow arc (Caution range, e.g. 120 to VNE kts) */}
                  <path
                    d={describeArc(50, 50, 38, 140 + (120 / 220) * 280, Math.min(420, 140 + (vne / 220) * 280))}
                    fill="none"
                    stroke="var(--warning)"
                    strokeWidth="3.5"
                    opacity="0.95"
                  />

                  {/* Red Radial Line at VNE */}
                  {vne <= 220 && (
                    <path
                      d={describeArc(50, 50, 38, 140 + (vne / 220) * 280 - 1.5, 140 + (vne / 220) * 280 + 1.5)}
                      fill="none"
                      stroke="var(--destructive)"
                      strokeWidth="5"
                    />
                  )}

                  {/* Dynamic Speed Needle */}
                  {(() => {
                    const needleAngle = 140 + (Math.min(220, Math.max(0, speed ?? 0)) / 220) * 280;
                    const rad = ((needleAngle - 90) * Math.PI) / 180;
                    const nx = 50 + 36 * Math.cos(rad);
                    const ny = 50 + 36 * Math.sin(rad);
                    return (
                      <>
                        {/* Needle shadow */}
                        <line x1="50" y1="50" x2={nx} y2={ny} stroke="var(--background)" strokeWidth="3" />
                        {/* Needle */}
                        <line
                          x1="50"
                          y1="50"
                          x2={nx}
                          y2={ny}
                          stroke={vneWarning ? "var(--destructive)" : "var(--aviation)"}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          className={vneWarning ? "motion-safe:animate-pulse" : ""}
                        />
                      </>
                    );
                  })()}

                  {/* Needle Cap */}
                  <circle cx="50" cy="50" r="4.5" fill="var(--card)" stroke={vneWarning ? "var(--destructive)" : "var(--aviation)"} strokeWidth="1.5" />
                  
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
                        <line x1={tX1} y1={tY1} x2={tX2} y2={tY2} stroke="var(--muted-foreground)" strokeWidth="1" />
                        {s !== 0 && s !== 220 && (
                          <text x={lblX} y={lblY} fill="var(--muted-foreground)" fontSize="6.5" fontFamily="monospace" textAnchor="middle">
                            {s}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Digital speed readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 pointer-events-none">
                  {vneWarning ? (
                    <div className="bg-destructive/25 border border-destructive/40 text-[7px] text-destructive font-bold px-1 py-0.5 rounded ">
                      VNE WARN!
                    </div>
                  ) : (
                    <span className="text-[7.5px] font-semibold text-muted-foreground uppercase tracking-normal">
                      {speedUnitLabel}
                    </span>
                  )}
                </div>

                {/* ASI Dial Fail Overlay */}
                {speed === null && (
                  <div className="absolute inset-0 z-40 bg-background/90 flex flex-col items-center justify-center">
                    <svg className="absolute inset-0 w-full h-full text-destructive/60 pointer-events-none" preserveAspectRatio="none">
                      <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                      <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    <span className="z-10 text-[9px] font-bold text-destructive font-mono tracking-normal motion-safe:animate-pulse">ADC FAIL</span>
                  </div>
                )}
              </div>

              <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                <span>Speed: <b className={`font-num ${vneWarning ? "text-destructive font-bold" : "text-foreground"}`}>{speed !== null ? `${displaySpeed} ${speedUnitLabel}` : "❌"}</b></span>
                <span>VNE Limit: <b className="text-destructive font-num font-bold">{displayVne} {speedUnitLabel}</b></span>
              </div>
            </div>

            {/* WEIGHT & ALL UP WEIGHT PROFILE */}
            <div className="rounded-lg border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Weight className="h-4 w-4 text-aviation" />
                  Structural Mass
                </span>
                {weightWarning && (
                  <span className="text-[8px] font-bold text-destructive bg-destructive/10 border border-destructive/30 px-1.5 py-0.5 rounded motion-safe:animate-pulse">
                    ● OVERWEIGHT
                  </span>
                )}
              </div>

              <div className="space-y-2.5 my-3">
                {/* Progress bar showing AUW against MTOW */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[9.5px] font-mono">
                    <span className="text-muted-foreground">All Up Weight:</span>
                    <span className={`font-semibold ${weightWarning ? "text-destructive font-bold" : "text-foreground font-num"}`}>{displayAuw} / {displayMtow} {weightUnitLabel}</span>
                  </div>
                  <div className="h-2 bg-background border border-border/40 rounded-full overflow-hidden relative">
                    <div
                      className={`h-full transition-all duration-300 ${weightWarning ? "bg-destructive motion-safe:animate-pulse " : "bg-aviation"}`}
                      style={{ width: `${Math.min(100, weightPercent)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                <span>Ratio: <b className="text-foreground font-num">{weightPercent.toFixed(1)}%</b></span>
                <span>Status: <b className={`${weightWarning ? "text-destructive font-bold" : "text-india-green"}`}>{weightWarning ? "OVERWEIGHT" : "STRUCTURAL OK"}</b></span>
              </div>
            </div>

            {/* PERFORMANCE CALCULATION METRICS */}
            <div className="rounded-lg border border-border bg-card p-3.5 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-aviation" />
                Performance Margins
              </div>

              <div className="space-y-1.5 text-[10px] font-mono my-2.5">
                <div className="flex justify-between border-b border-border/10 pb-1">
                  <span className="text-muted-foreground">Power Load Ratio:</span>
                  <span className="font-semibold text-foreground">{weightPowerRatio.toFixed(1)} {weightUnitLabel}/HP</span>
                </div>
                <div className="flex justify-between border-b border-border/10 pb-1">
                  <span className="text-muted-foreground">Stall Speed (Est):</span>
                  <span className="font-semibold text-foreground font-num">{Math.round(48 * Math.sqrt(auw / 2300) * speedFactor)} {speedUnitLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Density Altitude:</span>
                  <span className={`font-semibold font-num ${altitude === null ? "text-destructive font-bold" : "text-foreground"}`}>
                    {altitude !== null ? `${Math.round(altitude * heightFactor)} ${heightUnitLabel}` : "❌"}
                  </span>
                </div>
              </div>

              <div className="text-[9.5px] text-muted-foreground mt-1 pt-1.5 border-t border-border/20 flex justify-between font-mono">
                <span>Thrust Margin: <b className="text-foreground font-num">{Math.max(0, Math.round(100 - (weightPowerRatio / 22) * 100))}%</b></span>
              </div>
            </div>
          </div>

          {/* Advisory alert logs */}
          <div className="flex-1 rounded-lg border border-border bg-card/60 p-3.5 flex flex-col min-h-[100px]">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-normal pb-1.5 border-b border-border/40 shrink-0">
              Avionics Master Caution Log
            </div>
            <div className="flex-1 pr-1 mt-2 text-xs space-y-1.5 font-mono leading-normal">
              {warningsList.length === 0 ? (
                <div className="text-india-green/80 italic flex items-center gap-1.5 h-full justify-center">
                  <span className="w-2 h-2 rounded-full bg-india-green" />
                  All avionics channels operating within green thresholds.
                </div>
              ) : (
                warningsList.map((warn, i) => (
                  <div
                    key={i}
                    className={`pl-2 py-0.5 border-l-2 leading-tight ${warn.type === "danger" ? "border-destructive text-destructive" : "border-warning text-warning"}`}
                  >
                    {warn.msg}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ================== COLUMN C: AIRCRAFT SPECIFICATIONS & CONTROLS ================== */}
        <div id="aircraft-view-aircraft" role="tabpanel" aria-labelledby="aircraft-tab-aircraft" hidden={activeView !== "aircraft"} className={activeView === "aircraft" ? "mx-auto flex max-w-[720px] flex-col gap-3" : "hidden"}>
          
          <h2 className="text-xs uppercase tracking-normal text-muted-foreground font-semibold flex items-center gap-1.5 border-b border-border/40 pb-2 shrink-0">
            <Settings className="h-4 w-4 text-aviation" />
            Avionics Configurator
          </h2>

          <div className="space-y-5 text-sm">
            
            {/* C.1 Dynamic Aircraft Profile parameters */}
            <div className="aircraft-profile-fields grid grid-cols-1 gap-4 py-3">
              <div className="text-[9.5px] font-bold uppercase tracking-normal text-aviation">Aircraft Specifications Profile</div>
              
              {/* Preset Aircraft Selector */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Select Preset Profile:</label>
                <select
                  value={presetKey}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-sm text-foreground focus:border-aviation"
                >
                  <option value="cessna-172">Cessna 172SP Skyhawk (Fixed Wing)</option>
                  <option value="bell-407">Bell 407 (Helicopter)</option>
                  <option value="custom">Custom Experimental Aircraft</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Map Symbol Type:</label>
                <select
                  value={aircraftSymbol}
                  onChange={(e) => {
                    const val = e.target.value as "fixed-wing" | "rotary-wing" | "other";
                    setAircraftSymbol(val);
                    localStorage.setItem("trilok.aircraftSymbol", val);
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-sm text-foreground focus:border-aviation"
                >
                  <option value="fixed-wing">✈ Fixed Wing</option>
                  <option value="rotary-wing">🚁 Rotary Wing</option>
                  <option value="other">🧭 Other / Pointer</option>
                </select>
              </div>

              {/* Aircraft Model */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Model / Ident:</label>
                <input
                  type="text"
                  value={aircraftModel}
                  onChange={(e) => {
                    setAircraftModel(e.target.value);
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* VNE Limit */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">VNE Never Exceed ({speedUnitLabel}):</label>
                <input
                  type="number"
                  value={displayVne}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 100;
                    setVne(Math.round(val / speedFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* MTOW limit */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Max Takeoff Weight MTOW ({weightUnitLabel}):</label>
                <input
                  type="number"
                  value={displayMtow}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 1000;
                    setMtow(Math.round(val / weightFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* AUW input */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Actual Load Weight AUW ({weightUnitLabel}):</label>
                <input
                  type="number"
                  value={displayAuw}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 500;
                    setAuw(Math.round(val / weightFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* Fuel capacity */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Fuel Tank Capacity ({fuelUnitLabel}):</label>
                <input
                  type="number"
                  value={Math.round(displayFuelCapacity)}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 10;
                    setFuelCapacity(Math.round(val / fuelFactor));
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* Fuel Burn Rate */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Fuel Burn Rate ({fuelUnitLabel}/H):</label>
                <input
                  type="number"
                  step="0.1"
                  value={displayFuelBurnRate.toFixed(1)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 1.0;
                    setFuelBurnRate(val / fuelFactor);
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>

              {/* Engine Horsepower */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Rated Engine Power (HP):</label>
                <input
                  type="number"
                  value={ratedPower}
                  onChange={(e) => {
                    setRatedPower(parseInt(e.target.value) || 50);
                    setPresetKey("custom");
                  }}
                  className="w-full h-11 min-w-0 rounded-md bg-card border border-input px-3 text-base text-foreground focus:border-aviation"
                />
              </div>
            </div>

            {/* C.2 Engine controls */}
            <div className="space-y-4 py-3">
              <div className="text-[9.5px] font-bold uppercase tracking-normal text-aviation">Engine controls</div>

              {/* Engine Throttle Power Slider */}
              <div className="space-y-1">
                <div className="flex justify-between gap-2 font-mono text-xs">
                  <span className="text-muted-foreground">Throttle Power setting:</span>
                  <span className="font-semibold text-foreground font-num">{power}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Throttle power setting"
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
    </div>
  );
}
