import { APP_VERSION } from "./version";
import { migrateRecord, SCHEMA_VERSION } from "./db/migrations";
import type { Raw, Store } from "./db/store";
import { COLS, type ColName } from "./db/types";
import { contentOf, toPayload } from "./sync/engine";

export interface BackupFile {
  app: "LifeOS";
  format: 1;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  deviceId: string;
  counts: Record<string, number>;
  checksum: string;
  data: Record<string, Raw[]>;
}

export async function sha256(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const buf = await subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return "fnv-" + (h >>> 0).toString(16);
}

export async function createBackup(store: Store): Promise<BackupFile> {
  const data = store.snapshotRaw() as unknown as Record<string, Raw[]>;
  const counts: Record<string, number> = {};
  for (const c of COLS) counts[c] = data[c].filter((r) => !r.deleted).length;
  const checksum = await sha256(JSON.stringify(data));
  const file: BackupFile = { app: "LifeOS", format: 1, schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, createdAt: new Date().toISOString(), deviceId: store.deviceId, counts, checksum, data };
  await store.setMeta("lastBackup", { at: file.createdAt, counts });
  return file;
}

export function downloadText(text: string, filename: string, mime = "application/json") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export type BackupCheck = { ok: true; file: BackupFile; summary: { col: ColName; count: number }[]; warnings: string[] } | { ok: false; errors: string[] };

export async function validateBackup(input: unknown): Promise<BackupCheck> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const f = input as Partial<BackupFile> | null;
  if (!f || typeof f !== "object") return { ok: false, errors: ["فایل ساختار JSON معتبر ندارد"] };
  if (f.app !== "LifeOS") errors.push("این فایل پشتیبان LifeOS نیست");
  if (f.format !== 1) errors.push("قالب فایل پشتیبان پشتیبانی نمی‌شود");
  if (typeof f.schemaVersion !== "number") errors.push("نسخهٔ ساختار داده در فایل مشخص نیست");
  else if (f.schemaVersion > SCHEMA_VERSION) errors.push(`این پشتیبان با نسخهٔ جدیدتری از برنامه ساخته شده (ساختار ${f.schemaVersion}). ابتدا برنامه را به‌روزرسانی کنید.`);
  if (!f.data || typeof f.data !== "object") errors.push("بخش داده‌ها در فایل وجود ندارد");
  if (errors.length) return { ok: false, errors };

  const data = f.data as Record<string, unknown>;
  const summary: { col: ColName; count: number }[] = [];
  for (const c of COLS) {
    const rows = data[c];
    if (rows === undefined) { warnings.push(`مجموعهٔ «${c}» در فایل نیست`); continue; }
    if (!Array.isArray(rows)) { errors.push(`مجموعهٔ ${c} نامعتبر است`); continue; }
    const ids = new Set<string>();
    for (const r of rows as Raw[]) {
      if (!r || typeof r !== "object" || typeof r.id !== "string" || typeof r.createdAt !== "string" || typeof r.updatedAt !== "string") { errors.push(`رکورد نامعتبر در مجموعهٔ ${c}`); break; }
      if (ids.has(r.id)) { errors.push(`شناسهٔ تکراری در مجموعهٔ ${c}`); break; }
      ids.add(r.id);
    }
    summary.push({ col: c, count: (rows as Raw[]).filter((r) => !r.deleted).length });
  }
  for (const k of Object.keys(data)) if (!COLS.includes(k as ColName)) warnings.push(`مجموعهٔ ناشناخته «${k}» نادیده گرفته می‌شود`);
  if (errors.length) return { ok: false, errors };
  if (f.checksum) {
    const sum = await sha256(JSON.stringify(f.data));
    if (sum !== f.checksum) return { ok: false, errors: ["کنترل سلامت (checksum) ناموفق بود؛ فایل ناقص یا دستکاری شده است"] };
  } else warnings.push("فایل checksum ندارد؛ سلامت آن قابل تأیید نیست");
  return { ok: true, file: f as BackupFile, summary, warnings };
}

export function buildRestoreState(store: Store, file: BackupFile) {
  const local = store.snapshotRaw();
  const now = new Date().toISOString();
  const next = {} as Record<ColName, Raw[]>;
  let tombstoned = 0;
  let restored = 0;
  for (const c of COLS) {
    const incoming = ((file.data[c] as Raw[]) ?? []).map((r) => migrateRecord(c, r as unknown as Record<string, unknown>, file.schemaVersion) as unknown as Raw);
    const localMap = new Map(local[c].map((r) => [r.id, r]));
    const ids = new Set(incoming.map((r) => r.id));
    const out: Raw[] = [];
    for (const b of incoming) {
      const l = localMap.get(b.id);
      if (l && contentOf(toPayload(l)) === contentOf(toPayload(b))) { out.push(l); continue; }
      out.push({ ...b, remoteRev: l?.remoteRev ?? 0, dirty: true, conflict: undefined, version: Math.max(b.version || 1, l?.version ?? 0) + 1, updatedAt: now });
      restored++;
    }
    for (const l of local[c]) {
      if (ids.has(l.id)) continue;
      if (l.deleted) out.push(l);
      else if (l.remoteRev === 0) tombstoned++;
      else { out.push({ ...l, deleted: true, dirty: true, version: l.version + 1, updatedAt: now }); tombstoned++; }
    }
    next[c] = out;
  }
  return { next, restored, tombstoned };
}

/** بازیابی امن: اعتبارسنجی، اسنپ‌شات از وضعیت فعلی، سپس جایگزینی اتمیک */
export async function restoreBackup(store: Store, input: unknown) {
  const chk = await validateBackup(input);
  if (!chk.ok) throw new Error(chk.errors.join("؛ "));
  const { next, restored, tombstoned } = buildRestoreState(store, chk.file);
  await store.putSnapshot("preRestore", store.snapshotRaw());
  await store.replaceAll(next);
  return { restored, tombstoned };
}

export async function hasUndoRestore(store: Store) {
  return !!(await store.getSnapshot("preRestore"));
}
export async function undoRestore(store: Store) {
  const s = await store.getSnapshot<Record<ColName, Raw[]>>("preRestore");
  if (!s) throw new Error("نسخهٔ قبل از بازیابی وجود ندارد");
  await store.replaceAll(s.value);
}
