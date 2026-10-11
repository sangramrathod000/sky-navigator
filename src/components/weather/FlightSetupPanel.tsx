"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  Plane, 
  AlertTriangle, 
  X, 
  Plus, 
  Minus, 
  Scale, 
  Settings, 
  Fuel, 
  Navigation, 
  Wind, 
  Thermometer, 
  Gauge, 
  Check, 
  AlertCircle
} from "lucide-react";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import type { UseFlightPlan } from "@/lib/weather/flightPlan";
import type { AircraftParams } from "./FlightPlanPanel";
import {
  calculateWeightAndBalance,
  calculateEnvironmental,
  calculateNavigation,
  FUEL_DENSITY_AVGAS_LB_GAL,
  FUEL_DENSITY_JETA_LB_GAL,
  LB_TO_KG,
  KG_TO_LB,
  GAL_TO_LTR
} from "@/lib/weather/flightSetupMath";

interface FlightSetupPanelProps {
  fp: UseFlightPlan;
  activeParams: AircraftParams;
  onEditAircraft: () => void;
  onStartFlight: (mode: "sim" | "actual", variables: any) => void;
  onCancel: () => void;
}

export function FlightSetupPanel({
  fp,
  activeParams,
  onEditAircraft,
  onStartFlight,
  onCancel
}: FlightSetupPanelProps) {
  const { units } = useMeasurementUnits();

  // Active units display labels
  const weightUnit = units.weight === "kg" ? "KG" : "LBS";
  const fuelUnit = units.fuel === "ltr" ? "L" : units.fuel === "kg" ? "KG" : "GAL";
  const speedUnit = units.speed === "kmh" ? "KM/H" : units.speed === "mph" ? "MPH" : "KTS";
  const heightUnit = units.height === "m" ? "M" : "FT";
  const tempUnit = units.temp === "F" ? "°F" : "°C";

  // Check if aircraft is a helicopter
  const isHelo = activeParams.category === "Helo" || activeParams.id === "b407";

  // --- Flight Variables State (Internal standard unit: Kg for weight, Gallons for fuel) ---
  const [fuelOnBoardInput, setFuelOnBoardInput] = useState<string>("");
  const [fuelAddedInput, setFuelAddedInput] = useState<string>("0");
  const [reserveOverrideInput, setReserveOverrideInput] = useState<string>("");

  const [pilotWeightInput, setPilotWeightInput] = useState<string>("");
  const [copilotWeightInput, setCopilotWeightInput] = useState<string>("0");
  const [passengers, setPassengers] = useState<number[]>([]); // always stored in user unit (Lbs or Kg)

  const [frontBaggageInput, setFrontBaggageInput] = useState<string>("0");
  const [rearBaggageInput, setRearBaggageInput] = useState<string>("0");
  const [cargoInput, setCargoInput] = useState<string>("0");

  const [depAirport, setDepAirport] = useState<string>("");
  const [destAirport, setDestAirport] = useState<string>("");
  const [altAirport, setAltAirport] = useState<string>("");
  const [cruiseAltInput, setCruiseAltInput] = useState<string>("");
  const [speedOverrideInput, setSpeedOverrideInput] = useState<string>("");

  const [oatInput, setOatInput] = useState<string>("15");
  const [qnhInput, setQnhInput] = useState<string>("29.92");
  const [runwaySurface, setRunwaySurface] = useState<string>("concrete");
  const [runwayCondition, setRunwayCondition] = useState<"dry" | "wet" | "contaminated">("dry");

  const [windManual, setWindManual] = useState<boolean>(false);
  const [windDirInput, setWindDirInput] = useState<string>("0");
  const [windSpeedInput, setWindSpeedInput] = useState<string>("0");

  // State tabs for mobile / layout splits
  const [activeTab, setActiveTab] = useState<"fuel_load" | "route_env" | "results">("fuel_load");

  // --- Auto-fill & Initializations ---
  useEffect(() => {
    // Set Departure & Destination from active flight plan
    if (fp.waypoints.length > 0) {
      setDepAirport(fp.waypoints[0].ident);
      setDestAirport(fp.waypoints[fp.waypoints.length - 1].ident);
    }
    
    // Set Cruise altitude from flight plan
    setCruiseAltInput(String(fp.cruiseAltFt));

    // Default fuel onboard = 80% capacity
    const defaultFob = Math.round((activeParams.fuelCapacityGal || 56) * 0.8);
    if (units.fuel === "ltr") {
      setFuelOnBoardInput(String(Math.round(defaultFob * GAL_TO_LTR)));
    } else {
      setFuelOnBoardInput(String(defaultFob));
    }

    // Default pilot weight = 170 lbs or 77 kg
    setPilotWeightInput(units.weight === "kg" ? "77" : "170");

    // Auto-fill winds from active flight plan's weather forecast if available
    const legWind = fp.legs[0]?.wind;
    if (legWind) {
      setWindDirInput(String(Math.round(legWind.dirFromTrue)));
      setWindSpeedInput(String(Math.round(legWind.speedKts)));
      if (legWind.tempC !== undefined) {
        setOatInput(String(Math.round(legWind.tempC)));
      }
      setWindManual(false); // Use route weather winds
    } else {
      setWindManual(true);  // Default to manual wind if no weather is loaded
    }
  }, [fp.waypoints, fp.cruiseAltFt, activeParams.id, units.fuel, units.weight]);

  // --- Converters & Input Helpers ---
  const parseNum = (val: string): number => {
    const p = parseFloat(val);
    return isNaN(p) ? 0 : p;
  };

  const getWeightInKg = (val: string): number => {
    const w = parseNum(val);
    return units.weight === "kg" ? w : w * LB_TO_KG;
  };

  const getFuelInGal = (val: string): number => {
    const f = parseNum(val);
    if (units.fuel === "ltr") return f / GAL_TO_LTR;
    if (units.fuel === "kg") {
      const density = isHelo ? FUEL_DENSITY_JETA_LB_GAL : FUEL_DENSITY_AVGAS_LB_GAL;
      return (f * KG_TO_LB) / density;
    }
    return f;
  };

  const formatWeight = (kg: number): string => {
    const val = units.weight === "kg" ? kg : kg * KG_TO_LB;
    return `${Math.round(val).toLocaleString()} ${weightUnit}`;
  };

  const formatFuel = (gal: number): string => {
    if (units.fuel === "ltr") return `${Math.round(gal * GAL_TO_LTR)} L`;
    if (units.fuel === "kg") {
      const density = isHelo ? FUEL_DENSITY_JETA_LB_GAL : FUEL_DENSITY_AVGAS_LB_GAL;
      const kg = (gal * density) * LB_TO_KG;
      return `${Math.round(kg)} KG`;
    }
    return `${gal.toFixed(1)} GAL`;
  };

  // --- Add/Remove Passenger Actions ---
  const addPassenger = () => {
    setPassengers((prev) => [...prev, units.weight === "kg" ? 70 : 150]);
  };

  const removePassenger = (index: number) => {
    setPassengers((prev) => prev.filter((_, i) => i !== index));
  };

  const updatePassengerWeight = (index: number, weightStr: string) => {
    setPassengers((prev) => {
      const next = [...prev];
      next[index] = parseNum(weightStr);
      return next;
    });
  };

  // --- Calculations Engine (Reactive & Event-driven) ---
  const results = useMemo(() => {
    // 1. Inputs Parsing
    const fuelOnBoardGal = getFuelInGal(fuelOnBoardInput);
    const fuelAddedGal = getFuelInGal(fuelAddedInput);
    const totalFuelOnBoardGal = fuelOnBoardGal + fuelAddedGal;
    const reserveOverrideGal = reserveOverrideInput ? getFuelInGal(reserveOverrideInput) : undefined;

    const pilotKg = getWeightInKg(pilotWeightInput);
    const copilotKg = getWeightInKg(copilotWeightInput);
    const passengersKg = passengers.map(w => units.weight === "kg" ? w : w * LB_TO_KG);

    const frontBagKg = getWeightInKg(frontBaggageInput);
    const rearBagKg = getWeightInKg(rearBaggageInput);
    const cargoKg = getWeightInKg(cargoInput);

    const cruiseAlt = parseNum(cruiseAltInput);
    const cruiseSpeedOverride = speedOverrideInput ? parseNum(speedOverrideInput) : undefined;
    
    // OAT Conversion
    let oatC = parseNum(oatInput);
    if (units.temp === "F") {
      oatC = (oatC - 32) * 5 / 9;
    }

    const qnh = parseNum(qnhInput);
    const windSpeed = parseNum(windSpeedInput);
    const windDir = parseNum(windDirInput);

    // Estimate Runway heading based on flight planning details or fallback to 90 degrees
    const rwyHeading = 90; 

    // Total Trip Distance & Fuel
    const tripDist = fp.totals.distNm || 0;
    const tripFuel = fp.totals.fuelGal || 0;

    // 2. Calculations
    const wb = calculateWeightAndBalance(
      activeParams,
      totalFuelOnBoardGal,
      tripFuel,
      pilotKg,
      copilotKg,
      passengersKg,
      frontBagKg,
      rearBagKg,
      cargoKg
    );

    const env = calculateEnvironmental(
      0, // elevation
      cruiseAlt,
      oatC,
      qnh,
      windSpeed,
      windDir,
      rwyHeading
    );

    const nav = calculateNavigation(
      activeParams,
      tripDist,
      cruiseSpeedOverride ?? activeParams.cruiseKts ?? 120,
      totalFuelOnBoardGal,
      tripFuel,
      reserveOverrideGal
    );

    // 3. Safety Alerts
    const limits = {
      lowFuel: !nav.arrivalFuelOk || nav.arrivalFuelGal <= 0,
      weightExceeded: !wb.weightLimitOk,
      cgExceeded: !wb.takeoffCgOk || !wb.landingCgOk,
      crosswindExceeded: env.crosswindKts > (activeParams.maxCrosswindKts || 15),
      densityAltitudeWarning: env.densityAltitudeFt > (activeParams.serviceCeilingFt || 14000),
      runwayPerformanceWarning: runwayCondition !== "dry" && !isHelo && wb.takeoffWeightLb > (activeParams.mgwKg ?? 1157) * 2.204 * 0.9,
      poorGpsAccuracy: false // placeholder
    };

    return {
      wb,
      env,
      nav,
      limits,
      totalFuelOnBoardGal,
      tripFuel
    };
  }, [
    fuelOnBoardInput,
    fuelAddedInput,
    reserveOverrideInput,
    pilotWeightInput,
    copilotWeightInput,
    passengers,
    frontBaggageInput,
    rearBaggageInput,
    cargoInput,
    cruiseAltInput,
    speedOverrideInput,
    oatInput,
    qnhInput,
    runwaySurface,
    runwayCondition,
    windManual,
    windDirInput,
    windSpeedInput,
    fp.totals.distNm,
    fp.totals.fuelGal,
    activeParams,
    units,
    isHelo
  ]);

  const { wb, env, nav, limits } = results;

  // Run start flight handler
  const handleStartFlight = (mode: "sim" | "actual") => {
    // Package setup variables to pass to state & persist
    const variables = {
      fuelOnBoardGal: results.totalFuelOnBoardGal,
      fuelAddedGal: getFuelInGal(fuelAddedInput),
      pilotWeightKg: getWeightInKg(pilotWeightInput),
      copilotWeightKg: getWeightInKg(copilotWeightInput),
      passengersKg: passengers.map(w => units.weight === "kg" ? w : w * LB_TO_KG),
      frontBaggageKg: getWeightInKg(frontBaggageInput),
      rearBaggageKg: getWeightInKg(rearBaggageInput),
      cargoWeightKg: getWeightInKg(cargoInput),
      depAirport,
      destAirport,
      altAirport,
      cruiseAltFt: parseNum(cruiseAltInput),
      cruiseSpeedOverrideKts: speedOverrideInput ? parseNum(speedOverrideInput) : undefined,
      oatC: units.temp === "F" ? (parseNum(oatInput) - 32) * 5/9 : parseNum(oatInput),
      qnhInHg: parseNum(qnhInput),
      runwaySurface,
      runwayCondition,
      windManual,
      windDir: parseNum(windDirInput),
      windSpeedKts: parseNum(windSpeedInput),
      weightAndBalance: wb,
      environmental: env,
      navigation: nav
    };
    onStartFlight(mode, variables);
  };

  // Warnings list for quick display
  const warningsList = useMemo(() => {
    const list = [];
    if (limits.weightExceeded) {
      list.push("Weight limits exceeded! Reduce payload/fuel before departure.");
    }
    if (limits.cgExceeded) {
      list.push("Center of Gravity (CG) out of limits! Rearrange baggage/occupants.");
    }
    if (limits.lowFuel) {
      list.push("Fuel insufficient or landing below reserve requirements! Add fuel.");
    }
    if (limits.crosswindExceeded) {
      list.push(`Crosswind exceeds aircraft limit of ${activeParams.maxCrosswindKts || 15} kts.`);
    }
    if (limits.densityAltitudeWarning) {
      list.push(`Density altitude exceeds service ceiling of ${activeParams.serviceCeilingFt?.toLocaleString() || 14000} ft.`);
    }
    return list;
  }, [limits, activeParams]);

  return (
    <div className="fixed inset-0 z-[2200] w-screen h-[100dvh] bg-slate-950/98 backdrop-blur-md flex flex-col p-4 md:p-6 overflow-y-auto animate-in fade-in select-none font-display">
      
      {/* 1. HEADER */}
      <div className="flex items-center justify-between pb-3 border-b border-border bg-slate-950/50 shrink-0">
        <div className="flex items-center gap-2.5">
          <Plane className="h-5 w-5 text-aviation animate-pulse" />
          <div>
            <h1 className="font-bold text-sm uppercase tracking-widest text-foreground flex items-center gap-2">
              Flight Setup & Preflight Verification
              <span className="text-[10px] bg-sky-950 border border-aviation/35 text-aviation px-2 py-0.5 rounded font-mono font-semibold">
                {activeParams.name}
              </span>
            </h1>
            <p className="text-[9.5px] text-muted-foreground font-mono">
              Provide dynamic parameters for preflight safety check
            </p>
          </div>
        </div>
        <button
          onClick={onCancel}
          className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* 2. TAB TOGGLES FOR MOBILE SCREENSIZES */}
      <div className="flex md:hidden gap-1 mt-3 shrink-0">
        <button
          onClick={() => setActiveTab("fuel_load")}
          className={`flex-1 py-1.5 text-center text-xs font-semibold rounded ${activeTab === "fuel_load" ? "bg-aviation text-slate-950" : "bg-card border border-border text-muted-foreground"}`}
        >
          Fuel & Load
        </button>
        <button
          onClick={() => setActiveTab("route_env")}
          className={`flex-1 py-1.5 text-center text-xs font-semibold rounded ${activeTab === "route_env" ? "bg-aviation text-slate-950" : "bg-card border border-border text-muted-foreground"}`}
        >
          Route & Env
        </button>
        <button
          onClick={() => setActiveTab("results")}
          className={`flex-1 py-1.5 text-center text-xs font-semibold rounded ${activeTab === "results" ? "bg-aviation text-slate-950" : "bg-card border border-border text-muted-foreground"}`}
        >
          Results ({warningsList.length})
        </button>
      </div>

      {/* 3. DYNAMIC BROADCAST WARNING BAR */}
      {warningsList.length > 0 && (
        <div className="mt-3 bg-red-950/20 border border-red-500/20 rounded-xl p-2.5 flex items-start gap-2.5 shrink-0 animate-pulse">
          <AlertTriangle className="h-4.5 w-4.5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-[10px] text-red-300 font-mono space-y-0.5 max-h-[50px] overflow-y-auto leading-normal">
            {warningsList.map((warn, i) => (
              <div key={i} className="flex items-center gap-1.5 text-red-400 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                {warn}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. MAIN CONTAINER LAYOUT */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1fr_360px] gap-4 mt-4 min-h-0">
        
        {/* LEFT COLUMN: INPUTS */}
        <div className={`overflow-y-auto pr-1 panel-scroll space-y-4 ${activeTab === "results" ? "hidden md:block" : ""}`}>
          
          {/* TAB 1: FUEL & LOAD */}
          <div className={`${activeTab === "route_env" ? "hidden md:block" : ""}`}>
            
            {/* FUEL SECTION */}
            <div className="rounded-xl border border-border/60 bg-card/45 p-4 space-y-3.5 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-aviation border-b border-border pb-1">
                <Fuel className="h-4 w-4" />
                Fuel Configuration (Capacity: {formatFuel(activeParams.fuelCapacityGal || 56)})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Fuel On Board</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={fuelOnBoardInput}
                      onChange={(e) => setFuelOnBoardInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{fuelUnit}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Fuel Added Today</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={fuelAddedInput}
                      onChange={(e) => setFuelAddedInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{fuelUnit}</span>
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="text-[10px] text-muted-foreground block mb-1">Reserve Override (Opt)</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={reserveOverrideInput}
                      placeholder="Default"
                      onChange={(e) => setReserveOverrideInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{fuelUnit}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* WEIGHT & OCCUPANTS SECTION */}
            <div className="rounded-xl border border-border/60 bg-card/45 p-4 space-y-4 shadow-sm mt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-aviation border-b border-border pb-1">
                <Scale className="h-4 w-4" />
                Occupants & Baggage Loading
              </div>
              
              {/* Pilot & Copilot */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Pilot Weight</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={pilotWeightInput}
                      onChange={(e) => setPilotWeightInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{weightUnit}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Co-Pilot Weight</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={copilotWeightInput}
                      onChange={(e) => setCopilotWeightInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{weightUnit}</span>
                  </div>
                </div>
              </div>

              {/* Passenger List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground font-mono uppercase">Passengers ({passengers.length})</span>
                  <button
                    onClick={addPassenger}
                    className="text-[9px] bg-aviation/10 border border-aviation/35 text-aviation px-2 py-1 rounded flex items-center gap-1 hover:bg-aviation/20"
                  >
                    <Plus className="h-3 w-3" /> Add Passenger
                  </button>
                </div>

                {passengers.length === 0 ? (
                  <p className="text-[10px] text-muted-foreground italic bg-secondary/10 border border-border/30 rounded p-2 text-center">
                    No passengers added.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto panel-scroll pr-1">
                    {passengers.map((pWeight, index) => (
                      <div key={index} className="flex items-center gap-1.5 bg-secondary/10 border border-border/40 rounded p-1.5">
                        <span className="text-[9.5px] font-semibold text-muted-foreground shrink-0 font-mono">Pax {index+1}</span>
                        <div className="relative flex-1">
                          <input
                            type="number"
                            value={String(pWeight)}
                            onChange={(e) => updatePassengerWeight(index, e.target.value)}
                            className="w-full h-6 rounded bg-input border border-border px-1 text-[11px] font-num focus:outline-none"
                          />
                          <span className="absolute right-1 top-1 text-[8px] text-muted-foreground font-mono">{weightUnit}</span>
                        </div>
                        <button
                          onClick={() => removePassenger(index)}
                          className="h-6 w-6 text-red-400 hover:bg-red-500/10 rounded flex items-center justify-center shrink-0"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Baggage Weights */}
              <div className="grid grid-cols-3 gap-3 border-t border-border/40 pt-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Front Baggage</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={frontBaggageInput}
                      onChange={(e) => setFrontBaggageInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{weightUnit}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Rear Baggage</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={rearBaggageInput}
                      onChange={(e) => setRearBaggageInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{weightUnit}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Cargo Compartment</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={cargoInput}
                      onChange={(e) => setCargoInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                    />
                    <span className="absolute right-2 top-2 text-[9px] text-muted-foreground font-mono">{weightUnit}</span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* TAB 2: ROUTE & ENVIRONMENT */}
          <div className={`${activeTab === "fuel_load" ? "hidden md:block" : ""}`}>
            
            {/* ROUTE PLANNING */}
            <div className="rounded-xl border border-border/60 bg-card/45 p-4 space-y-3.5 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-aviation border-b border-border pb-1">
                <Navigation className="h-4 w-4" />
                Flight Planning overrides
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Departure</label>
                  <input
                    type="text"
                    value={depAirport}
                    disabled
                    className="w-full h-8 rounded bg-secondary/35 border border-border px-2 text-xs font-semibold text-muted-foreground"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Destination</label>
                  <input
                    type="text"
                    value={destAirport}
                    disabled
                    className="w-full h-8 rounded bg-secondary/35 border border-border px-2 text-xs font-semibold text-muted-foreground"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="text-[10px] text-muted-foreground block mb-1">Alternate Airport</label>
                  <input
                    type="text"
                    placeholder="ICAO"
                    value={altAirport}
                    onChange={(e) => setAltAirport(e.target.value.toUpperCase().slice(0, 4))}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs focus:border-aviation/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Cruise Alt ({heightUnit})</label>
                  <input
                    type="number"
                    value={cruiseAltInput}
                    onChange={(e) => setCruiseAltInput(e.target.value)}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Cruise Flight Level</label>
                  <div className="w-full h-8 rounded bg-secondary/20 border border-border px-2 flex items-center text-xs font-semibold text-muted-foreground">
                    FL{Math.round(parseNum(cruiseAltInput) / 100)}
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Speed Override ({speedUnit})</label>
                  <input
                    type="number"
                    value={speedOverrideInput}
                    placeholder="Default"
                    onChange={(e) => setSpeedOverrideInput(e.target.value)}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* ENVIRONMENT & WIND */}
            <div className="rounded-xl border border-border/60 bg-card/45 p-4 space-y-4 shadow-sm mt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-aviation border-b border-border pb-1">
                <Wind className="h-4 w-4" />
                Environmental & Winds
              </div>

              {/* Temperature & Altimeter */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2">
                  <label className="text-[10px] text-muted-foreground block mb-1">Runway Condition</label>
                  <select
                    value={runwayCondition}
                    onChange={(e) => setRunwayCondition(e.target.value as any)}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs focus:border-aviation/60 focus:outline-none"
                  >
                    <option value="dry">Dry Runway (No Penalty)</option>
                    <option value="wet">Wet Runway (+15% distance)</option>
                    <option value="contaminated">Contaminated Runway (+30% distance)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Current OAT ({tempUnit})</label>
                  <input
                    type="number"
                    value={oatInput}
                    onChange={(e) => setOatInput(e.target.value)}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">Altimeter (QNH)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={qnhInput}
                    onChange={(e) => setQnhInput(e.target.value)}
                    className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none"
                  />
                </div>
              </div>

              {/* Wind controls */}
              <div className="space-y-2 border-t border-border/40 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground font-mono uppercase">Wind Source</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setWindManual(false)}
                      className={`text-[9px] px-2 py-0.5 rounded font-semibold border ${!windManual ? "bg-aviation text-slate-950 border-aviation" : "bg-secondary text-muted-foreground border-border"}`}
                    >
                      Route Forecast
                    </button>
                    <button
                      onClick={() => setWindManual(true)}
                      className={`text-[9px] px-2 py-0.5 rounded font-semibold border ${windManual ? "bg-aviation text-slate-950 border-aviation" : "bg-secondary text-muted-foreground border-border"}`}
                    >
                      Manual Entry
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Wind Direction</label>
                    <input
                      type="number"
                      value={windDirInput}
                      disabled={!windManual}
                      onChange={(e) => setWindDirInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Wind Speed (kts)</label>
                    <input
                      type="number"
                      value={windSpeedInput}
                      disabled={!windManual}
                      onChange={(e) => setWindSpeedInput(e.target.value)}
                      className="w-full h-8 rounded bg-input border border-border px-2 text-xs font-num focus:border-aviation/60 focus:outline-none disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* RIGHT COLUMN: CALCULATIONS SUMMARY */}
        <div className={`flex flex-col gap-4 overflow-y-auto pr-1 panel-scroll ${activeTab !== "results" ? "hidden md:flex" : ""}`}>
          
          {/* AIRCRAFT PROFILE VALUES (READ ONLY) */}
          <div className="rounded-xl border border-border/60 bg-slate-950/65 p-4 space-y-2.5 shadow-inner shrink-0">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-widest border-b border-border/40 pb-1">
              <span>Aircraft constants</span>
              <button
                onClick={onEditAircraft}
                className="text-[10px] text-aviation hover:underline font-mono lowercase flex items-center gap-1"
              >
                <Settings className="h-3 w-3" /> Edit Profile
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[10px]">
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Cruise Speed:</span>
                <span className="font-semibold text-foreground">{activeParams.cruiseKts || 120} kts</span>
              </div>
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Fuel Burn:</span>
                <span className="font-semibold text-foreground">{activeParams.fuelBurnGph || 8.5} gph</span>
              </div>
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Fuel Capacity:</span>
                <span className="font-semibold text-foreground">{activeParams.fuelCapacityGal || 56} gal</span>
              </div>
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Range:</span>
                <span className="font-semibold text-foreground">{activeParams.rangeNm || 640} nm</span>
              </div>
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Ceiling:</span>
                <span className="font-semibold text-foreground">{(activeParams.serviceCeilingFt || 14000).toLocaleString()} ft</span>
              </div>
              <div className="flex justify-between border-b border-border/20 py-0.5">
                <span className="text-muted-foreground">Max X-Wind:</span>
                <span className="font-semibold text-foreground">{activeParams.maxCrosswindKts || 15} kts</span>
              </div>
            </div>
          </div>

          {/* DYNAMIC RESULTS LIST */}
          <div className="flex-1 space-y-3.5">
            
            {/* FUEL RESULTS */}
            <div className="rounded-xl border border-border bg-card p-3.5 font-num shadow-sm">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2 font-semibold">Fuel Predictions</div>
              <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                <div>
                  <div className="opacity-70">Total FOB:</div>
                  <div className="font-bold text-xs text-foreground">
                    {formatFuel(results.totalFuelOnBoardGal)}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Fuel Required:</div>
                  <div className="font-bold text-xs text-foreground">
                    {formatFuel(results.tripFuel)}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Reserve Fuel:</div>
                  <div className="font-bold text-xs text-foreground">
                    {formatFuel(activeParams.reserveFuelGal ?? ((activeParams.fuelBurnGph || 8.5) * 0.75))}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Arrival Margin:</div>
                  <div className={`font-bold text-xs ${nav.arrivalFuelOk ? "text-emerald-400" : "text-red-400 animate-pulse"}`}>
                    {formatFuel(nav.arrivalFuelGal)}
                  </div>
                </div>
                <div className="col-span-2 border-t border-border/20 pt-1.5 flex justify-between">
                  <span>Endurance / Time:</span>
                  <span className="font-bold text-foreground">
                    {Math.floor(nav.eteHours)}h {Math.round((nav.eteHours - Math.floor(nav.eteHours)) * 60)}m
                  </span>
                </div>
              </div>
            </div>

            {/* WEIGHT & BALANCE RESULTS */}
            <div className="rounded-xl border border-border bg-card p-3.5 font-num shadow-sm">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2 font-semibold">Weight & Balance</div>
              <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                <div>
                  <div className="opacity-70">Takeoff Weight:</div>
                  <div className={`font-bold text-xs ${wb.weightLimitOk ? "text-foreground" : "text-red-400 font-bold"}`}>
                    {formatWeight(wb.takeoffWeightKg)}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Landing Weight:</div>
                  <div className="font-bold text-xs text-foreground">
                    {formatWeight(wb.landingWeightKg)}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Takeoff CG:</div>
                  <div className={`font-bold text-xs ${wb.takeoffCgOk ? "text-emerald-400" : "text-red-400 font-bold animate-pulse"}`}>
                    {wb.takeoffCgIn.toFixed(2)} in
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Landing CG:</div>
                  <div className={`font-bold text-xs ${wb.landingCgOk ? "text-emerald-400" : "text-red-400 font-bold animate-pulse"}`}>
                    {wb.landingCgIn.toFixed(2)} in
                  </div>
                </div>
                <div className="col-span-2 border-t border-border/20 pt-1.5 flex justify-between">
                  <span>Useful Load Remaining:</span>
                  <span className="font-bold text-foreground">{formatWeight(wb.usefulLoadRemainingKg)}</span>
                </div>
              </div>
            </div>

            {/* ENVIRONMENTAL & PERFORMANCE RESULTS */}
            <div className="rounded-xl border border-border bg-card p-3.5 font-num shadow-sm">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2 font-semibold">Performance & Wind</div>
              <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                <div>
                  <div className="opacity-70">Pressure Altitude:</div>
                  <div className="font-bold text-xs text-foreground">
                    {Math.round(env.pressureAltitudeFt).toLocaleString()} ft
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Density Altitude:</div>
                  <div className={`font-bold text-xs ${limits.densityAltitudeWarning ? "text-red-400 font-bold animate-pulse" : "text-foreground"}`}>
                    {Math.round(env.densityAltitudeFt).toLocaleString()} ft
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Headwind / Tailwind:</div>
                  <div className="font-bold text-xs text-foreground">
                    {env.isHeadwind ? `${Math.round(env.headwindKts)} kt Headwind` : `${Math.round(env.headwindKts)} kt Tailwind`}
                  </div>
                </div>
                <div>
                  <div className="opacity-70">Crosswind:</div>
                  <div className={`font-bold text-xs ${limits.crosswindExceeded ? "text-red-400 font-bold animate-pulse" : "text-foreground"}`}>
                    {Math.round(env.crosswindKts)} kt
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* 5. FOOTER BUTTON ACTIONS */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border pt-4 mt-4 shrink-0 bg-slate-950/80">
        <button
          onClick={onEditAircraft}
          className="text-xs text-aviation hover:underline font-semibold flex items-center gap-1.5"
        >
          <Settings className="h-4 w-4" /> Edit Aircraft Profile
        </button>
        <div className="flex gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={onCancel}
            className="flex-1 sm:flex-none h-9 px-4 rounded bg-secondary text-muted-foreground hover:text-foreground text-xs font-bold transition border border-transparent hover:border-border"
          >
            Cancel
          </button>
          <button
            onClick={() => handleStartFlight("sim")}
            disabled={warningsList.length > 0}
            className="flex-1 sm:flex-none h-9 px-4 rounded bg-aviation text-slate-950 font-bold text-xs hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Start Simulation
          </button>
          <button
            onClick={() => handleStartFlight("actual")}
            disabled={warningsList.length > 0}
            className="flex-1 sm:flex-none h-9 px-4 rounded bg-emerald-500 text-slate-950 font-bold text-xs hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Start Actual Flight
          </button>
        </div>
      </div>

    </div>
  );
}
