/**
 * Pure contour-line maths for the Sky Navigator terrain overlay.
 *
 * No DOM, no Leaflet, no network — everything here is deterministic so it can be
 * unit-tested in plain Node. The Leaflet layer (ContourLayer.tsx) and the DEM
 * loader (demService.ts) build on top of these functions.
 *
 * Elevation data is SRTM-derived (AWS Terrain Tiles). It is an ADVISORY planning
 * aid, not a certified terrain database.
 */

export const FT_PER_M = 3.280839895;

export type HeightUnit = "ft" | "m";

/** Lowest map zoom at which contours are drawn (below this the tiles are too coarse to be useful). */
export const CONTOUR_MIN_ZOOM = 5;

/* ------------------------------------------------------------------ */
/* Contour interval selection                                         */
/* ------------------------------------------------------------------ */

export interface ContourSpec {
  /** Vertical interval between contour lines, in the display unit. */
  minor: number;
  /** Every Nth line is an "index" contour: drawn heavier and labelled. */
  majorEvery: number;
}

// zoom -> [minor interval, majorEvery]
const FT_TABLE: Record<number, [number, number]> = {
  5: [5000, 2],
  6: [2000, 5],
  7: [1000, 5],
  8: [1000, 5],
  9: [500, 4],
  10: [500, 4],
  11: [250, 4],
  12: [200, 5],
  13: [100, 5],
  14: [100, 5],
  15: [50, 4],
};

const M_TABLE: Record<number, [number, number]> = {
  5: [2000, 2],
  6: [1000, 5],
  7: [500, 4],
  8: [500, 4],
  9: [250, 4],
  10: [200, 5],
  11: [100, 5],
  12: [100, 5],
  13: [50, 4],
  14: [50, 4],
  15: [20, 5],
};

export const CONTOUR_INTERVAL_OPTIONS_FT = ["auto", "100", "250", "500", "1000", "2000", "5000"] as const;
export const CONTOUR_INTERVAL_OPTIONS_M = ["auto", "50", "100", "200", "500", "1000", "2000"] as const;

/**
 * Pick the contour interval for a zoom level.
 * `override` is "auto" or a number-as-string (in the display unit) chosen by the user.
 */
export function getContourSpec(zoom: number, unit: HeightUnit, override: string = "auto"): ContourSpec {
  const manual = Number(override);
  if (override !== "auto" && Number.isFinite(manual) && manual > 0) {
    return { minor: manual, majorEvery: manual >= 2000 ? 2 : 5 };
  }
  const table = unit === "ft" ? FT_TABLE : M_TABLE;
  const z = Math.max(5, Math.min(15, Math.round(zoom)));
  const [minor, majorEvery] = table[z];
  return { minor, majorEvery };
}

export interface ContourLevel {
  /** Level in the display unit (what the pilot reads on the label). */
  display: number;
  /** Same level in metres (what the DEM data is in). */
  meters: number;
  /** True for index (labelled / heavier) contours. */
  major: boolean;
}

