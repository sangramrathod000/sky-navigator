"use client";
import { useEffect, useState, useRef, Fragment } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, CircleMarker, Popup, Tooltip, useMapEvents, Polyline, useMap, Circle, Polygon, ZoomControl } from "react-leaflet";
import { useServerFn } from "@/lib/clientFn";
import {
  getMetar,
  getRealAirports,
  getRealNavaids,
  getRealFixes,
  getRealAirspaces,
  getRealRunways,
  getRealSigmets,
  getGlobalFirs,
} from "@/lib/weather/aviation.functions";
import { AlertTriangle, Info, Calendar, Navigation, Compass } from "lucide-react";
import { MapLibreTileLayer } from "./MapLibreTileLayer";
import { getOfflineCache } from "@/lib/offline/routeCache";
import {
  getMapStyleById,
  resolveMapStyleUrl,
  DEFAULT_MAP_STYLE_ID,
  type ActiveOverlays,
} from "@/lib/weather/mapStyles";
import {
  DEFAULT_AVIATION_PREFS,
  type AviationMapPrefs,
} from "@/lib/weather/mapPreferences";

import {
  INDIA_BOUNDS,
  INDIA_CITIES,
  AVIATION_STATIONS,
  INDIA_WAYPOINTS,
  INDIA_HELIPADS,
} from "@/lib/weather/config";

import { interpolateColor, SCALES, type ScaleKey } from "@/lib/weather/scales";
import type { Mode } from "@/lib/weather/types";
import RouteLayer from "./RouteLayer";
import type { CustomMarker } from "./FlightPlanPanel";
import ObstructionLayer from "../ObstructionLayer";
import ContourLayer from "./ContourLayer";
import { useMeasurementUnits } from "@/hooks/useMeasurementUnits";
import { CONTOUR_INTERVAL_OPTIONS_FT, CONTOUR_INTERVAL_OPTIONS_M } from "@/utils/contours";
import type { Obstacle } from "@/utils/obstacleService";
import type { ObstructionResult } from "@/utils/obstructionAnalysis";
import type { ElevationPoint } from "@/utils/elevationService";

// Fix default marker icons (Vite asset URLs)
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { destinationPoint } from "@/lib/weather/flightMath";
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
 shadowUrl: markerShadow,
});

export interface DrawingShape {
  id: string;
  name: string;
  type: "freehand" | "polygon" | "line" | "circle" | "triangle" | "arc";
  points: Array<{ lat: number; lon: number }>;
  center?: { lat: number; lon: number };
  radius?: number; // in nm
  color: string;
  weight: number;
  isActive: boolean;
  isFill?: boolean;
  fillColor?: string;
  opacity?: number;
  note?: string;
  addedAt: number;
  arc?: {
    refIdent: string;
    refName?: string;
    startTrue: number;
    endTrue: number;
    direction: "cw" | "ccw";
    sweepDeg: number;
    inputRef: "M" | "T";
    startInput: number;
    endInput: number;
    magVarDeg: number;
    showSpokes: boolean;
  };
}

interface Props {
  mode: Mode;
  userLocation: { lat: number; lon: number } | null;
  selected: { lat: number; lon: number } | null;
  onSelect: (p: { lat: number; lon: number }, pixelEvent?: { clientX: number; clientY: number }) => void;
  onLongPress?: (p: { lat: number; lon: number }, pixelEvent: { clientX: number; clientY: number }) => void;
  onMapClick?: () => void;
  isPickingMode?: boolean;
  cityData?: Array<{ name: string; lat: number; lon: number; temperature: number | null; windSpeed: number | null; weatherCode?: number | null }>;
  airportData?: Array<{ icao: string; name: string; lat: number; lon: number; category: string }>;
  portData?: Array<{ name: string; lat: number; lon: number; beaufort: number | null; beaufortLabel: string }>;
  mapStyleId?: string;
  googleMapsApiKey?: string;
  maplibreStyleUrl?: string;
  owmApiKey?: string;
  activeOverlays?: ActiveOverlays;
  onRainViewerReady?: (ready: { radar: boolean; satellite: boolean }) => void;
  onRouteClick?: (info: { lat: number; lon: number; legIdx: number; clientX: number; clientY: number }) => void;
  onRouteWaypointClick?: (info: { id: string; clientX: number; clientY: number }) => void;
  routeWaypoints?: Array<{ id: string; ident: string; name: string; lat: number; lon: number; markerId?: string }>;
  customMarkers?: CustomMarker[];
  drawings?: DrawingShape[];
  drawingMode?: "freehand" | "polygon" | "circle" | "triangle" | null;
  activeColor?: string;
  activeWeight?: number;
  activeFill?: boolean;
  circleRadiusNm?: number;
  activeDrawingPoints?: Array<{ lat: number; lon: number; ident?: string }>;
  setActiveDrawingPoints?: React.Dispatch<React.SetStateAction<Array<{ lat: number; lon: number; ident?: string }>>>;
  onDrawingCompleted?: (shape: any) => void;
  editingShapeId?: string | null;
  livePosition?: { lat: number; lon: number } | null;
  livePositionMode?: "sim" | "actual";
  liveHeading?: number;
  proximityTargets?: Array<{ id: string; ident: string; lat: number; lon: number; kind: string }>;
  onPoiClick?: (id: string) => void;
  onSelectAirport?: (icao: string) => void;
  // NASA GIBS settings
  gibsSatellite?: "terra" | "aqua" | "viirs";
  gibsDate?: string;
  gibsBaseUrl?: string;
  satelliteOpacity?: { vis: number; ir: number; wv: number };
  activeTrack?: Array<{ lat: number; lon: number; timestamp?: number }> | null;
  historyTracks?: Array<{
    id: string;
    startTime: number;
    endTime: number;
    name: string;
    points: Array<{ lat: number; lon: number }>;
    distanceNm: number;
  }>;
  aviationPrefs?: AviationMapPrefs;
  showObstructions?: boolean;
  highestObstruction?: ObstructionResult | null;
  allObstacles?: Obstacle[];
  elevationProfile?: ElevationPoint[];
}


function getShapeCenter(d: DrawingShape): { lat: number; lon: number } | null {
  if (d.type === "arc") {
    return d.points && d.points.length > 0 ? d.points[0] : (d.center ?? null);
  }
  if (d.type === "circle" && d.center) {
    return d.center;
  }
  if (d.points && d.points.length > 0) {
    let sumLat = 0;
    let sumLon = 0;
    const pts = d.points;
    const len = pts.length;
    for (let i = 0; i < len; i++) {
      sumLat += pts[i].lat;
      sumLon += pts[i].lon;
    }
    return { lat: sumLat / len, lon: sumLon / len };
  }
  return null;
}

function createArcMidpointIcon(label: string, color: string) {
  return L.divIcon({
    html: `
      <div class="custom-arc-label-div flex items-center gap-1 bg-slate-950/90 text-white border rounded px-1.5 py-0.5 shadow-md font-sans text-[10px] font-bold backdrop-blur-sm pointer-events-none whitespace-nowrap" style="border-color: ${color}">
        <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${color}"></span>
        <span>${label.replace(/"/g, '&quot;')}</span>
      </div>
    `,
    className: "custom-arc-label-div",
    iconSize: [80, 20],
    iconAnchor: [40, 10],
  });
}

function createStickyNoteIcon(text: string) {
  return L.divIcon({
    html: `
      <div class="relative bg-amber-100/95 dark:bg-amber-900/95 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-700 rounded px-2 py-1 shadow-lg font-sans text-[10px] leading-tight font-semibold flex items-center gap-1 backdrop-blur-sm shadow-black/30 pointer-events-auto max-w-[145px] whitespace-normal text-center min-w-[70px]">
        <span class="text-amber-500 shrink-0 text-xs">📌</span>
        <div class="truncate max-w-[110px]" title="${text.replace(/"/g, '&quot;')}">${text}</div>
      </div>
    `,
    className: "custom-sticky-note-div",
    iconSize: [145, 30],
    iconAnchor: [72, 15],
  });
}

function createSequenceIcon(index: number, name: string, color: string) {
  const seqNum = index + 1;
  const displayName = name || `Point ${seqNum}`;
  return L.divIcon({
    html: `
      <div class="flex items-center gap-1 bg-slate-955/95 text-white border border-white/20 rounded-full pl-0.5 pr-2 py-0.5 shadow-lg font-sans text-[9.5px] font-bold backdrop-blur-sm shadow-black/40" style="border-color: ${color}">
        <span class="flex items-center justify-center w-4 h-4 rounded-full text-slate-950 text-[10px] font-black font-num" style="background-color: ${color}">
          ${seqNum}
        </span>
        <span class="truncate max-w-[85px] text-slate-100 ml-0.5" title="${displayName.replace(/"/g, '&quot;')}">${displayName}</span>
      </div>
    `,
    className: "custom-sequence-marker-div",
    iconSize: [125, 22],
    iconAnchor: [12, 11],
  });
}

interface ArcPreviewData {
  points: Array<{ lat: number; lon: number }>;
  center?: { lat: number; lon: number };
  color: string;
  weight: number;
  showSpokes?: boolean;
}

function ArcPreviewLayer() {
  const [preview, setPreview] = useState<ArcPreviewData | null>(null);

  useEffect(() => {
    const handlePreview = (e: CustomEvent<ArcPreviewData | null>) => {
      setPreview(e.detail ?? null);
    };
    window.addEventListener("skyNav.map.arcPreview" as any, handlePreview);
    return () => {
      window.removeEventListener("skyNav.map.arcPreview" as any, handlePreview);
    };
  }, []);

  if (!preview || !preview.points || preview.points.length < 2) return null;

  const positions = preview.points.map((p) => [p.lat, p.lon] as [number, number]);
  const startPt = preview.points[0];
  const endPt = preview.points[preview.points.length - 1];

  return (
    <>
      <Polyline
        positions={positions}
        pathOptions={{
          color: preview.color,
          weight: preview.weight,
          dashArray: "6,6",
          opacity: 0.9,
        }}
      />
      {preview.showSpokes !== false && preview.center && (
        <>
          <Polyline
            positions={[
              [preview.center.lat, preview.center.lon],
              [startPt.lat, startPt.lon],
            ]}
            pathOptions={{
              color: preview.color,
              weight: Math.max(1, preview.weight - 1),
              dashArray: "4,4",
              opacity: 0.6,
            }}
          />
          <Polyline
            positions={[
              [preview.center.lat, preview.center.lon],
              [endPt.lat, endPt.lon],
            ]}
            pathOptions={{
              color: preview.color,
              weight: Math.max(1, preview.weight - 1),
              dashArray: "4,4",
              opacity: 0.6,
            }}
          />
        </>
      )}
    </>
  );
}

function formatDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemi}`;
}

function ClickHandler({
  onSelect,
  onLongPress,
  onMapClick,
  isPickingMode,
  drawingMode,
}: {
  onSelect: (p: { lat: number; lon: number }, pixelEvent?: { clientX: number; clientY: number }) => void;
  onLongPress?: (p: { lat: number; lon: number }, pixelEvent: { clientX: number; clientY: number }) => void;
  onMapClick?: () => void;
  isPickingMode?: boolean;
  drawingMode: "freehand" | "polygon" | "circle" | "triangle" | null;
}) {
  const map = useMap();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const triggerLongPress = (latlng: L.LatLng, clientX: number, clientY: number) => {
    if (drawingMode) return;
    if (didLongPressRef.current) return;
    didLongPressRef.current = true;

    // Ponytail: native haptic pulse for touch/mobile feedback
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(40);
      } catch {
        // ignore if vibrations blocked
      }
    }

    if (onLongPress) {
      onLongPress({ lat: latlng.lat, lon: latlng.lng }, { clientX, clientY });
    } else {
      onSelect({ lat: latlng.lat, lon: latlng.lng }, { clientX, clientY });
    }

    setTimeout(() => {
      didLongPressRef.current = false;
    }, 450);
  };

  useMapEvents({
    contextmenu(e) {
      if (drawingMode) return;
      e.originalEvent?.preventDefault?.();
      clearTimer();
      triggerLongPress(e.latlng, e.originalEvent.clientX, e.originalEvent.clientY);
    },
    dragstart() {
      clearTimer();
    },
    movestart() {
      clearTimer();
    },
    click(e) {
      clearTimer();
      if (drawingMode) return;
      if (didLongPressRef.current) return;

      if (isPickingMode) {
        if (onLongPress) {
          onLongPress(
            { lat: e.latlng.lat, lon: e.latlng.lng },
            { clientX: e.originalEvent.clientX, clientY: e.originalEvent.clientY },
          );
        } else {
          onSelect(
            { lat: e.latlng.lat, lon: e.latlng.lng },
            { clientX: e.originalEvent.clientX, clientY: e.originalEvent.clientY },
          );
        }
      } else {
        try { map.closePopup(); } catch {}
        onMapClick?.();
      }
    },
  });

  useEffect(() => {
    const container = map.getContainer();

    const onStart = (clientX: number, clientY: number, target: EventTarget | null) => {
      if (drawingMode) return;
      if ((target as HTMLElement)?.closest?.(".leaflet-control, button, input, a, [data-panel], [data-map-popup]")) {
        return;
      }
      clearTimer();
      startPosRef.current = { x: clientX, y: clientY };

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const rect = container.getBoundingClientRect();
        const pt = L.point(clientX - rect.left, clientY - rect.top);
        const latlng = map.containerPointToLatLng(pt);
        triggerLongPress(latlng, clientX, clientY);
      }, 500);
    };

    const onMove = (clientX: number, clientY: number) => {
      if (!timerRef.current || !startPosRef.current) return;
      const dist = Math.hypot(clientX - startPosRef.current.x, clientY - startPosRef.current.y);
      if (dist > 12) {
        clearTimer();
      }
    };

    const onEnd = () => {
      clearTimer();
    };

    // Touch events for Android & mobile tablets
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
      } else {
        clearTimer();
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      } else {
        clearTimer();
      }
    };
    const handleTouchEnd = () => onEnd();

    // Mouse / Pointer events for desktop
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return; // Handled by TouchEvent
      if (e.button !== 0) return;
      onStart(e.clientX, e.clientY, e.target);
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      onMove(e.clientX, e.clientY);
    };
    const handlePointerEnd = () => onEnd();

    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: true });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    container.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    return () => {
      clearTimer();
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);

      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [map, drawingMode, onLongPress, onSelect]);

  return null;
}

function DrawingEventHandler({
  drawingMode,
  activeDrawingPoints,
  setActiveDrawingPoints,
  onDrawingCompleted,
  activeColor,
  activeWeight,
  activeFill,
  circleRadiusNm,
}: {
  drawingMode: "freehand" | "polygon" | "circle" | "triangle" | null;
  activeDrawingPoints: Array<{ lat: number; lon: number; ident?: string }>;
  setActiveDrawingPoints: React.Dispatch<React.SetStateAction<Array<{ lat: number; lon: number; ident?: string }>>>;
  onDrawingCompleted: (shape: any) => void;
  activeColor: string;
  activeWeight: number;
  activeFill: boolean;
  circleRadiusNm: number;
}) {
  const map = useMap();
  const [isDrawingFreehand, setIsDrawingFreehand] = useState(false);

  // Disable dragging when drawing mode is active
  useEffect(() => {
    if (drawingMode) {
      map.dragging.disable();
    } else {
      map.dragging.enable();
    }
  }, [drawingMode, map]);

  useMapEvents({
    mousedown(e) {
      if (drawingMode === "freehand") {
        setIsDrawingFreehand(true);
        setActiveDrawingPoints([{ lat: e.latlng.lat, lon: e.latlng.lng }]);
      }
    },
    mousemove(e) {
      if (drawingMode === "freehand" && isDrawingFreehand) {
        setActiveDrawingPoints((prev) => [...prev, { lat: e.latlng.lat, lon: e.latlng.lng }]);
      }
    },
    mouseup() {
      if (drawingMode === "freehand" && isDrawingFreehand) {
        setIsDrawingFreehand(false);
        if (activeDrawingPoints.length > 1) {
          onDrawingCompleted({
            type: "freehand",
            points: activeDrawingPoints,
          });
        }
        setActiveDrawingPoints([]);
      }
    },
    click(e) {
      if (drawingMode === "polygon") {
        setActiveDrawingPoints((prev) => [...prev, { lat: e.latlng.lat, lon: e.latlng.lng, ident: `Map Click ${prev.length + 1}` }]);
      } else if (drawingMode === "triangle") {
        const newPts = [...activeDrawingPoints, { lat: e.latlng.lat, lon: e.latlng.lng, ident: `Map Click ${activeDrawingPoints.length + 1}` }];
        if (newPts.length === 3) {
          onDrawingCompleted({
            type: "triangle",
            points: newPts,
          });
          setActiveDrawingPoints([]);
        } else {
          setActiveDrawingPoints(newPts);
        }
      } else if (drawingMode === "circle") {
        onDrawingCompleted({
          type: "circle",
          center: { lat: e.latlng.lat, lon: e.latlng.lng },
          radius: circleRadiusNm,
          points: [],
        });
      }
    },
  });

  return null;
}

function MapController({ selected }: { selected: { lat: number; lon: number } | null }) {
  const map = useMap();
  const lastSelectedRef = useRef<{ lat: number; lon: number } | null>(null);
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    const handleFitBounds = (e: any) => {
      const points = e.detail;
      if (!points || points.length === 0) return;
      const bounds = points.map((p: any) => [p.lat, p.lon] as [number, number]);
      map.fitBounds(bounds, { padding: [50, 50] });
    };

    const handlePanTo = (e: any) => {
      const { lat, lon, zoom } = e.detail || {};
      if (typeof lat === "number" && typeof lon === "number") {
        map.setView([lat, lon], zoom ?? Math.max(map.getZoom(), 11), { animate: true });
      }
    };

    window.addEventListener("skyNav.map.fitBounds" as any, handleFitBounds);
    window.addEventListener("skyNav.map.panTo" as any, handlePanTo);
    return () => {
      window.removeEventListener("skyNav.map.fitBounds" as any, handleFitBounds);
      window.removeEventListener("skyNav.map.panTo" as any, handlePanTo);
    };
  }, [map]);

  useEffect(() => {
    if (!selected) return;

    const hasSavedCenter = typeof window !== "undefined" && !!localStorage.getItem("skyNavigator_mapCenter");
    const isNewSelection = !lastSelectedRef.current || 
      lastSelectedRef.current.lat !== selected.lat || 
      lastSelectedRef.current.lon !== selected.lon;

    if (isNewSelection) {
      const shouldCenter = !isFirstRenderRef.current || !hasSavedCenter;
      if (shouldCenter) {
        map.setView([selected.lat, selected.lon], Math.max(map.getZoom(), 8));
      }
      lastSelectedRef.current = selected;
    }
    
    isFirstRenderRef.current = false;
  }, [selected, map]);

  return null;
}

function MapViewWatcher() {
  const map = useMap();
  useMapEvents({
    moveend() {
      const center = map.getCenter();
      try {
        localStorage.setItem("skyNavigator_mapCenter", JSON.stringify([center.lat, center.lng]));
      } catch (e) {
        console.error("Failed to save map center to localStorage:", e);
      }
    },
    zoomend() {
      const zoom = map.getZoom();
      try {
        localStorage.setItem("skyNavigator_mapZoom", zoom.toString());
      } catch (e) {
        console.error("Failed to save map zoom to localStorage:", e);
      }
    }
  });
  return null;
}

function CenteringController({
  followMode,
  livePosition,
  autoRecenter
}: {
  followMode: string;
  livePosition: { lat: number; lon: number } | null;
  autoRecenter: string;
}) {
  const map = useMap();
  const lastCenterTimeRef = useRef<number>(Date.now());
  const userInteractedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!livePosition) return;
    if (followMode === "lock_center") {
      map.setView([livePosition.lat, livePosition.lon]);
    } else if (followMode === "follow") {
      if (!userInteractedRef.current) {
        map.setView([livePosition.lat, livePosition.lon]);
      }
    }
  }, [livePosition, followMode, map]);

  useEffect(() => {
    if (followMode !== "follow" || autoRecenter === "off") {
      userInteractedRef.current = false;
      return;
    }

    const intervalSec = parseInt(autoRecenter, 10);
    if (isNaN(intervalSec)) return;

    const onInteraction = () => {
      userInteractedRef.current = true;
      lastCenterTimeRef.current = Date.now();
    };

    map.on("dragstart", onInteraction);
    map.on("zoomstart", onInteraction);

    const timer = setInterval(() => {
      if (userInteractedRef.current) {
        const elapsed = (Date.now() - lastCenterTimeRef.current) / 1000;
        if (elapsed >= intervalSec) {
          userInteractedRef.current = false;
          if (livePosition) {
            map.setView([livePosition.lat, livePosition.lon]);
          }
        }
      }
    }, 1000);

    return () => {
      map.off("dragstart", onInteraction);
      map.off("zoomstart", onInteraction);
      clearInterval(timer);
    };
  }, [followMode, autoRecenter, livePosition, map]);

  return null;
}

const CATEGORY_COLORS: Record<string, string> = {
  VFR: "#22c55e",
  MVFR: "#3b82f6",
  IFR: "#ef4444",
  LIFR: "#a855f7",
};

let customPinIcon: any = null;
if (typeof window !== "undefined") {
  customPinIcon = L.divIcon({
    html: `<div class="flex items-center justify-center filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#22d3ee" class="w-8 h-8 animate-bounce">
               <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
             </svg>
           </div>`,
    className: "custom-leaflet-pin",
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
}
function getIcaoHash(icao: string): number {
  let hash = 0;
  for (let i = 0; i < icao.length; i++) {
    hash = (hash << 5) - hash + icao.charCodeAt(i);
  }
  return Math.abs(hash);
}

function generateMockNotams(icao: string, name: string): string[] {
  const hash = getIcaoHash(icao);
  
  const pool = [
    "RUNWAY WIP (WORK IN PROGRESS) NEAR TAXIWAY CHARLIE. TAXI SPEED RESTRICTED TO 10KTS.",
    "BIRD CONCENTRATION IN THE VICINITY OF AIRFIELD. INCREASED FLOCK ACTIVITY REPORTED IN RUNWAY CORRIDORS.",
    "AIRPORT OBSTACLE (MOBILE CRANE) 1.8NM NE OF FIELD. HEIGHT 142FT AGL. NIGHT MARKED.",
    "NAVIGATION AID (VOR/DME) 'IBB' 115.30 MHZ OPERATING IN STANDBY MODE DUE TO ANCILLARY APU MAINTENANCE.",
    "RUNWAY APPROACH LIGHTING SYSTEM (ALS) OUT OF SERVICE DUE TO TRANSISTOR ANCILLARY UPGRADES.",
    "TAXIWAY FOXTROT WIDTH REDUCED TO 15 METERS. WIDEBODY AIRCRAFT EXERCISE TRANSIT CAUTION.",
    "GPS AND GNSS SATELLITE NAVIGATION ADVISORY: EXPECT MINOR SIGNAL DEGRADATION DUE TO SOLAR IONOSPHERIC ACTIVITY.",
    "FUEL REFUELING DELAYS OF UP TO 30 MINUTES EXPECTED DUE TO HYDRANT PUMP VALVE MAINTENANCE.",
    "CAT-II ILS RWY 28 LOCALIZER CALIBRATION IN PROGRESS. EXPECT MINOR INTERCEPTER VECTORING DELAYS.",
    "DISPLACED THRESHOLD RUNWAY 27 BY 150 METERS DUE TO RUNWAY SURFACE RECONSTRUCTION WORKS.",
    "WIND SHEAR ADVISORY: SPEED FLUCTUATIONS AND ROTATING VORTICES DETECTED ON APPROACH TO RUNWAY 09.",
    "OBSTACLE (RADIO TOWER) 2.4NM WEST OF AERODROME. OBSTACLE ELEVATION 320FT AMSL. RED NIGHT FLASHING LIGHT OPERATIVE."
  ];

  // Pick 2 completely unique NOTAMs based on the station's ICAO hash
  const idx1 = hash % pool.length;
  const idx2 = (hash + 3) % pool.length;
  
  return [
    `${icao}: ${pool[idx1]}`,
    `${icao}: ${pool[idx2]}`
  ];
}

function generateMockWarnings(category: string, metarObs: any): string[] {
  const warnings: string[] = [];

  if (metarObs?.windSpeed && metarObs.windSpeed > 15) {
    warnings.push(`STRONG WIND WARNING: Surface wind is ${Math.round(metarObs.windSpeed)}kt from ${Math.round(metarObs.windDirection)}°. Expect low-level wind shear on final.`);
  } else if (category === "IFR" || category === "LIFR") {
    warnings.push("IFR CONDITIONS ADVISORY: Ceiling/visibility below VFR minima. Instrument flight rules strictly in force.");
  }

  if (metarObs?.weatherCode && metarObs.weatherCode >= 95) {
    warnings.push("SEVERE CONVECTIVE WARNING: Convective cells / heavy thunderstorms active in terminal control area. Wind shear alert active.");
  }

  return warnings;
}

function getAirportSvg(type: string, color: string) {
  const lowercaseType = (type || "").toLowerCase();
  if (lowercaseType.includes("heliport") || lowercaseType.includes("helipad")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.35"/>
        <path d="M7 6V14M13 6V14M7 10H13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  } else if (lowercaseType.includes("seaplane") || lowercaseType.includes("seaport")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.2"/>
        <path d="M10 4V13M7 10H13M10 13C8.5 13 7 11.5 7 10M10 13C11.5 13 13 11.5 13 10M10 4C10.8 4 11.5 4.7 11.5 5.5C11.5 6.3 10.8 7 10 7C9.2 7 8.5 6.3 8.5 5.5C8.5 4.7 9.2 4 10 4Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  } else {
    // Standard airport
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <line x1="10" y1="1" x2="10" y2="4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <line x1="10" y1="16" x2="10" y2="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <line x1="1" y1="10" x2="4" y2="10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <line x1="16" y1="10" x2="19" y2="10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <circle cx="10" cy="10" r="5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.35"/>
      </svg>
    `;
  }
}

