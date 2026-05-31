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

export interface MapLibreTileLayerProps extends L.MaplibreGLOptions, LayerProps {
  url: string;
  attribution: string;
}

export const MapLibreTileLayer = createTileLayerComponent<any, MapLibreTileLayerProps>(
  function createTileLayer({ url, attribution, style, ...options }, context) {
    const layer = (L as any).maplibreGL({ style: url, attribution, noWrap: true, ...withPane(options, context) });
    return createElementObject(layer, context);
  },
  function updateTileLayer(layer, props, prevProps) {
    updateGridLayer(layer as any, props, prevProps);
    if (props.url != null && props.url !== prevProps.url) {
      layer.getMaplibreMap().setStyle(props.url);
    }
    if (props.attribution != null && props.attribution !== prevProps.attribution) {
      layer.options.attribution = props.attribution;
    }
  },
);
