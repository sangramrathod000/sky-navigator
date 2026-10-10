import { useCallback, useEffect, useMemo, useState } from "react";
import { newId } from "../id";
import { haversineNm, initialBearing, trueToMag, windTriangle, formatHM, type Pt } from "./flightMath";
import { AIRCRAFT, getAircraft, type Aircraft } from "./aircraft";

export type WaypointType = "airport" | "vor" | "fix" | "helipad" | "user";

export interface FpWaypoint {
  id: string;
  ident: string;
  name: string;
  lat: number;
  lon: number;
  type: WaypointType;
  /** Links to a saved CustomMarker for elevation, notes, etc. */
  markerId?: string;
}

export interface LegWind {
  speedKts: number;
  dirFromTrue: number;
  tempC?: number;
  source?: "model" | "manual";
  fetchedAtUtc?: string;
}

export interface ComputedLeg {
  from: FpWaypoint;
  to: FpWaypoint;
  distanceNm: number;
  trueCourse: number;
  magCourse: number;
  groundSpeedKts: number;
  trueHeading: number;
  eteHours: number;
  fuelGal: number;
  headwindKts: number;
  crosswindKts: number;
  wind?: LegWind;
}

export interface FlightPlanState {
  aircraftId: string;
  cruiseAltFt: number;
  waypoints: FpWaypoint[];
  legWinds: Record<number, LegWind>; // keyed by leg index
}

export type FlightPlanAircraftOverride = Partial<Aircraft> & Pick<Aircraft, "id">;

const STORAGE_KEY = "trilok.flightPlan.v1";
const DEFAULT_STATE: FlightPlanState = {
  aircraftId: AIRCRAFT[0].id,
  cruiseAltFt: 5000,
  waypoints: [],
  legWinds: {},
};

const CRUISE_LEVELS = [500, 1000, 2000, 3000, 5000, 8000, 10000];

