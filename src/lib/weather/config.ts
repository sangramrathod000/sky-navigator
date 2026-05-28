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
  city?: string;
  elevation?: number; // ft AMSL
  runways?: string[];
  terminals?: string[];
}

export const AVIATION_STATIONS: AirportRef[] = [
  { icao: "VIDP", name: "Delhi IGI", city: "Delhi", lat: 28.5562, lon: 77.1, elevation: 777, runways: ["10/28", "11R/29L", "11L/29R"], terminals: ["T1", "T2", "T3"] },
  { icao: "VABB", name: "Mumbai CSIA", city: "Mumbai", lat: 19.0896, lon: 72.8656, elevation: 39, runways: ["09/27", "14/32"], terminals: ["T1", "T2"] },
  { icao: "VOMM", name: "Chennai", city: "Chennai", lat: 12.99, lon: 80.1693, elevation: 52, runways: ["07/25", "12/30"], terminals: ["T1", "T2", "T3", "T4"] },
  { icao: "VECC", name: "Kolkata NSCBI", city: "Kolkata", lat: 22.6546, lon: 88.4467, elevation: 17, runways: ["01L/19R", "01R/19L"], terminals: ["Integrated"] },
  { icao: "VOBL", name: "Bangalore Kempegowda", city: "Bangalore", lat: 13.1986, lon: 77.7066, elevation: 3000, runways: ["09L/27R", "09R/27L"], terminals: ["T1", "T2"] },
  { icao: "VOHS", name: "Hyderabad Shamshabad", city: "Hyderabad", lat: 17.2403, lon: 78.4294, elevation: 2024, runways: ["09L/27R", "09R/27L"], terminals: ["Integrated"] },
  { icao: "VAAH", name: "Ahmedabad SVPI", city: "Ahmedabad", lat: 23.0772, lon: 72.6347, elevation: 189, runways: ["05/23"], terminals: ["T1", "T2"] },
  { icao: "VOCI", name: "Kochi CIAL", city: "Kochi", lat: 10.152, lon: 76.4019, elevation: 30, runways: ["09/27"], terminals: ["T1", "T2", "T3"] },
  { icao: "VOTV", name: "Trivandrum", city: "Thiruvananthapuram", lat: 8.4821, lon: 76.92, elevation: 15, runways: ["14/32"], terminals: ["T1", "T2"] },
  { icao: "VAPO", name: "Pune", city: "Pune", lat: 18.5821, lon: 73.9197, elevation: 1942, runways: ["10/28"], terminals: ["Integrated"] },
  { icao: "VEGT", name: "Guwahati LGBI", city: "Guwahati", lat: 26.1061, lon: 91.5859, elevation: 162, runways: ["02/20"], terminals: ["Integrated"] },
  { icao: "VEBS", name: "Bhubaneswar", city: "Bhubaneswar", lat: 20.2444, lon: 85.8178, elevation: 138, runways: ["14/32"], terminals: ["T1", "T2"] },
  { icao: "VOTR", name: "Tiruchirappalli", city: "Trichy", lat: 10.7654, lon: 78.7097, elevation: 288, runways: ["09/27"], terminals: ["Integrated"] },
  { icao: "VIJP", name: "Jaipur", city: "Jaipur", lat: 26.8242, lon: 75.8122, elevation: 1263, runways: ["09/27"], terminals: ["T1", "T2"] },
  { icao: "VILK", name: "Lucknow CCS", city: "Lucknow", lat: 26.7606, lon: 80.8893, elevation: 410, runways: ["09/27"], terminals: ["T1", "T2"] },
  { icao: "VOML", name: "Mangalore", city: "Mangalore", lat: 12.9613, lon: 74.89, elevation: 337, runways: ["09/27"], terminals: ["Integrated"] },
  { icao: "VEPT", name: "Patna JP", city: "Patna", lat: 25.591, lon: 85.088, elevation: 170, runways: ["07/25"], terminals: ["Integrated"] },
  { icao: "VANP", name: "Nagpur BAB", city: "Nagpur", lat: 21.0922, lon: 79.0472, elevation: 1033, runways: ["14/32"], terminals: ["Integrated"] },
  { icao: "VIAR", name: "Amritsar SGRDJI", city: "Amritsar", lat: 31.7096, lon: 74.7973, elevation: 756, runways: ["16/34"], terminals: ["Integrated"] },
  { icao: "VOGO", name: "Goa Dabolim", city: "Goa", lat: 15.3808, lon: 73.8314, elevation: 150, runways: ["08/26"], terminals: ["Integrated"] },
  { icao: "VEPB", name: "Port Blair VSI", city: "Port Blair", lat: 11.6412, lon: 92.7297, elevation: 14, runways: ["04/22"], terminals: ["Integrated"] },
  { icao: "VISR", name: "Srinagar SXR", city: "Srinagar", lat: 33.9871, lon: 74.7742, elevation: 5429, runways: ["13/31"], terminals: ["Integrated"] },
  { icao: "VILD", name: "Ludhiana", city: "Ludhiana", lat: 30.8547, lon: 75.9526, elevation: 833, runways: ["10/28"], terminals: ["Integrated"] },
];