function getNavaidSvg(type: string, color: string) {
  const t = (type || "").toUpperCase();
  if (t === "VOR/DME" || t === "VOR-DME" || t === "VOR_DME") {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <rect x="3.5" y="3.5" width="13" height="13" rx="1" stroke="currentColor" stroke-width="1.8" fill="none"/>
        <polygon points="10,5 14.5,7.5 14.5,12.5 10,15 5.5,12.5 5.5,7.5" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.25"/>
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
      </svg>
    `;
  } else if (t.includes("VORTAC")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <polygon points="10,4 15.2,7 15.2,13 10,16 4.8,13 4.8,7" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.25"/>
        <polygon points="10,2 12,5 8,5" fill="currentColor"/>
        <polygon points="16,14.5 13,12.5 15,11" fill="currentColor"/>
        <polygon points="4,14.5 5,11 7,12.5" fill="currentColor"/>
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
      </svg>
    `;
  } else if (t.includes("VOR")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <polygon points="10,3 16.06,6.5 16.06,13.5 10,17 3.94,13.5 3.94,6.5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.25"/>
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
      </svg>
    `;
  } else if (t.includes("DME")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <rect x="3.5" y="3.5" width="13" height="13" rx="1.5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.25"/>
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
      </svg>
    `;
  } else if (t.includes("NDB")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
        <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3, 2.5" fill="none"/>
      </svg>
    `;
  } else if (t.includes("TACAN")) {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <circle cx="10" cy="10" r="2" fill="currentColor"/>
        <polygon points="10,4 16,14.5 4,14.5" stroke="currentColor" stroke-width="1.8" fill="none"/>
        <polygon points="10,2 12.5,5.5 7.5,5.5" fill="currentColor"/>
        <polygon points="17.5,15.5 14.5,12 17,12" fill="currentColor"/>
        <polygon points="2.5,15.5 3,12 5.5,12" fill="currentColor"/>
      </svg>
    `;
  } else {
    return `
      <svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
        <circle cx="10" cy="10" r="5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.6"/>
      </svg>
    `;
  }
}

function getFixSvg(color: string = "#64748b") {
  return `
    <svg width="12" height="12" viewBox="0 0 12 12" xmlns="http://www.w3.org/2000/svg" style="color: ${color}">
      <polygon points="6,2 11,10.5 1,10.5" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.1"/>
    </svg>
  `;
}

