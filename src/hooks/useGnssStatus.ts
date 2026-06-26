import { useState, useEffect, useRef, useCallback } from "react";
import { registerPlugin } from "@capacitor/core";

export interface SatelliteInfo {
  svid: number;
  constellation: "GPS" | "GLONASS" | "Galileo" | "BeiDou" | "QZSS" | "SBAS" | "NavIC" | "Unknown";
  elevation: number;
  azimuth: number;
  snr: number;
  usedInFix: boolean;
}

export interface GnssState {
  isSupported: boolean;
  isActive: boolean;
  gpsFixStatus: "No Fix" | "2D Fix" | "3D Fix" | "3D+DGPS" | "Searching...";
  accuracy: number | null; // meters
  satellitesVisible: number;
  satellitesUsed: number;
  satellites: SatelliteInfo[];
  hdop: number | null;
  vdop: number | null;
  pdop: number | null;
  lat: number | null;
  lon: number | null;
  altitude: number | null; // meters
  speed: number | null; // m/s
  heading: number | null; // degrees
  lowPowerMode: boolean;
  error: string | null;
  serialConnected: boolean;
}

export interface GnssPluginInterface {
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  addListener(eventName: string, listenerFunc: (data: any) => void): Promise<any>;
  removeAllListeners(): Promise<void>;
}

// Register the custom Capacitor plugin
let NativeGnss: any = null;
try {
  NativeGnss = registerPlugin<GnssPluginInterface>("GnssStatus");
} catch (e) {
  console.warn("Capacitor Native GNSS plugin not registered.", e);
}

