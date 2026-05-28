// India geographic constants + reference station lists.
// Used by both server fns and client UI (no secrets here).

export const INDIA_BOUNDS = {
  latMin: 6.0,
  latMax: 37.5,
  lonMin: 68.0,
  lonMax: 97.5,
  centerLat: 20.5937,
  centerLon: 78.9629,
} as const;

export interface CityRef {
  name: string;
  state?: string;
  lat: number;
  lon: number;
}

export const INDIA_CITIES: CityRef[] = [
  { name: "Mumbai", state: "MH", lat: 19.076, lon: 72.8777 },
  { name: "Delhi", state: "DL", lat: 28.6139, lon: 77.209 },
  { name: "Bangalore", state: "KA", lat: 12.9716, lon: 77.5946 },
  { name: "Hyderabad", state: "TS", lat: 17.385, lon: 78.4867 },
  { name: "Chennai", state: "TN", lat: 13.0827, lon: 80.2707 },
  { name: "Kolkata", state: "WB", lat: 22.5726, lon: 88.3639 },
  { name: "Ahmedabad", state: "GJ", lat: 23.0225, lon: 72.5714 },
  { name: "Pune", state: "MH", lat: 18.5204, lon: 73.8567 },
  { name: "Jaipur", state: "RJ", lat: 26.9124, lon: 75.7873 },
  { name: "Lucknow", state: "UP", lat: 26.8467, lon: 80.9462 },
  { name: "Kanpur", state: "UP", lat: 26.4499, lon: 80.3319 },
  { name: "Nagpur", state: "MH", lat: 21.1458, lon: 79.0882 },
  { name: "Indore", state: "MP", lat: 22.7196, lon: 75.8577 },
  { name: "Bhopal", state: "MP", lat: 23.2599, lon: 77.4126 },
  { name: "Patna", state: "BR", lat: 25.5941, lon: 85.1376 },
  { name: "Vadodara", state: "GJ", lat: 22.3072, lon: 73.1812 },
  { name: "Surat", state: "GJ", lat: 21.1702, lon: 72.8311 },
  { name: "Ludhiana", state: "PB", lat: 30.901, lon: 75.8573 },
  { name: "Agra", state: "UP", lat: 27.1767, lon: 78.0081 },
  { name: "Nashik", state: "MH", lat: 19.9975, lon: 73.7898 },
  { name: "Visakhapatnam", state: "AP", lat: 17.6868, lon: 83.2185 },
  { name: "Coimbatore", state: "TN", lat: 11.0168, lon: 76.9558 },
  { name: "Kochi", state: "KL", lat: 9.9312, lon: 76.2673 },
  { name: "Thiruvananthapuram", state: "KL", lat: 8.5241, lon: 76.9366 },
  { name: "Bhubaneswar", state: "OD", lat: 20.2961, lon: 85.8245 },
  { name: "Guwahati", state: "AS", lat: 26.1445, lon: 91.7362 },
  { name: "Chandigarh", state: "CH", lat: 30.7333, lon: 76.7794 },
  { name: "Shimla", state: "HP", lat: 31.1048, lon: 77.1734 },
  { name: "Dehradun", state: "UK", lat: 30.3165, lon: 78.0322 },
  { name: "Srinagar", state: "JK", lat: 34.0837, lon: 74.7973 },
  { name: "Leh", state: "LA", lat: 34.1526, lon: 77.5771 },
  { name: "Jodhpur", state: "RJ", lat: 26.2389, lon: 73.0243 },
  { name: "Amritsar", state: "PB", lat: 31.634, lon: 74.8723 },
  { name: "Varanasi", state: "UP", lat: 25.3176, lon: 82.9739 },
  { name: "Raipur", state: "CG", lat: 21.2514, lon: 81.6296 },
  { name: "Ranchi", state: "JH", lat: 23.3441, lon: 85.3096 },
  { name: "Madurai", state: "TN", lat: 9.9252, lon: 78.1198 },
  { name: "Mangalore", state: "KA", lat: 12.9141, lon: 74.856 },
  { name: "Mysuru", state: "KA", lat: 12.2958, lon: 76.6394 },
  { name: "Port Blair", state: "AN", lat: 11.6234, lon: 92.7265 },
  { name: "Itanagar", state: "AR", lat: 27.0844, lon: 93.6053 },
  { name: "Imphal", state: "MN", lat: 24.817, lon: 93.9368 },
  { name: "Shillong", state: "ML", lat: 25.5788, lon: 91.8933 },
  { name: "Aizawl", state: "MZ", lat: 23.7271, lon: 92.7176 },
  { name: "Gangtok", state: "SK", lat: 27.3389, lon: 88.6065 },
];

export interface AirportRef {
  icao: string;
  name: string;
  lat: number;
  lon: number;
}

