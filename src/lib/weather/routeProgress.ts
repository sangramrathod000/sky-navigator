import { useRef } from "react";
import { haversineNm, initialBearing, type Pt } from "./flightMath";

// HUD-05 / CORE-07 / PS-01: ONE shared, sequence-aware "active waypoint" model.
// The target only ever moves FORWARD along the route (never snaps back to a waypoint already passed).
// - First GPS fix of a route: target = nearest waypoint (the pilot may join the route part-way). Reported as `joinedByNearest`.
// - Advance to the next waypoint when within ARRIVE_NM of the target, or when the aircraft has been within PASS_NM
//   of it and is now clearly moving away (flown past abeam).
const ARRIVE_NM = 1;
const PASS_NM = 3;
const AWAY_NM = 0.5;

interface WpLike extends Pt {
  id: string;
}

export interface RouteProgress {
  /** index of the waypoint being flown TO, or -1 when there is no route / no position */
  targetIdx: number;
  /** index into `legs` of the leg that ENDS at the target (legs[i] = waypoint i -> i+1), or -1 when flying to the first waypoint */
  legIdx: number;
  distNm: number | null;
  bearingTrue: number | null;
  finished: boolean;
  joinedByNearest: boolean;
}

export function useRouteProgress(waypoints: WpLike[], pos: Pt | null): RouteProgress {
  const sig = waypoints.map((w) => w.id).join("|");
  const st = useRef<{ sig: string; idx: number; minD: number; joined: boolean }>({
    sig: "",
    idx: -1,
    minD: Infinity,
    joined: false,
  });

  if (st.current.sig !== sig) st.current = { sig, idx: -1, minD: Infinity, joined: false };

  if (!pos || waypoints.length === 0) {
    return { targetIdx: -1, legIdx: -1, distNm: null, bearingTrue: null, finished: false, joinedByNearest: false };
  }

  const s = st.current;
  if (s.idx < 0) {
    let best = Infinity;
    let bi = 0;
    waypoints.forEach((w, i) => {
      const d = haversineNm(pos, w);
      if (d < best) {
        best = d;
        bi = i;
      }
    });
    s.idx = bi;
    s.minD = best;
    s.joined = true;
  }

  let finished = false;
  // advance (loop in case several waypoints are very close together)
  for (let guard = 0; guard < waypoints.length; guard++) {
    const d = haversineNm(pos, waypoints[s.idx]);
    if (d < s.minD) s.minD = d;
    const arrived = d < ARRIVE_NM;
    const passed = s.minD < PASS_NM && d > s.minD + AWAY_NM;
    if (arrived || passed) {
      if (s.idx < waypoints.length - 1) {
        s.idx += 1;
        s.minD = Infinity;
        s.joined = false;
        continue;
      }
      finished = arrived || passed;
    }
    break;
  }

  const target = waypoints[s.idx];
  const dist = haversineNm(pos, target);
  return {
    targetIdx: s.idx,
    legIdx: s.idx - 1,
    distNm: dist,
    bearingTrue: initialBearing(pos, target),
    finished,
    joinedByNearest: s.joined,
  };
}
