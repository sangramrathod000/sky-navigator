"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import { CONTOUR_MIN_ZOOM, HEIGHT_RAMP_FT, getContourSpec, type HeightUnit } from "@/utils/contours";
import { renderContourTile, TILE_PX, type ContourSettings } from "@/utils/contourRenderer";
import { loadDemRegion } from "@/utils/demService";

/**
 * Terrain contour lines with height labels, drawn as a canvas tile layer on top of ANY
 * base map (street, topo, satellite, hybrid…). Elevation comes from free AWS Terrain
 * Tiles and is contoured on-device, so no API key and no extra npm dependency.
 *
 * ADVISORY ONLY — SRTM-derived data. Always verify terrain clearance against official
 * charts / AIP before flight.
 */

/* ------------------------------------------------------------------ */
/* Leaflet classes (created lazily so importing this file is SSR-safe) */
/* ------------------------------------------------------------------ */

let LayerClass: any = null;
let LegendClass: any = null;

function sameSettings(a: ContourSettings, b: ContourSettings) {
  return a.unit === b.unit && a.interval === b.interval && a.labels === b.labels;
}

function getLayerClass() {
  if (LayerClass) return LayerClass;
  LayerClass = (L.GridLayer as any).extend({
    initialize(settings: ContourSettings, options?: L.GridLayerOptions) {
      this._contour = { ...settings };
      (L.Util as any).setOptions(this, options);
    },

    setSettings(next: ContourSettings) {
      if (sameSettings(this._contour, next)) return;
      this._contour = { ...next };
      this.redraw();
    },

    createTile(coords: L.Coords, done: (err?: Error, tile?: HTMLElement) => void) {
      const size = this.getTileSize() as L.Point;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(size.x * dpr);
      canvas.height = Math.round(size.y * dpr);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        done(new Error("Canvas 2D unavailable"), canvas);
        return canvas;
      }

      const settings: ContourSettings = { ...this._contour }; // snapshot: a later redraw must not change this tile
      renderContourTile(ctx, { x: coords.x, y: coords.y, z: coords.z }, settings, loadDemRegion, dpr)
        .then((r) => done(r.status === "nodata" ? new Error("Elevation data unavailable") : undefined, canvas))
        .catch((err) => done(err instanceof Error ? err : new Error(String(err)), canvas));
      return canvas;
    },
  });
  return LayerClass;
}

function getLegendClass() {
  if (LegendClass) return LegendClass;
  LegendClass = (L.Control as any).extend({
    options: { position: "bottomright" },

    initialize(settings: ContourSettings) {
      this._settings = { ...settings };
      this._zoom = 0;
      this._dataError = false;
    },

    onAdd(map: L.Map) {
      this._map = map;
      const div = L.DomUtil.create("div", "contour-legend");
      L.DomEvent.disableClickPropagation(div);
      L.DomEvent.disableScrollPropagation(div);
      this._div = div;
      this._zoom = map.getZoom();
      map.on("zoomend", this._onZoom, this);
      this._render();
      return div;
    },

    onRemove(map: L.Map) {
      map.off("zoomend", this._onZoom, this);
    },

    _onZoom() {
      this._zoom = this._map.getZoom();
      this._render();
    },

    setSettings(next: ContourSettings) {
      this._settings = { ...next };
      this._render();
    },

    setDataError(flag: boolean) {
      if (this._dataError === flag) return;
      this._dataError = flag;
      this._render();
    },

    _render() {
      const div: HTMLElement | undefined = this._div;
      if (!div) return;
      const unit: HeightUnit = this._settings.unit;
      const tooCoarse = this._zoom < CONTOUR_MIN_ZOOM;
      const spec = getContourSpec(this._zoom, unit, this._settings.interval);
      const index = spec.minor * spec.majorEvery;
      const fmt = (n: number) => n.toLocaleString("en-US");

      const swatches = HEIGHT_RAMP_FT.map(
        (s) => `<span style="display:inline-block;width:14px;height:5px;background:${s.color}"></span>`,
      ).join("");

      let status = "";
      if (tooCoarse) status = `<div style="color:#fbbf24;margin-top:2px">Zoom in to show contours</div>`;
      else if (this._dataError)
        status = `<div style="color:#fbbf24;margin-top:2px">&#9888; Terrain data unavailable (offline?)</div>`;

      div.className =
        "contour-legend leaflet-control rounded-md bg-panel/95 backdrop-blur-md border border-border shadow-lg text-foreground";
      div.style.cssText = "padding:6px 8px;font-size:10px;line-height:1.35;pointer-events:auto;max-width:220px";
      div.title =
        "Advisory only. Contours are derived from SRTM-class elevation data and are not a certified terrain " +
        "database. Verify terrain clearance against official charts / AIP before flight.";
      div.innerHTML =
        `<div style="font-weight:700">&#9968; Contours` +
        (tooCoarse ? "" : ` &middot; ${fmt(spec.minor)} ${unit} interval`) +
        `</div>` +
        (tooCoarse
          ? ""
          : `<div style="opacity:.75">Labels every ${fmt(index)} ${unit} &middot; height AMSL</div>`) +
        `<div style="display:flex;align-items:center;gap:6px;margin-top:3px">` +
        `<span style="display:inline-flex;border-radius:2px;overflow:hidden">${swatches}</span>` +
        `<span style="opacity:.75">low &rarr; high</span></div>` +
        status;
    },
  });
  return LegendClass;
}

/* ------------------------------------------------------------------ */
/* React component                                                    */
/* ------------------------------------------------------------------ */

interface Props {
  /** "auto" or a number-as-string interval in the display unit. */
  interval?: string;
  labels?: boolean;
}

export default function ContourLayer({ interval = "auto", labels = true }: Props) {
  const map = useMap();
  const { units } = useMeasurementUnits();
  const unit: HeightUnit = units.height === "m" ? "m" : "ft";

  const layerRef = useRef<any>(null);
  const legendRef = useRef<any>(null);
  const latest = useRef<ContourSettings>({ unit, interval, labels });
  latest.current = { unit, interval, labels };

  // Create / destroy with the map. Mounted only while contours are switched on.
  useEffect(() => {
    const Layer = getLayerClass();
    const Legend = getLegendClass();

    const layer = new Layer(latest.current, {
      tileSize: TILE_PX,
      minZoom: CONTOUR_MIN_ZOOM,
      maxZoom: 18,
      zIndex: 420, // above base map + weather rasters, below markers/routes (those live in other panes)
      updateWhenZooming: false,
      keepBuffer: 1,
      attribution: "Terrain: AWS Terrain Tiles (SRTM, NASA, USGS)",
    });
    const legend = new Legend(latest.current);

    let tileErrors = 0;
    layer.on("loading", () => {
      tileErrors = 0;
    });
    layer.on("tileerror", () => {
      tileErrors++;
    });
    layer.on("load", () => {
      legend.setDataError(tileErrors > 0);
    });

    layer.addTo(map);
    legend.addTo(map);
    layerRef.current = layer;
    legendRef.current = legend;

    return () => {
      map.removeLayer(layer);
      layer.off();
      map.removeControl(legend);
      layerRef.current = null;
      legendRef.current = null;
    };
  }, [map]);

  // Settings changed (unit, interval, labels) -> redraw in place.
  useEffect(() => {
    layerRef.current?.setSettings({ unit, interval, labels });
    legendRef.current?.setSettings({ unit, interval, labels });
  }, [unit, interval, labels]);

  return null;
}
