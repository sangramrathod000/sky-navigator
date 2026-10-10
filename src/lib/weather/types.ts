export type Mode = "ground" | "aviation" | "marine";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface GroundCurrent {
  lat: number;
  lon: number;
  temperature: number | null;
  apparentTemperature: number | null;
  humidity: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  pressure: number | null;
  cloudCover: number | null;
  visibility: number | null;
  uvIndex: number | null;
  weatherCode: number | null;
  time: string | null;
}

export interface DailyForecast {
  time: string[];
  tempMax: Array<number | null>;
  tempMin: Array<number | null>;
  precipitation: Array<number | null>;
  windSpeedMax: Array<number | null>;
  weatherCode: Array<number | null>;
  uvIndexMax: Array<number | null>;
  sunrise: string[];
  sunset: string[];
}

export interface AqiData {
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  co: number | null;
  o3: number | null;
  aqi: number | null;
}

export interface WindAltitude {
  altitudeFt: number;
  speed: number | null;       // knots
  direction: number | null;   // deg
  temperature: number | null; // °C
}

export interface WindsAloft {
  surface: { speed: number | null; direction: number | null };
  low: { speed: number | null; direction: number | null };
  mid: { speed: number | null; direction: number | null };
  high: { speed: number | null; direction: number | null };
  altitudes: WindAltitude[];
}

export interface AviationCeiling {
  cloudLow: number | null;
  cloudMid: number | null;
  cloudHigh: number | null;
  visibility: number | null;
  freezingLevel: number | null;
  dewPoint: number | null;
}

export interface AviationStability {
  cape: number | null;
  liftedIndex: number | null;
}

export type FlightCategory = "VFR" | "MVFR" | "IFR" | "LIFR";

export interface AirportStatus {
  icao: string;
  name: string;
  lat: number;
  lon: number;
  category: FlightCategory | null;
  windSpeed: number | null;
  windDirection: number | null;
  visibility: number | null;
  ceiling: number | null;
  raw?: string;
  obsTimeUtc?: string;
  ageMin?: number;
}

export interface MarineWaves {
  waveHeight: number | null;
  waveDirection: number | null;
  wavePeriod: number | null;
  windWaveHeight: number | null;
  swellHeight: number | null;
  swellDirection: number | null;
  swellPeriod: number | null;
  sst: number | null;
}

export interface PortStatus {
  name: string;
  lat: number;
  lon: number;
  windSpeed: number | null;
  windDirection: number | null;
  waveHeight: number | null;
  beaufort: number | null;
  beaufortLabel: string;
}

export interface Alert {
  title: string;
  description: string;
  severity: "info" | "warning" | "severe";
  pubDate?: string;
}

export interface GeocodeResult {
  name: string;
  displayName: string;
  lat: number;
  lon: number;
}

export interface UserKeys {
  imdApiKey?: string;
  imdApiBaseUrl?: string;
  googleMapsApiKey?: string;
  waqiToken?: string;
}

