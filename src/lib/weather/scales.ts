// Color scale utilities — client-safe. Pixel/legend rendering uses these.

export type ColorStop = [number, string];

export interface Scale {
  label: string;
  unit: string;
  stops: ColorStop[];
}

export const SCALES = {
  temperature: {
    label: "Temperature",
    unit: "°C",
    stops: [
      [-20, "#1a2060"],
      [0, "#4040ff"],
      [10, "#40a0ff"],
      [20, "#40ff40"],
      [30, "#ffff00"],
      [40, "#ff4000"],
      [50, "#800000"],
    ],
  },
  rain: {
    label: "Precipitation",
    unit: "mm",
    stops: [
      [0, "rgba(0,0,0,0)"],
      [1, "#a0d0ff"],
      [5, "#4080ff"],
      [25, "#0000ff"],
      [50, "#8000ff"],
      [100, "#ff00ff"],
    ],
  },
  wind: {
    label: "Wind speed",
    unit: "m/s",
    stops: [
      [0, "#1c2a4a"],
      [5, "#3aaf85"],
      [10, "#f9c74f"],
      [15, "#f3722c"],
      [20, "#d62828"],
      [30, "#5a189a"],
    ],
  },
  humidity: {
    label: "Humidity",
    unit: "%",
    stops: [
      [0, "#8b4513"],
      [30, "#daa520"],
      [50, "#9acd32"],
      [70, "#3cb371"],
      [90, "#1e90ff"],
      [100, "#4b0082"],
    ],
  },
  pressure: {
    label: "Surface pressure",
    unit: "hPa",
    stops: [
      [970, "#5a189a"],
      [990, "#3a86ff"],
      [1010, "#80ed99"],
      [1020, "#ffd166"],
      [1040, "#ef476f"],
    ],
  },
  clouds: {
    label: "Cloud cover",
    unit: "%",
    stops: [
      [0, "rgba(0,0,0,0)"],
      [25, "rgba(255,255,255,0.25)"],
      [50, "rgba(220,220,230,0.5)"],
      [75, "rgba(200,200,215,0.7)"],
      [100, "rgba(180,180,200,0.85)"],
    ],
  },
  uv: {
    label: "UV index",
    unit: "",
    stops: [
      [0, "#2dc653"],
      [3, "#f9c74f"],
      [6, "#f3722c"],
      [8, "#d62828"],
      [11, "#7209b7"],
    ],
  },
  aqi: {
    label: "Air quality",
    unit: "AQI",
    stops: [
      [0, "#2dc653"],
      [50, "#f9c74f"],
      [100, "#f3722c"],
      [150, "#d62828"],
      [200, "#7209b7"],
      [300, "#3a0ca3"],
    ],
  },
  wave: {
    label: "Wave height",
    unit: "m",
    stops: [
      [0, "#06283d"],
      [1, "#1363df"],
      [2, "#47b5ff"],
      [3, "#f9c74f"],
      [4, "#f3722c"],
      [6, "#d62828"],
      [9, "#7209b7"],
    ],
  },
  sst: {
    label: "Sea surface temp",
    unit: "°C",
    stops: [
      [10, "#1c2a4a"],
      [18, "#3a86ff"],
      [24, "#80ed99"],
      [28, "#ffd166"],
      [32, "#ef476f"],
    ],
  },
  cape: {
    label: "CAPE",
    unit: "J/kg",
    stops: [
      [0, "rgba(0,0,0,0)"],
      [500, "#80ed99"],
      [1500, "#ffd166"],
      [2500, "#f3722c"],
      [4000, "#d62828"],
      [6000, "#7209b7"],
    ],
  },
} satisfies Record<string, Scale>;

export type ScaleKey = keyof typeof SCALES;

export function interpolateColor(value: number, scale: Scale): string {
  const stops = scale.stops;
  if (value <= stops[0][0]) return stops[0][1];
  if (value >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (value >= v0 && value <= v1) {
      const t = (value - v0) / (v1 - v0);
      return mixColor(c0, c1, t);
    }
  }
  return stops[stops.length - 1][1];
}

function parseColor(c: string): [number, number, number, number] {
  if (c.startsWith("#")) {
    const hex = c.slice(1);
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return [r, g, b, 1];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(",").map((s) => parseFloat(s.trim()));
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  return [0, 0, 0, 1];
}

function mixColor(a: string, b: string, t: number): string {
  const [r1, g1, b1, a1] = parseColor(a);
  const [r2, g2, b2, a2] = parseColor(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bb = Math.round(b1 + (b2 - b1) * t);
  const al = a1 + (a2 - a1) * t;
  return `rgba(${r},${g},${bb},${al})`;
}

// Simple AQI from PM2.5 (US EPA breakpoints)
export function pm25ToAqi(pm25: number): number {
  const bp: Array<[number, number, number, number]> = [
    [0, 12, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  for (const [cLow, cHigh, iLow, iHigh] of bp) {
    if (pm25 >= cLow && pm25 <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (pm25 - cLow) + iLow);
    }
  }
  return pm25 > 500 ? 500 : 0;
}
