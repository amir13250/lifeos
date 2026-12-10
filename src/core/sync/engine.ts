import type { ConflictItem, Raw, Store } from "../db/store";
import type { ColName } from "../db/types";

/**
 * موتور همگام‌سازی دستی دوطرفه.
 *
 * اصول:
 *  - فقط با فراخوانی صریح runSync (دکمهٔ «همگام‌سازی») اجرا می‌شود؛ هیچ تایمر، شنونده‌ی شبکه یا onSnapshot وجود ندارد.
 *  - هر رکورد دارای remoteRev است: آخرین نسخهٔ ابری که این دستگاه از آن خبر دارد.
 *  - ارسال با «شرط نسخه» انجام می‌شود (compare-and-set در تراکنش Firestore)؛ بنابراین بازنویسی خاموش غیرممکن است.
 *  - اگر رکورد هم محلی تغییر کرده و هم نسخهٔ ابری جلوتر رفته باشد → تعارض: هر دو نسخه نگه داشته می‌شود و کاربر تصمیم می‌گیرد.
 */

export interface RemoteDoc {
  col: ColName;
  id: string;
  rev: number;
  payload: Record<string, unknown>;
  deleted: boolean;
  updatedAt: string;
  deviceId: string;
  serverTime: number;
}
export interface PushDoc {
  col: ColName;
  id: string;
  payload: Record<string, unknown>;
  deleted: boolean;
  updatedAt: string;
  deviceId: string;
}
export interface RemoteRepo {
  pull(sinceMs: number | null): Promise<RemoteDoc[]>;
  push(doc: PushDoc, expectedRev: number): Promise<{ ok: true; rev: number } | { ok: false; remote: RemoteDoc | null }>;
  fetch(keys: { col: ColName; id: string }[]): Promise<RemoteDoc[]>;
}

export type SyncStage = "idle" | "pull" | "check" | "merge" | "push" | "conflicts" | "verify" | "done" | "error";
export interface SyncProgress {
  stage: SyncStage;
  percent: number;
  message: string;
}
export interface SyncResult {
  startedAt: string;
  finishedAt: string;
  received: number;
  applied: number;
  unchanged: number;
  pushed: number;
  conflicts: number;
  verified: boolean;
  verifiedCount: number;
  failed: { key: string; error: string }[];
}

export const PULL_OVERLAP_MS = 120_000;
export const MAX_DOC_BYTES = 900_000;

export function toPayload(rec: Raw): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { dirty, conflict, remoteRev, ...rest } = rec;
  return JSON.parse(JSON.stringify(rest));
}

export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(o[k])).join(",") + "}";
  }
  return JSON.stringify(v);
}

const VOLATILE = ["updatedAt", "createdAt", "deviceId", "version"];
/** محتوای معنایی رکورد (بدون فراداده‌ی زمانی) برای تشخیص «دو نسخهٔ یکسان» */
export function contentOf(p: Record<string, unknown>): string {
  const c: Record<string, unknown> = { ...p, deleted: !!p.deleted };
  for (const k of VOLATILE) delete c[k];
  return stableStringify(c);
}

export type Decision = "apply" | "skip" | "adopt" | "conflict";
export function decide(local: Raw | undefined, remote: Pick<RemoteDoc, "rev" | "payload">): Decision {
  if (!local) return "apply";
  if (remote.rev <= local.remoteRev) return "skip";
  if (!local.dirty) return "apply";
  if (contentOf(toPayload(local)) === contentOf(remote.payload)) return "adopt";
  return "conflict";
}

const keyOf = (col: string, id: string) => `${col}__${id}`;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function markConflict(store: Store, local: Raw, col: ColName, remote: Pick<RemoteDoc, "rev" | "payload" | "deleted" | "updatedAt" | "deviceId">) {
  const key = keyOf(col, local.id);
  const isNew = !store.conflicts.some((c) => c.key === key);
  if (!local.conflict) await store.putRaw(col, { ...local, conflict: true });
  await store.putConflict({
    key,
    col,
    id: local.id,
    remote: { rev: remote.rev, payload: remote.payload, deleted: remote.deleted, updatedAt: remote.updatedAt, deviceId: remote.deviceId },
    detectedAt: new Date().toISOString(),
  });
  return isNew;
}

