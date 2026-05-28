export type AircraftCategory = "GA" | "Turboprop" | "Jet" | "Helo";

export interface Aircraft {
  id: string;
  name: string;
  category: AircraftCategory;
  cruiseKts: number;        // TAS at typical cruise
  climbFpm: number;
  descentFpm: number;
  serviceCeilingFt: number;
  fuelBurnGph: number;      // gallons / hour at cruise
  fuelCapacityGal: number;
  rangeNm: number;
  vneKts: number;           // never-exceed
  vnoKts: number;           // max structural cruising
  maxCrosswindKts: number;
  icingCapable: boolean;
  pressurized: boolean;
}

export const AIRCRAFT: Aircraft[] = [
  { id: "c172",   name: "Cessna 172 Skyhawk",  category: "GA",        cruiseKts: 122, climbFpm: 720,  descentFpm: 500,  serviceCeilingFt: 14000, fuelBurnGph: 8.5,  fuelCapacityGal: 53,   rangeNm: 640,  vneKts: 163, vnoKts: 129, maxCrosswindKts: 15, icingCapable: false, pressurized: false },
  { id: "pa28",   name: "Piper PA-28 Cherokee", category: "GA",        cruiseKts: 125, climbFpm: 660,  descentFpm: 500,  serviceCeilingFt: 14300, fuelBurnGph: 9.0,  fuelCapacityGal: 50,   rangeNm: 565,  vneKts: 171, vnoKts: 140, maxCrosswindKts: 17, icingCapable: false, pressurized: false },
  { id: "da40",   name: "Diamond DA40",         category: "GA",        cruiseKts: 154, climbFpm: 1120, descentFpm: 600,  serviceCeilingFt: 16400, fuelBurnGph: 7.5,  fuelCapacityGal: 41,   rangeNm: 720,  vneKts: 178, vnoKts: 129, maxCrosswindKts: 20, icingCapable: false, pressurized: false },
  { id: "c208",   name: "Cessna 208 Caravan",   category: "Turboprop", cruiseKts: 186, climbFpm: 975,  descentFpm: 800,  serviceCeilingFt: 25000, fuelBurnGph: 50,   fuelCapacityGal: 335,  rangeNm: 1070, vneKts: 175, vnoKts: 175, maxCrosswindKts: 20, icingCapable: true,  pressurized: false },
  { id: "b200",   name: "Beechcraft King Air B200", category: "Turboprop", cruiseKts: 290, climbFpm: 2450, descentFpm: 1500, serviceCeilingFt: 35000, fuelBurnGph: 110,  fuelCapacityGal: 544,  rangeNm: 1580, vneKts: 263, vnoKts: 263, maxCrosswindKts: 25, icingCapable: true,  pressurized: true },
  { id: "atr72",  name: "ATR 72-600",           category: "Turboprop", cruiseKts: 275, climbFpm: 1355, descentFpm: 1500, serviceCeilingFt: 25000, fuelBurnGph: 220,  fuelCapacityGal: 1535, rangeNm: 825,  vneKts: 285, vnoKts: 275, maxCrosswindKts: 35, icingCapable: true,  pressurized: true },
  { id: "q400",   name: "Bombardier Q400",      category: "Turboprop", cruiseKts: 360, climbFpm: 1700, descentFpm: 1800, serviceCeilingFt: 27000, fuelBurnGph: 320,  fuelCapacityGal: 1724, rangeNm: 1100, vneKts: 360, vnoKts: 360, maxCrosswindKts: 36, icingCapable: true,  pressurized: true },
  { id: "a320",   name: "Airbus A320",          category: "Jet",       cruiseKts: 447, climbFpm: 2500, descentFpm: 2000, serviceCeilingFt: 39000, fuelBurnGph: 660,  fuelCapacityGal: 6400, rangeNm: 3300, vneKts: 350, vnoKts: 350, maxCrosswindKts: 38, icingCapable: true,  pressurized: true },
  { id: "b738",   name: "Boeing 737-800",       category: "Jet",       cruiseKts: 453, climbFpm: 2500, descentFpm: 2000, serviceCeilingFt: 41000, fuelBurnGph: 760,  fuelCapacityGal: 6875, rangeNm: 2935, vneKts: 350, vnoKts: 340, maxCrosswindKts: 36, icingCapable: true,  pressurized: true },
  { id: "b407",   name: "Bell 407 (Helicopter)",  category: "Helo",    cruiseKts: 133, climbFpm: 1735, descentFpm: 1000, serviceCeilingFt: 18690, fuelBurnGph: 39,   fuelCapacityGal: 127,  rangeNm: 330,  vneKts: 140, vnoKts: 140, maxCrosswindKts: 17, icingCapable: false, pressurized: false },
  { id: "aw139",  name: "Leonardo AW139 (Helicopter)", category: "Helo", cruiseKts: 165, climbFpm: 2140, descentFpm: 1200, serviceCeilingFt: 20000, fuelBurnGph: 130,  fuelCapacityGal: 408,  rangeNm: 573,  vneKts: 167, vnoKts: 167, maxCrosswindKts: 22, icingCapable: true,  pressurized: false },
];

export function getAircraft(id: string): Aircraft | undefined {
  return AIRCRAFT.find((a) => a.id === id);
}
