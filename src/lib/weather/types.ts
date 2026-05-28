export type Mode = "ground" | "aviation" | "marine";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface GroundCurrent {
  lat: number;
  lon: number;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitation: number;
  windSpeed: number;
  windDirection: number;
  pressure: number;
  cloudCover: number;
  visibility: number;
  uvIndex: number;
  weatherCode: number;
  time: string;
}

export interface DailyForecast {
  time: string[];
  tempMax: number[];
  tempMin: number[];
  precipitation: number[];
  windSpeedMax: number[];
  weatherCode: number[];
  uvIndexMax: number[];
  sunrise: string[];
  sunset: string[];
}

export interface AqiData {
  pm25: number;
  pm10: number;
  no2: number;
  co: number;
  o3: number;
  aqi: number;
}

export interface WindAltitude {
  altitudeFt: number;
  speed: number;       // knots
  direction: number;   // deg
  temperature: number; // °C
}

export interface WindsAloft {
  surface: { speed: number; direction: number };
  low: { speed: number; direction: number };
  mid: { speed: number; direction: number };
  high: { speed: number; direction: number };
  altitudes: WindAltitude[];
}

export interface AviationCeiling {
  cloudLow: number;
  cloudMid: number;
  cloudHigh: number;
  visibility: number;
  freezingLevel: number;
  dewPoint: number;
}

export interface AviationStability {
  cape: number;
  liftedIndex: number;
}

export type FlightCategory = "VFR" | "MVFR" | "IFR" | "LIFR";

export interface AirportStatus {
  icao: string;
  name: string;
  lat: number;
  lon: number;
  category: FlightCategory;
  windSpeed: number;
  windDirection: number;
  visibility: number;
  ceiling: number;
}

export interface MarineWaves {
  waveHeight: number;
  waveDirection: number;
  wavePeriod: number;
  windWaveHeight: number;
  swellHeight: number;
  swellDirection: number;
  swellPeriod: number;
  sst: number;
}

export interface PortStatus {
  name: string;
  lat: number;
  lon: number;
  windSpeed: number;
  windDirection: number;
  waveHeight: number;
  beaufort: number;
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