export async function runSync(store: Store, remote: RemoteRepo, onProgress: (p: SyncProgress) => void = () => {}): Promise<SyncResult> {
  const res: SyncResult = { startedAt: new Date().toISOString(), finishedAt: "", received: 0, applied: 0, unchanged: 0, pushed: 0, conflicts: 0, verified: true, verifiedCount: 0, failed: [] };
  const report = (stage: SyncStage, percent: number, message: string) => onProgress({ stage, percent, message });

  // ۱) دریافت
  report("pull", 5, "دریافت اطلاعات جدید از ابر…");
  const cursor = await store.getMeta<number>("syncCursor");
  const docs = await remote.pull(cursor == null ? null : cursor - PULL_OVERLAP_MS);
  res.received = docs.length;
  let maxServer = cursor ?? 0;
  for (const d of docs) maxServer = Math.max(maxServer, d.serverTime);

  // ۲) بررسی تغییرات محلی
  report("check", 20, `بررسی تغییرات محلی (${store.pendingCount()} مورد)…`);

  // ۳) ادغام
  report("merge", 30, "ادغام داده‌ها…");
  let i = 0;
  for (const d of docs) {
    const local = store.getRaw(d.col, d.id);
    const dec = decide(local, d);
    if (dec === "apply") {
      await store.putRaw(d.col, { ...(d.payload as object), id: d.id, remoteRev: d.rev, dirty: false, conflict: undefined } as Raw);
      res.applied++;
    } else if (dec === "adopt" && local) {
      await store.putRaw(d.col, { ...local, remoteRev: d.rev, dirty: false, conflict: undefined });
      await store.delConflict(keyOf(d.col, d.id));
      res.unchanged++;
    } else if (dec === "conflict" && local) {
      if (await markConflict(store, local, d.col, d)) res.conflicts++;
    } else res.unchanged++;
    if (++i % 50 === 0) report("merge", 30 + Math.round((i / docs.length) * 20), `ادغام داده‌ها (${i}/${docs.length})…`);
  }

  // ۴) ارسال
  const queue = store.rawAll().filter((x) => x.rec.dirty && !x.rec.conflict);
  report("push", 55, `ارسال ${queue.length} تغییر محلی…`);
  const pushedKeys: { col: ColName; id: string; rev: number; content: string }[] = [];
  for (let s = 0; s < queue.length; s += 8) {
    const chunk = queue.slice(s, s + 8);
    await Promise.all(
      chunk.map(async ({ col, rec }) => {
        const key = keyOf(col, rec.id);
        try {
          const payload = toPayload(rec);
          if (JSON.stringify(payload).length > MAX_DOC_BYTES) throw new Error("حجم رکورد (فایل/تصویر پیوست) از حد مجاز ابر بیشتر است");
          const r = await remote.push({ col, id: rec.id, payload, deleted: !!rec.deleted, updatedAt: rec.updatedAt, deviceId: rec.deviceId }, rec.remoteRev);
          const cur = store.getRaw(col, rec.id) ?? rec;
          if (r.ok) {
            // اگر کاربر هم‌زمان رکورد را ویرایش کرده، dirty باقی می‌ماند
            await store.putRaw(col, { ...cur, remoteRev: r.rev, dirty: cur.version !== rec.version });
            pushedKeys.push({ col, id: rec.id, rev: r.rev, content: contentOf(payload) });
            res.pushed++;
          } else if (r.remote) {
            const dec = decide(cur, r.remote);
            if (dec === "adopt") await store.putRaw(col, { ...cur, remoteRev: r.remote.rev, dirty: false, conflict: undefined });
            else if (dec === "conflict") {
              if (await markConflict(store, cur, col, r.remote)) res.conflicts++;
            } else res.failed.push({ key, error: "ناهماهنگی نسخه؛ دوباره همگام‌سازی کنید" });
          } else res.failed.push({ key, error: "رکورد ابری یافت نشد" });
        } catch (e) {
          res.failed.push({ key, error: errMsg(e) });
        }
      }),
    );
    report("push", 55 + Math.round(((s + chunk.length) / Math.max(1, queue.length)) * 25), `ارسال تغییرات (${Math.min(s + 8, queue.length)}/${queue.length})…`);
  }

  // ۵) تعارض‌ها
  report("conflicts", 85, `بررسی تعارض‌ها (${store.conflicts.length} مورد)…`);

  // ۶) تأیید صحت
  report("verify", 90, "تأیید صحت داده‌های ارسال‌شده…");
  if (pushedKeys.length) {
    const sample = pushedKeys.slice(0, 300);
    const back = await remote.fetch(sample.map((k) => ({ col: k.col, id: k.id })));
    const map = new Map(back.map((b) => [keyOf(b.col, b.id), b]));
    for (const k of sample) {
      const b = map.get(keyOf(k.col, k.id));
      if (!b) { res.verified = false; res.failed.push({ key: keyOf(k.col, k.id), error: "پس از ارسال در ابر یافت نشد" }); continue; }
      if (b.rev < k.rev || (b.rev === k.rev && contentOf(b.payload) !== k.content)) { res.verified = false; res.failed.push({ key: keyOf(k.col, k.id), error: "عدم تطابق پس از ارسال" }); continue; }
      res.verifiedCount++;
    }
  }

  await store.setMeta("syncCursor", maxServer);
  res.finishedAt = new Date().toISOString();
  await store.setMeta("lastSync", res);
  report("done", 100, "همگام‌سازی کامل شد");
  return res;
}

