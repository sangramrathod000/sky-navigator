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
  mode?: string;
}

function syncAirportLayers(map: any, mode?: string) {
  if (!map) return;
  
  const applyFilters = () => {
    try {
      const style = map.getStyle();
      if (!style || !style.layers) return;
      
      const isAviation = mode === "aviation";
      style.layers.forEach((layer: any) => {
        const id = layer.id.toLowerCase();
        if (
          id.includes("airport") || 
          id.includes("aerodrome") || 
          id.includes("aviation") || 
          (layer.source === "openmaptiles" && layer["source-layer"] === "poi" && layer.filter && JSON.stringify(layer.filter).includes("aerodrome"))
        ) {
          try {
            map.setLayoutProperty(layer.id, "visibility", isAviation ? "visible" : "none");
          } catch (e) {
            // Ignore layers that don't support visibility property
          }
        }
      });
    } catch (e) {
      // Ignore styles that are not fully loaded or ready
    }
  };

  if (map.isStyleLoaded()) {
    applyFilters();
  } else {
    map.once("idle", applyFilters);
    map.once("styledata", applyFilters);
  }
}

export const MapLibreTileLayer = createTileLayerComponent<any, MapLibreTileLayerProps>(
  function createTileLayer({ url, attribution, style, mode, ...options }, context) {
    // @ts-ignore - Leaflet.MaplibreGL doesn't have perfect types for withPane result
    const layer = (L as any).maplibreGL({ style: url, attribution, noWrap: true, ...options });
    
    const maplibreMap = layer.getMaplibreMap();
    if (maplibreMap) {
      syncAirportLayers(maplibreMap, mode);
    }
    
    return createElementObject(layer, context);
  },
  function updateTileLayer(layer, props, prevProps) {
    updateGridLayer(layer as any, props, prevProps);
    const maplibreMap = layer.getMaplibreMap();
    
    if (props.url != null && props.url !== prevProps.url) {
      maplibreMap.setStyle(props.url);
      maplibreMap.once("styledata", () => {
        syncAirportLayers(maplibreMap, props.mode);
      });
    } else if (props.mode !== prevProps.mode && maplibreMap) {
      syncAirportLayers(maplibreMap, props.mode);
    }
  },
);
