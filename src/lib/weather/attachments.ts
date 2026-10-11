/**
 * Local attachments (approach plates, photos, PDFs) keyed by airport ICAO
 * or flight-plan waypoint id. Stored as data URLs in localStorage.
 *
 * Browser localStorage caps at ~5 MB per origin. We enforce a soft
 * per-app cap and refuse uploads that would exceed it.
 */

const STORAGE_KEY = "skyNav.attachments.v1";
const MAX_TOTAL_BYTES = 4_500_000; // ~4.5 MB cushion under the 5MB hard cap
const MAX_FILE_BYTES = 2_000_000; // ~2 MB per file for safety

export type AttachmentKind = "image" | "pdf";

export interface Attachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  mime: string;
  size: number; // raw bytes (pre-base64)
  dataUrl: string;
  addedAt: number;
  /** Optional pilot note */
  note?: string;
}

type Store = Record<string, Attachment[]>;

function read(): Store {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Store;
  } catch {
    return {};
  }
}

function write(store: Store) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function totalBytes(store: Store): number {
  let n = 0;
  for (const list of Object.values(store)) {
    for (const a of list) n += a.dataUrl.length;
  }
  return n;
}

export function listAllAttachments(): Record<string, Attachment[]> {
  return read();
}

export function listAttachments(key: string): Attachment[] {
  return read()[key] ?? [];
}

export function getAttachment(key: string, id: string): Attachment | undefined {
  return listAttachments(key).find((a) => a.id === id);
}

export class AttachmentError extends Error {}

export async function addAttachment(
  key: string,
  file: File,
  opts: { note?: string } = {},
): Promise<Attachment> {
  if (file.size > MAX_FILE_BYTES) {
    throw new AttachmentError(
      `File too large (${(file.size / 1_000_000).toFixed(1)} MB). Max ${(
        MAX_FILE_BYTES / 1_000_000
      ).toFixed(1)} MB per file.`,
    );
  }

  const kind: AttachmentKind | null = file.type.startsWith("image/")
    ? "image"
    : file.type === "application/pdf"
      ? "pdf"
      : null;
  if (!kind) {
    throw new AttachmentError(
      "Unsupported file type. Upload an image (PNG/JPG/WebP) or a PDF.",
    );
  }

  const dataUrl = await fileToDataUrl(file);

  const store = read();
  const existing = store[key] ?? [];
  const projected = totalBytes(store) + dataUrl.length;
  if (projected > MAX_TOTAL_BYTES) {
    throw new AttachmentError(
      `Storage full (~${(MAX_TOTAL_BYTES / 1_000_000).toFixed(
        1,
      )} MB cap). Remove some attachments first.`,
    );
  }

  const att: Attachment = {
    id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    kind,
    mime: file.type,
    size: file.size,
    dataUrl,
    addedAt: Date.now(),
    note: opts.note,
  };

  store[key] = [...existing, att];
  try {
    write(store);
  } catch (e) {
    throw new AttachmentError(
      "Could not save: browser local storage is full. Remove some attachments.",
    );
  }
  return att;
}

export function removeAttachment(key: string, id: string): void {
  const store = read();
  if (!store[key]) return;
  store[key] = store[key].filter((a) => a.id !== id);
  if (store[key].length === 0) delete store[key];
  write(store);
}

export function renameAttachment(key: string, id: string, name: string): void {
  const store = read();
  const list = store[key];
  if (!list) return;
  const i = list.findIndex((a) => a.id === id);
  if (i < 0) return;
  list[i] = { ...list[i], name };
  write(store);
}

export function getUsage(): { used: number; max: number; pct: number } {
  const used = totalBytes(read());
  return { used, max: MAX_TOTAL_BYTES, pct: Math.min(100, (used / MAX_TOTAL_BYTES) * 100) };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new AttachmentError("Could not read file."));
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });
}

/** Stable storage keys */
export const attachmentKeys = {
  airport: (icao: string) => `icao:${icao.toUpperCase()}`,
  waypoint: (idOrIdent: string) => `wp:${idOrIdent}`,
};