// ---------- حل تعارض ----------
export type ConflictChoice = "local" | "remote" | "merge";

/** فیلدهایی که بین دو نسخه تفاوت دارند (بدون فراداده) */
export function diffFields(local: Raw | undefined, remote: Record<string, unknown>): { key: string; local: unknown; remote: unknown }[] {
  const l = local ? toPayload(local) : {};
  const skip = new Set([...VOLATILE, "id"]);
  const keys = Array.from(new Set([...Object.keys(l), ...Object.keys(remote)])).filter((k) => !skip.has(k));
  return keys
    .filter((k) => stableStringify(l[k] ?? null) !== stableStringify(remote[k] ?? null))
    .map((k) => ({ key: k, local: l[k], remote: remote[k] }));
}

export async function resolveConflict(store: Store, item: ConflictItem, choice: ConflictChoice, picks: Record<string, "local" | "remote"> = {}) {
  const local = store.getRaw(item.col, item.id);
  const now = new Date().toISOString();
  if (local) await store.putSnapshot(`conflict-${item.key}-${now}`, local); // نسخهٔ محلی قبل از حل تعارض نگه داشته می‌شود
  if (choice === "remote" || !local) {
    await store.putRaw(item.col, { ...(item.remote.payload as object), id: item.id, remoteRev: item.remote.rev, dirty: false, conflict: undefined } as Raw);
  } else if (choice === "local") {
    await store.putRaw(item.col, { ...local, remoteRev: item.remote.rev, dirty: true, conflict: undefined, version: Math.max(local.version, Number(item.remote.payload.version) || 0) + 1, updatedAt: now });
  } else {
    const l = toPayload(local);
    const merged: Record<string, unknown> = { ...item.remote.payload };
    for (const d of diffFields(local, item.remote.payload)) {
      if (picks[d.key] === "local") {
        if (l[d.key] === undefined) delete merged[d.key];
        else merged[d.key] = l[d.key];
      }
    }
    await store.putRaw(item.col, { ...(merged as object), id: item.id, createdAt: local.createdAt, deviceId: local.deviceId, remoteRev: item.remote.rev, dirty: true, conflict: undefined, version: Math.max(local.version, Number(item.remote.payload.version) || 0) + 1, updatedAt: now } as Raw);
  }
  await store.delConflict(item.key);
}
