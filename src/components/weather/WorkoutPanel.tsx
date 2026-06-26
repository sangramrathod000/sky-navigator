"use client";

import React, { useState, useEffect, useRef } from "react";
import { Activity, Play, Pause, Square, MapPin, Heart, Flame, Timer, Compass, Weight, Settings, Sparkles, Bluetooth, Eye, ShieldAlert } from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";

interface WorkoutPanelProps {
  onClose: () => void;
  onPathUpdate: (path: Array<{ lat: number; lon: number }> | null) => void;
}

export interface WorkoutType {
  key: string;
  name: string;
  met: number; // Metabolic Equivalent of Task
  defaultSpeed: number; // knots
}

const WORKOUT_PRESETS: WorkoutType[] = [
  { key: "walking", name: "Walking (Brisk)", met: 3.8, defaultSpeed: 3.1 },
  { key: "running", name: "Running (Jogging)", met: 9.8, defaultSpeed: 6.2 },
  { key: "cycling", name: "Cycling (Moderate)", met: 7.5, defaultSpeed: 12.0 },
  { key: "hiking", name: "Hiking (Rough Terrain)", met: 6.0, defaultSpeed: 2.5 },
  { key: "custom", name: "Custom Workout", met: 5.0, defaultSpeed: 5.0 },
];

