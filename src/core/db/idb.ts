import { COLS } from "./types";

export const DB_NAME = "lifeos-v2";
export const SYSTEM_STORES = ["meta", "conflicts", "snapshots"] as const;

/**
 * Ù…Ù‡Ø§Ø¬Ø±Øªâ€ŒÙ‡Ø§ÛŒ Ø³Ø§Ø®ØªØ§Ø±ÛŒ IndexedDB (Ù†Ø³Ø®Ù‡â€ŒØ¨Ù†Ø¯ÛŒâ€ŒØ´Ø¯Ù‡).
 * Ù‚Ø§Ù†ÙˆÙ†: Ù‡Ø±Ú¯Ø² store ÛŒØ§ Ø¯Ø§Ø¯Ù‡â€ŒØ§ÛŒ Ø­Ø°Ù Ù†Ù…ÛŒâ€ŒØ´ÙˆØ¯Ø› ÙÙ‚Ø· Ø§ÙØ²ÙˆØ¯Ù†. Ù‡Ø± Ù…Ø±Ø­Ù„Ù‡ Ø¨Ø§ÛŒØ¯ idempotent Ø¨Ø§Ø´Ø¯.
 */
export interface StructMigration {
  version: number;
  description: string;
  up: (db: IDBDatabase, tx: IDBTransaction) => void;
}

function ensureStore(db: IDBDatabase, name: string, keyPath: string) {
  if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
}

export const STRUCT_MIGRATIONS: StructMigration[] = [
  {
    version: 1,
    description: "Ø§ÛŒØ¬Ø§Ø¯ ÙØ±ÙˆØ´Ú¯Ø§Ù‡â€ŒÙ‡Ø§ÛŒ Ø§ØµÙ„ÛŒ Ø¯Ø§Ø¯Ù‡ØŒ Ù…ØªØ§Ø¯ÛŒØªØ§ØŒ ØªØ¹Ø§Ø±Ø¶â€ŒÙ‡Ø§ Ùˆ Ø§Ø³Ù†Ù¾â€ŒØ´Ø§Øªâ€ŒÙ‡Ø§",
    up(db) {
      for (const c of COLS) ensureStore(db, c, "id");
      ensureStore(db, "meta", "key");
      ensureStore(db, "conflicts", "key");
      ensureStore(db, "snapshots", "key");
    },
  },
];
export const DB_VERSION = STRUCT_MIGRATIONS[STRUCT_MIGRATIONS.length - 1].version;

export function openDB(name = DB_NAME, factory?: IDBFactory, migrations = STRUCT_MIGRATIONS): Promise<IDBDatabase> {
  const f = factory ?? (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  if (!f) return Promise.reject(new Error("IndexedDB Ø¯Ø± Ø§ÛŒÙ† Ù…Ø±ÙˆØ±Ú¯Ø± Ø¯Ø± Ø¯Ø³ØªØ±Ø³ Ù†ÛŒØ³Øª"));
  const version = migrations[migrations.length - 1].version;
  return new Promise((resolve, reject) => {
    const req = f.open(name, version);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const tx = req.transaction!;
      for (const m of migrations) if (m.version > ev.oldVersion) m.up(db, tx);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error("Ø¨Ø§Ø² Ú©Ø±Ø¯Ù† Ù¾Ø§ÛŒÚ¯Ø§Ù‡ Ø¯Ø§Ø¯Ù‡ Ù†Ø§Ù…ÙˆÙÙ‚ Ø¨ÙˆØ¯"));
    req.onblocked = () => reject(new Error("Ù¾Ø§ÛŒÚ¯Ø§Ù‡ Ø¯Ø§Ø¯Ù‡ ØªÙˆØ³Ø· ØªØ¨ Ø¯ÛŒÚ¯Ø±ÛŒ Ù‚ÙÙ„ Ø´Ø¯Ù‡ Ø§Ø³Øª"));
  });
}

export function reqP<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error ?? new Error("ØªØ±Ø§Ú©Ù†Ø´ Ù¾Ø§ÛŒÚ¯Ø§Ù‡ Ø¯Ø§Ø¯Ù‡ Ù„ØºÙˆ Ø´Ø¯"));
  });
}

export const idbGetAll = <T>(db: IDBDatabase, store: string): Promise<T[]> => reqP(db.transaction(store, "readonly").objectStore(store).getAll() as IDBRequest<T[]>);
export const idbGet = <T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> => reqP(db.transaction(store, "readonly").objectStore(store).get(key) as IDBRequest<T | undefined>);
export async function idbPut(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).put(value);
  await txDone(tx);
}
export async function idbDelete(db: IDBDatabase, store: string, key: string): Promise<void> {
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).delete(key);
  await txDone(tx);
}

