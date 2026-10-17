import {
  FT_PER_M,
  chaikin,
  colorForElevationFt,
  contourLines,
  formatLevel,
  getContourSpec,
  gridMinMax,
  levelsInRange,
  pickLabelAnchor,
  sampleNodes,
  type ContourLevel,
  type HeightUnit,
} from "./contours";
import { DEM_MAX_ZOOM, type LoadedRegion } from "./demService";

export const TILE_PX = 256;
/** Marching-squares cells per tile side (4 px cells): smooth enough, cheap enough for a phone. */
export const GRID_CELLS = 64;

export interface ContourSettings {
  unit: HeightUnit;
  /** "auto" or a number-as-string in the display unit. */
  interval: string;
  labels: boolean;
}

export interface TileCoords {
  x: number;
  y: number;
  z: number;
}

export type RegionLoader = (z: number, gx0: number, gy0: number, span: number) => Promise<LoadedRegion>;

export interface RenderResult {
  /** "nodata" = no elevation tile could be loaded (e.g. offline); the layer reports this as a tile error. */
  status: "ok" | "empty" | "nodata";
  levels: number;
  lines: number;
}

interface DrawItem {
  px: number[];
  level: ContourLevel;
  color: string;
}

const LABEL_FONT = '700 10px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

/**
 * Draw the contours for one map tile onto `ctx`.
 * `ctx` must belong to a canvas of TILE_PX*dpr square pixels.
 */
export async function renderContourTile(
  ctx: CanvasRenderingContext2D,
  coords: TileCoords,
  settings: ContourSettings,
  loadRegion: RegionLoader,
  dpr = 1,
): Promise<RenderResult> {
  const { x, y, z } = coords;

  // Which DEM zoom do we sample, and how many DEM pixels does this map tile span?
  const demZ = Math.min(z, DEM_MAX_ZOOM);
  const dz = z - demZ;
  const span = TILE_PX / 2 ** dz;
  const gx0 = x * span;
  const gy0 = y * span;

  const { region, loaded, missing } = await loadRegion(demZ, gx0, gy0, span);
  if (loaded === 0 && missing > 0) return { status: "nodata", levels: 0, lines: 0 };

  const grid = sampleNodes(region, gx0, gy0, span, GRID_CELLS);
  const { min, max } = gridMinMax(grid);
  const spec = getContourSpec(z, settings.unit, settings.interval);
  const levels = levelsInRange(min, max, spec, settings.unit);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, TILE_PX * dpr, TILE_PX * dpr);
  if (levels.length === 0) return { status: "empty", levels: 0, lines: 0 };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const cell = TILE_PX / GRID_CELLS;
  const items: DrawItem[] = [];

  for (const level of levels) {
    const color = colorForElevationFt(level.meters * FT_PER_M);
    for (const line of contourLines(grid, GRID_CELLS, level.meters)) {
      // ignore sub-pixel specks (single noisy DEM cells)
      if (line.pts.length < 6) {
        if (line.closed || line.pts.length < 4) continue;
        const dx = Math.abs(line.pts[2] - line.pts[0]);
        const dy = Math.abs(line.pts[3] - line.pts[1]);
        if (dx + dy < 0.5) continue;
      }
      const smooth = chaikin(line.pts, line.closed);
      const px = new Array<number>(smooth.length);
      for (let i = 0; i < smooth.length; i++) px[i] = smooth[i] * cell;
      items.push({ px, level, color });
    }
  }

  const trace = (pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  };

  // Pass 1 — dark casing so lines stay readable on satellite imagery AND light maps.
  ctx.strokeStyle = "rgba(0,0,0,0.38)";
  for (const it of items) {
    ctx.lineWidth = it.level.major ? 3.4 : 2.2;
    trace(it.px);
    ctx.stroke();
  }

  // Pass 2 — coloured line, colour-coded by terrain height.
  for (const it of items) {
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.level.major ? 1.8 : 0.95;
    ctx.globalAlpha = it.level.major ? 1 : 0.85;
    trace(it.px);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Pass 3 — height labels on index contours, placed so they never cross a tile seam.
  if (settings.labels) {
    ctx.font = LABEL_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const it of items) {
      if (!it.level.major) continue;
      const text = formatLevel(it.level.display);
      const width = ctx.measureText(text).width;
      const anchor = pickLabelAnchor(it.px, TILE_PX, width / 2 + 2);
      if (!anchor) continue;

      ctx.save();
      ctx.translate(anchor.x, anchor.y);
      ctx.rotate(anchor.angle);
      // knock a gap in the line so the label sits cleanly on it (classic topo-map look)
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      ctx.fillRect(-width / 2 - 3, -7, width + 6, 14);
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.88)";
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }

  return { status: "ok", levels: levels.length, lines: items.length };
}
