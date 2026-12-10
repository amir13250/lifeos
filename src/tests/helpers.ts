import { COLS, type Data, type Task } from "@/core/db/types";
import { Store } from "@/core/db/store";
import type { RemoteDoc, RemoteRepo, PushDoc } from "@/core/sync/engine";
import { makeConverter } from "@/modules/finance/logic";
import { DEFAULT_PREFS } from "@/core/db/types";

export const emptyData = () => Object.fromEntries(COLS.map((c) => [c, []])) as unknown as Data;
let n = 0;
export const rec = <T extends object>(o: T) => ({ id: `id${++n}`, createdAt: "2025-01-01T00:00:00.000Z", updatedAt: "2025-01-01T00:00:00.000Z", deviceId: "t", version: 1, remoteRev: 0, dirty: true, ...o });
export const task = (title: string, extra: Partial<Task> = {}): Task => ({ title, priority: "medium", status: "todo", subtasks: [], recurrence: "none", ...extra });
export async function device() {
  const s = new Store(`db-${Date.now()}-${++n}`, indexedDB);
  await s.init();
  return s;
}
export const scoreCtx = (data: Data) => ({ data, prefs: DEFAULT_PREFS, conv: makeConverter([], "IRT"), now: "2025-01-07" });

/** ابر شبیه‌سازی‌شده در حافظه با همان قرارداد Firestore (compare-and-set روی rev) */
export class MemRemote implements RemoteRepo {
  docs = new Map<string, RemoteDoc>();
  clock = 1000;
  calls = 0;
  offline = false;
  private chk() { this.calls++; if (this.offline) throw new Error("network down"); }
  async pull(since: number | null) { this.chk(); return [...this.docs.values()].filter((d) => since == null || d.serverTime > since).map((d) => structuredClone(d)); }
  async push(d: PushDoc, expected: number) {
    this.chk();
    const key = `${d.col}__${d.id}`;
    const cur = this.docs.get(key);
    const curRev = cur?.rev ?? 0;
    if (curRev !== expected) return { ok: false as const, remote: cur ? structuredClone(cur) : null };
    this.docs.set(key, { ...structuredClone(d), rev: curRev + 1, serverTime: ++this.clock });
    return { ok: true as const, rev: curRev + 1 };
  }
  async fetch(keys: { col: RemoteDoc["col"]; id: string }[]) { this.chk(); return keys.map((k) => this.docs.get(`${k.col}__${k.id}`)).filter(Boolean).map((d) => structuredClone(d!)); }
}