export function useGnssStatus() {
  const [state, setState] = useState<GnssState>({
    isSupported: true,
    isActive: false,
    gpsFixStatus: "No Fix",
    accuracy: null,
    satellitesVisible: 0,
    satellitesUsed: 0,
    satellites: [],
    hdop: null,
    vdop: null,
    pdop: null,
    lat: null,
    lon: null,
    altitude: null,
    speed: null,
    heading: null,
    lowPowerMode: false,
    error: null,
    serialConnected: false,
  });

  const lowPowerRef = useRef(false);
  const serialPortRef = useRef<any>(null);
  const serialReaderRef = useRef<any>(null);
  const geolocationWatchId = useRef<number | null>(null);
  const lastStateUpdateRef = useRef<number>(0);

  // Satellite buffers for NMEA parsing
  const satellitesMap = useRef<Map<string, SatelliteInfo>>(new Map());
  const activeSatIds = useRef<Set<number>>(new Set());

  // Throttled state update to respect Low Power Mode
  const updateStateThrottled = useCallback((updater: (prev: GnssState) => Partial<GnssState>) => {
    const now = Date.now();
    const limit = lowPowerRef.current ? 5000 : 1000;
    if (now - lastStateUpdateRef.current >= limit) {
      setState((prev) => {
        const next = { ...prev, ...updater(prev) };
        return next;
      });
      lastStateUpdateRef.current = now;
    }
  }, []);

  const setLowPowerMode = useCallback((enabled: boolean) => {
    lowPowerRef.current = enabled;
    setState((prev) => ({ ...prev, lowPowerMode: enabled }));
  }, []);

  // Standard Geolocation API listener
  const startHtml5Location = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState((prev) => ({ ...prev, error: "HTML5 Geolocation not supported" }));
      return;
    }

    setState((prev) => ({ ...prev, gpsFixStatus: "Searching...", error: null }));

    const onSuccess = (pos: GeolocationPosition) => {
      updateStateThrottled((prev) => {
        const hasSatellites = prev.satellites.length > 0;
        let fix: GnssState["gpsFixStatus"] = "Searching...";
        if (pos.coords.accuracy < 20) {
          fix = pos.coords.altitude !== null ? "3D Fix" : "2D Fix";
        } else if (pos.coords.accuracy >= 20) {
          fix = "2D Fix";
        }
        return {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          gpsFixStatus: prev.serialConnected || hasSatellites ? prev.gpsFixStatus : fix,
          error: null,
        };
      });
    };

    const onError = (err: GeolocationPositionError) => {
      setState((prev) => ({
        ...prev,
        gpsFixStatus: "No Fix",
        error: `Location Error: ${err.message}`,
      }));
    };

    geolocationWatchId.current = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000,
    });
  }, [updateStateThrottled]);

  // Parse coordinates from NMEA Format (DDMM.MMMM)
  const parseNmeaCoords = (value: string, direction: string): number => {
    if (!value || !direction) return 0;
    const dotIdx = value.indexOf(".");
    if (dotIdx === -1) return 0;
    const degLen = dotIdx - 2;
    const deg = parseFloat(value.substring(0, degLen));
    const min = parseFloat(value.substring(degLen));
    let result = deg + min / 60;
    if (direction === "S" || direction === "W") {
      result = -result;
    }
    return result;
  };

  // NMEA Talker/SVID constellation mapper
  const getConstellationFromNmea = (talker: string, svid: number): SatelliteInfo["constellation"] => {
    if (talker === "GP") return "GPS";
    if (talker === "GL") return "GLONASS";
    if (talker === "GA") return "Galileo";
    if (talker === "GB" || talker === "BD") return "BeiDou";
    if (talker === "GQ") return "QZSS";
    if (talker === "GI") return "NavIC";
    
    // SBAS PRNs: 120-144
    if (svid >= 120 && svid <= 144) return "SBAS";
    
    return "Unknown";
  };

  // Parse single NMEA line
  const parseNmeaLine = useCallback((line: string) => {
    if (!line.startsWith("$") || !line.includes(",")) return;
    
    // Remove checksum
    const starIdx = line.indexOf("*");
    const dataPart = starIdx !== -1 ? line.substring(1, starIdx) : line.substring(1);
    const fields = dataPart.split(",");
    const sentenceId = fields[0]; // e.g. GPGGA, GNGSA, GPGSV
    if (sentenceId.length < 5) return;

    const talker = sentenceId.substring(0, 2);
    const type = sentenceId.substring(2);

    // 1. GGA: Position, Altitude, Fix Quality, Number of Sats
    if (type === "GGA") {
      const fixQuality = parseInt(fields[6], 10);
      const satCount = parseInt(fields[7], 10);
      const hdopVal = parseFloat(fields[8]);
      const altVal = parseFloat(fields[9]);
      const latVal = fields[2] ? parseNmeaCoords(fields[2], fields[3]) : null;
      const lonVal = fields[4] ? parseNmeaCoords(fields[4], fields[5]) : null;

      let fixStatus: GnssState["gpsFixStatus"] = "No Fix";
      if (fixQuality === 1) fixStatus = altVal !== null ? "3D Fix" : "2D Fix";
      else if (fixQuality === 2) fixStatus = "3D+DGPS";
      else if (fixQuality > 2) fixStatus = "3D Fix";

      updateStateThrottled((prev) => ({
        gpsFixStatus: fixStatus,
        satellitesUsed: !isNaN(satCount) ? satCount : prev.satellitesUsed,
        hdop: !isNaN(hdopVal) ? hdopVal : prev.hdop,
        altitude: !isNaN(altVal) ? altVal : prev.altitude,
        lat: latVal !== null ? latVal : prev.lat,
        lon: lonVal !== null ? lonVal : prev.lon,
      }));
    }

    // 2. GSA: Active Satellites used in fix, PDOP, VDOP, HDOP
    else if (type === "GSA") {
      const fixMode = parseInt(fields[2], 10);
      const pdopVal = parseFloat(fields[15]);
      const hdopVal = parseFloat(fields[16]);
      const vdopVal = parseFloat(fields[17]);

      // Fields 3 to 14 are active SVIDs
      const currentActiveIds = new Set<number>();
      for (let i = 3; i <= 14; i++) {
        const id = parseInt(fields[i], 10);
        if (!isNaN(id) && id > 0) {
          currentActiveIds.add(id);
          activeSatIds.current.add(id);
        }
      }

      // Update usedInFix flag for existing buffered satellites
      let updated = false;
      satellitesMap.current.forEach((sat, key) => {
        const isUsed = currentActiveIds.has(sat.svid);
        if (sat.usedInFix !== isUsed) {
          sat.usedInFix = isUsed;
          updated = true;
        }
      });

      let fixStatus: GnssState["gpsFixStatus"] = "No Fix";
      if (fixMode === 2) fixStatus = "2D Fix";
      else if (fixMode === 3) fixStatus = "3D Fix";

      updateStateThrottled((prev) => {
        const satsArray = Array.from(satellitesMap.current.values());
        return {
          gpsFixStatus: prev.gpsFixStatus === "3D+DGPS" ? "3D+DGPS" : fixStatus,
          pdop: !isNaN(pdopVal) ? pdopVal : prev.pdop,
          hdop: !isNaN(hdopVal) ? hdopVal : prev.hdop,
          vdop: !isNaN(vdopVal) ? vdopVal : prev.vdop,
          satellites: updated ? satsArray : prev.satellites,
          satellitesVisible: satsArray.length,
        };
      });
    }

    // 3. GSV: Satellites in view, Elevation, Azimuth, SNR
    else if (type === "GSV") {
      const totalMsgs = parseInt(fields[1], 10);
      const msgNum = parseInt(fields[2], 10);
      const totalSats = parseInt(fields[3], 10);

      // If it's the first message of a GSV cycle for this talker, clear older sats of this constellation
      if (msgNum === 1) {
        const constellationToClear = getConstellationFromNmea(talker, 0);
        satellitesMap.current.forEach((sat, key) => {
          if (sat.constellation === constellationToClear) {
            satellitesMap.current.delete(key);
          }
        });
      }

      // Parse up to 4 satellites from fields 4-19
      let satIndex = 4;
      let satListUpdated = false;
      while (satIndex < fields.length - 3) {
        const svid = parseInt(fields[satIndex], 10);
        const elev = parseInt(fields[satIndex + 1], 10);
        const azim = parseInt(fields[satIndex + 2], 10);
        const snr = parseInt(fields[satIndex + 3], 10);

        if (!isNaN(svid) && svid > 0) {
          const constellation = getConstellationFromNmea(talker, svid);
          const key = `${constellation}-${svid}`;
          const isUsed = activeSatIds.current.has(svid);

          const satInfo: SatelliteInfo = {
            svid,
            constellation,
            elevation: !isNaN(elev) ? elev : 0,
            azimuth: !isNaN(azim) ? azim : 0,
            snr: !isNaN(snr) ? snr : 0,
            usedInFix: isUsed,
          };

          satellitesMap.current.set(key, satInfo);
          satListUpdated = true;
        }
        satIndex += 4;
      }

      if (satListUpdated) {
        updateStateThrottled((prev) => {
          const satsArray = Array.from(satellitesMap.current.values());
          return {
            satellites: satsArray,
            satellitesVisible: !isNaN(totalSats) ? totalSats : satsArray.length,
          };
        });
      }
    }

    // 4. RMC: Latitude, Longitude, Speed, Course
    else if (type === "RMC") {
      const status = fields[2]; // A = Active/Valid, V = Warning/Invalid
      if (status === "A") {
        const latVal = fields[3] ? parseNmeaCoords(fields[3], fields[4]) : null;
        const lonVal = fields[5] ? parseNmeaCoords(fields[5], fields[6]) : null;
        const speedKts = parseFloat(fields[7]); // Speed in knots
        const courseDeg = parseFloat(fields[8]); // Course/Heading

        // Convert speed from knots to m/s
        const speedMs = !isNaN(speedKts) ? speedKts * 0.514444 : null;

        updateStateThrottled((prev) => ({
          lat: latVal !== null ? latVal : prev.lat,
          lon: lonVal !== null ? lonVal : prev.lon,
          speed: speedMs !== null ? speedMs : prev.speed,
          heading: !isNaN(courseDeg) ? courseDeg : prev.heading,
        }));
      }
    }
  }, [updateStateThrottled]);

  // Web Serial Port connection triggers NMEA stream
  const connectSerial = useCallback(async () => {
    try {
      const nav: any = navigator;
      if (!nav.serial) {
        throw new Error("Web Serial API is not supported in this browser.");
      }

      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 9600 });
      serialPortRef.current = port;

      setState((prev) => ({ ...prev, serialConnected: true, error: null }));

      const textDecoder = new TextDecoderStream();
      const readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      serialReaderRef.current = reader;

      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\r\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (line.startsWith("$")) {
            parseNmeaLine(line);
          }
        }
      }
    } catch (err: any) {
      console.error("Web Serial GPS Error:", err);
      setState((prev) => ({
        ...prev,
        serialConnected: false,
        error: `Serial GPS Error: ${err.message || err}`,
      }));
    }
  }, [parseNmeaLine]);

  const disconnectSerial = useCallback(async () => {
    try {
      if (serialReaderRef.current) {
        await serialReaderRef.current.cancel();
        serialReaderRef.current = null;
      }
      if (serialPortRef.current) {
        await serialPortRef.current.close();
        serialPortRef.current = null;
      }
    } catch (e) {
      console.error("Disconnect Serial Error:", e);
    } finally {
      setState((prev) => ({ ...prev, serialConnected: false }));
    }
  }, []);

  // Native Android plugin activation helper
  const startNativeGnss = useCallback(async () => {
    if (!NativeGnss) return;

    try {
      // 1. Request/verify permissions
      const perm = await NativeGnss.startListening();

      // 2. Listen to native coordinate location events
      NativeGnss.addListener("onLocation", (location: any) => {
        updateStateThrottled((prev) => {
          let fix: GnssState["gpsFixStatus"] = "3D Fix";
          if (location.accuracy > 50) fix = "2D Fix";
          
          return {
            lat: location.latitude,
            lon: location.longitude,
            accuracy: location.accuracy,
            altitude: location.altitude,
            speed: location.speed,
            heading: location.bearing,
            gpsFixStatus: fix,
            error: null,
          };
        });
      });

      // 3. Listen to native satellite statuses
      NativeGnss.addListener("onSatelliteStatus", (data: any) => {
        updateStateThrottled((prev) => {
          const rawSats: any[] = data.satellites || [];
          const mappedSats: SatelliteInfo[] = rawSats.map((s) => ({
            svid: s.svid,
            constellation: s.constellation as SatelliteInfo["constellation"],
            elevation: s.elevation,
            azimuth: s.azimuth,
            snr: s.snr,
            usedInFix: s.usedInFix,
          }));

          let fix: GnssState["gpsFixStatus"] = prev.gpsFixStatus;
          if (data.usedInFixCount > 0) {
            fix = prev.altitude !== null ? "3D Fix" : "2D Fix";
          }

          return {
            satellitesVisible: data.satelliteCount || mappedSats.length,
            satellitesUsed: data.usedInFixCount,
            satellites: mappedSats,
            gpsFixStatus: fix,
          };
        });
      });

      NativeGnss.addListener("onStatusChange", (data: any) => {
        if (data.event === "stopped") {
          setState((prev) => ({ ...prev, gpsFixStatus: "No Fix" }));
        } else if (data.event === "started") {
          setState((prev) => ({ ...prev, gpsFixStatus: "Searching..." }));
        }
      });
    } catch (e: any) {
      console.error("Native GNSS Plugin Error:", e);
      setState((prev) => ({ ...prev, error: `Native GNSS Error: ${e.message || e}` }));
    }
  }, [updateStateThrottled]);

  const stopNativeGnss = useCallback(async () => {
    if (!NativeGnss) return;
    try {
      await NativeGnss.stopListening();
      await NativeGnss.removeAllListeners();
    } catch (e) {
      console.error("Native GNSS Stop Error:", e);
    }
  }, []);

  // Main activate/deactivate triggers (LAZY LOADING)
  const activate = useCallback(() => {
    setState((prev) => ({ ...prev, isActive: true }));
    
    const isCapNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform();

    if (isCapNative && NativeGnss) {
      startNativeGnss();
    } else {
      startHtml5Location();
    }
  }, [startHtml5Location, startNativeGnss]);

  const deactivate = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isActive: false,
      gpsFixStatus: "No Fix",
      satellites: [],
      satellitesVisible: 0,
      satellitesUsed: 0,
      lat: null,
      lon: null,
      altitude: null,
      speed: null,
      heading: null,
      accuracy: null,
      hdop: null,
      vdop: null,
      pdop: null,
    }));

    satellitesMap.current.clear();
    activeSatIds.current.clear();

    const isCapNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform();

    if (isCapNative) {
      stopNativeGnss();
    } else {
      if (geolocationWatchId.current !== null) {
        navigator.geolocation.clearWatch(geolocationWatchId.current);
        geolocationWatchId.current = null;
      }
      disconnectSerial();
    }
  }, [disconnectSerial, stopNativeGnss]);

  useEffect(() => {
    return () => {
      // Safety cleanup on unmount
      if (geolocationWatchId.current !== null) {
        navigator.geolocation.clearWatch(geolocationWatchId.current);
      }
      if (NativeGnss) {
        NativeGnss.stopListening();
        NativeGnss.removeAllListeners();
      }
      try {
        if (serialReaderRef.current) serialReaderRef.current.cancel();
      } catch {}
    };
  }, []);

  return {
    state,
    activate,
    deactivate,
    connectSerial,
    disconnectSerial,
    setLowPowerMode,
  };
}