function loadState(): FlightPlanState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_STATE, ...parsed, legWinds: parsed.legWinds ?? {} };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useFlightPlan() {
  const [state, setState] = useState<FlightPlanState>(DEFAULT_STATE);
  const [aircraftOverride, setAircraftOverrideState] = useState<FlightPlanAircraftOverride | null>(null);

  useEffect(() => {
    setState(loadState());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota */
    }
  }, [state]);

  const baseAircraft = getAircraft(state.aircraftId) ?? AIRCRAFT[0];
  const aircraft: Aircraft = {
    ...baseAircraft,
    ...(aircraftOverride?.id === state.aircraftId ? aircraftOverride : {}),
    id: state.aircraftId,
  };

  const legs: ComputedLeg[] = useMemo(() => {
    const out: ComputedLeg[] = [];
    for (let i = 0; i < state.waypoints.length - 1; i++) {
      const from = state.waypoints[i];
      const to = state.waypoints[i + 1];
      const distanceNm = haversineNm(from, to);
      const trueCourse = initialBearing(from, to);
      const mid: Pt = { lat: (from.lat + to.lat) / 2, lon: (from.lon + to.lon) / 2 };
      const magCourse = trueToMag(trueCourse, mid);
      const wind = state.legWinds[i];
      const tas = aircraft.cruiseKts;
      const wt = wind
        ? windTriangle(trueCourse, tas, wind.dirFromTrue, wind.speedKts)
        : { groundSpeedKts: tas, trueHeading: trueCourse, headwindKts: 0, crosswindKts: 0 };
      const eteHours = distanceNm / wt.groundSpeedKts;
      const fuelGal = eteHours * aircraft.fuelBurnGph;
      out.push({
        from,
        to,
        distanceNm,
        trueCourse,
        magCourse,
        groundSpeedKts: wt.groundSpeedKts,
        trueHeading: wt.trueHeading,
        eteHours,
        fuelGal,
        headwindKts: wt.headwindKts,
        crosswindKts: wt.crosswindKts,
        wind,
      });
    }
    return out;
  }, [state.waypoints, state.legWinds, aircraft.cruiseKts, aircraft.fuelBurnGph]);

  const totals = useMemo(() => {
    const distNm = legs.reduce((s, l) => s + l.distanceNm, 0);
    const eteH = legs.reduce((s, l) => s + l.eteHours, 0);
    const fuelGal = legs.reduce((s, l) => s + l.fuelGal, 0);
    return {
      distNm,
      eteH,
      fuelGal,
      eteLabel: formatHM(eteH),
      withinRange: distNm <= aircraft.rangeNm,
      altOk: state.cruiseAltFt <= aircraft.serviceCeilingFt,
      crosswindWarn: legs.some((l) => l.crosswindKts > aircraft.maxCrosswindKts),
    };
  }, [legs, aircraft, state.cruiseAltFt]);

  const setAircraft = (id: string) => setState((s) => ({ ...s, aircraftId: id }));
  const setAircraftOverride = useCallback(
    (override: FlightPlanAircraftOverride | null) => setAircraftOverrideState(override),
    [],
  );
  const setCruiseAlt = (ft: number) => {
    const snap = CRUISE_LEVELS.reduce((p, c) => (Math.abs(c - ft) < Math.abs(p - ft) ? c : p), CRUISE_LEVELS[0]);
    setState((s) => ({ ...s, cruiseAltFt: snap }));
  };
  const addWaypoint = (w: Omit<FpWaypoint, "id">) =>
    setState((s) => ({ ...s, waypoints: [...s.waypoints, { ...w, id: newId() }] }));
  const insertWaypoint = (index: number, w: Omit<FpWaypoint, "id">) =>
    setState((s) => {
      const at = Math.max(0, Math.min(index, s.waypoints.length));
      const next = [...s.waypoints];
      next.splice(at, 0, { ...w, id: newId() });
      return { ...s, waypoints: next, legWinds: {} };
    });
  const setRoute = (wps: Omit<FpWaypoint, "id">[]) =>
    setState((s) => ({
      ...s,
      waypoints: wps.map((w) => ({ ...w, id: newId() })),
      legWinds: {},
    }));
  const removeWaypoint = (id: string) =>
    setState((s) => ({ ...s, waypoints: s.waypoints.filter((w) => w.id !== id), legWinds: {} }));
  const moveWaypoint = (id: string, dir: -1 | 1) =>
    setState((s) => {
      const idx = s.waypoints.findIndex((w) => w.id === id);
      if (idx < 0) return s;
      const newIdx = idx + dir;
      if (newIdx < 0 || newIdx >= s.waypoints.length) return s;
      const next = [...s.waypoints];
      [next[idx], next[newIdx]] = [next[newIdx], next[idx]];
      return { ...s, waypoints: next, legWinds: {} };
    });
  const clearPlan = () => setState((s) => ({ ...s, waypoints: [], legWinds: {} }));
  const setLegWinds = (winds: Record<number, LegWind>) => setState((s) => ({ ...s, legWinds: winds }));
  const setModelLegWinds = (winds: Record<number, LegWind>) => setState((s) => {
    const manualWinds = Object.fromEntries(Object.entries(s.legWinds).filter(([, wind]) => wind.source === "manual"));
    return { ...s, legWinds: { ...winds, ...manualWinds } };
  });
  const renameWaypoint = (id: string, name: string) =>
    setState((s) => ({
      ...s,
      waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, ident: name, name } : w)),
    }));
  const updateWaypoint = (id: string, patch: Partial<Omit<FpWaypoint, "id">>) =>
    setState((s) => ({
      ...s,
      waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));

  return {
    aircraft,
    aircraftId: state.aircraftId,
    cruiseAltFt: state.cruiseAltFt,
    waypoints: state.waypoints,
    legs,
    totals,
    setAircraft,
    setAircraftOverride,
    setCruiseAlt,
    addWaypoint,
    insertWaypoint,
    setRoute,
    removeWaypoint,
    moveWaypoint,
    clearPlan,
    setLegWinds,
    setModelLegWinds,
    renameWaypoint,
    updateWaypoint,
    cruiseLevels: CRUISE_LEVELS,
  };
}

export type UseFlightPlan = ReturnType<typeof useFlightPlan>;