function getHaversineDistance(pt1: { lat: number; lon: number }, pt2: { lat: number; lon: number }) {
  const R = 6371; // Earth's radius in km
  const dLat = ((pt2.lat - pt1.lat) * Math.PI) / 180;
  const dLon = ((pt2.lon - pt1.lon) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((pt1.lat * Math.PI) / 180) *
      Math.cos((pt2.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
}

export function WorkoutPanel({ onClose, onPathUpdate }: WorkoutPanelProps) {
  const { units } = useMeasurementUnits();

  // --- WORKOUT CONFIGURATION STATE ---
  const [workoutKey, setWorkoutKey] = useState<string>("running");
  const [customName, setCustomName] = useState<string>("My Custom Cardio");
  const [customMet, setCustomMet] = useState<number>(5.0);
  const [userWeight, setUserWeight] = useState<number>(165); // in Lbs or Kg based on units

  // --- TRACKING & TIME STATE ---
  const [trackingState, setTrackingState] = useState<"idle" | "tracking" | "paused" | "finished">("idle");
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [paceMinPerKm, setPaceMinPerKm] = useState<number>(0);
  const [currentSpeedKts, setCurrentSpeedKts] = useState<number>(0);
  
  // --- METRIC PATH TRACKING ---
  const [gpsPath, setGpsPath] = useState<Array<{ lat: number; lon: number }>>([]);
  const gpsWatchIdRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // --- HEART RATE & SENSORS STATE ---
  const [simulatedHr, setSimulatedHr] = useState<number>(72);
  const [bleDevice, setBleDevice] = useState<any | null>(null);
  const [bleHeartRate, setBleHeartRate] = useState<number | null>(null);
  const [bleActive, setBleActive] = useState<boolean>(false);
  const [bleConnecting, setBleConnecting] = useState<boolean>(false);

  // Sync simulated or BLE heart rate to active reading
  const activeHeartRate = bleActive && bleHeartRate ? bleHeartRate : simulatedHr;

  // Selected Preset Detail
  const activePreset = WORKOUT_PRESETS.find((w) => w.key === workoutKey) || WORKOUT_PRESETS[4];
  const activeMET = workoutKey === "custom" ? customMet : activePreset.met;
  const activeWorkoutName = workoutKey === "custom" ? customName : activePreset.name;

  // Measurement unit conversion multipliers
  const weightFactor = units.weight === "kg" ? 1 : 0.453592; // to kilograms
  const weightLabel = units.weight === "kg" ? "KG" : "LBS";
  const displayWeightVal = Math.round(userWeight);

  const speedFactor = units.speed === "kmh" ? 1.852 : units.speed === "mph" ? 1.15078 : 1;
  const speedUnitLabel = units.speed === "kmh" ? "KM/H" : units.speed === "mph" ? "MPH" : "KTS";
  
  const distanceFactor = units.speed === "kmh" ? 1 : units.speed === "mph" ? 0.621371 : 0.539957; // km to km/mi/nm
  const distanceUnitLabel = units.speed === "kmh" ? "KM" : units.speed === "mph" ? "MI" : "NM";

  const displayDistance = distanceKm * distanceFactor;
  const displaySpeed = currentSpeedKts * speedFactor;

  // Pace minutes per unit
  const displayPace = paceMinPerKm / (units.speed === "mph" ? 0.621371 : units.speed === "kts" ? 0.539957 : 1);

  // Calorie calculation
  const weightKg = userWeight * weightFactor;
  const caloriesBurned = activeMET * weightKg * (elapsedSec / 3600);

  // Timer simulation tick
  useEffect(() => {
    if (trackingState === "tracking") {
      timerIntervalRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
        
        // Simulating slight heart rate variations based on pace and preset
        setSimulatedHr((prevHr) => {
          let baseHr = 70;
          if (workoutKey === "running") baseHr = 135;
          else if (workoutKey === "walking") baseHr = 95;
          else if (workoutKey === "cycling") baseHr = 115;
          else if (workoutKey === "hiking") baseHr = 120;
          else baseHr = 100;

          // Increase heart rate based on current GPS speed
          const speedBoost = Math.min(60, currentSpeedKts * 8);
          const targetHr = baseHr + speedBoost;

          // Smooth convergence with organic noise
          const drift = (Math.random() - 0.5) * 4;
          const newHr = prevHr * 0.95 + targetHr * 0.05 + drift;
          return Math.max(50, Math.min(195, Math.round(newHr)));
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [trackingState, workoutKey, currentSpeedKts]);

  // Handle Bluetooth BLE HRM connection
  const connectBluetoothHRM = async () => {
    if (typeof window === "undefined" || !(navigator as any).bluetooth) {
      alert("Web Bluetooth API is not supported in this browser. Please ensure you are running on a secure context (HTTPS) or Android Chrome.");
      return;
    }

    setBleConnecting(true);
    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: ["heart_rate"] }],
      });

      setBleDevice(device);
      const server = await device.gatt?.connect();
      const service = await server?.getPrimaryService("heart_rate");
      const characteristic = await service?.getCharacteristic("heart_rate_measurement");
      
      await characteristic?.startNotifications();
      characteristic?.addEventListener("characteristicvaluechanged", (event: any) => {
        const value = event.target.value;
        const flags = value.getUint8(0);
        const is16Bit = flags & 0x01;
        const hrValue = is16Bit ? value.getUint16(1, true) : value.getUint8(1);
        setBleHeartRate(hrValue);
      });

      setBleActive(true);
      setBleConnecting(false);

      device.addEventListener("gattserverdisconnected", () => {
        setBleActive(false);
        setBleHeartRate(null);
      });
    } catch (e) {
      console.warn("Bluetooth Connection aborted or failed", e);
      setBleConnecting(false);
    }
  };

  const disconnectBluetoothHRM = () => {
    if (bleDevice && bleDevice.gatt?.connected) {
      bleDevice.gatt.disconnect();
    }
    setBleActive(false);
    setBleHeartRate(null);
    setBleDevice(null);
  };

  // Start Location Tracking (watchPosition)
  const startTracking = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      alert("Geolocation GPS sensors are not available on this device.");
      return;
    }

    setTrackingState("tracking");

    let lastCoord: { lat: number; lon: number } | null = null;

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const coords = position.coords;
        const newCoord = { lat: coords.latitude, lon: coords.longitude };
        
        // Track current speed in knots
        if (coords.speed !== null && coords.speed !== undefined) {
          setCurrentSpeedKts(coords.speed * 1.94384);
        } else {
          // fallback default simulated speeds
          setCurrentSpeedKts(activePreset.defaultSpeed / speedFactor);
        }

        setGpsPath((prevPath) => {
          const updatedPath = [...prevPath, newCoord];
          onPathUpdate(updatedPath); // emit coordinates to map layer in real-time

          // Compute cumulative distance
          if (prevPath.length > 0) {
            const prevLast = prevPath[prevPath.length - 1];
            const distIncrement = getHaversineDistance(prevLast, newCoord);
            setDistanceKm((prevDist) => {
              const newDist = prevDist + distIncrement;
              
              // Calculate dynamic pace: elapsed minutes per kilometer
              if (newDist > 0.01) {
                const totalMins = elapsedSec / 60;
                setPaceMinPerKm(totalMins / newDist);
              }
              return newDist;
            });
          }
          return updatedPath;
        });

        lastCoord = newCoord;
      },
      (err) => console.warn("GPS Tracking Alert:", err),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  };

  // Stop/Pause Location Tracking
  const stopTrackingGps = () => {
    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
  };

  const handleStart = () => {
    setElapsedSec(0);
    setDistanceKm(0);
    setPaceMinPerKm(0);
    setGpsPath([]);
    startTracking();
  };

  const handlePause = () => {
    setTrackingState("paused");
    stopTrackingGps();
  };

  const handleResume = () => {
    setTrackingState("tracking");
    startTracking();
  };

  const handleFinish = () => {
    setTrackingState("finished");
    stopTrackingGps();
  };

  const handleClear = () => {
    setTrackingState("idle");
    setElapsedSec(0);
    setDistanceKm(0);
    setPaceMinPerKm(0);
    setGpsPath([]);
    onPathUpdate(null); // clear trail from MapShell
  };

  // Clean up watchers on unmount
  useEffect(() => {
    return () => {
      stopTrackingGps();
    };
  }, []);

  // Duration formatter
  const formatDuration = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${hrs.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const formatPace = (minPerUnit: number) => {
    if (!isFinite(minPerUnit) || minPerUnit <= 0) return "--:--";
    const mins = Math.floor(minPerUnit);
    const secs = Math.round((minPerUnit - mins) * 60);
    return `${mins}:${secs.toString().padStart(2, "0")} /${distanceUnitLabel}`;
  };

  return (
    <div className="fixed inset-0 z-[2200] w-screen h-[100dvh] bg-slate-950/98 backdrop-blur-md flex flex-col p-5 overflow-y-auto font-display text-slate-100 select-none animate-in fade-in">
      
      {/* HEADER SECTION */}
      <div className="flex items-center justify-between pb-3 border-b border-border bg-slate-950/50 shrink-0 gap-3">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-primary animate-pulse" />
          <div>
            <h1 className="font-bold text-sm uppercase tracking-widest text-foreground flex items-center gap-2">
              Neon Workout Tracking Engine
              <span className="text-[10px] bg-cyan-950/50 border border-primary/45 text-primary px-2.5 py-0.5 rounded font-mono font-semibold">
                {activeWorkoutName}
              </span>
            </h1>
            <p className="text-[9.5px] text-muted-foreground font-mono">
              Live GPS trail mappings, metabolic calorie calculators, and Web Bluetooth heart rate integration
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            onClose();
          }}
          className="px-4 py-1.5 rounded bg-primary hover:opacity-90 text-primary-foreground font-bold text-xs shadow-md transition"
        >
          Exit Dashboard [Esc]
        </button>
      </div>

      {/* DASHBOARD COLUMN WRAPPER */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-5 mt-4 min-h-0">
        
        {/* LEFT COLUMN: WORKOUT PARAMETERS CONFIGURATION */}
        <div className="flex flex-col gap-3 min-h-0 bg-slate-900/40 p-4 rounded-xl border border-border/20">
          <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-bold flex items-center gap-1.5 border-b border-border/40 pb-2">
            <Settings className="h-4 w-4 text-primary" />
            Workout Settings
          </h2>

          <div className="flex-1 overflow-y-auto panel-scroll pr-1.5 space-y-4 text-xs">
            
            {/* Presets and custom settings */}
            <div className="space-y-3 p-3.5 bg-secondary/15 rounded-xl border border-border/30">
              
              <div className="space-y-1">
                <label className="text-[9.5px] text-muted-foreground font-mono">Select Workout Preset:</label>
                <select
                  value={workoutKey}
                  disabled={trackingState === "tracking" || trackingState === "paused"}
                  onChange={(e) => setWorkoutKey(e.target.value)}
                  className="w-full h-8 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-primary/50"
                >
                  {WORKOUT_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Input Fields */}
              {workoutKey === "custom" && (
                <div className="space-y-2 border-t border-border/20 pt-2.5 mt-2 animate-in slide-in-from-top-2 duration-200">
                  <div className="space-y-1">
                    <label className="text-[9.5px] text-muted-foreground font-mono">Workout Name:</label>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-primary/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9.5px] text-muted-foreground font-mono">Metabolic Rate MET Intensity:</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customMet}
                      onChange={(e) => setCustomMet(parseFloat(e.target.value) || 1.0)}
                      className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-primary/50"
                    />
                  </div>
                </div>
              )}

              {/* Body Weight for MET Calorie Formula */}
              <div className="space-y-1 mt-2">
                <label className="text-[9.5px] text-muted-foreground font-mono">Your Body Weight ({weightLabel}):</label>
                <input
                  type="number"
                  value={displayWeightVal}
                  onChange={(e) => setUserWeight(parseInt(e.target.value) || 150)}
                  className="w-full h-7 rounded bg-slate-950 border border-border/40 px-2 font-mono text-[10.5px] text-foreground focus:border-primary/50"
                />
                <span className="text-[8px] text-muted-foreground font-mono">Required for MET activity calorie calculation formulas.</span>
              </div>
            </div>

            {/* Hardware / Bluetooth integration card */}
            <div className="p-3.5 bg-secondary/15 rounded-xl border border-border/30 space-y-3">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <Bluetooth className="h-4 w-4 animate-pulse" />
                Heart Rate Hardware Sensor
              </div>
              <p className="text-[10px] text-muted-foreground leading-normal">
                Directly pair your physical Bluetooth Low Energy (BLE) chest strap or armband using standard GATT profiles.
              </p>

              {bleActive ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded p-2 text-emerald-400 font-mono text-[9px] font-bold">
                    <span>● CONNECTED TO SENSOR</span>
                    <span>HRM ACTIVE</span>
                  </div>
                  <button
                    onClick={disconnectBluetoothHRM}
                    className="w-full h-8 rounded bg-red-950/20 border border-red-500/30 text-red-400 hover:bg-red-950/30 transition text-xs font-semibold"
                  >
                    Disconnect Sensor
                  </button>
                </div>
              ) : (
                <button
                  onClick={connectBluetoothHRM}
                  disabled={bleConnecting}
                  className="w-full h-8 rounded bg-primary/20 border border-primary/40 text-primary hover:bg-primary/30 transition text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {bleConnecting ? "Searching Sensor..." : "Connect Bluetooth Strap"}
                </button>
              )}
            </div>

            {/* GPS Position Path Data log */}
            {gpsPath.length > 0 && (
              <div className="p-3.5 bg-slate-950/40 rounded-xl border border-border/20 space-y-2">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>GPS Tracking Coordinates Log</span>
                  <span className="text-[8px] px-1.5 py-0.5 rounded bg-cyan-950 border border-primary/20 text-primary font-mono font-semibold animate-pulse">
                    {gpsPath.length} Waypoints
                  </span>
                </div>
                <div className="h-28 overflow-y-auto panel-scroll pr-1 mt-1 text-[8.5px] font-mono space-y-1 text-muted-foreground">
                  {gpsPath.map((pt, i) => (
                    <div key={i} className="flex justify-between border-b border-border/10 pb-0.5">
                      <span>Pt {i + 1}:</span>
                      <span>{pt.lat.toFixed(6)}°N, {pt.lon.toFixed(6)}°E</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* RIGHT COLUMN: CORE WORKOUT DASHBOARD */}
        <div className="flex flex-col gap-4 min-h-0 bg-slate-900/40 p-5 rounded-xl border border-border/20">
          <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-bold flex items-center justify-between border-b border-border/40 pb-2.5">
            <span className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary animate-pulse" />
              Live Performance Panel
            </span>
            <span className="font-mono text-[9px] text-muted-foreground">
              AGL GLOW TRAIL ACTIVE ON BACKGROUND MAP
            </span>
          </h2>

          {/* MAIN RADIAL GAUGES & NUMERICS ROW */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* TIMER GAUGE */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Timer className="h-4 w-4 text-primary" />
                Duration Elapsed
              </div>
              <div className="my-3 text-center">
                <span className="text-3xl font-bold font-num text-foreground tracking-tight leading-none">
                  {formatDuration(elapsedSec)}
                </span>
              </div>
              <div className="text-[8.5px] text-muted-foreground font-mono pt-1.5 border-t border-border/20 flex justify-between">
                <span>Intensity level:</span>
                <span>{activeMET} METs</span>
              </div>
            </div>

            {/* DISTANCE GAUGE */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" />
                Distance covered
              </div>
              <div className="my-3 text-center flex items-baseline justify-center gap-1.5">
                <span className="text-3xl font-bold font-num text-foreground tracking-tight leading-none">
                  {displayDistance.toFixed(2)}
                </span>
                <span className="text-sm text-muted-foreground font-bold">{distanceUnitLabel}</span>
              </div>
              <div className="text-[8.5px] text-muted-foreground font-mono pt-1.5 border-t border-border/20 flex justify-between">
                <span>Core state:</span>
                <span>{distanceKm.toFixed(3)} KM</span>
              </div>
            </div>

            {/* CALORIE GAUGE */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-primary" />
                Energy Burned
              </div>
              <div className="my-3 text-center flex items-baseline justify-center gap-1">
                <span className="text-3xl font-bold font-num text-primary tracking-tight leading-none filter drop-shadow-[0_0_8px_rgba(34,211,238,0.2)]">
                  {Math.round(caloriesBurned)}
                </span>
                <span className="text-sm text-muted-foreground font-bold">KCAL</span>
              </div>
              <div className="text-[8.5px] text-muted-foreground font-mono pt-1.5 border-t border-border/20 flex justify-between">
                <span>Calculated burn rate:</span>
                <span>{Math.round(activeMET * weightKg)} kcal/h</span>
              </div>
            </div>

            {/* HEART RATE DIAL */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <Heart className="h-4 w-4 text-red-500 animate-pulse" />
                  Cardio Pulse
                </span>
                {bleActive && (
                  <span className="text-[7.5px] px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold font-mono">
                    SENSOR
                  </span>
                )}
              </div>
              <div className="my-3 text-center flex items-baseline justify-center gap-1">
                <span className="text-3xl font-bold font-num text-foreground tracking-tight leading-none flex items-center justify-center gap-1.5">
                  {activeHeartRate}
                </span>
                <span className="text-sm text-muted-foreground font-bold">BPM</span>
              </div>
              <div className="text-[8.5px] text-muted-foreground font-mono pt-1.5 border-t border-border/20 flex justify-between">
                <span>HR Zone:</span>
                <span>
                  {activeHeartRate > 150
                    ? "Peak / Anaerobic"
                    : activeHeartRate > 120
                    ? "Cardio / Aerobic"
                    : activeHeartRate > 90
                    ? "Fat Burn"
                    : "Warm Up"}
                </span>
              </div>
            </div>

          </div>

          {/* PACE, SPEED & CLEARANCE DETAILS BLOCK */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0">
            
            {/* Speed details */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-primary" />
                Current Pace speed
              </div>
              <div className="flex items-baseline gap-1 mt-2.5">
                <span className="text-2xl font-bold text-foreground font-num">
                  {formatPace(displayPace)}
                </span>
              </div>
            </div>

            {/* Velocity details */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-primary" />
                Current Velocity
              </div>
              <div className="flex items-baseline gap-1 mt-2.5">
                <span className="text-2xl font-bold text-foreground font-num">
                  {displaySpeed.toFixed(1)}
                </span>
                <span className="text-xs text-muted-foreground font-semibold">{speedUnitLabel}</span>
              </div>
            </div>

            {/* GPS Signal status details */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between shadow-sm relative overflow-hidden">
              <div className="text-[9.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" />
                Live Geolocation status
              </div>
              <div className="flex items-center gap-2 mt-2.5 font-mono">
                <span className={`w-2.5 h-2.5 rounded-full ${trackingState === "tracking" ? "bg-emerald-400 animate-ping" : "bg-muted"}`} />
                <span className={`text-[11px] font-bold ${trackingState === "tracking" ? "text-emerald-400" : "text-muted-foreground"}`}>
                  {trackingState === "tracking"
                    ? "GPS ACTIVE POSITION REFRESHING"
                    : trackingState === "paused"
                    ? "TRACKING PAUSED"
                    : trackingState === "finished"
                    ? "WORKOUT FINISHED"
                    : "READY TO START"}
                </span>
              </div>
            </div>

          </div>

          {/* INTERACTIVE PLAYBACK CONTROLS PANEL */}
          <div className="p-4 bg-slate-900/60 border border-border/30 rounded-xl flex items-center justify-between gap-4">
            <div className="flex-1">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                {trackingState === "idle"
                  ? "Initialize Workout session"
                  : trackingState === "tracking"
                  ? "Workout Tracking Active"
                  : trackingState === "paused"
                  ? "Workout Paused"
                  : "Workout Session Summary"}
              </h3>
              <p className="text-[10px] text-muted-foreground mt-0.5 leading-normal">
                {trackingState === "idle" && "Select your workout type and click Start to begin live location path tracking."}
                {trackingState === "tracking" && "GPS is tracking your location and drawing neon trail lines in real-time. Stand by."}
                {trackingState === "paused" && "Your workout metrics and GPS updates are frozen. Press resume to continue."}
                {trackingState === "finished" && "Workout completed! Your stats and neon trail are preserved on the map. Press clear to reset."}
              </p>
            </div>

            {/* Button clusters */}
            <div className="flex items-center gap-2.5 shrink-0">
              
              {trackingState === "idle" && (
                <button
                  onClick={handleStart}
                  className="h-10 px-5 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 flex items-center gap-1.5 transition text-xs shadow-md"
                >
                  <Play className="h-4 w-4" />
                  START WORKOUT
                </button>
              )}

              {trackingState === "tracking" && (
                <>
                  <button
                    onClick={handlePause}
                    className="h-10 px-4 rounded-lg bg-amber-500 text-slate-950 font-bold hover:opacity-90 flex items-center gap-1.5 transition text-xs shadow-md"
                  >
                    <Pause className="h-4 w-4" />
                    PAUSE
                  </button>
                  <button
                    onClick={handleFinish}
                    className="h-10 px-4 rounded-lg bg-emerald-500 text-slate-950 font-bold hover:opacity-90 flex items-center gap-1.5 transition text-xs shadow-md"
                  >
                    <Square className="h-4 w-4" />
                    FINISH
                  </button>
                </>
              )}

              {trackingState === "paused" && (
                <>
                  <button
                    onClick={handleResume}
                    className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 flex items-center gap-1.5 transition text-xs shadow-md"
                  >
                    <Play className="h-4 w-4" />
                    RESUME
                  </button>
                  <button
                    onClick={handleFinish}
                    className="h-10 px-4 rounded-lg bg-emerald-500 text-slate-950 font-bold hover:opacity-90 flex items-center gap-1.5 transition text-xs shadow-md"
                  >
                    <Square className="h-4 w-4" />
                    FINISH
                  </button>
                </>
              )}

              {(trackingState === "finished" || elapsedSec > 0) && (
                <button
                  onClick={handleClear}
                  className="h-10 px-5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground font-bold hover:bg-secondary/70 flex items-center gap-1.5 transition text-xs shadow-sm border border-border"
                >
                  <Activity className="h-4 w-4" />
                  RESET / NEW WORKOUT
                </button>
              )}

            </div>
          </div>

          {/* Dynamic summary message */}
          {trackingState === "finished" && (
            <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-4 flex items-start gap-3.5 animate-pulse">
              <Sparkles className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-300 font-mono leading-relaxed space-y-1">
                <div className="font-bold uppercase tracking-wider text-emerald-400">Workout Session Successfully Logged!</div>
                <div>Completed a <b>{activeWorkoutName}</b> workout.</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-2 pt-2 border-t border-emerald-500/10">
                  <div>Elapsed: <b>{formatDuration(elapsedSec)}</b></div>
                  <div>Distance: <b>{displayDistance.toFixed(2)} {distanceUnitLabel}</b></div>
                  <div>Calories: <b>{Math.round(caloriesBurned)} KCAL</b></div>
                  <div>Pace: <b>{formatPace(displayPace)}</b></div>
                </div>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
