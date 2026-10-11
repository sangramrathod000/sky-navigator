import { type Pt } from "./flightMath";

export interface FlightTrack {
  id: string;
  startTime: number;
  endTime: number;
  name: string;
  points: Pt[];
  distanceNm: number;
}

const STORAGE_KEY = "skyNav.tracks.v1";

function read(): FlightTrack[] {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as FlightTrack[];
  } catch {
    return [];
  }
}

function write(tracks: FlightTrack[]): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
  } catch {}
}

export function listTracks(): FlightTrack[] {
  return read().sort((a, b) => b.startTime - a.startTime); // Sort newest first
}

export function addTrack(track: FlightTrack): void {
  const current = read();
  // Avoid saving empty or single-point tracks
  if (!track.points || track.points.length < 2) return;
  
  write([...current, track]);
}

export function deleteTrack(id: string): void {
  const current = read();
  write(current.filter((t) => t.id !== id));
}

export function renameTrack(id: string, newName: string): void {
  const current = read();
  write(current.map((t) => (t.id === id ? { ...t, name: newName } : t)));
}

export function clearTracks(): void {
  write([]);
}

