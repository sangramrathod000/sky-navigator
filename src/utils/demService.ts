import { regionBounds, terrariumToMeters, type DemRegion } from "./contours";

/**
 * Elevation tiles (Terrarium encoding) from the free AWS Open Data "Terrain Tiles"
 * dataset (global coverage, SRTM-derived, no API key). Tiles are decoded to metres,
 * cached in memory, and stitched into one block so contour lines stay continuous
 * across tile borders.
 */
export const DEM_URL_TEMPLATE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

/** ~30 m SRTM resolution is reached around z12; deeper zooms just oversample this level. */
export const DEM_MAX_ZOOM = 12;

const TILE = 256;
const CACHE_MAX = 120; // 120 * 256 KB ≈ 30 MB worst case
const FETCH_TIMEOUT_MS = 20_000;
const RETRY_AFTER_MS = 15_000; // don't hammer the network while offline

const cache = new Map<string, Float32Array>();
const inflight = new Map<string, Promise<Float32Array | null>>();
const failedAt = new Map<string, number>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Required so the canvas stays readable (getImageData) for a cross-origin tile.
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => {
      img.src = "";
      reject(new Error("DEM tile timeout"));
    }, FETCH_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error("DEM tile failed to load"));
    };
    img.src = url;
  });
}

async function fetchTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  const url = DEM_URL_TEMPLATE.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
  const img = await loadImage(url);
  if (img.naturalWidth !== TILE || img.naturalHeight !== TILE) return null;

  const canvas = document.createElement("canvas");
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, TILE, TILE).data;

  const out = new Float32Array(TILE * TILE);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = px[p + 3] === 0 ? NaN : terrariumToMeters(px[p], px[p + 1], px[p + 2]);
  }
  return out;
}

/** One DEM tile as metres, or null when unavailable (offline, outside the world, error). */
export function getDemTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  const n = 2 ** z;
  if (y < 0 || y >= n) return Promise.resolve(null);
  const xw = ((x % n) + n) % n; // wrap across the antimeridian

  const key = `${z}/${xw}/${y}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key); // refresh LRU order
    cache.set(key, hit);
    return Promise.resolve(hit);
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const lastFail = failedAt.get(key);
  if (lastFail && Date.now() - lastFail < RETRY_AFTER_MS) return Promise.resolve(null);

  const job = fetchTile(z, xw, y)
    .then((tile) => {
      if (tile) {
        cache.set(key, tile);
        failedAt.delete(key);
        while (cache.size > CACHE_MAX) {
          const oldest = cache.keys().next().value;
          if (oldest === undefined) break;
          cache.delete(oldest);
        }
      } else {
        failedAt.set(key, Date.now());
      }
      return tile;
    })
    .catch(() => {
      failedAt.set(key, Date.now());
      return null;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, job);
  return job;
}

export interface LoadedRegion {
  region: DemRegion;
  /** DEM tiles that loaded. */
  loaded: number;
  /** DEM tiles that could not be loaded. */
  missing: number;
}

/**
 * Load and stitch every DEM tile needed to sample one map tile.
 * (gx0, gy0) is the map tile's top-left in global DEM pixels at zoom `z`; `span` its size in DEM pixels.
 */
export async function loadDemRegion(z: number, gx0: number, gy0: number, span: number): Promise<LoadedRegion> {
  const { ox, oy, w, h } = regionBounds(gx0, gy0, span);
  const data = new Float32Array(w * h).fill(NaN);

  const tx0 = Math.floor(ox / TILE);
  const tx1 = Math.floor((ox + w - 1) / TILE);
  const ty0 = Math.floor(oy / TILE);
  const ty1 = Math.floor((oy + h - 1) / TILE);

  let loaded = 0;
  let missing = 0;
  const jobs: Promise<void>[] = [];

  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      jobs.push(
        getDemTile(z, tx, ty).then((tile) => {
          if (!tile) {
            missing++;
            return;
          }
          loaded++;
          const tileX = tx * TILE;
          const tileY = ty * TILE;
          const xStart = Math.max(ox, tileX);
          const xEnd = Math.min(ox + w, tileX + TILE);
          const yStart = Math.max(oy, tileY);
          const yEnd = Math.min(oy + h, tileY + TILE);
          if (xEnd <= xStart) return;
          for (let gy = yStart; gy < yEnd; gy++) {
            const srcRow = (gy - tileY) * TILE + (xStart - tileX);
            data.set(tile.subarray(srcRow, srcRow + (xEnd - xStart)), (gy - oy) * w + (xStart - ox));
          }
        }),
      );
    }
  }

  await Promise.all(jobs);
  return { region: { data, w, h, ox, oy }, loaded, missing };
}
