"use client";

/**
 * Keeps the uploaded CV PDF in the browser (IndexedDB), never on our server.
 * At send time the browser reads it and passes it along once, for the attachment.
 * New device or cleared storage = no file, and the UI asks to re-attach.
 */

const DB_NAME = "commonground";
const STORE = "files";
const KEY = "cv";

export interface StoredCv {
  name: string;
  type: string;
  size: number;
  data: ArrayBuffer;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCv(file: File): Promise<void> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return;
  const cv: StoredCv = {
    name: file.name,
    type: "application/pdf",
    size: file.size,
    data: await file.arrayBuffer(),
    savedAt: new Date().toISOString(),
  };
  await tx("readwrite", (s) => s.put(cv, KEY));
}

export async function loadCv(): Promise<StoredCv | null> {
  try {
    return (await tx<StoredCv | undefined>("readonly", (s) => s.get(KEY))) ?? null;
  } catch {
    return null;
  }
}

export async function clearCv(): Promise<void> {
  await tx("readwrite", (s) => s.delete(KEY)).catch(() => undefined);
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
