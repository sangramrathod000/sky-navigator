import type { AircraftParams } from "@/components/weather/FlightPlanPanel";

// Standard densities for aviation
export const FUEL_DENSITY_AVGAS_LB_GAL = 6.01;
export const FUEL_DENSITY_JETA_LB_GAL = 6.7;
export const LB_TO_KG = 0.45359237;
export const KG_TO_LB = 2.20462262;
export const GAL_TO_LTR = 3.78541;

export interface WeightBalanceResult {
  takeoffWeightKg: number;
  landingWeightKg: number;
  takeoffWeightLb: number;
  landingWeightLb: number;
  takeoffCgIn: number;
  landingCgIn: number;
  weightLimitOk: boolean;
  takeoffCgOk: boolean;
  landingCgOk: boolean;
  payloadRemainingKg: number;
  usefulLoadRemainingKg: number;
  weightDistribution: {
    emptyWeightKg: number;
    fuelWeightKg: number;
    occupantsWeightKg: number;
    baggageWeightKg: number;
  };
}

export interface NavigationResult {
  distanceRemainingNm: number;
  eteHours: number;
  etaLabel: string;
  arrivalFuelGal: number;
  arrivalFuelOk: boolean;
  topOfClimbDistNm: number;
  topOfClimbTimeMin: number;
  topOfDescentDistNm: number;
  topOfDescentTimeMin: number;
  requiredGroundSpeedKts: number;
}

export interface EnvironmentalResult {
  pressureAltitudeFt: number;
  densityAltitudeFt: number;
  headwindKts: number;
  crosswindKts: number;
  isHeadwind: boolean; // false means tailwind
  climbRatePenaltyPct: number;
  takeoffDistancePenaltyPct: number;
}

export interface SafetyAlerts {
  lowFuel: boolean;
  weightExceeded: boolean;
  cgExceeded: boolean;
  crosswindExceeded: boolean;
  densityAltitudeWarning: boolean;
  runwayPerformanceWarning: boolean;
  poorGpsAccuracy: boolean;
}

/**
 * Resolves aircraft empty weights and MTOW with sensible defaults if missing.
 */
export function getAircraftWeightConstants(params: AircraftParams) {
  let mgwKg = params.mgwKg;
  let emptyWeightKg = params.emptyWeightKg;
  let usefulLoadKg = params.usefulLoadKg;

  // Sensible POH defaults if not defined in profile
  if (!mgwKg || !emptyWeightKg) {
    if (params.id === "c172" || params.name.toLowerCase().includes("172")) {
      mgwKg = mgwKg ?? 1157; // 2550 lbs
      emptyWeightKg = emptyWeightKg ?? 726; // 1600 lbs
      usefulLoadKg = usefulLoadKg ?? (mgwKg - emptyWeightKg);
    } else if (params.id === "b407" || params.name.toLowerCase().includes("407") || params.name.toLowerCase().includes("bell")) {
      mgwKg = mgwKg ?? 2381; // 5250 lbs
      emptyWeightKg = emptyWeightKg ?? 1224; // 2700 lbs
      usefulLoadKg = usefulLoadKg ?? (mgwKg - emptyWeightKg);
    } else {
      mgwKg = mgwKg ?? 816; // 1800 lbs
      emptyWeightKg = emptyWeightKg ?? 499; // 1100 lbs
      usefulLoadKg = usefulLoadKg ?? (mgwKg - emptyWeightKg);
    }
  }

  return {
    mgwKg,
    emptyWeightKg,
    usefulLoadKg: usefulLoadKg ?? (mgwKg - emptyWeightKg),
  };
}

/**
 * Weight & Balance CG calculator using station arms.
 * Internal calculations are performed in Lbs and Inches to align with FAA/POH standards.
 */
