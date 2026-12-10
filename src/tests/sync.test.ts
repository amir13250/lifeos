import { describe, expect, it } from "vitest";
import { contentOf, decide, diffFields, resolveConflict, runSync, toPayload } from "@/core/sync/engine";
import { MemRemote, device, task } from "./helpers";

describe("همگام‌سازی دستی دوطرفه (دو دستگاه شبیه‌سازی‌شده)", () => {
  it("ثبت در دستگاه اول، ثبت در دستگاه دوم، همگام‌سازی دوطرفه", async () => {
    const remote = new MemRemote();
    const A = await device();
    const B = await device();
    await A.create("tasks", task("از دستگاه A"));
    const r1 = await runSync(A, remote);
    expect(r1.pushed).toBe(1);
    expect(r1.verified).toBe(true);
    await B.create("tasks", task("از دستگاه B"));
    const r2 = await runSync(B, remote);
    expect(r2.applied).toBe(1);
    expect(r2.pushed).toBe(1);
    expect(B.col("tasks")).toHaveLength(2);
    await runSync(A, remote);
    expect(A.col("tasks").map((t) => t.title).sort()).toEqual(["از دستگاه A", "از دستگاه B"].sort());
    expect(A.pendingCount()).toBe(0);
    expect(B.pendingCount()).toBe(0);
  });

  it("هیچ ارتباط خودکاری با ابر نیست؛ فقط با runSync", async () => {
    const remote = new MemRemote();
    const A = await device();
    const t = await A.create("tasks", task("محلی"));
    await A.update("tasks", t.id, { title: "ویرایش" });
    await A.remove("tasks", t.id);
    await A.create("goals", { title: "g", category: "other", priority: "low", status: "active", progressMode: "manual", manualProgress: 0 });
    expect(remote.calls).toBe(0);
    expect(A.pendingCount()).toBeGreaterThan(0);
  });

  it("قطع اینترنت: ثبت آفلاین حفظ می‌شود، اتصال مجدد بدون همگام‌سازی خودکار، سپس همگام‌سازی دستی", async () => {
    const remote = new MemRemote();
    const A = await device();
    remote.offline = true;
    await A.create("tasks", task("آفلاین ۱"));
    await A.create("glucose", { value: 110, date: "2025-01-01", time: "08:00", kind: "fasting" });
    await expect(runSync(A, remote)).rejects.toThrow("network down");
    expect(A.pendingCount()).toBe(2); // هیچ‌چیز از بین نرفت
    remote.offline = false; // «اتصال مجدد»
    const callsBefore = remote.calls;
    expect(remote.docs.size).toBe(0); // بدون اقدام کاربر چیزی ارسال نشده
    expect(remote.calls).toBe(callsBefore);
    const r = await runSync(A, remote);
    expect(r.pushed).toBe(2);
    expect(remote.docs.size).toBe(2);
    expect(A.pendingCount()).toBe(0);
  });

  it("ویرایش هم‌زمان یک رکورد در دو دستگاه: تعارض شناسایی، هر دو نسخه حفظ، بدون بازنویسی خاموش", async () => {
    const remote = new MemRemote();
    const A = await device();
    const B = await device();
    const t = await A.create("tasks", task("اصلی"));
    await runSync(A, remote);
    await runSync(B, remote);
    await A.update("tasks", t.id, { title: "نسخهٔ A" });
    await B.update("tasks", t.id, { title: "نسخهٔ B", description: "توضیح B" });
    await runSync(A, remote);
    const r = await runSync(B, remote);
    expect(r.conflicts).toBe(1);
    expect(B.conflicts).toHaveLength(1);
    expect(B.get("tasks", t.id)?.title).toBe("نسخهٔ B"); // نسخهٔ محلی حفظ شد
    expect(B.conflicts[0].remote.payload.title).toBe("نسخهٔ A"); // نسخهٔ ابری هم حفظ شد
    expect(remote.docs.get(`tasks__${t.id}`)?.payload.title).toBe("نسخهٔ A"); // ابر بازنویسی نشد
    expect(B.pendingCount()).toBe(0); // رکورد متعارض ارسال نمی‌شود
    const diff = diffFields(B.getRaw("tasks", t.id), B.conflicts[0].remote.payload).map((d) => d.key).sort();
    expect(diff).toEqual(["description", "title"]);

    // ادغام امن: عنوان از ابر، توضیح از این دستگاه
    await resolveConflict(B, B.conflicts[0], "merge", { description: "local", title: "remote" });
    expect(B.conflicts).toHaveLength(0);
    expect(B.get("tasks", t.id)?.title).toBe("نسخهٔ A");
    expect(B.get("tasks", t.id)?.description).toBe("توضیح B");
    await runSync(B, remote);
    await runSync(A, remote);
    expect(A.get("tasks", t.id)?.description).toBe("توضیح B");
    expect(A.get("tasks", t.id)?.title).toBe("نسخهٔ A");
    expect(remote.docs.get(`tasks__${t.id}`)?.rev).toBe(3);
  });

  it("انتخاب نسخهٔ ابری و نسخهٔ محلی در تعارض", async () => {
    const remote = new MemRemote();
    const A = await device();
    const B = await device();
    const t = await A.create("tasks", task("x"));
    await runSync(A, remote);
    await runSync(B, remote);
    await A.update("tasks", t.id, { title: "A" });
    await B.update("tasks", t.id, { title: "B" });
    await runSync(A, remote);
    await runSync(B, remote);
    await resolveConflict(B, B.conflicts[0], "remote");
    expect(B.get("tasks", t.id)?.title).toBe("A");
    expect(B.pendingCount()).toBe(0);
    // دور دوم: این بار نسخهٔ محلی برنده شود
    await A.update("tasks", t.id, { title: "A2" });
    await B.update("tasks", t.id, { title: "B2" });
    await runSync(A, remote);
    await runSync(B, remote);
    await resolveConflict(B, B.conflicts[0], "local");
    await runSync(B, remote);
    expect(remote.docs.get(`tasks__${t.id}`)?.payload.title).toBe("B2");
    await runSync(A, remote);
    expect(A.get("tasks", t.id)?.title).toBe("B2");
  });

  it("حذف منتقل می‌شود؛ حذف در برابر ویرایش تعارض است و چیزی از بین نمی‌رود", async () => {
    const remote = new MemRemote();
    const A = await device();
    const B = await device();
    const t = await A.create("tasks", task("حذفی"));
    const keep = await A.create("tasks", task("ماندنی"));
    await runSync(A, remote);
    await runSync(B, remote);
    await A.remove("tasks", t.id);
    await runSync(A, remote);
    await runSync(B, remote);
    expect(B.col("tasks").map((x) => x.id)).toEqual([keep.id]);
    // حذف در A و ویرایش در B
    await A.remove("tasks", keep.id);
    await B.update("tasks", keep.id, { title: "ویرایش‌شده" });
    await runSync(A, remote);
    const r = await runSync(B, remote);
    expect(r.conflicts).toBe(1);
    expect(B.get("tasks", keep.id)?.title).toBe("ویرایش‌شده");
    expect(B.conflicts[0].remote.deleted).toBe(true);
  });

  it("دو دستگاه با رکورد یکسان و شناسهٔ ثابت (مثلاً دستاورد) تعارض کاذب نمی‌سازند", async () => {
    const remote = new MemRemote();
    const A = await device();
    const B = await device();
    await A.create("achievements", { key: "k", earnedAt: "2025-01-01" }, "ach_k");
    await runSync(A, remote);
    await new Promise((r) => setTimeout(r, 5));
    await B.create("achievements", { key: "k", earnedAt: "2025-01-01" }, "ach_k");
    const r = await runSync(B, remote);
    expect(r.conflicts).toBe(0);
    expect(B.pendingCount()).toBe(0);
  });

  it("ویرایش هنگام همگام‌سازی از دست نمی‌رود و توابع تصمیم درست‌اند", async () => {
    const A = await device();
    const t = await A.create("tasks", task("a"));
    const raw = A.getRaw("tasks", t.id)!;
    expect(decide(undefined, { rev: 1, payload: {} })).toBe("apply");
    expect(decide({ ...raw, remoteRev: 2, dirty: false }, { rev: 2, payload: {} })).toBe("skip");
    expect(decide({ ...raw, remoteRev: 1, dirty: false }, { rev: 2, payload: {} })).toBe("apply");
    expect(decide({ ...raw, remoteRev: 1, dirty: true }, { rev: 2, payload: { title: "other" } })).toBe("conflict");
    expect(contentOf(toPayload(raw))).toBe(contentOf({ ...toPayload(raw), updatedAt: "x", version: 9 }));
  });
});
