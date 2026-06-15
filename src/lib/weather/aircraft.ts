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
  { id: "b407",   name: "Bell 407 (Helicopter)",  category: "Helo",    cruiseKts: 133, climbFpm: 1735, descentFpm: 1000, serviceCeilingFt: 18690, fuelBurnGph: 39,   fuelCapacityGal: 127,  rangeNm: 330,  vneKts: 140, vnoKts: 140, maxCrosswindKts: 17, icingCapable: false, pressurized: false },
];

export function getAircraft(id: string): Aircraft | undefined {
  return AIRCRAFT.find((a) => a.id === id);
}
