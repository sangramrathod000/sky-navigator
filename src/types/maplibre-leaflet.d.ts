import type { MaplibreGLOptions } from "@maplibre/maplibre-gl-leaflet";

declare module "leaflet" {
  interface MaplibreGLOptions {
    style: string | object;
    attribution?: string;
    noWrap?: boolean;
  }

  class MaplibreGL extends GridLayer {
    getMaplibreMap(): import("maplibre-gl").Map;
    options: MaplibreGLOptions;
  }

  function maplibreGL(options: MaplibreGLOptions): MaplibreGL;
}

declare namespace L {
  export { MaplibreGL, MaplibreGLOptions, maplibreGL };
}