function AirportMarker({
  a,
  refData,
  onSelect,
  onPoiClick,
  onSelectAirport,
  showFlightRules = true,
}: {
  a: any;
  refData: any;
  onSelect: any;
  onPoiClick: any;
  onSelectAirport?: (icao: string) => void;
  showFlightRules?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [metar, setMetar] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchMetar = useServerFn(getMetar);

  useEffect(() => {
    if (!hovered) return;
    let active = true;
    setLoading(true);

    const loadData = async () => {
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        const cache = getOfflineCache();
        const cachedStation = cache?.stations[a.icao];
        if (cachedStation) {
          setMetar(cachedStation.metar ?? "Cached METAR: Offline");
          setLoading(false);
          return;
        }
      }

      try {
        const metarData = await fetchMetar({ data: { icao: a.icao } });
        if (!active) return;
        setMetar(metarData?.raw ?? "No METAR reported");

      } catch (e) {
        console.error("Error loading dblclick data", e);
        if (active) {
          setMetar("METAR temporarily unavailable");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();

    return () => {
      active = false;
    };
  }, [hovered, a.icao, a.category, refData?.name]);

  const catColor = showFlightRules ? (CATEGORY_COLORS[a.category] ?? "#64748b") : "#94a3b8";

  return (
    <Marker
      position={[a.lat, a.lon]}
      icon={L.divIcon({
        html: `<div class="flex items-center justify-center">${getAirportSvg(a.type || refData?.type || "airport", catColor)}</div>`,
        className: "custom-airport-icon",
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      })}
      eventHandlers={{
        click: () => {
          onPoiClick?.(`apt:${a.icao}`);
          onSelect({ lat: a.lat, lon: a.lon });
          onSelectAirport?.(a.icao);
        },
        dblclick: (e) => {
          e.originalEvent.stopPropagation();
          setHovered((v) => !v);
        },
      }}
    >
      {!hovered && (
        <Tooltip sticky>
          <span className="font-sans text-[10.5px] font-semibold">
            {a.icao} ({refData?.name || a.name || "Airport"})
          </span>
        </Tooltip>
      )}
      {hovered && (
        <Tooltip
          permanent={true}
          interactive={true}
          direction="top"
          opacity={0.98}
          className="custom-tooltip"
        >
          <div 
            className="p-3 text-xs text-foreground space-y-2.5 font-display w-[325px] leading-relaxed"
          >
          {/* Header */}
          <div className="flex items-start justify-between border-b border-border/40 pb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-muted-foreground font-semibold">
                <Navigation className="h-2.5 w-2.5 text-aviation" />
                Aviation Terminal
              </div>
              <div className="font-bold text-xs tracking-tight text-foreground flex items-center gap-1 mt-0.5">
                <span className="text-aviation font-mono">{a.icao}</span>
                <span className="text-muted-foreground font-normal">·</span>
                <span className="truncate max-w-[150px]">{refData?.city || a.name}</span>
              </div>
              <div className="text-[10px] text-muted-foreground truncate max-w-[200px] mt-0.5">
                {refData?.name}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm border h-fit"
                style={{
                  backgroundColor: catColor + "15",
                  borderColor: catColor + "40",
                  color: catColor,
                }}
              >
                {a.category}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setHovered(false);
                }}
                className="text-muted-foreground hover:text-foreground text-[11px] font-bold p-0.5 cursor-pointer"
                title="Close Popup"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Aerodrome Details */}
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[10px] bg-secondary/20 p-2 rounded-lg border border-border/30">
            <div>
              <span className="text-muted-foreground">Elevation:</span>{" "}
              <span className="font-semibold font-num text-foreground">
                {refData?.elevation != null ? `${refData.elevation} ft` : "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Runways:</span>{" "}
              <span className="font-semibold font-num text-foreground truncate block">
                {refData?.runways?.join(", ") ?? "—"}
              </span>
            </div>
            {refData?.terminals && (
              <div className="col-span-2">
                <span className="text-muted-foreground">Terminals:</span>{" "}
                <span className="font-semibold text-foreground">
                  {refData.terminals.join(", ")}
                </span>
              </div>
            )}
          </div>


          {/* METAR Section */}
          <div className="space-y-1 bg-black/40 p-2 rounded-lg border border-border/40">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
              <span className="flex items-center gap-1">
                <Compass className="h-3 w-3 text-aviation" />
                Observations (METAR)
              </span>
              {loading && <span className="animate-spin text-aviation text-[8px]">⏳</span>}
            </div>
            <div className="font-mono text-[9px] leading-relaxed break-words text-cyan-200 select-all selection:bg-aviation selection:text-slate-950 p-1.5 bg-black/30 rounded border border-border/20 max-h-[80px] overflow-y-auto panel-scroll">
              {loading ? "Fetching real-time metar..." : metar}
            </div>
            {!loading && a.windSpeed != null && (
              <div className="flex flex-wrap gap-x-2 text-[10px] font-num text-muted-foreground mt-1 pt-1 border-t border-border/20">
                <span>
                  💨 Wind:{" "}
                  <b className="text-foreground">
                    {Math.round(a.windSpeed)}kt @ {a.windDirection == null ? "NO DATA" : `${Math.round(a.windDirection)}°`}
                  </b>
                </span>
                <span>·</span>
                <span>
                  👁 Vis:{" "}
                  <b className="text-foreground">
                    {a.visibility != null ? `${a.visibility.toFixed(1)}mi` : "—"}
                  </b>
                </span>
                {a.ceiling != null && (
                  <>
                    <span>·</span>
                    <span>
                      ☁ Ceil: <b className="text-foreground">{Math.round(a.ceiling)}ft</b>
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-warning/20 bg-warning/5 p-2 text-[10px] text-muted-foreground">
            NOTAMs are not available here. Check AIS India and the official briefing before flight.
          </div>
          {onSelectAirport && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelectAirport(a.icao);
              }}
              className="w-full mt-2.5 h-7 rounded bg-aviation text-slate-950 hover:opacity-90 font-bold text-[9.5px] tracking-wider uppercase transition flex items-center justify-center gap-1.5 shadow-sm font-display cursor-pointer"
            >
              ✈️ Open Airport Briefing
            </button>
          )}
        </div>
      </Tooltip>
      )}
    </Marker>
  );
}

const BEAUFORT_COLORS = [
  "#22c55e",
  "#22c55e",
  "#22c55e",
  "#22c55e",
  "#eab308",
  "#eab308",
  "#f97316",
  "#f97316",
  "#ef4444",
  "#ef4444",
  "#a855f7",
  "#a855f7",
  "#a855f7",
];

function getGeoJsonCoordinates(f: any): any {
  if (!f || !f.geometry) return [];
  const { type, coordinates } = f.geometry;
  if (type === "Polygon") {
    return coordinates.map((ring: any[]) => ring.map((coord) => [coord[1], coord[0]] as [number, number]));
  }
  if (type === "MultiPolygon") {
    return coordinates.map((poly: any[]) => poly.map((ring: any[]) => ring.map((coord) => [coord[1], coord[0]] as [number, number])));
  }
  return [];
}

function ViewportFeaturesFetcher({
  aviationPrefs,
  fetchRealAirports,
  fetchRealNavaids,
  fetchRealFixes,
  fetchRealAirspaces,
  fetchRealRunways,
  onAirportsFetched,
  onNavaidsFetched,
  onFixesFetched,
  onAirspacesFetched,
  onRunwaysFetched
}: {
  aviationPrefs: AviationMapPrefs;
  fetchRealAirports: any;
  fetchRealNavaids: any;
  fetchRealFixes: any;
  fetchRealAirspaces: any;
  fetchRealRunways: any;
  onAirportsFetched: (data: any[]) => void;
  onNavaidsFetched: (data: any[]) => void;
  onFixesFetched: (data: any[]) => void;
  onAirspacesFetched: (data: any) => void;
  onRunwaysFetched: (data: any) => void;
}) {
  const map = useMap();

  const performFetch = async () => {
    try {
      const bounds = map.getBounds();
      const minLat = bounds.getSouth();
      const minLon = bounds.getWest();
      const maxLat = bounds.getNorth();
      const maxLon = bounds.getEast();
      const bbox = { minLat, minLon, maxLat, maxLon };

      if (aviationPrefs.showAirports) {
        fetchRealAirports({ data: bbox }).then(onAirportsFetched).catch(console.error);
      }
      const hasNavaidToggles = aviationPrefs.showVor || aviationPrefs.showDme || aviationPrefs.showNdb || aviationPrefs.showTacan;
      if (hasNavaidToggles) {
        fetchRealNavaids({ data: bbox }).then(onNavaidsFetched).catch(console.error);
      }
      const hasFixToggles = aviationPrefs.showWaypoints || aviationPrefs.showIntersections || aviationPrefs.showRnavFixes;
      if (hasFixToggles) {
        fetchRealFixes({ data: bbox }).then(onFixesFetched).catch(console.error);
      }
      const hasAirspaceToggles = aviationPrefs.showClassA || aviationPrefs.showClassB || 
        aviationPrefs.showClassC || aviationPrefs.showClassD || 
        aviationPrefs.showRestricted || aviationPrefs.showDanger || 
        aviationPrefs.showProhibited || aviationPrefs.showMilitary;
      if (hasAirspaceToggles) {
        fetchRealAirspaces({ data: bbox }).then(onAirspacesFetched).catch(console.error);
      }
      if (aviationPrefs.showRunways && map.getZoom() >= 11) {
        fetchRealRunways({ data: bbox }).then(onRunwaysFetched).catch(console.error);
      }
    } catch (e) {
      console.error("Error performing viewport features fetch", e);
    }
  };

  useMapEvents({
    moveend() {
      performFetch();
    },
    zoomend() {
      performFetch();
    }
  });

  useEffect(() => {
    performFetch();
  }, [
    aviationPrefs.showAirports,
    aviationPrefs.showVor, aviationPrefs.showDme, aviationPrefs.showNdb, aviationPrefs.showTacan,
    aviationPrefs.showWaypoints, aviationPrefs.showIntersections, aviationPrefs.showRnavFixes,
    aviationPrefs.showClassA, aviationPrefs.showClassB, aviationPrefs.showClassC, aviationPrefs.showClassD,
    aviationPrefs.showRestricted, aviationPrefs.showDanger, aviationPrefs.showProhibited, aviationPrefs.showMilitary,
    aviationPrefs.showRunways,
    map
  ]);

  return null;
}

function getWeatherEmoji(code: number): string {
  if (code === 0) return "☀️";
  if (code === 1 || code === 2) return "🌤️";
  if (code === 3) return "☁️";
  if (code >= 45 && code <= 48) return "🌫️";
  if (code >= 51 && code <= 55) return "🌧️";
  if (code >= 61 && code <= 65) return "🌧️";
  if (code >= 71 && code <= 75) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}

export default function MapShell({
  mode,
  userLocation,
  selected,
  onSelect,
  onLongPress,
  onMapClick,
  isPickingMode,
  cityData,
  airportData,
  portData,
  mapStyleId = DEFAULT_MAP_STYLE_ID,
  googleMapsApiKey,
  maplibreStyleUrl,
  owmApiKey,
  activeOverlays = {},
  onRainViewerReady,
  routeWaypoints,
  onRouteClick,
  onRouteWaypointClick,
  customMarkers = [],
  drawings = [],
  drawingMode = null,
  activeColor = "#ec4899",
  activeWeight = 3,
  activeFill = false,
  circleRadiusNm = 5,
  activeDrawingPoints = [],
  setActiveDrawingPoints,
  onDrawingCompleted,
  editingShapeId,
  livePosition,
  livePositionMode,
  liveHeading,
  proximityTargets,
  onPoiClick,
  onSelectAirport,
  gibsSatellite,
  gibsDate,
  gibsBaseUrl,
  satelliteOpacity,
  activeTrack,
  historyTracks = [],
  aviationPrefs = DEFAULT_AVIATION_PREFS,
  showObstructions = false,
  highestObstruction = null,
  allObstacles = [],
  elevationProfile = [],
}: Props) {
  const DEFAULT_CENTER: [number, number] = [INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLon];
  const DEFAULT_ZOOM = 5;

  // A manual contour interval is stored as a plain number in the pilot's height unit.
  // If the unit was switched since, fall back to auto instead of reinterpreting the number.
  const { units: measurementUnits } = useMeasurementUnits();
  const contourIntervalOptions: readonly string[] =
    measurementUnits.height === "m" ? CONTOUR_INTERVAL_OPTIONS_M : CONTOUR_INTERVAL_OPTIONS_FT;
  const contourInterval = contourIntervalOptions.includes(aviationPrefs.contourInterval)
    ? aviationPrefs.contourInterval
    : "auto";

  const [initialCenter] = useState<[number, number]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("skyNavigator_mapCenter");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === "number" && typeof parsed[1] === "number") {
            return parsed as [number, number];
          }
        }
      } catch (e) {
        console.error("Failed to load map center from localStorage:", e);
      }
    }
    return DEFAULT_CENTER;
  });

  const [initialZoom] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("skyNavigator_mapZoom");
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed)) return parsed;
        }
      } catch (e) {
        console.error("Failed to load map zoom from localStorage:", e);
      }
    }
    return DEFAULT_ZOOM;
  });

  const fetchRealAirports = useServerFn(getRealAirports);
  const fetchRealNavaids = useServerFn(getRealNavaids);
  const fetchRealFixes = useServerFn(getRealFixes);
  const fetchRealAirspaces = useServerFn(getRealAirspaces);
  const fetchRealRunways = useServerFn(getRealRunways);
  const fetchRealSigmets = useServerFn(getRealSigmets);
  const fetchGlobalFirs = useServerFn(getGlobalFirs);

  const [realAirports, setRealAirports] = useState<any[]>([]);
  const [realNavaids, setRealNavaids] = useState<any[]>([]);
  const [realFixes, setRealFixes] = useState<any[]>([]);
  const [realClassAirspaces, setRealClassAirspaces] = useState<any>({ type: "FeatureCollection", features: [] });
  const [realSpecialAirspaces, setRealSpecialAirspaces] = useState<any>({ type: "FeatureCollection", features: [] });
  const [realRunways, setRealRunways] = useState<any>({ type: "FeatureCollection", features: [] });
  const [realSigmets, setRealSigmets] = useState<any>({ isigmet: { type: "FeatureCollection", features: [] }, airsigmet: { type: "FeatureCollection", features: [] } });
  const [globalFirs, setGlobalFirs] = useState<any>({ type: "FeatureCollection", features: [] });

  useEffect(() => {
    if (aviationPrefs.showFir) {
      fetchGlobalFirs({}).then(setGlobalFirs).catch(console.error);
    }
  }, [aviationPrefs.showFir]);

  useEffect(() => {
    const hasSigmetToggles = (aviationPrefs.showSigmets && aviationPrefs.sigmetOpacity > 0) || 
                             (aviationPrefs.showAirmets && aviationPrefs.airmetOpacity > 0);
    if (hasSigmetToggles) {
      fetchRealSigmets({}).then(setRealSigmets).catch(console.error);
    }
  }, [aviationPrefs.showSigmets, aviationPrefs.showAirmets, aviationPrefs.sigmetOpacity, aviationPrefs.airmetOpacity]);

  const rotationAngle = (() => {
    if (mode !== "aviation") return 0;
    const oMode = aviationPrefs?.orientationMode || "north";
    if (oMode === "heading" || oMode === "track") {
      return liveHeading ?? 0;
    }
    if (oMode === "course") {
      if (routeWaypoints && routeWaypoints.length >= 2) {
        let activeFrom = routeWaypoints[0];
        let activeTo = routeWaypoints[1];
        if (livePosition && routeWaypoints.length >= 2) {
          let minD = Infinity;
          for (let i = 0; i < routeWaypoints.length - 1; i++) {
            const legFrom = routeWaypoints[i];
            const dist = Math.hypot(livePosition.lat - legFrom.lat, livePosition.lon - legFrom.lon);
            if (dist < minD) {
              minD = dist;
              activeFrom = routeWaypoints[i];
              activeTo = routeWaypoints[i+1];
            }
          }
        }
        if (activeFrom && activeTo) {
          const dLon = (activeTo.lon - activeFrom.lon) * Math.PI / 180;
          const lat1 = activeFrom.lat * Math.PI / 180;
          const lat2 = activeTo.lat * Math.PI / 180;
          const y = Math.sin(dLon) * Math.cos(lat2);
          const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
          return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
        }
      }
      return liveHeading ?? 0;
    }
    return 0;
  })();

  const isNightActive = (() => {
    const nMode = aviationPrefs?.nightMode || "auto";
    if (nMode === "night") return true;
    if (nMode === "day") return false;
    if (nMode === "twilight") return true;
    if (nMode === "auto") {
      const hr = new Date().getHours();
      return hr < 6 || hr > 19;
    }
    return false;
  })();

  const showRings = aviationPrefs?.showRangeRings && aviationPrefs.showRangeRings !== "off";
  const ringsRadiusNm = showRings ? parseInt(aviationPrefs.showRangeRings, 10) : 0;
  const ringsCenter = livePosition || selected;

  const centerlineDistNm = aviationPrefs?.showCenterline && aviationPrefs.showCenterline !== "off" ? parseFloat(aviationPrefs.showCenterline) : 0;
  let centerlineCoords: [number, number][] = [];
  if (livePosition && liveHeading != null && centerlineDistNm > 0) {
    const dest = destinationPoint(livePosition, liveHeading, centerlineDistNm);
    centerlineCoords = [
      [livePosition.lat, livePosition.lon],
      [dest.lat, dest.lon]
    ];
  }

  const finalStyleId = mapStyleId;

  const styleDef = getMapStyleById(finalStyleId);
  const styleUrl = resolveMapStyleUrl(styleDef, { googleMapsApiKey, maplibreStyleUrl });
  const fallbackStyle = getMapStyleById(DEFAULT_MAP_STYLE_ID);
  const fallbackUrl = resolveMapStyleUrl(fallbackStyle, { googleMapsApiKey, maplibreStyleUrl })!;
  const activeStyle = styleUrl ? styleDef : fallbackStyle;
  const activeUrl = styleUrl ?? fallbackUrl;

  // NASA GIBS WMTS Parameters
  const gibsSat = gibsSatellite ?? "terra";
  
  // Calculate best live date to avoid incomplete/empty swaths
  const getBestLiveDate = () => {
    const now = new Date();
    const utcHours = now.getUTCHours();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const formatDate = (d: Date) => {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    
    // If before 10:00 UTC (3:30 PM IST), today's GIBS swaths for India are not complete.
    // Use yesterday's date to ensure complete coverage.
    return utcHours < 10 ? formatDate(yesterday) : formatDate(now);
  };

  const gibsDt = gibsDate && gibsDate.trim().length > 0 && gibsDate !== "default"
    ? gibsDate
    : getBestLiveDate();
  const gibsEndpoint = gibsBaseUrl && gibsBaseUrl.trim().length > 0 ? gibsBaseUrl.trim() : "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/";
  
  const baseUrlClean = gibsEndpoint.endsWith("/") ? gibsEndpoint : `${gibsEndpoint}/`;

  let visLayerPri = "MODIS_Terra_CorrectedReflectance_TrueColor";
  let visLayerSec = "MODIS_Aqua_CorrectedReflectance_TrueColor";
  
  let irLayerPri = "MODIS_Terra_Brightness_Temp_Band31_Day";
  let irLayerSec = "MODIS_Aqua_Brightness_Temp_Band31_Day";
  
  let wvLayerPri = "MODIS_Terra_Water_Vapor_Near_Infrared";
  let wvLayerSec = "MODIS_Aqua_Water_Vapor_Near_Infrared";
  
  let matrixSet = "GoogleMapsCompatible_Level9";

  if (gibsSat === "aqua") {
    visLayerPri = "MODIS_Aqua_CorrectedReflectance_TrueColor";
    visLayerSec = "MODIS_Terra_CorrectedReflectance_TrueColor";
    
    irLayerPri = "MODIS_Aqua_Brightness_Temp_Band31_Day";
    irLayerSec = "MODIS_Terra_Brightness_Temp_Band31_Day";
    
    wvLayerPri = "MODIS_Aqua_Water_Vapor_Near_Infrared";
    wvLayerSec = "MODIS_Terra_Water_Vapor_Near_Infrared";
  } else if (gibsSat === "viirs") {
    visLayerPri = "VIIRS_SNPP_CorrectedReflectance_TrueColor";
    visLayerSec = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
    
    irLayerPri = "VIIRS_SNPP_Brightness_Temp_BandM15_Day";
    irLayerSec = "MODIS_Aqua_Brightness_Temp_Band31_Day"; // fallback to MODIS Aqua
    
    wvLayerPri = "MODIS_Terra_Water_Vapor_Near_Infrared";
    wvLayerSec = "MODIS_Aqua_Water_Vapor_Near_Infrared";
  }

  const getGibsUrl = (layer: string, isPng: boolean) => {
    const ext = isPng ? "png" : "jpg";
    const endpointUrl = baseUrlClean.includes("gibs.earthdata.nasa.gov")
      ? baseUrlClean.replace("gibs.earthdata.nasa.gov", "gibs-{s}.earthdata.nasa.gov")
      : baseUrlClean;
    return `${endpointUrl}${layer}/default/${gibsDt}/${matrixSet}/{z}/{y}/{x}.${ext}`;
  };

  const visUrlPri = getGibsUrl(visLayerPri, false);
  const visUrlSec = getGibsUrl(visLayerSec, false);
  
  const irUrlPri = getGibsUrl(irLayerPri, false);
  const irUrlSec = getGibsUrl(irLayerSec, false);
  
  const wvUrlPri = getGibsUrl(wvLayerPri, true);
  const wvUrlSec = getGibsUrl(wvLayerSec, true);

  const visOpacity = satelliteOpacity?.vis ?? 0.5;
  const irOpacity = satelliteOpacity?.ir ?? 0.6;
  const wvOpacity = satelliteOpacity?.wv ?? 0.4;


  const [rvRadarPath, setRvRadarPath] = useState<string | null>(null);
  const [rvSatPath, setRvSatPath] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const r = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        if (!r.ok) return;
        const j = await r.json();
        const radarFrames = j?.radar?.past ?? [];
        const satFrames = j?.satellite?.infrared ?? [];
        if (!cancelled) {
          const radar = radarFrames.length ? radarFrames[radarFrames.length - 1].path : null;
          const sat = satFrames.length ? satFrames[satFrames.length - 1].path : null;
          setRvRadarPath(radar);
          setRvSatPath(sat);
          onRainViewerReady?.({ radar: Boolean(radar), satellite: Boolean(sat) });
        }
      } catch {
        /* ignore */
      }
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [onRainViewerReady]);
  const rvHost = "https://tilecache.rainviewer.com";
  const owm = (layer: string) =>
    `https://tile.openweathermap.org/map/${layer}/{z}/{x}/{y}.png?appid=${encodeURIComponent(owmApiKey ?? "")}`;

  const isRotated = rotationAngle !== 0;
  const mapContainerStyle = isRotated 
    ? { height: "142%", width: "142%", margin: "-21% 0 0 -21%" } 
    : { height: "100%", width: "100%" };

  const brightnessOpacity = 1 - (aviationPrefs?.brightness ?? 100) / 100;

  return (
    <>
      <div className={`w-full h-full overflow-hidden relative ${isNightActive ? "aviation-night-tiles" : ""}`}>
      {isRotated && (
        <style>{`
          .leaflet-map-pane {
            transform: rotate(${-rotationAngle}deg);
            transform-origin: center;
          }
          .leaflet-marker-icon, .leaflet-popup, .leaflet-tooltip, .custom-city-marker-div, .custom-tooltip, .custom-sequence-marker-div, .custom-sticky-note-div, .custom-arc-label-div {
            transform: rotate(${rotationAngle}deg) !important;
          }
          .leaflet-aircraft-marker > div {
            transform: rotate(${(liveHeading ?? 0) - rotationAngle}deg) !important;
          }
        `}</style>
      )}
      <style>{`
        .aviation-night-tiles .leaflet-tile-pane {
          filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(1.1);
        }
        /* Prevent weather and satellite images from being inverted */
        .aviation-night-tiles .leaflet-tile-pane .leaflet-layer:not(:first-child) {
          filter: none !important;
        }
      `}</style>

      {brightnessOpacity > 0 && (
        <div 
          className="absolute inset-0 bg-black pointer-events-none z-[499]"
          style={{ opacity: brightnessOpacity }}
        />
      )}

      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        minZoom={2}
        maxZoom={18}
        style={mapContainerStyle}
        zoomControl={false}
        attributionControl={true}
      >
        <ZoomControl position="bottomright" />
        {activeStyle.kind === "vector" ? (
          <MapLibreTileLayer key={activeStyle.id} url={activeUrl} style={activeUrl} attribution={activeStyle.attribution} mode={mode} />
        ) : (
          <TileLayer
            key={activeStyle.id}
            url={activeUrl}
            attribution={activeStyle.attribution}
            {...(activeStyle.subdomains ? { subdomains: activeStyle.subdomains } : {})}
          />
        )}

        {mode === "aviation" && aviationPrefs?.terrainIntensity != null && aviationPrefs.terrainIntensity > 0 && (
          <TileLayer
            key="hillshade"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}"
            opacity={aviationPrefs.terrainIntensity / 100}
            zIndex={2}
            attribution="&copy; ESRI Hillshade"
          />
        )}

        {activeOverlays.radar && rvRadarPath && (
          <TileLayer
            key={`radar-${rvRadarPath}`}
            url={`${rvHost}${rvRadarPath}/256/{z}/{x}/{y}/2/1_1.png`}
            opacity={0.75}
            zIndex={400}
            attribution="&copy; RainViewer"
          />
        )}
        {activeOverlays.satellite && rvSatPath && (
          <TileLayer
            key={`sat-${rvSatPath}`}
            url={`${rvHost}${rvSatPath}/256/{z}/{x}/{y}/0/0_0.png`}
            opacity={0.6}
            zIndex={401}
            attribution="&copy; RainViewer"
          />
        )}

        {activeOverlays["gibs-vis"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-vis-sec-${visLayerSec}-${gibsDt}`}
              url={visUrlSec}
              opacity={visOpacity * 0.9}
              zIndex={409}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-vis-pri-${visLayerPri}-${gibsDt}`}
              url={visUrlPri}
              opacity={visOpacity}
              zIndex={410}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
        )}
        {activeOverlays["gibs-ir"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-ir-sec-${irLayerSec}-${gibsDt}`}
              url={irUrlSec}
              opacity={irOpacity * 0.9}
              zIndex={411}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-ir-pri-${irLayerPri}-${gibsDt}`}
              url={irUrlPri}
              opacity={irOpacity}
              zIndex={412}
              maxNativeZoom={9}
              maxZoom={12}
              className="gibs-remove-black"
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
        )}
        {activeOverlays["gibs-wv"] && (
          <>
            {/* Secondary layer underneath to fill the orbit gaps */}
            <TileLayer
              key={`gibs-wv-sec-${wvLayerSec}-${gibsDt}`}
              url={wvUrlSec}
              opacity={wvOpacity * 0.9}
              zIndex={413}
              maxNativeZoom={9}
              maxZoom={12}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
            {/* Primary layer on top */}
            <TileLayer
              key={`gibs-wv-pri-${wvLayerPri}-${gibsDt}`}
              url={wvUrlPri}
              opacity={wvOpacity}
              zIndex={414}
              maxNativeZoom={9}
              maxZoom={12}
              subdomains={["a", "b", "c"]}
              attribution="&copy; NASA EOSDIS GIBS"
            />
          </>
        )}


        {owmApiKey && activeOverlays.wind && (
          <TileLayer url={owm("wind_new")} opacity={0.6} zIndex={402} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.temp && (
          <TileLayer url={owm("temp_new")} opacity={0.6} zIndex={403} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.clouds && (
          <TileLayer url={owm("clouds_new")} opacity={0.6} zIndex={404} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.precip && (
          <TileLayer url={owm("precipitation_new")} opacity={0.7} zIndex={405} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.pressure && (
          <TileLayer url={owm("pressure_new")} opacity={0.5} zIndex={406} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.humidity && (
          <TileLayer url={owm("humidity_new")} opacity={0.55} zIndex={407} attribution="&copy; OpenWeatherMap" />
        )}
        {owmApiKey && activeOverlays.snow && (
          <TileLayer url={owm("snow")} opacity={0.6} zIndex={408} attribution="&copy; OpenWeatherMap" />
        )}

        <ClickHandler
          onSelect={onSelect}
          onLongPress={onLongPress}
          onMapClick={onMapClick}
          isPickingMode={isPickingMode}
          drawingMode={drawingMode}
        />
        <MapController selected={selected} />
        <MapViewWatcher />
        {mode === "aviation" && (
          <CenteringController
            followMode={aviationPrefs.followMode || "free"}
            livePosition={livePosition ?? null}
            autoRecenter={aviationPrefs.autoRecenter || "off"}
          />
        )}
        {mode === "aviation" && (
          <ViewportFeaturesFetcher
            aviationPrefs={aviationPrefs}
            fetchRealAirports={fetchRealAirports}
            fetchRealNavaids={fetchRealNavaids}
            fetchRealFixes={fetchRealFixes}
            fetchRealAirspaces={fetchRealAirspaces}
            fetchRealRunways={fetchRealRunways}
            onAirportsFetched={setRealAirports}
            onNavaidsFetched={setRealNavaids}
            onFixesFetched={setRealFixes}
            onAirspacesFetched={(data) => {
              setRealClassAirspaces(data.classAirspace ?? { type: "FeatureCollection", features: [] });
              setRealSpecialAirspaces(data.specialUseAirspace ?? { type: "FeatureCollection", features: [] });
            }}
            onRunwaysFetched={setRealRunways}
          />
        )}

        {showRings && ringsCenter && (
          <>
            {[1, 2, 3].map((mult) => {
              const radiusMeters = ringsRadiusNm * mult * 1852;
              return (
                <Circle
                  key={`range-ring-${mult}`}
                  center={[ringsCenter.lat, ringsCenter.lon]}
                  radius={radiusMeters}
                  pathOptions={{
                    color: "#06b6d4",
                    weight: 1.2,
                    dashArray: "4, 4",
                    fillColor: "#06b6d4",
                    fillOpacity: 0.015,
                  }}
                />
              );
            })}
          </>
        )}

        {centerlineCoords.length > 0 && (
          <Polyline
            positions={centerlineCoords}
            pathOptions={{
              color: "#fb7185",
              weight: 2,
              dashArray: "10, 5",
            }}
          />
        )}

        {drawingMode && setActiveDrawingPoints && onDrawingCompleted && (
          <DrawingEventHandler
            drawingMode={drawingMode}
            activeDrawingPoints={activeDrawingPoints}
            setActiveDrawingPoints={setActiveDrawingPoints}
            onDrawingCompleted={onDrawingCompleted}
            activeColor={activeColor}
            activeWeight={activeWeight}
            activeFill={activeFill}
            circleRadiusNm={circleRadiusNm}
          />
        )}

        {/* Render active in-progress drawing */}
        {drawingMode && activeDrawingPoints && activeDrawingPoints.length > 0 && (
          <>
            {drawingMode === "freehand" && (
              <Polyline
                positions={activeDrawingPoints.map((p) => [p.lat, p.lon] as [number, number])}
                pathOptions={{ color: activeColor, weight: activeWeight, dashArray: "4, 6" }}
              />
            )}
            {(drawingMode === "polygon" || drawingMode === "triangle") && (
              <>
                {activeDrawingPoints.length >= 3 ? (
                  <Polygon
                    positions={activeDrawingPoints.map((p) => [p.lat, p.lon] as [number, number])}
                    pathOptions={{
                      color: activeColor,
                      weight: activeWeight,
                      fillColor: activeColor,
                      fillOpacity: activeFill ? 0.25 : 0.08,
                    }}
                  />
                ) : activeDrawingPoints.length === 2 ? (
                  <Polyline
                    positions={activeDrawingPoints.map((p) => [p.lat, p.lon] as [number, number])}
                    pathOptions={{ color: activeColor, weight: activeWeight }}
                  />
                ) : null}
                {activeDrawingPoints.map((pt, idx) => (
                  <Fragment key={`active-vertex-frag-${idx}`}>
                    <CircleMarker
                      center={[pt.lat, pt.lon]}
                      radius={4}
                      pathOptions={{ color: activeColor, fillColor: "#fff", fillOpacity: 1, weight: 2 }}
                    />
                    <Marker
                      position={[pt.lat, pt.lon]}
                      icon={createSequenceIcon(idx, pt.ident ?? "", activeColor)}
                    />
                  </Fragment>
                ))}
              </>
            )}
          </>
        )}

        {mode === "ground" &&
          cityData?.map((c) => {
            const temp = c.temperature == null ? null : Math.round(c.temperature);
            const color = temp == null ? "#94a3b8" : interpolateColor(temp, SCALES.temperature);
            const emoji = c.weatherCode == null ? "" : getWeatherEmoji(c.weatherCode);
            
            const icon = L.divIcon({
              html: `
                <div class="flex items-center gap-1.5 bg-slate-950/95 backdrop-blur-sm border rounded-full px-2.5 py-1 shadow-lg hover:scale-110 transition-transform cursor-pointer border-cyan-500/30" style="border-color: ${color}aa">
                  <span class="text-xs shrink-0">${emoji}</span>
                  <span class="text-[10.5px] font-bold font-num shrink-0" style="color: ${color}">${temp == null ? "NO DATA" : temp + "°"}</span>
                  <span class="text-[9.5px] font-medium text-slate-200 max-w-[55px] truncate shrink-0">${c.name}</span>
                </div>
              `,
              className: "custom-city-marker-div",
              iconSize: [85, 24],
              iconAnchor: [42, 12],
            });

            return (
              <Marker
                key={c.name}
                position={[c.lat, c.lon]}
                icon={icon}
                eventHandlers={{ click: () => onSelect({ lat: c.lat, lon: c.lon }) }}
              >
                <Popup>
                  <div className="font-display text-sm">
                    <div className="font-semibold mb-1">{c.name}</div>
                    <div className="font-num text-xs text-muted-foreground space-y-0.5">
                      <div>🌡️ Temperature: <span className="font-semibold text-foreground font-num">{temp == null ? "NO DATA" : `${temp}°C`}</span></div>
                      <div>💨 Wind: <span className="font-semibold text-foreground font-num">{c.windSpeed == null ? "NO DATA" : `${c.windSpeed.toFixed(1)} m/s`}</span></div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {/* Render Airports */}
        {mode === "aviation" && aviationPrefs?.showAirports && (() => {
          const rendered = new Set<string>();
          const list: any[] = [];
          
          realAirports.forEach((a) => {
            if (!a.icao) return;
            rendered.add(a.icao);
            list.push(a);
          });
          
          (airportData ?? []).forEach((a) => {
            if (!a.icao || rendered.has(a.icao)) return;
            rendered.add(a.icao);
            list.push(a);
          });

          return list.map((a: any) => {
            const ref = AVIATION_STATIONS.find((s) => s.icao === a.icao) || {
              icao: a.icao,
              name: a.name || a.icao,
              lat: a.lat,
              lon: a.lon,
              elevation: a.elev ?? 0,
              runways: [],
              terminals: [],
              city: a.state || a.country || "",
            };
            const matchedLive = (airportData ?? []).find((ad: any) => ad.icao === a.icao);
            const category = matchedLive?.category ?? a.category ?? null;
            return (
              <AirportMarker
                key={`apt-marker-${a.icao}`}
                a={{ ...a, category }}
                refData={ref}
                onSelect={onSelect}
                onPoiClick={onPoiClick}
                onSelectAirport={onSelectAirport}
                showFlightRules={aviationPrefs?.showFlightRules}
              />
            );
          });
        })()}

        {/* Render Navaids */}
        {mode === "aviation" && (() => {
          const renderedKeys = new Set<string>();
          const list: any[] = [];
          
          realNavaids.forEach((w) => {
            const key = `${w.ident}-${w.lat.toFixed(3)}-${w.lon.toFixed(3)}`;
            renderedKeys.add(key);
            list.push(w);
          });

          INDIA_WAYPOINTS.forEach((w) => {
            if (w.type === "VOR") {
              const key = `${w.ident}-${w.lat.toFixed(3)}-${w.lon.toFixed(3)}`;
              if (renderedKeys.has(key)) return;
              renderedKeys.add(key);
              list.push(w);
            }
          });

          return list.map((w: any) => {
            const type = (w.type || "VOR").toUpperCase();
            let shouldShow = false;
            let color = "#a78bfa";
            
            if (type.includes("VOR") && aviationPrefs.showVor) {
              shouldShow = true;
              color = "#a78bfa";
            } else if (type.includes("DME") && aviationPrefs.showDme) {
              shouldShow = true;
              color = "#38bdf8";
            } else if (type.includes("NDB") && aviationPrefs.showNdb) {
              shouldShow = true;
              color = "#f43f5e";
            } else if (type.includes("TACAN") && aviationPrefs.showTacan) {
              shouldShow = true;
              color = "#eab308";
            }

            if (!shouldShow) return null;

            return (
              <Marker
                key={`navaid-${w.ident}-${w.lat}-${w.lon}`}
                position={[w.lat, w.lon]}
                icon={L.divIcon({
                  html: `<div class="flex items-center justify-center">${getNavaidSvg(w.type, color)}</div>`,
                  className: "custom-navaid-icon",
                  iconSize: [20, 20],
                  iconAnchor: [10, 10],
                })}
                eventHandlers={{
                  click: () => {
                    onPoiClick?.(`wp:${w.ident}`);
                    onSelect({ lat: w.lat, lon: w.lon });
                  },
                }}
              >
                <Tooltip sticky>
                  <span className="font-sans text-[10.5px] font-semibold">
                    {w.ident} ({w.name || w.type})
                  </span>
                </Tooltip>
                <Popup>
                  <div className="font-display text-xs">
                    <div className="font-semibold">
                      {w.ident} <span className="opacity-60">({w.type})</span>
                    </div>
                    <div className="opacity-70">{w.name}</div>
                    {w.freq && <div className="text-[10px] text-muted-foreground font-mono">Freq: {w.freq}</div>}
                  </div>
                </Popup>
              </Marker>
            );
          });
        })()}

        {/* Render Fixes / Intersections */}
        {mode === "aviation" && (aviationPrefs.showWaypoints || aviationPrefs.showRnavFixes || aviationPrefs.showIntersections) && (() => {
          const renderedKeys = new Set<string>();
          const list: any[] = [];
          
          realFixes.forEach((w) => {
            const key = `${w.ident}-${w.lat.toFixed(3)}-${w.lon.toFixed(3)}`;
            renderedKeys.add(key);
            list.push(w);
          });

          INDIA_WAYPOINTS.forEach((w) => {
            if (w.type === "FIX") {
              const key = `${w.ident}-${w.lat.toFixed(3)}-${w.lon.toFixed(3)}`;
              if (renderedKeys.has(key)) return;
              renderedKeys.add(key);
              list.push(w);
            }
          });

          return list.map((w: any) => (
            <Marker
              key={`fix-${w.ident}-${w.lat}-${w.lon}`}
              position={[w.lat, w.lon]}
              icon={L.divIcon({
                html: `<div class="flex items-center justify-center">${getFixSvg("#64748b")}</div>`,
                className: "custom-fix-icon",
                iconSize: [12, 12],
                iconAnchor: [6, 6],
              })}
              eventHandlers={{
                click: () => {
                  onPoiClick?.(`wp:${w.ident}`);
                  onSelect({ lat: w.lat, lon: w.lon });
                },
              }}
            >
              <Tooltip sticky>
                <span className="font-sans text-[10.5px] font-semibold">
                  {w.ident} (FIX)
                </span>
              </Tooltip>
              <Popup>
                <div className="font-display text-xs">
                  <div className="font-semibold">
                    {w.ident} <span className="opacity-60">({w.type || "FIX"})</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-num">{w.lat.toFixed(4)}N, {w.lon.toFixed(4)}E</div>
                </div>
              </Popup>
            </Marker>
          ));
        })()}

        {/* Render Class Airspaces */}
        {mode === "aviation" && realClassAirspaces?.features?.map((f: any, idx: number) => {
          const airspaceClass = f.properties?.CLASS || f.properties?.class || "";
          let shouldShow = false;
          let color = "#3b82f6";
          let dashArray: string | undefined = undefined;

          if (airspaceClass === "B" && aviationPrefs.showClassB) {
            shouldShow = true;
            color = "#1d4ed8";
          } else if (airspaceClass === "C" && aviationPrefs.showClassC) {
            shouldShow = true;
            color = "#be185d";
          } else if (airspaceClass === "D" && aviationPrefs.showClassD) {
            shouldShow = true;
            color = "#2563eb";
            dashArray = "5, 5";
          } else if (airspaceClass === "A" && aviationPrefs.showClassA) {
            shouldShow = true;
            color = "#4338ca";
          }

          if (!shouldShow) return null;
          const coords = getGeoJsonCoordinates(f);
          if (!coords || coords.length === 0) return null;

          return (
            <Polygon
              key={`class-airspace-${idx}`}
              positions={f.geometry.type === "MultiPolygon" ? coords[0] : coords}
              pathOptions={{
                color,
                weight: 1.5,
                dashArray,
                fillColor: color,
                fillOpacity: 0.05,
              }}
            >
              <Popup>
                <div className="font-sans text-xs">
                  <div className="font-bold">Class {airspaceClass} Airspace</div>
                  <div className="opacity-70">Name: {f.properties?.NAME || f.properties?.name || "Unknown"}</div>
                  <div className="text-[10px] text-muted-foreground">
                    Altitudes: {f.properties?.LOCAL_LOW_ALT || "SFC"} to {f.properties?.LOCAL_HIGH_ALT || "10,000ft"}
                  </div>
                </div>
              </Popup>
            </Polygon>
          );
        })}

        {/* Render Special Use Airspaces */}
        {mode === "aviation" && realSpecialAirspaces?.features?.map((f: any, idx: number) => {
          const type = (f.properties?.TYPE || f.properties?.type || "").toUpperCase();
          let shouldShow = false;
          let color = "#ef4444";
          
          if ((type.includes("RESTRICTED") || type.includes("R-")) && aviationPrefs.showRestricted) {
            shouldShow = true;
            color = "#dc2626";
          } else if ((type.includes("PROHIBITED") || type.includes("P-")) && aviationPrefs.showProhibited) {
            shouldShow = true;
            color = "#991b1b";
          } else if ((type.includes("DANGER") || type.includes("WARNING") || type.includes("W-") || type.includes("D-")) && aviationPrefs.showDanger) {
            shouldShow = true;
            color = "#ea580c";
          } else if ((type.includes("MILITARY") || type.includes("MOA") || type.includes("ALERT")) && aviationPrefs.showMilitary) {
            shouldShow = true;
            color = "#78716c";
          }

          if (!shouldShow) return null;
          const coords = getGeoJsonCoordinates(f);
          if (!coords || coords.length === 0) return null;

          return (
            <Polygon
              key={`special-airspace-${idx}`}
              positions={f.geometry.type === "MultiPolygon" ? coords[0] : coords}
              pathOptions={{
                color,
                weight: 1.5,
                fillColor: color,
                fillOpacity: 0.06,
              }}
            >
              <Popup>
                <div className="font-sans text-xs">
                  <div className="font-bold text-red-500">{type} AIRSPACE</div>
                  <div className="opacity-70">Ident: {f.properties?.IDENT || f.properties?.ident || "—"}</div>
                  <div className="opacity-70">Name: {f.properties?.NAME || f.properties?.name || "—"}</div>
                  <div className="text-[10px] text-muted-foreground">
                    Altitudes: {f.properties?.LOCAL_LOW_ALT || "SFC"} to {f.properties?.LOCAL_HIGH_ALT || "Unlimited"}
                  </div>
                </div>
              </Popup>
            </Polygon>
          );
        })}

        {/* Render FIR Boundaries */}
        {mode === "aviation" && aviationPrefs.showFir && globalFirs?.features?.map((f: any, idx: number) => {
          const coords = getGeoJsonCoordinates(f);
          if (!coords || coords.length === 0) return null;
          const isMulti = f.geometry.type === "MultiPolygon";
          return (
            <Fragment key={`fir-${idx}`}>
              {isMulti ? (
                coords.map((poly: any, pIdx: number) => (
                  <Polygon
                    key={`fir-${idx}-${pIdx}`}
                    positions={poly}
                    pathOptions={{
                      color: "#38bdf8",
                      weight: 1.5,
                      opacity: 0.4,
                      fillColor: "#38bdf8",
                      fillOpacity: 0.01,
                    }}
                  >
                    <Popup>
                      <div className="font-sans text-xs">
                        <div className="font-bold">FIR: {f.properties?.name || f.properties?.title || "Unknown"}</div>
                        <div className="opacity-70">ICAO: {f.properties?.icao || "—"}</div>
                      </div>
                    </Popup>
                  </Polygon>
                ))
              ) : (
                <Polygon
                  positions={coords}
                  pathOptions={{
                    color: "#38bdf8",
                    weight: 1.5,
                    opacity: 0.4,
                    fillColor: "#38bdf8",
                    fillOpacity: 0.01,
                  }}
                >
                  <Popup>
                    <div className="font-sans text-xs">
                      <div className="font-bold">FIR: {f.properties?.name || f.properties?.title || "Unknown"}</div>
                      <div className="opacity-70">ICAO: {f.properties?.icao || "—"}</div>
                    </div>
                  </Popup>
                </Polygon>
              )}
            </Fragment>
          );
        })}

        {/* Render Runways */}
        {mode === "aviation" && aviationPrefs.showRunways && realRunways?.features?.map((f: any, idx: number) => {
          const coords = getGeoJsonCoordinates(f);
          if (!coords || coords.length === 0) return null;
          return (
            <Polygon
              key={`runway-${idx}`}
              positions={f.geometry.type === "MultiPolygon" ? coords[0] : coords}
              pathOptions={{
                color: "#475569",
                weight: 1,
                fillColor: "#334155",
                fillOpacity: 0.8,
              }}
            >
              <Popup>
                <div className="font-sans text-xs">
                  <div className="font-bold">Runway {f.properties?.DESIGNATOR || f.properties?.designator || "—"}</div>
                  <div className="opacity-70">Length: {f.properties?.LENGTH || "—"} ft · Width: {f.properties?.WIDTH || "—"} ft</div>
                  <div className="text-[10px] text-muted-foreground">Surface: {f.properties?.SURFACE_TYPE || "Asphalt/Concrete"}</div>
                </div>
              </Popup>
            </Polygon>
          );
        })}

        {/* Render active SIGMETs & AIRMETs */}
        {mode === "aviation" && (() => {
          const sigmetOp = (aviationPrefs.sigmetOpacity ?? 70) / 100;
          const airmetOp = (aviationPrefs.airmetOpacity ?? 60) / 100;
          return (
            <>
              {aviationPrefs.showSigmets && sigmetOp > 0 && realSigmets?.isigmet?.features?.map((f: any, idx: number) => {
                const coords = getGeoJsonCoordinates(f);
                if (!coords || coords.length === 0) return null;
                return (
                  <Polygon
                    key={`isigmet-${idx}`}
                    positions={f.geometry.type === "MultiPolygon" ? coords[0] : coords}
                    pathOptions={{
                      color: "#ef4444",
                      weight: 2,
                      opacity: sigmetOp,
                      fillColor: "#ef4444",
                      fillOpacity: sigmetOp * 0.35,
                    }}
                  >
                    <Popup>
                      <div className="font-sans text-xs max-w-xs space-y-1">
                        <div className="font-bold text-red-500">🔴 SIGMET / HAZARD WARNING</div>
                        <div className="font-semibold">{f.properties?.hazard || "Severe Weather"}</div>
                        <div className="text-[10px] bg-secondary/50 p-1 rounded font-mono break-words">{f.properties?.rawSigmet || f.properties?.rawOb || "No raw text"}</div>
                        <div className="text-[10px] text-muted-foreground">Valid: {f.properties?.validFrom || "—"} to {f.properties?.validTo || "—"}</div>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}
              {aviationPrefs.showAirmets && airmetOp > 0 && realSigmets?.airsigmet?.features?.map((f: any, idx: number) => {
                const coords = getGeoJsonCoordinates(f);
                if (!coords || coords.length === 0) return null;
                return (
                  <Polygon
                    key={`airsigmet-${idx}`}
                    positions={f.geometry.type === "MultiPolygon" ? coords[0] : coords}
                    pathOptions={{
                      color: "#f59e0b",
                      weight: 1.5,
                      opacity: airmetOp,
                      fillColor: "#f59e0b",
                      fillOpacity: airmetOp * 0.25,
                    }}
                  >
                    <Popup>
                      <div className="font-sans text-xs max-w-xs space-y-1">
                        <div className="font-bold text-amber-500">⚠️ AIRMET ADVISORY</div>
                        <div className="font-semibold">{f.properties?.hazard || "Weather Advisory"}</div>
                        <div className="text-[10px] bg-secondary/50 p-1 rounded font-mono break-words">{f.properties?.rawSigmet || f.properties?.rawOb || "No raw text"}</div>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}
            </>
          );
        })()}

        {mode === "aviation" && aviationPrefs?.showHeliports &&
          INDIA_HELIPADS.map((h) => (
            <Marker
              key={`hp-${h.name}`}
              position={[h.lat, h.lon]}
              icon={L.divIcon({
                html: `<div class="flex items-center justify-center">${getAirportSvg("heliport", "#06b6d4")}</div>`,
                className: "custom-heliport-icon",
                iconSize: [20, 20],
                iconAnchor: [10, 10],
              })}
              eventHandlers={{
                click: () => {
                  onPoiClick?.(`hp:${h.name}`);
                  onSelect({ lat: h.lat, lon: h.lon });
                },
              }}
            >
              <Tooltip sticky>
                <span className="font-sans text-[10.5px] font-semibold">
                  🚁 {h.name} ({h.city})
                </span>
              </Tooltip>
              <Popup>
                <div className="font-display text-xs">
                  <div className="font-semibold">🚁 {h.name}</div>
                  <div className="opacity-70">{h.city}</div>
                </div>
              </Popup>
            </Marker>
          ))}

        {mode === "marine" &&
          (portData ?? []).map((p) => (
            <CircleMarker
              key={p.name}
              center={[p.lat, p.lon]}
              radius={9}
              pathOptions={{
                color: p.beaufort == null ? "#64748b" : BEAUFORT_COLORS[p.beaufort] ?? "#64748b",
                fillColor: p.beaufort == null ? "#64748b" : BEAUFORT_COLORS[p.beaufort] ?? "#64748b",
                fillOpacity: 0.9,
                weight: 2,
              }}
              eventHandlers={{ click: () => onSelect({ lat: p.lat, lon: p.lon }) }}
            >
              <Popup>
                <div className="font-display text-sm">
                  <div className="font-semibold">{p.name}</div>
                  <div className="font-num mt-1">
                    {p.beaufort == null ? "NO DATA" : `Force ${p.beaufort} · ${p.beaufortLabel}`}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          ))}

        {userLocation && (
          <CircleMarker
            center={[userLocation.lat, userLocation.lon]}
            radius={10}
            pathOptions={{ color: "#06b6d4", fillColor: "#06b6d4", fillOpacity: 0.6, weight: 3 }}
          >
            <Popup>You are here</Popup>
          </CircleMarker>
        )}

        {selected && (
          <Marker position={[selected.lat, selected.lon]} icon={customPinIcon}>
            <Popup>
              <div className="font-num text-xs">
                {formatDMS(selected.lat, true)}, {formatDMS(selected.lon, false)}
              </div>
            </Popup>
          </Marker>
        )}

        {mode === "aviation" && (routeWaypoints?.length || proximityTargets?.length) && (
          <RouteLayer
            waypoints={routeWaypoints ?? []}
            currentPosition={livePosition ?? null}
            headingDeg={liveHeading ?? 0}
            proximityTargets={proximityTargets}
            positionMode={livePositionMode}
            onRouteClick={onRouteClick}
            onWaypointClick={onRouteWaypointClick}
            routeWidth={aviationPrefs?.routeWidth}
            routeColor={aviationPrefs?.routeColor}
            routeOpacity={aviationPrefs?.routeOpacity}
            aircraftSize={aviationPrefs?.aircraftSize}
          />
        )}

        {mode === "aviation" && (
          <ObstructionLayer
            showObstructions={showObstructions}
            highestObstruction={highestObstruction}
            allObstacles={allObstacles}
            elevationProfile={elevationProfile}
          />
        )}

        {/* Terrain contour lines + height labels (works over street, terrain, satellite & hybrid bases) */}
        {mode === "aviation" && aviationPrefs.showContours && (
          <ContourLayer interval={contourInterval} labels={aviationPrefs.contourLabels ?? true} />
        )}

        {/* Render custom user markers */}
        {customMarkers && customMarkers.map((m) => {
          // Check if this custom marker is already in the route to avoid overlapping markers
          const inRoute = routeWaypoints?.some((rw) => rw.markerId === m.id || (rw.lat === m.lat && rw.lon === m.lon));
          if (inRoute) return null;

          const color = m.kind === "helipad" ? "#10b981" : 
                        m.kind === "airport" ? "#3b82f6" : 
                        m.kind === "fix" ? "#f59e0b" : 
                        m.kind === "obstacle" ? "#ef4444" : "#ec4899";

          return (
            <CircleMarker
              key={`custom-marker-${m.id}`}
              center={[m.lat, m.lon]}
              radius={8}
              pathOptions={{
                color: color,
                fillColor: "#0f172a",
                fillOpacity: 0.95,
                weight: 2.5,
              }}
              eventHandlers={{
                click: () => {
                  onSelect({ lat: m.lat, lon: m.lon });
                }
              }}
            >
              <Tooltip sticky>
                <div className="font-sans text-[10px] p-0.5 leading-normal">
                  <div className="font-bold flex items-center gap-1">
                    <span style={{ color }}>★</span> {m.ident || "USER"}
                    <span className="opacity-60 text-[8px] uppercase">({m.kind})</span>
                  </div>
                  <div className="font-semibold text-foreground mt-0.5">{m.name}</div>
                  {m.elevFt != null && (
                    <div className="text-muted-foreground mt-0.5">Elev: {m.elevFt} ft AMSL</div>
                  )}
                  {m.pilotNotes && (
                    <div className="text-[9.5px] text-amber-400 italic max-w-[180px] mt-0.5 border-t border-border/20 pt-0.5">
                      "{m.pilotNotes}"
                    </div>
                  )}
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* Render saved drawing shapes */}
        {drawings && drawings.map((d) => {
          if (!d.isActive) return null;
          if (editingShapeId && d.id === editingShapeId) return null;

          const pathOptions = {
            color: d.color,
            weight: d.weight,
            fillColor: d.isFill ? (d.fillColor || d.color) : "transparent",
            fillOpacity: d.isFill ? (d.opacity ?? 0.3) : 0,
          };

          const center = getShapeCenter(d);

          const renderShape = () => {
            if (d.type === "circle" && d.center) {
              const radiusMeters = (d.radius ?? 5) * 1852;
              return (
                <Circle
                  center={[d.center.lat, d.center.lon]}
                  radius={radiusMeters}
                  pathOptions={pathOptions}
                >
                  <Tooltip sticky>
                    <div className="font-sans text-[10px] p-0.5 leading-normal">
                      <div className="font-bold flex items-center gap-1">
                        <span style={{ color: d.color }}>●</span> {d.name}
                      </div>
                      <div className="text-muted-foreground mt-0.5">Circle Area · Radius: {d.radius} nm</div>
                    </div>
                  </Tooltip>
                </Circle>
              );
            }

            if (d.type === "polygon" || d.type === "triangle") {
              return (
                <Polygon
                  positions={d.points.map((p) => [p.lat, p.lon] as [number, number])}
                  pathOptions={pathOptions}
                >
                  <Tooltip sticky>
                    <div className="font-sans text-[10px] p-0.5 leading-normal">
                      <div className="font-bold flex items-center gap-1">
                        <span style={{ color: d.color }}>■</span> {d.name}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {d.type === "polygon" ? "Polygon Area" : "Triangle Area"}
                      </div>
                    </div>
                  </Tooltip>
                </Polygon>
              );
            }

            if (d.type === "arc") {
              const startPt = d.points[0];
              const endPt = d.points[d.points.length - 1];
              const midIdx = Math.floor(d.points.length / 2);
              const midPt = d.points[midIdx];
              const showSpokes = d.arc?.showSpokes !== false;
              const refIdent = d.arc?.refIdent || "REF";
              const radius = d.radius ?? 15;
              const sweep = Math.round(d.arc?.sweepDeg ?? 0);
              const dir = (d.arc?.direction ?? "cw").toUpperCase();
              const startRad = Math.round(d.arc?.startInput ?? d.arc?.startTrue ?? 0);
              const endRad = Math.round(d.arc?.endInput ?? d.arc?.endTrue ?? 0);
              const refMode = d.arc?.inputRef ?? "M";
              const labelText = `${refIdent} ${radius}DME ${sweep}°`;

              return (
                <Fragment key={`arc-shape-${d.id}`}>
                  <Polyline
                    positions={d.points.map((p) => [p.lat, p.lon] as [number, number])}
                    pathOptions={pathOptions}
                  >
                    <Tooltip sticky>
                      <div className="font-sans text-[10px] p-0.5 leading-normal">
                        <div className="font-bold flex items-center gap-1">
                          <span style={{ color: d.color }}>⌒</span> {d.name}
                        </div>
                        <div className="text-muted-foreground mt-0.5">
                          {refIdent} {radius} DME Arc ({dir}) · Sweep: {sweep}°
                        </div>
                        <div className="text-[9px] text-muted-foreground">
                          R-{String(startRad).padStart(3, "0")}°{refMode} → R-{String(endRad).padStart(3, "0")}°{refMode}
                        </div>
                      </div>
                    </Tooltip>
                  </Polyline>

                  {showSpokes && d.center && startPt && endPt && (
                    <>
                      <Polyline
                        positions={[
                          [d.center.lat, d.center.lon],
                          [startPt.lat, startPt.lon],
                        ]}
                        pathOptions={{
                          color: d.color,
                          weight: Math.max(1, (d.weight ?? 2) - 1),
                          dashArray: "4,4",
                          opacity: (d.opacity ?? 0.8) * 0.7,
                        }}
                      />
                      <Polyline
                        positions={[
                          [d.center.lat, d.center.lon],
                          [endPt.lat, endPt.lon],
                        ]}
                        pathOptions={{
                          color: d.color,
                          weight: Math.max(1, (d.weight ?? 2) - 1),
                          dashArray: "4,4",
                          opacity: (d.opacity ?? 0.8) * 0.7,
                        }}
                      />
                    </>
                  )}

                  {midPt && (
                    <Marker
                      position={[midPt.lat, midPt.lon]}
                      icon={createArcMidpointIcon(labelText, d.color)}
                      interactive={false}
                    />
                  )}
                </Fragment>
              );
            }

            // Otherwise freehand or range-bearing line
            return (
              <Polyline
                positions={d.points.map((p) => [p.lat, p.lon] as [number, number])}
                pathOptions={pathOptions}
              >
                <Tooltip sticky>
                  <div className="font-sans text-[10px] p-0.5 leading-normal">
                    <div className="font-bold flex items-center gap-1">
                      <span style={{ color: d.color }}>✏️</span> {d.name}
                    </div>
                    <div className="text-muted-foreground mt-0.5">
                      {d.type === "freehand" ? "Freehand Path" : "Line Segment"}
                    </div>
                  </div>
                </Tooltip>
              </Polyline>
            );
          };

          return (
            <Fragment key={d.id}>
              {renderShape()}
              {center && d.note && d.note.trim() && (
                <Marker
                  position={[center.lat, center.lon]}
                  icon={createStickyNoteIcon(d.note)}
                >
                  <Popup>
                    <div className="p-1 font-sans text-xs max-w-[200px]">
                      <div className="font-bold flex items-center gap-1 text-amber-500 dark:text-amber-400">
                        <span>📌 Sticky Note:</span> {d.name}
                      </div>
                      <div className="mt-1 text-muted-foreground bg-secondary/30 p-1.5 rounded italic whitespace-pre-wrap leading-normal">
                        "{d.note}"
                      </div>
                    </div>
                  </Popup>
                </Marker>
              )}
            </Fragment>
          );
        })}

        {/* Live preview for DME Arc Builder */}
        <ArcPreviewLayer />

        {/* Render active tracking breadcrumbs */}
        {mode === "aviation" && activeTrack && activeTrack.length >= 2 && (() => {
          const trailLen = aviationPrefs?.aircraftTrailLength || "5m";
          let limitMs = 5 * 60 * 1000;
          if (trailLen === "30s") limitMs = 30 * 1000;
          else if (trailLen === "1m") limitMs = 60 * 1000;
          else if (trailLen === "5m") limitMs = 5 * 60 * 1000;
          else if (trailLen === "10m") limitMs = 10 * 60 * 1000;
          else if (trailLen === "30m") limitMs = 30 * 60 * 1000;
          
          const now = Date.now();
          const filteredTrack = activeTrack.filter(p => !p.timestamp || (now - p.timestamp) < limitMs);
          if (filteredTrack.length < 2) return null;

          return (
            <Polyline
              positions={filteredTrack.map((p) => [p.lat, p.lon] as [number, number])}
              color="#f97316"
              weight={3.5}
              opacity={0.85}
              dashArray="4, 6"
            />
          );
        })()}

        {/* Render historical tracks */}
        {mode === "aviation" && historyTracks && historyTracks.map((track) => (
          <Polyline
            key={track.id}
            positions={track.points.map((p) => [p.lat, p.lon] as [number, number])}
            color="#8b5cf6"
            weight={2.5}
            opacity={0.6}
          >
            <Tooltip sticky>
              <div className="font-sans text-[10px] p-0.5">
                <div className="font-semibold text-foreground">{track.name}</div>
                <div className="text-muted-foreground font-mono mt-0.5">
                  Distance: {track.distanceNm.toFixed(1)} nm
                </div>
              </div>
            </Tooltip>
          </Polyline>
        ))}
      </MapContainer>
    </div>

      {/* Off-screen SVG filters for processing GIBS satellite layers */}
      <svg style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}>
        {/* Isolates and colorizes high-convective cold cloud tops (CB/TCU) */}
        <filter id="cbtcu-filter" colorInterpolationFilters="sRGB">
          {/* Isolate high luminance (bright white/light grey pixels) which correspond to the coldest temperatures */}
          <feColorMatrix
            type="matrix"
            values="
              0 0 0 0 0.95
              0 0 0 0 0.27
              0 0 0 0 0.27
              1.2 1.2 1.2 0 -2.4
            "
          />
          {/* Glowing blur */}
          <feGaussianBlur stdDeviation="3" result="glowBlur" />
          <feMerge>
            <feMergeNode in="glowBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Removes black/night backgrounds from GIBS JPEG tiles */}
        <filter id="gibs-remove-black-filter" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="
              1 0 0 0 0
              0 1 0 0 0
              0 0 1 0 0
              4 4 4 0 -0.15
            "
          />
        </filter>
      </svg>
    </>
  );
}