export const AVIATION_STATIONS: AirportRef[] = [
  { icao: "VIDP", name: "Delhi IGI", lat: 28.5562, lon: 77.1 },
  { icao: "VABB", name: "Mumbai CSIA", lat: 19.0896, lon: 72.8656 },
  { icao: "VOMM", name: "Chennai", lat: 12.99, lon: 80.1693 },
  { icao: "VECC", name: "Kolkata", lat: 22.6546, lon: 88.4467 },
  { icao: "VOBL", name: "Bangalore Kempegowda", lat: 13.1986, lon: 77.7066 },
  { icao: "VOHS", name: "Hyderabad Shamshabad", lat: 17.2403, lon: 78.4294 },
  { icao: "VAAH", name: "Ahmedabad", lat: 23.0772, lon: 72.6347 },
  { icao: "VOCI", name: "Kochi", lat: 10.152, lon: 76.4019 },
  { icao: "VOTV", name: "Trivandrum", lat: 8.4821, lon: 76.92 },
  { icao: "VAPO", name: "Pune", lat: 18.5821, lon: 73.9197 },
  { icao: "VEGT", name: "Guwahati", lat: 26.1061, lon: 91.5859 },
  { icao: "VEBS", name: "Bhubaneswar", lat: 20.2444, lon: 85.8178 },
  { icao: "VOTR", name: "Tiruchirappalli", lat: 10.7654, lon: 78.7097 },
  { icao: "VIJP", name: "Jaipur", lat: 26.8242, lon: 75.8122 },
  { icao: "VILK", name: "Lucknow", lat: 26.7606, lon: 80.8893 },
  { icao: "VOML", name: "Mangalore", lat: 12.9613, lon: 74.89 },
  { icao: "VEPT", name: "Patna", lat: 25.591, lon: 85.088 },
  { icao: "VANP", name: "Nagpur", lat: 21.0922, lon: 79.0472 },
  { icao: "VIAR", name: "Amritsar", lat: 31.7096, lon: 74.7973 },
  { icao: "VOGO", name: "Goa Dabolim", lat: 15.3808, lon: 73.8314 },
  { icao: "VEPB", name: "Port Blair", lat: 11.6412, lon: 92.7297 },
  { icao: "VISR", name: "Srinagar", lat: 33.9871, lon: 74.7742 },
  { icao: "VILD", name: "Ludhiana", lat: 30.8547, lon: 75.9526 },
];

export interface PortRef {
  name: string;
  lat: number;
  lon: number;
}

export const COASTAL_POINTS: PortRef[] = [
  { name: "Mumbai Port", lat: 18.9335, lon: 72.8424 },
  { name: "JNPT Nhava Sheva", lat: 18.9489, lon: 72.9525 },
  { name: "Chennai Port", lat: 13.0827, lon: 80.2865 },
  { name: "Ennore Port", lat: 13.2333, lon: 80.3333 },
  { name: "Tuticorin Port", lat: 8.7642, lon: 78.2058 },
  { name: "Kochi Port", lat: 9.9312, lon: 76.2673 },
  { name: "New Mangalore Port", lat: 12.9166, lon: 74.8 },
  { name: "Mormugao Port", lat: 15.4054, lon: 73.8019 },
  { name: "Kandla Port", lat: 23.0333, lon: 70.2167 },
  { name: "Mundra Port", lat: 22.7333, lon: 69.7167 },
  { name: "Paradip Port", lat: 20.3167, lon: 86.6167 },
  { name: "Visakhapatnam Port", lat: 17.6868, lon: 83.2185 },
  { name: "Kolkata Port", lat: 22.5439, lon: 88.31 },
  { name: "Haldia Port", lat: 22.0333, lon: 88.0833 },
  { name: "Karwar Port", lat: 14.8167, lon: 74.1167 },
];

// VFR thresholds (ceiling in ft, visibility in miles)
export function categorizeFlight(ceilingFt: number, visibilityMi: number) {
  if (ceilingFt < 500 || visibilityMi < 1) return "LIFR" as const;
  if (ceilingFt < 1000 || visibilityMi < 3) return "IFR" as const;
  if (ceilingFt < 3000 || visibilityMi < 5) return "MVFR" as const;
  return "VFR" as const;
}

// Beaufort scale from wind speed (m/s)
export function beaufort(windMs: number) {
  const force =
    windMs < 0.3 ? 0
    : windMs < 1.6 ? 1
    : windMs < 3.4 ? 2
    : windMs < 5.5 ? 3
    : windMs < 8 ? 4
    : windMs < 10.8 ? 5
    : windMs < 13.9 ? 6
    : windMs < 17.2 ? 7
    : windMs < 20.8 ? 8
    : windMs < 24.5 ? 9
    : windMs < 28.5 ? 10
    : windMs < 32.7 ? 11
    : 12;
  const labels = [
    "Calm",
    "Light air",
    "Light breeze",
    "Gentle breeze",
    "Moderate",
    "Fresh breeze",
    "Strong breeze",
    "Near gale",
    "Gale",
    "Strong gale",
    "Storm",
    "Violent storm",
    "Hurricane",
  ];
  return { force, label: labels[force] };
}
