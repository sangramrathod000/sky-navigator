"use client";
import React, { useEffect, useRef, useState } from "react";
import { X, MapPin, AlertCircle, Info, RefreshCw, Zap } from "lucide-react";
import { DraggablePanel } from "@/components/ui/DraggablePanel";
import { useGnssStatus, type SatelliteInfo } from "@/hooks/useGnssStatus";

interface Props {
  onClose: () => void;
}

export default function SatelliteStatusPanel({ onClose }: Props) {
  const {
    state,
    activate,
    deactivate,
    connectSerial,
    disconnectSerial,
    setLowPowerMode,
  } = useGnssStatus();

  const [activeTab, setActiveTab] = useState<"sky" | "signal" | "constellations">("sky");
  const skyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const signalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Activate GNSS listeners on mount (LAZY LOADING)
  useEffect(() => {
    activate();
    return () => {
      deactivate();
    };
  }, [activate, deactivate]);

  // RENDER SKY PLOT (HTML5 Canvas)
  useEffect(() => {
    if (activeTab !== "sky") return;
    const canvas = skyCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxRadius = Math.min(cx, cy) - 20;

    // Clear background
    ctx.clearRect(0, 0, w, h);

    // Draw grid background
    ctx.fillStyle = "rgba(15, 23, 42, 0.6)";
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius, 0, 2 * Math.PI);
    ctx.fill();

    // Draw concentric elevation rings (0, 30, 60 degrees)
    ctx.strokeStyle = "rgba(34, 211, 238, 0.25)"; // Cyan lines
    ctx.lineWidth = 1;

    // Ring 0 (Outer)
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius, 0, 2 * Math.PI);
    ctx.stroke();

    // Ring 30
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius * (2 / 3), 0, 2 * Math.PI);
    ctx.stroke();

    // Ring 60
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius * (1 / 3), 0, 2 * Math.PI);
    ctx.stroke();

    // Draw crosshair axes (N-S, E-W)
    ctx.beginPath();
    ctx.moveTo(cx, cy - maxRadius);
    ctx.lineTo(cx, cy + maxRadius);
    ctx.moveTo(cx - maxRadius, cy);
    ctx.lineTo(cx + maxRadius, cy);
    ctx.stroke();

    // Draw direction labels
    ctx.fillStyle = "rgba(34, 211, 238, 0.8)";
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText("N", cx, cy - maxRadius - 8);
    ctx.fillText("S", cx, cy + maxRadius + 8);
    ctx.fillText("E", cx + maxRadius + 8, cy);
    ctx.fillText("W", cx - maxRadius - 8, cy);

    // Render Satellites
    const sats = state.satellites;
    if (sats.length === 0) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
      ctx.font = "10px sans-serif";
      ctx.fillText(state.error ? "No Location Stream" : "Searching Satellites...", cx, cy);
      return;
    }

    sats.forEach((sat) => {
      // Calculate coordinates: North is 0 degrees, clockwise
      const theta = ((sat.azimuth - 90) * Math.PI) / 180;
      const r = maxRadius * ((90 - sat.elevation) / 90);
      const sx = cx + r * Math.cos(theta);
      const sy = cy + r * Math.sin(theta);

      // Determine constellation color
      let color = "#eab308"; // Amber default (QZSS, SBAS, etc.)
      if (sat.constellation === "GPS") color = "#06b6d4"; // Cyan
      else if (sat.constellation === "GLONASS") color = "#22c55e"; // Green
      else if (sat.constellation === "Galileo") color = "#3b82f6"; // Blue
      else if (sat.constellation === "BeiDou") color = "#a855f7"; // Purple

      // Set opacity: Full opacity if used in fix, half opacity if not
      ctx.save();
      ctx.globalAlpha = sat.usedInFix ? 1.0 : 0.45;

      // Draw satellite circle
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, 2 * Math.PI);
      ctx.fill();

      // Border: White border if used in fix
      if (sat.usedInFix) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Draw label
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const idPrefix = sat.constellation.charAt(0);
      ctx.fillText(`${idPrefix}${sat.svid}`, sx, sy);
      ctx.restore();
    });
  }, [state.satellites, activeTab, state.error]);

  // RENDER SIGNAL STRENGTH BARS (HTML5 Canvas)
  useEffect(() => {
    if (activeTab !== "signal") return;
    const canvas = signalCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const chartHeight = h - 25; // leave space for labels

    ctx.clearRect(0, 0, w, h);

    const sats = state.satellites;
    if (sats.length === 0) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("No signal data streaming", w / 2, h / 2);
      return;
    }

    const padding = 4;
    const barWidth = Math.max(8, Math.floor((w - padding * 2) / sats.length) - 2);

    sats.forEach((sat, i) => {
      const bx = padding + i * (barWidth + 2);
      const snr = Math.min(60, sat.snr); // cap SNR at 60 dB-Hz
      const barHeight = (snr / 60) * (chartHeight - 10);
      const by = chartHeight - barHeight;

      // Color based on strength
      let barColor = "#ef4444"; // Weak (red)
      if (sat.snr >= 30) barColor = "#22c55e"; // Strong (green)
      else if (sat.snr >= 15) barColor = "#eab308"; // Medium (amber)

      ctx.save();
      ctx.globalAlpha = sat.usedInFix ? 1.0 : 0.45;

      // Draw bar
      ctx.fillStyle = barColor;
      ctx.fillRect(bx, by, barWidth, barHeight);

      // Draw a white top line if used in fix
      if (sat.usedInFix) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx, by, barWidth, 1.5);
      }

      // Draw label (PRN/SVID)
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      const idPrefix = sat.constellation.charAt(0);
      ctx.fillText(`${idPrefix}${sat.svid}`, bx + barWidth / 2, chartHeight + 10);
      ctx.fillText(`${Math.round(sat.snr)}`, bx + barWidth / 2, chartHeight + 18);
      ctx.restore();
    });
  }, [state.satellites, activeTab]);

  // Helper: Format latitude/longitude in Degrees, Minutes, Seconds (DMS)
  const formatDMS = (val: number | null, isLat: boolean): string => {
    if (val == null || isNaN(val)) return "—";
    const hemisphere = isLat ? (val >= 0 ? "N" : "S") : val >= 0 ? "E" : "W";
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(1);
    return `${deg}°${String(min).padStart(2, "0")}′${sec.padStart(4, "0")}″ ${hemisphere}`;
  };

  const hasFix = state.gpsFixStatus !== "No Fix" && state.gpsFixStatus !== "Searching...";
  const isCapAndroid = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform();

  // Constellation breakdown calculations
  const getConstellationCounts = () => {
    const counts: Record<string, { visible: number; used: number }> = {
      GPS: { visible: 0, used: 0 },
      GLONASS: { visible: 0, used: 0 },
      Galileo: { visible: 0, used: 0 },
      BeiDou: { visible: 0, used: 0 },
      QZSS: { visible: 0, used: 0 },
      SBAS: { visible: 0, used: 0 },
      NavIC: { visible: 0, used: 0 },
    };

    state.satellites.forEach((s) => {
      if (counts[s.constellation]) {
        counts[s.constellation].visible++;
        if (s.usedInFix) {
          counts[s.constellation].used++;
        }
      }
    });

    return counts;
  };

  const constellationCounts = getConstellationCounts();

  return (
    <DraggablePanel
      id="satellite-status-panel"
      defaultWidth={370}
      defaultHeight={540}
      minWidth={320}
      maxWidth={460}
      minHeight={400}
      maxHeight={750}
      className="absolute top-20 right-4 z-[900] rounded-xl bg-panel/95 border border-border shadow-2xl text-xs overflow-hidden backdrop-blur-md select-none font-sans"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border bg-secondary/30 shrink-0">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full shadow-sm ${
              state.gpsFixStatus === "3D+DGPS" || state.gpsFixStatus === "3D Fix"
                ? "bg-green-400 animate-pulse"
                : state.gpsFixStatus === "2D Fix"
                  ? "bg-amber-400 animate-pulse"
                  : "bg-red-500"
            }`}
          />
          <div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wider">GNSS Satellite Status</h3>
            <p className="text-[10px] text-muted-foreground font-medium leading-none mt-0.5">
              Telemetry & Sky Plot
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="h-6 w-6 rounded-md flex items-center justify-center bg-secondary hover:bg-accent text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Info Bar */}
      <div className="px-4 py-2 border-b border-border bg-secondary/15 flex items-center justify-between shrink-0">
        <div className="flex flex-col">
          <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
            Fix Quality
          </span>
          <span
            className={`font-bold text-xs uppercase ${
              hasFix ? "text-green-400" : "text-amber-500 animate-pulse"
            }`}
          >
            {state.gpsFixStatus}
          </span>
        </div>

        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
            Accuracy
          </span>
          <span className="font-bold text-xs font-num text-foreground">
            {state.accuracy != null ? `${state.accuracy.toFixed(1)} m` : "—"}
          </span>
        </div>

        {/* Low Power Mode Toggle */}
        <label className="flex items-center gap-1.5 cursor-pointer bg-secondary/30 px-2 py-1 rounded border border-border/40 hover:bg-secondary/60 transition">
          <input
            type="checkbox"
            checked={state.lowPowerMode}
            onChange={(e) => setLowPowerMode(e.target.checked)}
            className="h-3.5 w-3.5 text-aviation rounded accent-aviation cursor-pointer"
          />
          <div className="flex items-center gap-0.5">
            <Zap className={`h-3 w-3 ${state.lowPowerMode ? "text-amber-500" : "text-muted-foreground"}`} />
            <span className="text-[9px] font-semibold text-muted-foreground uppercase">Low Power</span>
          </div>
        </label>
      </div>

      {/* Content Scrolling Container */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 panel-scroll">
        {state.error && (
          <div className="p-2.5 rounded bg-rose-950/40 border border-rose-500/40 text-rose-200 flex items-start gap-2 text-[10.5px]">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <span className="font-bold block">GNSS Alert</span>
              <span className="opacity-80 block leading-tight">{state.error}</span>
            </div>
          </div>
        )}

        {/* Dynamic Canvas Tabs */}
        <div className="space-y-2">
          <div className="flex bg-secondary/25 p-0.5 rounded border border-border">
            {[
              { id: "sky" as const, label: "Sky Plot" },
              { id: "signal" as const, label: "Signal Strengths" },
              { id: "constellations" as const, label: "Constellations" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 py-1 rounded text-[9.5px] font-bold uppercase transition-all duration-200 cursor-pointer ${
                  activeTab === t.id
                    ? "bg-card text-aviation shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="h-[210px] w-full bg-slate-950/40 border border-border/60 rounded-xl overflow-hidden flex items-center justify-center relative">
            {activeTab === "sky" && (
              <canvas
                ref={skyCanvasRef}
                className="w-[200px] h-[200px]"
                style={{ display: "block" }}
              />
            )}

            {activeTab === "signal" && (
              <canvas
                ref={signalCanvasRef}
                className="w-[320px] h-[190px]"
                style={{ display: "block" }}
              />
            )}

            {activeTab === "constellations" && (
              <div className="w-full px-4 py-2 space-y-1.5 text-[11px] overflow-y-auto max-h-[195px] panel-scroll font-mono">
                <div className="grid grid-cols-[1.5fr_1fr_1fr] border-b border-border/40 pb-1 text-muted-foreground text-[9px] uppercase font-sans">
                  <span>System</span>
                  <span className="text-center">Visible</span>
                  <span className="text-center">Used in Fix</span>
                </div>
                {Object.entries(constellationCounts).map(([sys, counts]) => {
                  const hasData = state.satellites.some((s) => s.constellation === sys);
                  return (
                    <div
                      key={sys}
                      className="grid grid-cols-[1.5fr_1fr_1fr] py-0.5 border-b border-border/10 last:border-0"
                    >
                      <span className="font-semibold text-foreground">{sys}</span>
                      <span className="text-center text-cyan-400">
                        {hasData ? counts.visible : "—"}
                      </span>
                      <span className="text-center text-green-400">
                        {hasData ? counts.used : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Coordinate / Alt / Speed Grid */}
        <div className="grid grid-cols-2 gap-2 bg-secondary/10 border border-border/40 p-2.5 rounded-xl font-mono text-[10.5px]">
          <div className="space-y-1">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              Latitude
            </span>
            <span className="font-bold text-foreground block">
              {formatDMS(state.lat, true)}
            </span>
          </div>
          <div className="space-y-1">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              Longitude
            </span>
            <span className="font-bold text-foreground block">
              {formatDMS(state.lon, false)}
            </span>
          </div>
          <div className="space-y-1 pt-1.5 border-t border-border/30">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              Altitude
            </span>
            <span className="font-bold text-foreground block">
              {state.altitude != null ? `${Math.round(state.altitude * 3.28084).toLocaleString()} ft` : "—"}
            </span>
          </div>
          <div className="space-y-1 pt-1.5 border-t border-border/30">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              Speed / Track
            </span>
            <span className="font-bold text-foreground block">
              {state.speed != null ? `${Math.round(state.speed * 1.94384)} kt` : "—"}{" "}
              {state.heading != null ? `@ ${Math.round(state.heading)}°` : ""}
            </span>
          </div>
        </div>

        {/* DOP Accuracy Stats */}
        <div className="grid grid-cols-3 gap-2 bg-secondary/10 border border-border/40 p-2.5 rounded-xl font-mono text-[10.5px] text-center">
          <div className="space-y-0.5">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              HDOP
            </span>
            <span className="font-bold text-foreground block">
              {state.hdop != null ? state.hdop.toFixed(2) : "N/A"}
            </span>
          </div>
          <div className="space-y-0.5">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              VDOP
            </span>
            <span className="font-bold text-foreground block">
              {state.vdop != null ? state.vdop.toFixed(2) : "N/A"}
            </span>
          </div>
          <div className="space-y-0.5">
            <span className="text-[9px] uppercase text-muted-foreground font-semibold font-sans block">
              PDOP
            </span>
            <span className="font-bold text-foreground block">
              {state.pdop != null ? state.pdop.toFixed(2) : "N/A"}
            </span>
          </div>
        </div>

        {/* Summary Telemetry */}
        <div className="grid grid-cols-2 gap-2 text-[10px] bg-secondary/15 p-2.5 rounded-xl border border-border/40">
          <div>
            <span className="text-muted-foreground">Visible Satellites:</span>{" "}
            <span className="font-bold font-mono text-cyan-400">{state.satellitesVisible}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Used in Fix:</span>{" "}
            <span className="font-bold font-mono text-green-400">{state.satellitesUsed}</span>
          </div>
        </div>

        {/* Serial GPS Port Connector for Desktop browsers */}
        {!isCapAndroid && (
          <div className="space-y-1.5 p-2 bg-secondary/25 border border-border/50 rounded-xl shrink-0">
            <div className="flex items-center justify-between text-[9px] font-semibold text-muted-foreground uppercase px-1">
              <span className="flex items-center gap-1">
                <RefreshCw className={`h-2.5 w-2.5 ${state.serialConnected ? "animate-spin text-green-400" : ""}`} />
                External USB / Bluetooth GPS
              </span>
              <span className={state.serialConnected ? "text-green-400" : "text-amber-500"}>
                {state.serialConnected ? "Connected" : "Disconnected"}
              </span>
            </div>
            <button
              onClick={state.serialConnected ? disconnectSerial : connectSerial}
              className={`w-full h-7 rounded text-[10px] font-bold uppercase transition flex items-center justify-center gap-1 shadow-sm cursor-pointer ${
                state.serialConnected
                  ? "bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:bg-rose-500/30"
                  : "bg-aviation text-slate-950 hover:opacity-90 font-semibold"
              }`}
            >
              {state.serialConnected ? "Disconnect Serial GPS" : "Connect NMEA Serial GPS"}
            </button>
          </div>
        )}
      </div>
    </DraggablePanel>
  );
}