/** All contour levels that fall inside [minMeters, maxMeters]. Levels <= 0 are skipped (sea level / bathymetry). */
export function levelsInRange(
  minMeters: number,
  maxMeters: number,
  spec: ContourSpec,
  unit: HeightUnit,
  maxLevels = 400,
): ContourLevel[] {
  if (!Number.isFinite(minMeters) || !Number.isFinite(maxMeters) || maxMeters <= minMeters) return [];
  const toDisp = (m: number) => (unit === "ft" ? m * FT_PER_M : m);
  const toMeters = (d: number) => (unit === "ft" ? d / FT_PER_M : d);

  const lo = toDisp(minMeters);
  const hi = toDisp(maxMeters);
  const kStart = Math.max(1, Math.floor(lo / spec.minor));
  const kEnd = Math.ceil(hi / spec.minor);
  const out: ContourLevel[] = [];
  for (let k = kStart; k <= kEnd && out.length < maxLevels; k++) {
    const display = k * spec.minor;
    if (display <= lo || display > hi) continue;
    out.push({ display, meters: toMeters(display), major: k % spec.majorEvery === 0 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Height colour ramp                                                 */
/* ------------------------------------------------------------------ */

/** Line colour by terrain height (feet AMSL) so high ground reads at a glance. */
export function colorForElevationFt(ft: number): string {
  if (ft < 1000) return "#4ade80"; // green
  if (ft < 3000) return "#a3e635"; // lime
  if (ft < 6000) return "#facc15"; // yellow
  if (ft < 10000) return "#fb923c"; // orange
  if (ft < 15000) return "#f87171"; // red
  return "#e879f9"; // magenta
}

export const HEIGHT_RAMP_FT = [
  { upToFt: 1000, color: "#4ade80" },
  { upToFt: 3000, color: "#a3e635" },
  { upToFt: 6000, color: "#facc15" },
  { upToFt: 10000, color: "#fb923c" },
  { upToFt: 15000, color: "#f87171" },
  { upToFt: Infinity, color: "#e879f9" },
];

/* ------------------------------------------------------------------ */
/* DEM decoding + sampling                                            */
/* ------------------------------------------------------------------ */

/** Terrarium encoding -> metres. https://github.com/tilezen/joerd/blob/master/docs/formats.md */
export function terrariumToMeters(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** A stitched block of DEM pixels in global pixel coordinates of one zoom level. */
export interface DemRegion {
  data: Float32Array; // row-major, NaN where no data
  w: number;
  h: number;
  /** Global pixel coordinate of data[0]. */
  ox: number;
  oy: number;
}

/**
 * Which global DEM pixels must be loaded to sample a tile whose top-left is at
 * (gx0, gy0) and which spans `span` DEM pixels. Includes a 1px safety margin so
 * edge nodes interpolate against real neighbours (this is what keeps contour
 * lines continuous across tile borders).
 */
export function regionBounds(gx0: number, gy0: number, span: number) {
  const ox = Math.floor(gx0 - 0.5) - 1;
  const oy = Math.floor(gy0 - 0.5) - 1;
  const ex = Math.ceil(gx0 + span - 0.5) + 1;
  const ey = Math.ceil(gy0 + span - 0.5) + 1;
  return { ox, oy, w: ex - ox + 1, h: ey - oy + 1 };
}

/**
 * Sample an (n+1) x (n+1) node grid covering the tile, with bilinear interpolation.
 * DEM pixel centres sit at +0.5, which is accounted for here.
 */
export function sampleNodes(region: DemRegion, gx0: number, gy0: number, span: number, n: number): Float32Array {
  const m = n + 1;
  const out = new Float32Array(m * m);
  const { data, w, h, ox, oy } = region;
  for (let j = 0; j < m; j++) {
    const py = gy0 + (j / n) * span - 0.5 - oy;
    const y0 = Math.max(0, Math.min(h - 2, Math.floor(py)));
    const fy = Math.max(0, Math.min(1, py - y0));
    for (let i = 0; i < m; i++) {
      const px = gx0 + (i / n) * span - 0.5 - ox;
      const x0 = Math.max(0, Math.min(w - 2, Math.floor(px)));
      const fx = Math.max(0, Math.min(1, px - x0));
      const a = data[y0 * w + x0];
      const b = data[y0 * w + x0 + 1];
      const c = data[(y0 + 1) * w + x0];
      const d = data[(y0 + 1) * w + x0 + 1];
      out[j * m + i] =
        a !== a || b !== b || c !== c || d !== d // NaN check
          ? NaN
          : a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    }
  }
  return out;
}

export function gridMinMax(grid: Float32Array): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i];
    if (v !== v) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

/* ------------------------------------------------------------------ */
/* Marching squares                                                   */
/* ------------------------------------------------------------------ */

export interface Polyline {
  /** Flat [x0, y0, x1, y1, ...] in node units (0..n). */
  pts: number[];
  closed: boolean;
}

/**
 * Extract the iso-line at `level` from an (n+1)x(n+1) node grid.
 * Segment end-points are identified by integer edge ids, so chaining segments into
 * polylines is exact (no floating-point matching).
 */
export function contourLines(grid: Float32Array, n: number, level: number): Polyline[] {
  const m = n + 1;
  const hCount = m * n; // horizontal edges: between (i,j) and (i+1,j) -> id = j*n + i
  // vertical edges: between (i,j) and (i,j+1) -> id = hCount + i*n + j
  const H = (i: number, j: number) => j * n + i;
  const V = (i: number, j: number) => hCount + i * n + j;

  const segA: number[] = [];
  const segB: number[] = [];
  const add = (a: number, b: number) => {
    segA.push(a);
    segB.push(b);
  };

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v0 = grid[j * m + i]; // TL
      const v1 = grid[j * m + i + 1]; // TR
      const v2 = grid[(j + 1) * m + i + 1]; // BR
      const v3 = grid[(j + 1) * m + i]; // BL
      if (v0 !== v0 || v1 !== v1 || v2 !== v2 || v3 !== v3) continue;

      const idx = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (idx === 0 || idx === 15) continue;

      const top = H(i, j);
      const bottom = H(i, j + 1);
      const left = V(i, j);
      const right = V(i + 1, j);

      switch (idx) {
        case 1: add(left, top); break;
        case 2: add(top, right); break;
        case 3: add(left, right); break;
        case 4: add(right, bottom); break;
        case 5: {
          const center = (v0 + v1 + v2 + v3) / 4;
          if (center >= level) { add(top, right); add(left, bottom); }
          else { add(left, top); add(right, bottom); }
          break;
        }
        case 6: add(top, bottom); break;
        case 7: add(left, bottom); break;
        case 8: add(left, bottom); break;
        case 9: add(top, bottom); break;
        case 10: {
          const center = (v0 + v1 + v2 + v3) / 4;
          if (center >= level) { add(left, top); add(right, bottom); }
          else { add(top, right); add(left, bottom); }
          break;
        }
        case 11: add(right, bottom); break;
        case 12: add(left, right); break;
        case 13: add(top, right); break;
        case 14: add(left, top); break;
      }
    }
  }

  const ns = segA.length;
  if (ns === 0) return [];

  // edge id -> segments touching it (at most 2)
  const adj = new Map<number, number[]>();
  const link = (id: number, s: number) => {
    const list = adj.get(id);
    if (list) list.push(s);
    else adj.set(id, [s]);
  };
  for (let s = 0; s < ns; s++) {
    link(segA[s], s);
    link(segB[s], s);
  }

  const used = new Uint8Array(ns);

  /** Follow the next unused segment attached to `edge`, appending its far end to `chain`. */
  const extend = (edge: number, chain: number[]): boolean => {
    const list = adj.get(edge);
    if (!list) return false;
    for (const s of list) {
      if (used[s]) continue;
      used[s] = 1;
      chain.push(segA[s] === edge ? segB[s] : segA[s]);
      return true;
    }
    return false;
  };

  const point = (id: number): [number, number] => {
    if (id < hCount) {
      const j = Math.floor(id / n);
      const i = id - j * n;
      const va = grid[j * m + i];
      const vb = grid[j * m + i + 1];
      return [i + (level - va) / (vb - va), j];
    }
    const k = id - hCount;
    const i = Math.floor(k / n);
    const j = k - i * n;
    const va = grid[j * m + i];
    const vb = grid[(j + 1) * m + i];
    return [i, j + (level - va) / (vb - va)];
  };

  const lines: Polyline[] = [];
  for (let s = 0; s < ns; s++) {
    if (used[s]) continue;
    used[s] = 1;

    // grow forward from B
    const fwd: number[] = [segA[s], segB[s]];
    let closed = false;
    for (;;) {
      if (!extend(fwd[fwd.length - 1], fwd)) break;
      if (fwd[fwd.length - 1] === fwd[0]) {
        closed = true;
        break;
      }
    }

    let ids = fwd;
    if (!closed) {
      // grow backward from A
      const back: number[] = [];
      let cur = fwd[0];
      for (;;) {
        if (!extend(cur, back)) break;
        cur = back[back.length - 1];
      }
      if (back.length) ids = back.reverse().concat(fwd);
    }

    const pts: number[] = [];
    for (const id of ids) {
      const [x, y] = point(id);
      pts.push(x, y);
    }
    lines.push({ pts, closed });
  }
  return lines;
}

/**
 * One Chaikin corner-cutting pass. End-points of open lines are preserved, so a
 * line that continues into the neighbouring tile still meets it exactly.
 */
export function chaikin(pts: number[], closed: boolean): number[] {
  const count = pts.length / 2;
  if (count < 3) return pts;
  const out: number[] = [];
  const q = (a: number, b: number) => 0.75 * a + 0.25 * b;
  const r = (a: number, b: number) => 0.25 * a + 0.75 * b;

  if (closed) {
    // closed polylines repeat their first point at the end; drop the duplicate
    const n = count - 1;
    for (let i = 0; i < n; i++) {
      const x0 = pts[i * 2], y0 = pts[i * 2 + 1];
      const x1 = pts[((i + 1) % n) * 2], y1 = pts[((i + 1) % n) * 2 + 1];
      out.push(q(x0, x1), q(y0, y1), r(x0, x1), r(y0, y1));
    }
    out.push(out[0], out[1]);
    return out;
  }

  out.push(pts[0], pts[1]);
  for (let i = 0; i < count - 1; i++) {
    const x0 = pts[i * 2], y0 = pts[i * 2 + 1];
    const x1 = pts[(i + 1) * 2], y1 = pts[(i + 1) * 2 + 1];
    out.push(q(x0, x1), q(y0, y1), r(x0, x1), r(y0, y1));
  }
  out.push(pts[(count - 1) * 2], pts[(count - 1) * 2 + 1]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Label placement                                                    */
/* ------------------------------------------------------------------ */

export interface LabelAnchor {
  x: number;
  y: number;
  /** Radians, normalised so text is never upside-down. */
  angle: number;
}

/**
 * Choose where to put a height label on a polyline (pixel coordinates).
 * The label is only placed where its whole box stays inside the tile, so text is
 * never sliced in half at a tile seam.
 */
export function pickLabelAnchor(
  pts: number[],
  tileSize: number,
  halfLabelWidth: number,
  minLength = 90,
): LabelAnchor | null {
  const count = pts.length / 2;
  if (count < 2) return null;

  const cum = new Float32Array(count);
  for (let i = 1; i < count; i++) {
    cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[(i - 1) * 2], pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]);
  }
  const total = cum[count - 1];
  if (total < minLength) return null;

  const at = (d: number): [number, number] => {
    const dist = Math.max(0, Math.min(total, d));
    let lo = 0;
    let hi = count - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= dist) lo = mid;
      else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1;
    const t = (dist - cum[lo]) / seg;
    return [pts[lo * 2] + t * (pts[hi * 2] - pts[lo * 2]), pts[lo * 2 + 1] + t * (pts[hi * 2 + 1] - pts[lo * 2 + 1])];
  };

  const pad = Math.ceil(Math.hypot(halfLabelWidth, 7)) + 3;
  const step = 8;
  const mid = total / 2;
  for (let k = 0; k * step <= total / 2 + step; k++) {
    for (const sign of k === 0 ? [1] : [1, -1]) {
      const d = mid + sign * k * step;
      if (d < 12 || d > total - 12) continue;
      const [x, y] = at(d);
      if (x < pad || y < pad || x > tileSize - pad || y > tileSize - pad) continue;
      const [x1, y1] = at(d - 10);
      const [x2, y2] = at(d + 10);
      let angle = Math.atan2(y2 - y1, x2 - x1);
      if (angle > Math.PI / 2) angle -= Math.PI;
      else if (angle < -Math.PI / 2) angle += Math.PI;
      return { x, y, angle };
    }
  }
  return null;
}

/** "12,500" style label text. */
export function formatLevel(display: number): string {
  return Math.round(display).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
