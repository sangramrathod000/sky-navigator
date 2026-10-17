"use client";
import React, { useState } from "react";
import {
  X,
  Compass,
  Layers,
  MapPin,
  Eye,
  Settings,
  Sun,
  Moon,
  CloudLightning,
  Plane,
  Radio,
  Sliders,
} from "lucide-react";
import { useMapPreferences, type AviationMapPrefs } from "@/lib/weather/mapPreferences";
import { type MapStyle } from "@/lib/weather/mapStyles";
import { useUserKeys, saveApiKeys } from "@/lib/settings/apiKeys";
import WeatherLayerPanel from "./WeatherLayerPanel";

interface Props {
  onClose: () => void;
  rvReady?: { radar: boolean; satellite: boolean };
  showObstructions?: boolean;
  onToggleObstructions?: () => void;
  waypointCount?: number;
}

type TabType = "layers" | "general" | "overlays" | "airspaces" | "navaids" | "symbol";

const THEME_TO_STYLE: Record<string, string> = {
  light: "carto-positron",
  dark: "carto-dark",
  satellite: "esri-satellite",
  terrain: "otm",
  hybrid: "google-hybrid",
  aeronautical: "carto-voyager",
};

export default function MapSettingsPanel({
  onClose,
  rvReady,
  showObstructions,
  onToggleObstructions,
  waypointCount = 0,
}: Props) {
  const {
    styleId,
    setStyleId,
    overlays,
    toggleOverlay,
    clearOverlays,
    satelliteOpacity,
    setSatelliteOpacity,
    aviationPrefs,
    setAviationPrefs,
  } = useMapPreferences();
  const userKeys = useUserKeys();
  const [activeTab, setActiveTab] = useState<TabType>("layers");

  const updatePref = <K extends keyof AviationMapPrefs>(key: K, value: AviationMapPrefs[K]) => {
    setAviationPrefs({ [key]: value });
  };

  const aeroKeys: Array<keyof AviationMapPrefs> = [
    "showClassA", "showClassB", "showClassC", "showClassD",
    "showRestricted", "showDanger", "showProhibited", "showMilitary",
    "showFir", "showAdiz", "showAirports", "showHeliports", "showSeaports",
    "showRunways", "showTaxiways", "showAprons", "showAirportLabels", "showFlightRules",
    "showVor", "showDme", "showNdb", "showTacan", "showWaypoints", "showIntersections",
    "showAirways", "showRnavFixes", "showSigmets", "showAirmets"
  ];

  const isAnyAeroLayerActive = aeroKeys.some((k) => aviationPrefs[k] === true);

  const handleMasterToggle = () => {
    const nextVal = !isAnyAeroLayerActive;
    const updates: any = {};
    aeroKeys.forEach((k) => {
      updates[k] = nextVal;
    });
    setAviationPrefs(updates);
  };

  const tabs: { id: TabType; label: string; icon: any }[] = [
    { id: "layers", label: "Layers", icon: Layers },
    { id: "general", label: "General", icon: Sliders },
    { id: "overlays", label: "Overlays", icon: Layers },
    { id: "airspaces", label: "Airspaces", icon: Radio },
    { id: "navaids", label: "Navaids & Airports", icon: Compass },
    { id: "symbol", label: "Aircraft & Route", icon: Plane },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[2500] cursor-pointer bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 select-none animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] cursor-default bg-slate-950 border border-border/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-xs text-foreground font-display"
      >
        {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border/40 bg-secondary/30 shrink-0">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-aviation animate-spin-slow" />
          <div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wider">Map Settings</h3>
            <p className="text-[10px] text-muted-foreground font-medium leading-none mt-0.5">Configure Aviation MFD Viewport</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="h-6 w-6 rounded-md flex items-center justify-center bg-secondary hover:bg-accent text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border/20 bg-secondary/10 shrink-0 overflow-x-auto scrollbar-none">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[70px] py-2 px-1 flex flex-col items-center gap-1 border-b-2 transition-all cursor-pointer ${isActive
                  ? "border-aviation text-aviation bg-aviation/5 font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/20"
                }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="text-[9px] uppercase tracking-wider whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Master Toggle Bar (Kill Switch) */}
      {activeTab !== "layers" && (
        <div className="px-4 py-3 border-b border-border/20 bg-secondary/20 flex flex-col gap-2 shrink-0 select-none">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-bold text-foreground text-[11px] uppercase tracking-wider block">Aviation Overlays & IFR</span>
              <span className="text-[9px] text-muted-foreground font-medium block">Show/hide aeronautical charts and flight rules</span>
            </div>
            <button
              onClick={handleMasterToggle}
              className={`px-3 py-1.5 rounded-md font-bold text-[10px] uppercase tracking-wider transition border shadow-sm cursor-pointer ${isAnyAeroLayerActive
                  ? "bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30"
                  : "bg-aviation/20 text-aviation border-aviation/30 hover:bg-aviation/30"
                }`}
            >
              {isAnyAeroLayerActive ? "🔴 Disable All (Kill Switch)" : "🟢 Enable All"}
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 panel-scroll select-none">
        {/* TAB 1: LAYERS */}
        {activeTab === "layers" && (
          <div className="space-y-4">
            {/* Embedded WeatherLayerPanel containing Base Map & Weather Overlays */}
            <WeatherLayerPanel
              embedded
              mode="aviation"
              activeStyleId={styleId}
              onStyleChange={(s: MapStyle) => setStyleId(s.id)}
              activeOverlays={overlays}
              onToggleOverlay={toggleOverlay}
              onClearOverlays={clearOverlays}
              maplibreStyleUrl={userKeys.maplibreStyleUrl ?? ""}
              onSaveKeys={(maplibreStyleUrl) => saveApiKeys({ ...userKeys, maplibreStyleUrl })}
              rvRadarReady={rvReady?.radar ?? true}
              rvSatReady={rvReady?.satellite ?? true}
              gibsSatellite={userKeys.gibsSatellite}
              gibsDate={userKeys.gibsDate}
              gibsBaseUrl={userKeys.gibsBaseUrl}
              satelliteOpacity={satelliteOpacity}
              onUpdateSatelliteOpacity={setSatelliteOpacity}
            />

            {/* Section 3: Hazards */}
            <div className="space-y-2 border-t border-border/40 pt-3">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                ⚠️ Hazards
              </span>
              <div className="bg-secondary/10 p-2.5 rounded-lg border border-border/20 space-y-1.5">
                <label className="flex items-center justify-between cursor-pointer select-none">
                  <div>
                    <span className="text-foreground text-[10.5px] font-medium block">Route Obstructions</span>
                    <span className="text-[9px] text-muted-foreground">High terrain, towers & obstacle alerts along corridor</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showObstructions ?? false}
                    onChange={() => onToggleObstructions?.()}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>
                {waypointCount < 2 && (
                  <div className="text-[9px] text-amber-400/90 italic pt-0.5">
                    Needs a route with 2+ waypoints
                  </div>
                )}
              </div>
            </div>

            {/* Section 4: Info panels */}
            <div className="space-y-2 border-t border-border/40 pt-3">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-aviation" /> Info Panels
              </span>
              <div className="bg-secondary/10 p-2.5 rounded-lg border border-border/20 space-y-2.5">
                {/* Point info & winds aloft toggle */}
                <label className="flex items-center justify-between cursor-pointer select-none">
                  <div>
                    <span className="text-foreground text-[10.5px] font-medium block">Point info & winds aloft</span>
                    <span className="text-[9px] text-muted-foreground">Selected map location panel and winds card</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={aviationPrefs.showPointInfo}
                    onChange={(e) => updatePref("showPointInfo", e.target.checked)}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>

                {/* Legend toggle */}
                <label className="flex items-center justify-between cursor-pointer select-none border-t border-border/20 pt-2">
                  <div>
                    <span className="text-foreground text-[10.5px] font-medium block">Map Legend</span>
                    <span className="text-[9px] text-muted-foreground">Color ramps for temperature, rain, radar & wind</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={aviationPrefs.showLegend}
                    onChange={(e) => updatePref("showLegend", e.target.checked)}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Section 5: Tools */}
            <div className="space-y-2 border-t border-border/40 pt-3">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                🛠️ Tools
              </span>
              <div className="bg-secondary/10 p-2.5 rounded-lg border border-border/20 flex items-center justify-between">
                <div>
                  <span className="text-foreground text-[10.5px] font-medium block">Offline Cache</span>
                  <span className="text-[9px] text-muted-foreground">Store route weather corridor for offline flight</span>
                </div>
                <button
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent("skyNav.cache.open"));
                    }
                  }}
                  className="px-3 py-1.5 rounded-md bg-secondary hover:bg-aviation/20 hover:text-aviation border border-border/40 text-foreground text-[10.5px] font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  📥 Offline cache…
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GENERAL */}
        {activeTab === "general" && (
          <div className="space-y-4">
            {/* Follow Modes */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1">
                📍 Map Follow Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: "free", label: "Free Explore" },
                  { value: "follow", label: "Follow Aircraft" },
                  { value: "lock_center", label: "Center Lock" },
                  { value: "lock_current", label: "Lock Current Pos" },
                ].map((mode) => (
                  <button
                    key={mode.value}
                    onClick={() => updatePref("followMode", mode.value)}
                    className={`h-8 rounded-md border text-left px-2.5 font-semibold flex items-center transition cursor-pointer ${aviationPrefs.followMode === mode.value
                        ? "border-aviation bg-aviation/10 text-aviation"
                        : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                      }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation Mode */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                🧭 Map Orientation
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: "north", label: "North Up (North Top)" },
                  { value: "track", label: "Track Up (Flight Path)" },
                  { value: "heading", label: "Heading Up (Aircraft nose)" },
                  { value: "course", label: "Course Up (Active Leg)" },
                ].map((mode) => (
                  <button
                    key={mode.value}
                    onClick={() => updatePref("orientationMode", mode.value)}
                    className={`h-8 rounded-md border text-left px-2.5 font-semibold flex items-center transition cursor-pointer ${aviationPrefs.orientationMode === mode.value
                        ? "border-aviation bg-aviation/10 text-aviation"
                        : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                      }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto Recenter */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                🔄 Auto Recenter (After Pan)
              </label>
              <div className="grid grid-cols-5 gap-1">
                {["off", "10", "30", "60", "120"].map((time) => (
                  <button
                    key={time}
                    onClick={() => updatePref("autoRecenter", time)}
                    className={`h-7 rounded-md border text-center font-semibold text-[10px] flex items-center justify-center transition cursor-pointer ${aviationPrefs.autoRecenter === time
                        ? "border-aviation bg-aviation/10 text-aviation"
                        : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                      }`}
                  >
                    {time === "off" ? "Off" : `${time}s`}
                  </button>
                ))}
              </div>
            </div>

            {/* Brightness Control */}
            <div className="space-y-1.5 bg-secondary/15 p-2.5 rounded-lg border border-border/20">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sun className="h-3.5 w-3.5 text-amber-500" /> Map Brightness
                </label>
                <span className="font-mono font-bold text-foreground text-[10.5px]">
                  {aviationPrefs.brightness}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={aviationPrefs.brightness}
                onChange={(e) => updatePref("brightness", parseInt(e.target.value))}
                className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
              />
            </div>
          </div>
        )}

        {/* TAB 2: OVERLAYS */}
        {activeTab === "overlays" && (
          <div className="space-y-4">
            {/* Map Theme Selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                🎨 Map Theme & Basemap
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                  { value: "satellite", label: "Satellite" },
                  { value: "terrain", label: "Terrain" },
                  { value: "hybrid", label: "Hybrid" },
                  { value: "aeronautical", label: "Aeronautical" },
                ].map((theme) => {
                  const targetStyle = THEME_TO_STYLE[theme.value];
                  const isActive = styleId === targetStyle;
                  return (
                    <button
                      key={theme.value}
                      onClick={() => {
                        if (targetStyle) {
                          setStyleId(targetStyle);
                        }
                        updatePref("mapTheme", theme.value);
                      }}
                      className={`h-8 rounded-md border text-center font-semibold flex items-center justify-center transition cursor-pointer text-[10px] ${isActive
                          ? "border-aviation bg-aviation/10 text-aviation"
                          : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                        }`}
                    >
                      {theme.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Night Mode Options */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1">
                <Moon className="h-3 w-3" /> Night Mode Filters
              </label>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { value: "auto", label: "Auto" },
                  { value: "day", label: "Day" },
                  { value: "night", label: "Night" },
                  { value: "twilight", label: "Civil Twl" },
                ].map((mode) => (
                  <button
                    key={mode.value}
                    onClick={() => updatePref("nightMode", mode.value)}
                    className={`h-7 rounded-md border text-center font-semibold text-[10px] flex items-center justify-center transition cursor-pointer ${aviationPrefs.nightMode === mode.value
                        ? "border-aviation bg-aviation/10 text-aviation"
                        : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                      }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Terrain Shading Slider */}
            <div className="space-y-1.5 bg-secondary/10 p-2.5 border border-border/20 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Terrain Intensity (Hillshade)</span>
                <span className="font-mono font-bold text-foreground text-[10.5px]">{aviationPrefs.terrainIntensity}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={aviationPrefs.terrainIntensity}
                onChange={(e) => updatePref("terrainIntensity", parseInt(e.target.value))}
                className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
              />
            </div>

            {/* Terrain Alert Sensitivity */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                ⛰️ Terrain Alert Sensitivity (Hazard Advisor)
              </label>
              <div className="grid grid-cols-4 gap-1">
                {["low", "medium", "high", "extreme"].map((sens) => (
                  <button
                    key={sens}
                    onClick={() => updatePref("terrainAlertSensitivity", sens)}
                    className={`h-7 rounded-md border text-center font-semibold text-[10px] uppercase tracking-wider flex items-center justify-center transition cursor-pointer ${aviationPrefs.terrainAlertSensitivity === sens
                        ? "border-aviation bg-aviation/10 text-aviation"
                        : "border-border bg-secondary/25 text-foreground hover:bg-secondary/50"
                      }`}
                  >
                    {sens}
                  </button>
                ))}
              </div>
            </div>

            {/* Weather Overlay Opacity Controls */}
            <div className="space-y-2 bg-secondary/10 p-3 border border-border/20 rounded-lg">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1">
                <CloudLightning className="h-3.5 w-3.5 text-cyan-400" /> Weather Overlays Opacity
              </span>
              {[
                { label: "Radar Opacity", key: "radarOpacity" as const },
                { label: "Cloud Opacity", key: "cloudOpacity" as const },
                { label: "Wind Opacity", key: "windOpacity" as const },
                { label: "Lightning Opacity", key: "lightningOpacity" as const },
              ].map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[9.5px]">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-mono font-bold text-foreground">{aviationPrefs[item.key]}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={aviationPrefs[item.key]}
                    onChange={(e) => updatePref(item.key, parseInt(e.target.value))}
                    className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                  />
                </div>
              ))}
            </div>

            {/* Weather Hazards (SIGMETs / AIRMETs) Toggles */}
            <div className="space-y-3 bg-secondary/10 p-3 border border-border/20 rounded-lg">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                ⚠️ Weather Hazard Advisories
              </span>

              {/* SIGMET Toggle */}
              <div className="space-y-2 border-b border-border/20 pb-2">
                <label className="flex items-center justify-between cursor-pointer select-none">
                  <span className="text-foreground text-[10.5px] font-medium">Show SIGMETs (Hazard Warnings)</span>
                  <input
                    type="checkbox"
                    checked={aviationPrefs.showSigmets}
                    onChange={(e) => updatePref("showSigmets", e.target.checked)}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>
                {aviationPrefs.showSigmets && (
                  <div className="space-y-1 pl-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-muted-foreground">SIGMET Opacity</span>
                      <span className="font-mono font-bold text-foreground">{aviationPrefs.sigmetOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={aviationPrefs.sigmetOpacity}
                      onChange={(e) => updatePref("sigmetOpacity", parseInt(e.target.value))}
                      className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                    />
                  </div>
                )}
              </div>

              {/* AIRMET Toggle */}
              <div className="space-y-2">
                <label className="flex items-center justify-between cursor-pointer select-none">
                  <span className="text-foreground text-[10.5px] font-medium">Show AIRMETs (Weather Advisories)</span>
                  <input
                    type="checkbox"
                    checked={aviationPrefs.showAirmets}
                    onChange={(e) => updatePref("showAirmets", e.target.checked)}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>
                {aviationPrefs.showAirmets && (
                  <div className="space-y-1 pl-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-muted-foreground">AIRMET Opacity</span>
                      <span className="font-mono font-bold text-foreground">{aviationPrefs.airmetOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={aviationPrefs.airmetOpacity}
                      onChange={(e) => updatePref("airmetOpacity", parseInt(e.target.value))}
                      className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AIRSPACES */}
        {activeTab === "airspaces" && (
          <div className="space-y-3">
            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
              🛡️ Airspace Boundaries & Zones
            </span>
            <div className="space-y-2 bg-secondary/15 p-3 rounded-lg border border-border/20">
              {[
                { label: "Show Class A (High Altitude)", key: "showClassA" as const },
                { label: "Show Class B (Major Terminals)", key: "showClassB" as const },
                { label: "Show Class C (Radar Area)", key: "showClassC" as const },
                { label: "Show Class D (Tower Airport)", key: "showClassD" as const },
                { label: "Show Restricted Areas", key: "showRestricted" as const },
                { label: "Show Danger Areas", key: "showDanger" as const },
                { label: "Show Prohibited Areas", key: "showProhibited" as const },
                { label: "Show Military Airspace", key: "showMilitary" as const },
                { label: "Show FIR Boundaries (ATC Regions)", key: "showFir" as const },
                { label: "Show ADIZ (Air Defense Identification)", key: "showAdiz" as const },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between p-1.5 rounded hover:bg-secondary/25 transition cursor-pointer select-none"
                >
                  <span className="text-foreground text-[10.5px] font-medium">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={aviationPrefs[item.key]}
                    onChange={(e) => updatePref(item.key, e.target.checked)}
                    className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: NAVAIDS */}
        {activeTab === "navaids" && (
          <div className="space-y-4">
            {/* Airport Displays */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                🏢 Airport Elements
              </span>
              <div className="space-y-1.5 bg-secondary/15 p-3 rounded-lg border border-border/20">
                {[
                  { label: "Show Airports", key: "showAirports" as const },
                  { label: "Show Heliports", key: "showHeliports" as const },
                  { label: "Show Seaports", key: "showSeaports" as const },
                  { label: "Show Runways", key: "showRunways" as const },
                  { label: "Show Taxiways", key: "showTaxiways" as const },
                  { label: "Show Aprons", key: "showAprons" as const },
                  { label: "Show Airport Labels", key: "showAirportLabels" as const },
                  { label: "Color-Code Airports by Flight Rules (IFR/VFR)", key: "showFlightRules" as const },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-1.5 rounded hover:bg-secondary/25 transition cursor-pointer select-none"
                  >
                    <span className="text-foreground text-[10.5px] font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={aviationPrefs[item.key]}
                      onChange={(e) => updatePref(item.key, e.target.checked)}
                      className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Navigation Aids */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                📻 Radio & Fix Navigation Aids
              </span>
              <div className="space-y-1.5 bg-secondary/15 p-3 rounded-lg border border-border/20">
                {[
                  { label: "Show VOR (VHF Omni Range)", key: "showVor" as const },
                  { label: "Show DME (Distance Measuring)", key: "showDme" as const },
                  { label: "Show NDB (Non-Directional Beacon)", key: "showNdb" as const },
                  { label: "Show TACAN (Military Tactical)", key: "showTacan" as const },
                  { label: "Show Waypoints (Flight Plan)", key: "showWaypoints" as const },
                  { label: "Show Intersections (Airway Fixes)", key: "showIntersections" as const },
                  { label: "Show Airways (High/Low routes)", key: "showAirways" as const },
                  { label: "Show RNAV Fixes", key: "showRnavFixes" as const },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-1.5 rounded hover:bg-secondary/25 transition cursor-pointer select-none"
                  >
                    <span className="text-foreground text-[10.5px] font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={aviationPrefs[item.key]}
                      onChange={(e) => updatePref(item.key, e.target.checked)}
                      className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SYMBOL & ROUTE */}
        {activeTab === "symbol" && (
          <div className="space-y-4">
            {/* Route display parameters */}
            <div className="space-y-2.5 bg-secondary/15 p-3 rounded-lg border border-border/20">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                📐 Route Path Styles
              </span>

              {/* Route width slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Route Width</span>
                  <span className="font-mono font-bold text-foreground">{aviationPrefs.routeWidth} px</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={aviationPrefs.routeWidth}
                  onChange={(e) => updatePref("routeWidth", parseInt(e.target.value))}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Route Opacity slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Route Opacity</span>
                  <span className="font-mono font-bold text-foreground">{aviationPrefs.routeOpacity}%</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={aviationPrefs.routeOpacity}
                  onChange={(e) => updatePref("routeOpacity", parseInt(e.target.value))}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Route Color Picker */}
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] text-foreground font-medium">Route Line Color</span>
                <input
                  type="color"
                  value={aviationPrefs.routeColor}
                  onChange={(e) => updatePref("routeColor", e.target.value)}
                  className="h-6 w-10 border border-border/40 rounded cursor-pointer bg-transparent"
                />
              </div>
            </div>

            {/* Drawing styles parameters */}
            <div className="space-y-2.5 bg-secondary/15 p-3 rounded-lg border border-border/20">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                ✏️ Drawing Customizations
              </span>

              {/* Border Width */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Border Width</span>
                  <span className="font-mono font-bold text-foreground">{aviationPrefs.drawingBorderWidth} px</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={aviationPrefs.drawingBorderWidth}
                  onChange={(e) => updatePref("drawingBorderWidth", parseInt(e.target.value))}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Opacity */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Fill Opacity</span>
                  <span className="font-mono font-bold text-foreground">{aviationPrefs.drawingOpacity}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={aviationPrefs.drawingOpacity}
                  onChange={(e) => updatePref("drawingOpacity", parseInt(e.target.value))}
                  className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-aviation"
                />
              </div>

              {/* Drawing Color */}
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] text-foreground font-medium">Default Drawing Color</span>
                <input
                  type="color"
                  value={aviationPrefs.drawingColor}
                  onChange={(e) => updatePref("drawingColor", e.target.value)}
                  className="h-6 w-10 border border-border/40 rounded cursor-pointer bg-transparent"
                />
              </div>

              {/* Labels toggle */}
              <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                <span className="text-foreground text-[10.5px] font-medium">Show Drawing Labels</span>
                <input
                  type="checkbox"
                  checked={aviationPrefs.drawingLabelVisibility}
                  onChange={(e) => updatePref("drawingLabelVisibility", e.target.checked)}
                  className="h-4 w-4 rounded border-border text-aviation accent-aviation focus:ring-0 cursor-pointer"
                />
              </label>
            </div>

            {/* Range Rings & Centerline */}
            <div className="space-y-3 bg-secondary/15 p-3 rounded-lg border border-border/20">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                🎯 Rings & Centerline Indicators
              </span>

              {/* Range Rings */}
              <div className="flex items-center justify-between">
                <span className="text-foreground text-[10.5px] font-medium">Concentric Range Rings</span>
                <select
                  value={aviationPrefs.showRangeRings}
                  onChange={(e) => updatePref("showRangeRings", e.target.value)}
                  className="h-8 w-24 bg-input border border-border rounded px-1.5 focus:outline-none font-medium cursor-pointer"
                >
                  <option value="off">Off</option>
                  <option value="5">5 NM</option>
                  <option value="10">10 NM</option>
                  <option value="25">25 NM</option>
                  <option value="50">50 NM</option>
                  <option value="100">100 NM</option>
                  <option value="200">200 NM</option>
                </select>
              </div>

              {/* Centerline */}
              <div className="flex items-center justify-between">
                <span className="text-foreground text-[10.5px] font-medium">Nose Centerline Vector</span>
                <select
                  value={aviationPrefs.showCenterline}
                  onChange={(e) => updatePref("showCenterline", e.target.value)}
                  className="h-8 w-24 bg-input border border-border rounded px-1.5 focus:outline-none font-medium cursor-pointer"
                >
                  <option value="off">Off</option>
                  <option value="1">1 NM</option>
                  <option value="5">5 NM</option>
                  <option value="10">10 NM</option>
                  <option value="25">25 NM</option>
                  <option value="50">50 NM</option>
                  <option value="100">100 NM</option>
                </select>
              </div>
            </div>

            {/* Aircraft Size & Trail */}
            <div className="space-y-3 bg-secondary/15 p-3 rounded-lg border border-border/20">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
                ✈️ Aircraft Representation
              </span>

              {/* Symbol Size */}
              <div className="flex items-center justify-between">
                <span className="text-foreground text-[10.5px] font-medium">Aircraft Symbol Size</span>
                <select
                  value={aviationPrefs.aircraftSize}
                  onChange={(e) => updatePref("aircraftSize", e.target.value)}
                  className="h-8 w-24 bg-input border border-border rounded px-1.5 focus:outline-none font-medium cursor-pointer"
                >
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                  <option value="xlarge">Extra Large</option>
                </select>
              </div>

              {/* Trail Length */}
              <div className="flex items-center justify-between">
                <span className="text-foreground text-[10.5px] font-medium">Flight History Trail</span>
                <select
                  value={aviationPrefs.aircraftTrailLength}
                  onChange={(e) => updatePref("aircraftTrailLength", e.target.value)}
                  className="h-8 w-24 bg-input border border-border rounded px-1.5 focus:outline-none font-medium cursor-pointer"
                >
                  <option value="30s">30 Seconds</option>
                  <option value="1m">1 Minute</option>
                  <option value="5m">5 Minutes</option>
                  <option value="10m">10 Minutes</option>
                  <option value="30m">30 Minutes</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  </div>
  );
}
