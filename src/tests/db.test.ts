import { describe, expect, it } from "vitest";
import { openDB, idbGetAll, idbPut, type StructMigration } from "@/core/db/idb";
import { Store } from "@/core/db/store";
import { runDataMigrations, getSchemaVersion, migrateRecord } from "@/core/db/migrations";
import { buildRestoreState, createBackup, restoreBackup, undoRestore, validateBackup } from "@/core/backup";
import { device, task } from "./helpers";

describe("ذخیره‌سازی محلی (IndexedDB)", () => {
  it("داده پس از بارگذاری مجدد (باز کردن دوباره‌ی دیتابیس) باقی می‌ماند", async () => {
    const name = "persist-" + Math.random();
    const a = new Store(name, indexedDB);
    await a.init();
    const t = await a.create("tasks", task("آفلاین"));
    await a.update("tasks", t.id, { title: "ویرایش آفلاین" });
    const b = new Store(name, indexedDB);
    await b.init();
    expect(b.col("tasks")).toHaveLength(1);
    expect(b.col("tasks")[0].title).toBe("ویرایش آفلاین");
    expect(b.col("tasks")[0].version).toBe(2);
    expect(b.col("tasks")[0].dirty).toBe(true);
    expect(b.deviceId).toBe(a.deviceId);
  });
  it("حذف نرم: رکورد همگام‌شده tombstone می‌شود، رکورد محلی کاملاً پاک", async () => {
    const s = await device();
    const local = await s.create("tasks", task("فقط محلی"));
    await s.remove("tasks", local.id);
    expect(s.getRaw("tasks", local.id)).toBeUndefined();
    const synced = await s.create("tasks", task("همگام"));
    await s.putRaw("tasks", { ...synced, remoteRev: 3, dirty: false });
    await s.remove("tasks", synced.id);
    expect(s.col("tasks")).toHaveLength(0);
    expect(s.getRaw("tasks", synced.id)?.deleted).toBe(true);
    expect(s.getRaw("tasks", synced.id)?.dirty).toBe(true);
  });
  it("شناسه‌ی ثابت: ثبت تکراری رکورد جدید نمی‌سازد", async () => {
    const s = await device();
    await s.upsert("habitLogs", "h_2025-01-01", { habitId: "h", date: "2025-01-01", kind: "log", value: 1, done: true });
    await s.upsert("habitLogs", "h_2025-01-01", { habitId: "h", date: "2025-01-01", kind: "log", value: 2, done: true });
    expect(s.col("habitLogs")).toHaveLength(1);
    expect(s.col("habitLogs")[0].value).toBe(2);
  });
});

describe("مهاجرت‌ها", () => {
  const m1: StructMigration = { version: 1, description: "v1", up: (db) => { db.createObjectStore("a", { keyPath: "id" }); } };
  const m2: StructMigration = { version: 2, description: "v2", up: (db) => { if (!db.objectStoreNames.contains("b")) db.createObjectStore("b", { keyPath: "id" }); } };
  it("مهاجرت ساختاری داده‌های قبلی را حفظ می‌کند", async () => {
    const name = "struct-" + Math.random();
    const d1 = await openDB(name, indexedDB, [m1]);
    await idbPut(d1, "a", { id: "x", v: 1 });
    d1.close();
    const d2 = await openDB(name, indexedDB, [m1, m2]);
    expect(d2.objectStoreNames.contains("b")).toBe(true);
    expect(await idbGetAll(d2, "a")).toEqual([{ id: "x", v: 1 }]);
  });
  it("مهاجرت داده: اسنپ‌شات، تبدیل رکوردها و ثبت نسخه", async () => {
    const s = await device();
    await s.create("tasks", task("الف"));
    expect(await getSchemaVersion(s.db)).toBe(1);
    const res = await runDataMigrations(s.db, [{ to: 2, description: "پیشوند", migrate: (c, r) => (c === "tasks" ? { ...r, title: "★" + r.title } : r) }], 2);
    expect(res).toMatchObject({ from: 1, to: 2 });
    const rows = await idbGetAll<{ title: string }>(s.db, "tasks");
    expect(rows[0].title).toBe("★الف");
    expect(await getSchemaVersion(s.db)).toBe(2);
    expect(await idbGetAll(s.db, "snapshots")).toHaveLength(1);
  });
  it("مهاجرت ناموفق هیچ دادهٔ ناقصی باقی نمی‌گذارد", async () => {
    const s = await device();
    await s.create("tasks", task("سالم"));
    await expect(runDataMigrations(s.db, [{ to: 2, description: "خراب", migrate: () => { throw new Error("boom"); } }], 2)).rejects.toThrow("boom");
    expect((await idbGetAll<{ title: string }>(s.db, "tasks"))[0].title).toBe("سالم");
    expect(await getSchemaVersion(s.db)).toBe(1);
  });
  it("migrateRecord مهاجرت‌ها را به ترتیب اعمال می‌کند", () => {
    const list = [{ to: 3, description: "", migrate: (_c: never, r: Record<string, unknown>) => ({ ...r, s: (r.s as string) + "3" }) }, { to: 2, description: "", migrate: (_c: never, r: Record<string, unknown>) => ({ ...r, s: (r.s as string) + "2" }) }];
    expect(migrateRecord("tasks", { s: "" }, 1, 3, list as never).s).toBe("23");
  });
});

describe("پشتیبان‌گیری و بازیابی", () => {
  it("ساخت، اعتبارسنجی و بازیابی کامل", async () => {
    const s = await device();
    await s.create("tasks", task("یک"));
    await s.create("tasks", task("دو"));
    const file = await createBackup(s);
    expect(file.counts.tasks).toBe(2);
    const chk = await validateBackup(JSON.parse(JSON.stringify(file)));
    expect(chk.ok).toBe(true);
    await s.create("tasks", task("سه (بعد از پشتیبان)"));
    const r = await restoreBackup(s, JSON.parse(JSON.stringify(file)));
    expect(s.col("tasks").map((t) => t.title).sort()).toEqual(["دو", "یک"]);
    expect(r.tombstoned).toBe(1); // «سه» هرگز به ابر نرفته بود → کاملاً حذف می‌شود
    await undoRestore(s);
    expect(s.col("tasks")).toHaveLength(3);
  });
  it("فایل دستکاری‌شده یا نامعتبر رد می‌شود و داده‌ها دست‌نخورده می‌مانند", async () => {
    const s = await device();
    await s.create("tasks", task("ایمن"));
    const file = JSON.parse(JSON.stringify(await createBackup(s)));
    file.data.tasks[0].title = "دستکاری";
    const c1 = await validateBackup(file);
    expect(c1.ok).toBe(false);
    expect((await validateBackup({ app: "Other" })).ok).toBe(false);
    expect((await validateBackup({ ...file, schemaVersion: 99 })).ok).toBe(false);
    expect((await validateBackup("x")).ok).toBe(false);
    await expect(restoreBackup(s, file)).rejects.toThrow();
    expect(s.col("tasks")[0].title).toBe("ایمن");
  });
  it("رکوردهای همگام‌شده که در پشتیبان نیستند، tombstone می‌شوند (قابل انتقال در همگام‌سازی)", async () => {
    const s = await device();
    const a = await s.create("tasks", task("الف"));
    await s.putRaw("tasks", { ...a, remoteRev: 2, dirty: false });
    const file = await createBackup(s);
    file.data.tasks = [];
    const { next, tombstoned } = buildRestoreState(s, file);
    expect(tombstoned).toBe(1);
    expect(next.tasks[0].deleted).toBe(true);
    expect(next.tasks[0].dirty).toBe(true);
  });
});