export interface WaypointRef {
  ident: string;
  name: string;
  type: "VOR" | "FIX" | "NDB";
  lat: number;
  lon: number;
}

// Major Indian airway waypoints / VORs
export const INDIA_WAYPOINTS: WaypointRef[] = [
  { ident: "DPN", name: "Delhi VOR", type: "VOR", lat: 28.5662, lon: 77.1031 },
  { ident: "BBB", name: "Mumbai VOR", type: "VOR", lat: 19.0887, lon: 72.8679 },
  { ident: "MMV", name: "Chennai VOR", type: "VOR", lat: 12.9942, lon: 80.1803 },
  { ident: "CEA", name: "Kolkata VOR", type: "VOR", lat: 22.6541, lon: 88.4475 },
  { ident: "BIA", name: "Bangalore VOR", type: "VOR", lat: 13.2031, lon: 77.7064 },
  { ident: "HYD", name: "Hyderabad VOR", type: "VOR", lat: 17.2511, lon: 78.4292 },
  { ident: "AAE", name: "Ahmedabad VOR", type: "VOR", lat: 23.0769, lon: 72.6342 },
  { ident: "NAG", name: "Nagpur VOR", type: "VOR", lat: 21.0922, lon: 79.0472 },
  { ident: "GOI", name: "Goa VOR", type: "VOR", lat: 15.3808, lon: 73.8314 },
  { ident: "BHO", name: "Bhopal VOR", type: "VOR", lat: 23.2875, lon: 77.3374 },
  { ident: "TULNA", name: "TULNA FIX", type: "FIX", lat: 23.0, lon: 75.0 },
  { ident: "PARAR", name: "PARAR FIX", type: "FIX", lat: 20.5, lon: 80.0 },
  { ident: "ASLUM", name: "ASLUM FIX", type: "FIX", lat: 16.0, lon: 76.0 },
  { ident: "RIXEN", name: "RIXEN FIX", type: "FIX", lat: 26.0, lon: 82.0 },
  { ident: "ELGAL", name: "ELGAL FIX", type: "FIX", lat: 11.5, lon: 79.5 },
  { ident: "GUNIP", name: "GUNIP FIX", type: "FIX", lat: 18.5, lon: 73.5 },
];

export interface HelipadRef {
  name: string;
  city: string;
  lat: number;
  lon: number;
}

export const INDIA_HELIPADS: HelipadRef[] = [
  { name: "Juhu Aerodrome (HLP)", city: "Mumbai", lat: 19.0975, lon: 72.8347 },
  { name: "AIIMS Helipad", city: "Delhi", lat: 28.5672, lon: 77.2100 },
  { name: "Rashtrapati Bhavan", city: "Delhi", lat: 28.6143, lon: 77.1996 },
  { name: "Mantralaya Helipad", city: "Mumbai", lat: 18.9252, lon: 72.8328 },
  { name: "Bandra Kurla Complex", city: "Mumbai", lat: 19.0686, lon: 72.8688 },
  { name: "HAL Old Airport", city: "Bangalore", lat: 12.9499, lon: 77.6681 },
  { name: "Begumpet Helipad", city: "Hyderabad", lat: 17.4531, lon: 78.4673 },
  { name: "Race Course Helipad", city: "Chennai", lat: 13.0640, lon: 80.2300 },
  { name: "Behala Flying Club", city: "Kolkata", lat: 22.5009, lon: 88.3147 },
  { name: "Kedarnath Helipad", city: "Kedarnath", lat: 30.7350, lon: 79.0670 },
  { name: "Vaishno Devi (Sanjichhat)", city: "Katra", lat: 33.0530, lon: 74.9450 },
  { name: "Tirupati Helipad", city: "Tirumala", lat: 13.6750, lon: 79.3500 },
  { name: "Pawan Hans Rohini", city: "Delhi", lat: 28.7400, lon: 77.0700 },
  { name: "Sahar Helipad", city: "Mumbai", lat: 19.1100, lon: 72.8650 },
  { name: "ONGC Sagar Samrat", city: "Mumbai High", lat: 19.4500, lon: 71.4500 },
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
