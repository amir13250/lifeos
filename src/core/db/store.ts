import { idbDelete, idbGet, idbGetAll, idbPut, openDB, txDone } from "./idb";
import { runDataMigrations } from "./migrations";
import { COLS, type ColName, type Data, type Entities, type Meta, type Rec } from "./types";
import { uid } from "../lib/utils";

export type Raw = Rec<Record<string, unknown>>;
export interface ConflictItem {
  key: string;
  col: ColName;
  id: string;
  remote: { rev: number; payload: Record<string, unknown>; deleted: boolean; updatedAt: string; deviceId: string };
  detectedAt: string;
}

const nowIso = () => new Date().toISOString();
const EMPTY: never[] = [];

/**
 * Ù„Ø§ÛŒÙ‡Ù” Ø°Ø®ÛŒØ±Ù‡â€ŒØ³Ø§Ø²ÛŒ Ù…Ø­Ù„ÛŒ: IndexedDB + Ú©Ø´ Ø­Ø§ÙØ¸Ù‡â€ŒØ§ÛŒ.
 * Ù‡Ø± Ù†ÙˆØ´ØªÙ† Ø§Ø¨ØªØ¯Ø§ Ø¯Ø± IndexedDB Ù…Ø§Ù†Ø¯Ú¯Ø§Ø± Ù…ÛŒâ€ŒØ´ÙˆØ¯ Ùˆ Ø³Ù¾Ø³ Ú©Ø´ Ø¨Ù‡â€ŒØ±ÙˆØ² Ù…ÛŒâ€ŒØ´ÙˆØ¯.
 * Ù‡ÛŒÚ† Ø§Ø±ØªØ¨Ø§Ø·ÛŒ Ø¨Ø§ Ø´Ø¨Ú©Ù‡ Ù†Ø¯Ø§Ø±Ø¯Ø› Ù‡Ù…Ú¯Ø§Ù…â€ŒØ³Ø§Ø²ÛŒ ÙÙ‚Ø· Ø¨Ø§ Ø¯Ø±Ø®ÙˆØ§Ø³Øª ØµØ±ÛŒØ­ Ú©Ø§Ø±Ø¨Ø± Ø§Ù†Ø¬Ø§Ù… Ù…ÛŒâ€ŒØ´ÙˆØ¯.
 */
export class Store {
  db!: IDBDatabase;
  ready = false;
  deviceId = "";
  rev = 0;
  private raw = {} as Record<ColName, Map<string, Raw>>;
  private vis = {} as Record<ColName, Raw[]>;
  data = {} as Data;
  conflicts: ConflictItem[] = [];
  private listeners = new Set<() => void>();
  private initP?: Promise<void>;

  constructor(private dbName = "lifeos-v2", private factory?: IDBFactory) {
    for (const c of COLS) {
      this.raw[c] = new Map();
      this.vis[c] = [];
    }
    this.data = { ...(this.vis as unknown as Data) };
  }

