"use client";

import { useState, useEffect } from "react";

export type HeightUnit = "ft" | "m";
export type FuelUnit = "gal" | "ltr" | "kg";
export type SpeedUnit = "kts" | "kmh" | "mph";
export type WeightUnit = "lbs" | "kg";
export type TempUnit = "C" | "F";

export interface MeasurementUnits {
  height: HeightUnit;
  fuel: FuelUnit;
  speed: SpeedUnit;
  weight: WeightUnit;
  temp: TempUnit;
}

const DEFAULT_UNITS: MeasurementUnits = {
  height: "ft",
  fuel: "gal",
  speed: "kts",
  weight: "lbs",
  temp: "C",
};

export function useMeasurementUnits() {
  const [units, setUnits] = useState<MeasurementUnits>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("measurement-units");
        if (saved) {
          return { ...DEFAULT_UNITS, ...JSON.parse(saved) };
        }
      } catch (e) {
        console.error("Error reading measurement units", e);
      }
    }
    return DEFAULT_UNITS;
  });

  const updateUnits = (newUnits: Partial<MeasurementUnits>) => {
    setUnits((prev) => {
      const updated = { ...prev, ...newUnits };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("measurement-units", JSON.stringify(updated));
          // Dispatch a custom event to notify other components/tabs of the change
          window.dispatchEvent(new Event("measurement-units-changed"));
        } catch (e) {
          console.error("Error saving measurement units", e);
        }
      }
      return updated;
    });
  };

  useEffect(() => {
    const handleStorageChange = () => {
      try {
        const saved = localStorage.getItem("measurement-units");
        if (saved) {
          setUnits((prev) => ({ ...prev, ...JSON.parse(saved) }));
        }
      } catch (e) {}
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("measurement-units-changed", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("measurement-units-changed", handleStorageChange);
    };
  }, []);

  return { units, updateUnits };
}
