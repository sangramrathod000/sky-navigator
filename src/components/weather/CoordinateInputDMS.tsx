"use client";

import React, { useState, useEffect, useId } from "react";
import { splitDMS, dmsToDecimal, formatDMS, toDMSPair } from "@/lib/weather/flightMath";

interface CoordinateInputDMSProps {
  lat: number;
  lon: number;
  onChange: (lat: number, lon: number) => void;
  disabled?: boolean;
  defaultMode?: "dms" | "decimal";
}

export function CoordinateInputDMS({
  lat,
  lon,
  onChange,
  disabled = false,
  defaultMode = "dms",
}: CoordinateInputDMSProps) {
  const [mode, setMode] = useState<"dms" | "decimal">(defaultMode);
  const latId = useId();
  const lonId = useId();

  // Internal DMS state
  const [latDeg, setLatDeg] = useState("");
  const [latMin, setLatMin] = useState("");
  const [latSec, setLatSec] = useState("");
  const [latHemi, setLatHemi] = useState<"N" | "S">("N");

  const [lonDeg, setLonDeg] = useState("");
  const [lonMin, setLonMin] = useState("");
  const [lonSec, setLonSec] = useState("");
  const [lonHemi, setLonHemi] = useState<"E" | "W">("E");

  // Sync internal state when parent lat/lon changes
  useEffect(() => {
    const latParts = splitDMS(lat, true);
    setLatDeg(String(latParts.deg));
    setLatMin(String(latParts.min));
    setLatSec(latParts.sec.toFixed(1));
    setLatHemi(latParts.hemi as "N" | "S");

    const lonParts = splitDMS(lon, false);
    setLonDeg(String(lonParts.deg));
    setLonMin(String(lonParts.min));
    setLonSec(lonParts.sec.toFixed(1));
    setLonHemi(lonParts.hemi as "E" | "W");
  }, [lat, lon]);

  const updateLat = (dStr: string, mStr: string, sStr: string, h: "N" | "S") => {
    setLatDeg(dStr);
    setLatMin(mStr);
    setLatSec(sStr);
    setLatHemi(h);
    const d = Math.max(0, Math.min(90, parseInt(dStr, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
    const s = Math.max(0, Math.min(59.9, parseFloat(sStr) || 0));
    const newLat = dmsToDecimal(d, m, s, h);
    onChange(newLat, lon);
  };

  const updateLon = (dStr: string, mStr: string, sStr: string, h: "E" | "W") => {
    setLonDeg(dStr);
    setLonMin(mStr);
    setLonSec(sStr);
    setLonHemi(h);
    const d = Math.max(0, Math.min(180, parseInt(dStr, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
    const s = Math.max(0, Math.min(59.9, parseFloat(sStr) || 0));
    const newLon = dmsToDecimal(d, m, s, h);
    onChange(lat, newLon);
  };

  return (
    <div className="space-y-2.5 bg-secondary/20 p-2.5 rounded-lg border border-border/60">
      {/* Mode Selector Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase font-mono font-semibold tracking-wider text-muted-foreground">
          Coordinates
        </span>
        <div className="inline-flex rounded-md p-0.5 bg-secondary/60 border border-border/50 text-[10px]">
          <button
            type="button"
            onClick={() => setMode("dms")}
            className={`px-2 py-0.5 rounded font-semibold transition ${
              mode === "dms"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            DMS (Aviation)
          </button>
          <button
            type="button"
            onClick={() => setMode("decimal")}
            className={`px-2 py-0.5 rounded font-semibold transition ${
              mode === "decimal"
                ? "bg-aviation text-slate-950 shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Decimal (DD)
          </button>
        </div>
      </div>

      {mode === "dms" ? (
        <div className="space-y-2">
          {/* Latitude DMS Row */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${latId}-deg`} className="text-[10px] font-mono text-muted-foreground">Latitude</label>
              <span className="text-[10.5px] font-mono text-aviation font-bold">
                {formatDMS(lat, true)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 items-center">
              <div className="relative">
                <input
                  id={`${latId}-deg`}
                  type="number"
                  min="0"
                  max="90"
                  disabled={disabled}
                  value={latDeg}
                  onChange={(e) => updateLat(e.target.value, latMin, latSec, latHemi)}
                  placeholder="19"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  °
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="59"
                  disabled={disabled}
                  value={latMin}
                  onChange={(e) => updateLat(latDeg, e.target.value, latSec, latHemi)}
                  placeholder="13"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  ′
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="59.9"
                  step="0.1"
                  disabled={disabled}
                  value={latSec}
                  onChange={(e) => updateLat(latDeg, latMin, e.target.value, latHemi)}
                  placeholder="23.0"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  ″
                </span>
              </div>
              <div className="flex rounded border border-border bg-input overflow-hidden h-7">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateLat(latDeg, latMin, latSec, "N")}
                  className={`flex-1 text-[11px] font-bold font-mono transition ${
                    latHemi === "N" ? "bg-aviation text-slate-950" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  N
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateLat(latDeg, latMin, latSec, "S")}
                  className={`flex-1 text-[11px] font-bold font-mono transition ${
                    latHemi === "S" ? "bg-aviation text-slate-950" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  S
                </button>
              </div>
            </div>
          </div>

          {/* Longitude DMS Row */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${lonId}-deg`} className="text-[10px] font-mono text-muted-foreground">Longitude</label>
              <span className="text-[10.5px] font-mono text-aviation font-bold">
                {formatDMS(lon, false)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 items-center">
              <div className="relative">
                <input
                  id={`${lonId}-deg`}
                  type="number"
                  min="0"
                  max="180"
                  disabled={disabled}
                  value={lonDeg}
                  onChange={(e) => updateLon(e.target.value, lonMin, lonSec, lonHemi)}
                  placeholder="72"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  °
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="59"
                  disabled={disabled}
                  value={lonMin}
                  onChange={(e) => updateLon(lonDeg, e.target.value, lonSec, lonHemi)}
                  placeholder="56"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  ′
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="59.9"
                  step="0.1"
                  disabled={disabled}
                  value={lonSec}
                  onChange={(e) => updateLon(lonDeg, lonMin, e.target.value, lonHemi)}
                  placeholder="56.7"
                  className="w-full h-7 rounded bg-input border border-border px-1.5 pr-4 text-xs font-mono focus:border-aviation focus:outline-none"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  ″
                </span>
              </div>
              <div className="flex rounded border border-border bg-input overflow-hidden h-7">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateLon(lonDeg, lonMin, lonSec, "E")}
                  className={`flex-1 text-[11px] font-bold font-mono transition ${
                    lonHemi === "E" ? "bg-aviation text-slate-950" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  E
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateLon(lonDeg, lonMin, lonSec, "W")}
                  className={`flex-1 text-[11px] font-bold font-mono transition ${
                    lonHemi === "W" ? "bg-aviation text-slate-950" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  W
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Decimal Input Mode */
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[10px] text-muted-foreground mb-0.5">Latitude *</div>
            <input
              type="number"
              step="0.000001"
              disabled={disabled}
              value={Number.isFinite(lat) ? lat : ""}
              onChange={(e) => onChange(parseFloat(e.target.value) || 0, lon)}
              placeholder="19.223051"
              className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none"
            />
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground mb-0.5">Longitude *</div>
            <input
              type="number"
              step="0.000001"
              disabled={disabled}
              value={Number.isFinite(lon) ? lon : ""}
              onChange={(e) => onChange(lat, parseFloat(e.target.value) || 0)}
              placeholder="72.949081"
              className="w-full h-7 rounded bg-input border border-border px-2 font-mono text-xs focus:border-aviation focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Live Composite Preview Footer */}
      <div className="pt-1 border-t border-border/40 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>Aviation DMS:</span>
        <span className="font-semibold text-foreground">
          {toDMSPair(lat, lon)}
        </span>
      </div>
    </div>
  );
}