export function calculateWeightAndBalance(
  params: AircraftParams,
  fuelOnBoardGal: number,
  tripFuelGal: number,
  pilotWeightKg: number,
  copilotWeightKg: number,
  passengersKg: number[],
  frontBaggageKg: number,
  rearBaggageKg: number,
  cargoWeightKg: number,
): WeightBalanceResult {
  const { mgwKg, emptyWeightKg, usefulLoadKg } = getAircraftWeightConstants(params);

  // Convert all weights to Lbs for standard aviation CG math (Inches/Lbs)
  const emptyLb = emptyWeightKg * KG_TO_LB;
  const mgwLb = mgwKg * KG_TO_LB;

  const isHelo = params.category === "Helo" || params.id === "b407";
  const fuelDensity = isHelo ? FUEL_DENSITY_JETA_LB_GAL : FUEL_DENSITY_AVGAS_LB_GAL;
  
  const takeoffFuelLb = fuelOnBoardGal * fuelDensity;
  const landingFuelLb = Math.max(0, fuelOnBoardGal - tripFuelGal) * fuelDensity;
  const tripFuelLb = tripFuelGal * fuelDensity;

  const pilotLb = pilotWeightKg * KG_TO_LB;
  const copilotLb = copilotWeightKg * KG_TO_LB;
  const cabinPaxLb = passengersKg.reduce((sum, w) => sum + w, 0) * KG_TO_LB;
  const frontBaggageLb = frontBaggageKg * KG_TO_LB;
  const rearBaggageLb = rearBaggageKg * KG_TO_LB;
  const cargoLb = cargoWeightKg * KG_TO_LB;

  // Station Arms (inches from datum)
  let emptyArm = 38.5;
  let frontSeatArm = 37.0; // Pilot/Co-pilot
  let rearSeatArm = 73.0;  // Passengers
  let fuelArm = 48.0;
  let frontBagArm = 95.0;
  let rearBagArm = 123.0;
  let cgLimitMin = 35.0;
  let cgLimitMax = 47.3;

  if (isHelo) {
    // Bell 407 parameters
    emptyArm = 110.0;
    frontSeatArm = 65.0; // Pilot/Co-pilot
    rearSeatArm = 104.0; // Cabin seats
    fuelArm = 118.0;
    frontBagArm = 150.0; // Baggage/Cargo compartment
    rearBagArm = 150.0;
    cgLimitMin = 106.0;
    cgLimitMax = 114.0;
  } else if (params.id === "custom" || params.id.startsWith("custom_")) {
    emptyArm = 40.0;
    frontSeatArm = 38.0;
    rearSeatArm = 75.0;
    fuelArm = 48.0;
    frontBagArm = 95.0;
    rearBagArm = 123.0;
    cgLimitMin = 36.0;
    cgLimitMax = 48.0;
  }

  // Takeoff Weight & Moment
  const occupantsLb = pilotLb + copilotLb + cabinPaxLb;
  const totalBaggageLb = frontBaggageLb + rearBaggageLb + cargoLb;
  
  const takeoffWeightLb = emptyLb + takeoffFuelLb + occupantsLb + totalBaggageLb;
  
  // Calculate Moments: Weight * Arm
  const takeoffMoment =
    (emptyLb * emptyArm) +
    (takeoffFuelLb * fuelArm) +
    ((pilotLb + copilotLb) * frontSeatArm) +
    (cabinPaxLb * rearSeatArm) +
    (frontBaggageLb * frontBagArm) +
    ((rearBaggageLb + cargoLb) * rearBagArm);

  const takeoffCgIn = takeoffWeightLb > 0 ? takeoffMoment / takeoffWeightLb : 0;

  // Landing Weight & Moment
  const landingWeightLb = Math.max(emptyLb, takeoffWeightLb - tripFuelLb);
  const landingMoment =
    (emptyLb * emptyArm) +
    (landingFuelLb * fuelArm) +
    ((pilotLb + copilotLb) * frontSeatArm) +
    (cabinPaxLb * rearSeatArm) +
    (frontBaggageLb * frontBagArm) +
    ((rearBaggageLb + cargoLb) * rearBagArm);

  const landingCgIn = landingWeightLb > 0 ? landingMoment / landingWeightLb : 0;

  // Metric values for UI
  const takeoffWeightKg = takeoffWeightLb * LB_TO_KG;
  const landingWeightKg = landingWeightLb * LB_TO_KG;
  const payloadRemainingKg = Math.max(0, mgwKg - emptyWeightKg - (takeoffFuelLb * LB_TO_KG));
  const usefulLoadRemainingKg = Math.max(0, usefulLoadKg - (occupantsLb * LB_TO_KG) - (totalBaggageLb * LB_TO_KG));

  return {
    takeoffWeightKg,
    landingWeightKg,
    takeoffWeightLb,
    landingWeightLb,
    takeoffCgIn,
    landingCgIn,
    weightLimitOk: takeoffWeightLb <= mgwLb && landingWeightLb <= mgwLb,
    takeoffCgOk: takeoffCgIn >= cgLimitMin && takeoffCgIn <= cgLimitMax,
    landingCgOk: landingCgIn >= cgLimitMin && landingCgIn <= cgLimitMax,
    payloadRemainingKg,
    usefulLoadRemainingKg,
    weightDistribution: {
      emptyWeightKg,
      fuelWeightKg: takeoffFuelLb * LB_TO_KG,
      occupantsWeightKg: occupantsLb * LB_TO_KG,
      baggageWeightKg: totalBaggageLb * LB_TO_KG,
    },
  };
}

