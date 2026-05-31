"use client";
import {
  type LayerProps,
  createElementObject,
  createTileLayerComponent,
  updateGridLayer,
  withPane,
} from "@react-leaflet/core";
import L from "leaflet";
import "@maplibre/maplibre-gl-leaflet";

export interface MapLibreTileLayerProps extends LayerProps {
  url: string;
  attribution: string;
  style?: string;
}

export const MapLibreTileLayer = createTileLayerComponent<any, MapLibreTileLayerProps>(
  function createTileLayer({ url, attribution, style, ...options }, context) {
    // @ts-ignore - Leaflet.MaplibreGL doesn't have perfect types for withPane result
    const layer = (L as any).maplibreGL({ style: url, attribution, noWrap: true, ...options });
    return createElementObject(layer, context);
  },
  function updateTileLayer(layer, props, prevProps) {
    updateGridLayer(layer as any, props, prevProps);
    if (props.url != null && props.url !== prevProps.url) {
      layer.getMaplibreMap().setStyle(props.url);
    }
  },
);