  init(): Promise<void> {
    return (this.initP ||= this.doInit());
  }
  private async doInit() {
    this.db = await openDB(this.dbName, this.factory);
    await runDataMigrations(this.db);
    for (const c of COLS) {
      const rows = await idbGetAll<Raw>(this.db, c);
      this.raw[c] = new Map(rows.map((r) => [r.id, r]));
      this.rebuild(c);
    }
    this.conflicts = await idbGetAll<ConflictItem>(this.db, "conflicts");
    let id = await this.getMeta<string>("deviceId");
    if (!id) {
      id = uid();
      await this.setMeta("deviceId", id);
    }
    this.deviceId = id;
    this.ready = true;
    this.emit();
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  private emit() {
    this.data = { ...(this.vis as unknown as Data) };
    this.rev++;
    this.listeners.forEach((l) => l());
  }
  private rebuild(c: ColName) {
    this.vis[c] = Array.from(this.raw[c].values())
      .filter((r) => !r.deleted)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }

  col<K extends ColName>(c: K): Rec<Entities[K]>[] {
    return (this.ready ? this.vis[c] : EMPTY) as unknown as Rec<Entities[K]>[];
  }
  get<K extends ColName>(c: K, id: string): Rec<Entities[K]> | undefined {
    const r = this.raw[c].get(id);
    return r && !r.deleted ? (r as unknown as Rec<Entities[K]>) : undefined;
  }

  private async persist(c: ColName, rec: Raw) {
    await idbPut(this.db, c, rec);
    this.raw[c].set(rec.id, rec);
    this.rebuild(c);
    this.emit();
  }

  async create<K extends ColName>(c: K, data: Entities[K], id?: string): Promise<Rec<Entities[K]>> {
    if (id && this.raw[c].has(id)) return this.upsert(c, id, data);
    const now = nowIso();
    const rec = { ...(data as object), id: id ?? uid(), createdAt: now, updatedAt: now, deviceId: this.deviceId, version: 1, remoteRev: 0, dirty: true } as Raw;
    await this.persist(c, rec);
    return rec as unknown as Rec<Entities[K]>;
  }
  async update<K extends ColName>(c: K, id: string, patch: Partial<Entities[K]>): Promise<Rec<Entities[K]>> {
    const old = this.raw[c].get(id);
    if (!old) throw new Error("Ø±Ú©ÙˆØ±Ø¯ Ù¾ÛŒØ¯Ø§ Ù†Ø´Ø¯");
    const rec = { ...old, ...(patch as object), id, createdAt: old.createdAt, updatedAt: nowIso(), deviceId: this.deviceId, version: old.version + 1, dirty: true, deleted: undefined } as Raw;
    await this.persist(c, rec);
    return rec as unknown as Rec<Entities[K]>;
  }
  async upsert<K extends ColName>(c: K, id: string, data: Entities[K]) {
    return this.raw[c].has(id) ? this.update(c, id, data as Partial<Entities[K]>) : this.create(c, data, id);
  }
  /** Ø­Ø°Ù Ù†Ø±Ù… (Ø¨Ø±Ø§ÛŒ Ø§Ù†ØªØ´Ø§Ø± Ø­Ø°Ù Ø¯Ø± Ù‡Ù…Ú¯Ø§Ù…â€ŒØ³Ø§Ø²ÛŒ). Ø±Ú©ÙˆØ±Ø¯ÛŒ Ú©Ù‡ Ù‡Ø±Ú¯Ø² Ø¨Ù‡ Ø§Ø¨Ø± Ù†Ø±Ø³ÛŒØ¯Ù‡ Ú©Ø§Ù…Ù„Ø§Ù‹ Ù¾Ø§Ú© Ù…ÛŒâ€ŒØ´ÙˆØ¯. */
  async remove(c: ColName, id: string) {
    const old = this.raw[c].get(id);
    if (!old) return;
    if (old.remoteRev === 0) {
      await idbDelete(this.db, c, id);
      this.raw[c].delete(id);
      this.rebuild(c);
      this.emit();
      return;
    }
    await this.persist(c, { ...old, deleted: true, updatedAt: nowIso(), version: old.version + 1, dirty: true, deviceId: this.deviceId });
  }

  // ---------- Ø¯Ø³ØªØ±Ø³ÛŒ Ø®Ø§Ù… Ø¨Ø±Ø§ÛŒ Ù‡Ù…Ú¯Ø§Ù…â€ŒØ³Ø§Ø²ÛŒ/Ù¾Ø´ØªÛŒØ¨Ø§Ù† ----------
  rawAll(): { col: ColName; rec: Raw }[] {
    const out: { col: ColName; rec: Raw }[] = [];
    for (const c of COLS) for (const rec of this.raw[c].values()) out.push({ col: c, rec });
    return out;
  }
  getRaw(c: ColName, id: string): Raw | undefined {
    return this.raw[c].get(id);
  }
  async putRaw(c: ColName, rec: Raw) {
    await this.persist(c, rec);
  }
  pendingCount(): number {
    let n = 0;
    for (const c of COLS) for (const r of this.raw[c].values()) if (r.dirty && !r.conflict) n++;
    return n;
  }
  snapshotRaw(): Record<ColName, Raw[]> {
    const out = {} as Record<ColName, Raw[]>;
    for (const c of COLS) out[c] = Array.from(this.raw[c].values());
    return out;
  }
  /** Ø¬Ø§ÛŒÚ¯Ø²ÛŒÙ†ÛŒ Ø§ØªÙ…ÛŒÚ© ØªÙ…Ø§Ù… Ø¯Ø§Ø¯Ù‡â€ŒÙ‡Ø§ (Ø¨Ø±Ø§ÛŒ Ø¨Ø§Ø²ÛŒØ§Ø¨ÛŒ). Ø¯Ø± ØµÙˆØ±Øª Ø®Ø·Ø§ Ù‡ÛŒÚ† ØªØºÛŒÛŒØ±ÛŒ Ø§Ø¹Ù…Ø§Ù„ Ù†Ù…ÛŒâ€ŒØ´ÙˆØ¯. */
  async replaceAll(next: Record<ColName, Raw[]>) {
    const tx = this.db.transaction([...COLS], "readwrite");
    for (const c of COLS) {
      const st = tx.objectStore(c);
      st.clear();
      for (const r of next[c] ?? []) st.put(r);
    }
    await txDone(tx);
    for (const c of COLS) {
      this.raw[c] = new Map((next[c] ?? []).map((r) => [r.id, r]));
      this.rebuild(c);
    }
    this.emit();
  }

  async getMeta<T>(key: string): Promise<T | undefined> {
    return (await idbGet<{ key: string; value: T }>(this.db, "meta", key))?.value;
  }
  async setMeta(key: string, value: unknown) {
    await idbPut(this.db, "meta", { key, value });
  }
  async putSnapshot(key: string, value: unknown) {
    await idbPut(this.db, "snapshots", { key, createdAt: nowIso(), value });
  }
  async getSnapshot<T>(key: string) {
    return idbGet<{ key: string; createdAt: string; value: T }>(this.db, "snapshots", key);
  }

  // ---------- ØªØ¹Ø§Ø±Ø¶â€ŒÙ‡Ø§ ----------
  async putConflict(c: ConflictItem) {
    await idbPut(this.db, "conflicts", c);
    this.conflicts = [...this.conflicts.filter((x) => x.key !== c.key), c];
    this.emit();
  }
  async delConflict(key: string) {
    await idbDelete(this.db, "conflicts", key);
    this.conflicts = this.conflicts.filter((x) => x.key !== key);
    this.emit();
  }
}

export const store = new Store();
export type { Meta };
export { EMPTY };