/**
 * Environmental Calculations: Altitudes, Wind components, Performance Penalties.
 */
export function calculateEnvironmental(
  elevationFt: number,
  cruiseAltFt: number,
  oatC: number,
  qnhInHg: number,
  windSpeedKts: number,
  windDirFromT: number,
  runwayHeadingDeg: number,
): EnvironmentalResult {
  // Pressure Altitude (PA) = Cruise Altitude + (29.92 - QNH) * 1000
  const pressureAltitudeFt = Math.max(0, cruiseAltFt + (29.92 - qnhInHg) * 1000);

  // ISA Temperature at Pressure Altitude
  const isaTempC = 15 - 1.98 * (pressureAltitudeFt / 1000);

  // Density Altitude (DA) = PA + (120 * (OAT - ISA Temp))
  const densityAltitudeFt = Math.max(0, pressureAltitudeFt + 120 * (oatC - isaTempC));

  // Wind Components
  const angleRad = ((windDirFromT - runwayHeadingDeg) * Math.PI) / 180;
  const headwindKts = windSpeedKts * Math.cos(angleRad);
  const crosswindKts = Math.abs(windSpeedKts * Math.sin(angleRad));

  // Performance Penalties
  let climbRatePenaltyPct = 0;
  let takeoffDistancePenaltyPct = 0;

  if (densityAltitudeFt > 3000) {
    const excessThousands = (densityAltitudeFt - 3000) / 1000;
    climbRatePenaltyPct = excessThousands * 8; // 8% climb loss per 1000ft DA above 3k
    takeoffDistancePenaltyPct = excessThousands * 10; // 10% takeoff distance increase per 1000ft DA above 3k
  }

  return {
    pressureAltitudeFt,
    densityAltitudeFt,
    headwindKts: Math.abs(headwindKts),
    crosswindKts,
    isHeadwind: headwindKts >= 0,
    climbRatePenaltyPct,
    takeoffDistancePenaltyPct,
  };
}

/**
 * Fuel & Navigation calculations.
 */
export function calculateNavigation(
  params: AircraftParams,
  distanceNm: number,
  cruiseSpeedKts: number,
  fuelOnBoardGal: number,
  tripFuelGal: number,
  reserveFuelOverrideGal?: number,
): NavigationResult {
  const speed = cruiseSpeedKts > 0 ? cruiseSpeedKts : (params.cruiseKts || 120);
  const burnRate = params.fuelBurnGph || 8.5;
  const reserveRequired = reserveFuelOverrideGal ?? params.reserveFuelGal ?? (burnRate * 0.75); // default 45 min

  const eteHours = speed > 0 ? distanceNm / speed : 0;
  const arrivalFuelGal = fuelOnBoardGal - tripFuelGal;
  const arrivalFuelOk = arrivalFuelGal >= reserveRequired;

  // ETA Calculation
  const now = new Date();
  const etaMs = now.getTime() + eteHours * 3600 * 1000;
  const etaDate = new Date(etaMs);
  const etaLabel = 
    String(etaDate.getHours()).padStart(2, "0") + ":" + 
    String(etaDate.getMinutes()).padStart(2, "0");

  // Top of Climb (TOC) & Top of Descent (TOD)
  const climbRate = params.climbRateFpm || 700;
  const descentRate = params.descentRateFpm || 500;

  // Assuming departure sea level / 0 ft elevation for setup calculations
  const cruiseAlt = params.serviceCeilingFt ? Math.min(params.serviceCeilingFt, 5000) : 5000;
  const topOfClimbTimeMin = climbRate > 0 ? cruiseAlt / climbRate : 0;
  const topOfClimbDistNm = (topOfClimbTimeMin / 60) * speed;

  const topOfDescentTimeMin = descentRate > 0 ? cruiseAlt / descentRate : 0;
  const topOfDescentDistNm = (topOfDescentTimeMin / 60) * speed;

  return {
    distanceRemainingNm: distanceNm,
    eteHours,
    etaLabel,
    arrivalFuelGal,
    arrivalFuelOk,
    topOfClimbDistNm,
    topOfClimbTimeMin,
    topOfDescentDistNm,
    topOfDescentTimeMin,
    requiredGroundSpeedKts: speed,
  };
}
