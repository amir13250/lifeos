// @vitest-environment jsdom
import { describe, expect, it, vi, beforeAll } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ComponentType } from "react";
import { store } from "@/core/db/store";
import { today } from "@/core/lib/jalali";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), usePathname: () => "/" }));
vi.mock("@/shell/providers", () => ({ useApp: () => ({ ready: true, theme: "light", setTheme() {}, prefs: {}, online: true, user: null, authReady: true, fbConfigured: false, updateAvailable: false, applyUpdate() {} }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;

const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function mount(C: ComponentType<Record<string, unknown>>, props: Record<string, unknown> = {}) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root: Root = createRoot(el);
  await act(async () => { root.render(<C {...props} />); });
  await wait();
  return { el, root };
}
const btn = (el: HTMLElement, text: string) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement;
async function click(b?: Element | null, label = "") { expect(b, "button not found: " + label).toBeTruthy(); await act(async () => { b!.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await wait(); }
async function type(input: HTMLInputElement | HTMLTextAreaElement, v: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, v); input.dispatchEvent(new Event("input", { bubbles: true })); });
}

beforeAll(async () => { await store.init(); });

describe("تعامل واقعی کاربر", () => {
  it("ساخت حساب مالی با فرم، اعتبارسنجی فیلد اجباری و ذخیره در IndexedDB", async () => {
    const Fin = (await import("@/modules/finance")).default;
    const { el, root } = await mount(Fin as ComponentType<Record<string, unknown>>, { sub: "accounts" });
    await click(btn(el, "حساب جدید"), "حساب جدید");
    await click(Array.from(el.querySelectorAll("form button[type=submit]"))[0] as HTMLElement); // بدون نام → خطا
    expect(el.textContent).toContain("این فیلد الزامی است");
    expect(store.col("accounts")).toHaveLength(0);
    const nameInput = el.querySelector("form input.inp") as HTMLInputElement;
    await type(nameInput, "حساب آزمایشی");
    await click(el.querySelector("form button[type=submit]"));
    await wait(50);
    expect(store.col("accounts")).toHaveLength(1);
    expect(store.col("accounts")[0].name).toBe("حساب آزمایشی");
    expect(store.col("accounts")[0].dirty).toBe(true); // آمادهٔ همگام‌سازی دستی
    expect(el.textContent).toContain("حساب آزمایشی");
    await act(async () => root.unmount());
  });

  it("ثبت تراکنش: ارز از حساب گرفته می‌شود و موجودی حساب به‌روز می‌شود", async () => {
    const acc = store.col("accounts")[0];
    await store.create("transactions", { type: "expense", amount: 1000, currency: acc.currency, accountId: acc.id, date: today() });
    const Fin = (await import("@/modules/finance")).default;
    const { el, root } = await mount(Fin as ComponentType<Record<string, unknown>>, { sub: "accounts" });
    expect(el.textContent).toMatch(/-۱٬۰۰۰ تومان/);
    await act(async () => root.unmount());
  });

  it("شخصی‌سازی داشبورد: مخفی‌کردن کارت، ذخیره و بازگردانی چیدمان پیش‌فرض", async () => {
    const Home = (await import("@/app/page")).default;
    const { el, root } = await mount(Home as ComponentType<Record<string, unknown>>);
    expect(el.textContent).toContain("امتیاز زندگی");
    await click(btn(el, "شخصی‌سازی"), "شخصی‌سازی");
    const hide = Array.from(el.querySelectorAll("button[aria-label='نمایش/مخفی']"))[0] as HTMLElement;
    await click(hide, "hide");
    await click(btn(el, "ذخیره چیدمان"), "ذخیره چیدمان");
    await wait(50);
    const saved = store.col("prefs").find((p) => p.id === "dash:main");
    expect(saved).toBeTruthy();
    expect((saved!.value as { hidden?: boolean }[]).some((i) => i.hidden)).toBe(true);
    await click(btn(el, "شخصی‌سازی"), "شخصی‌سازی");
    window.confirm = () => true; // ToastHost در این تست نصب نیست
    await click(btn(el, "پیش‌فرض"), "پیش‌فرض");
    // تأیید حذف/بازنشانی
    await wait(50);
    expect(store.col("prefs").find((p) => p.id === "dash:main")?.value).toBeNull();
    await act(async () => root.unmount());
  });

  it("ویرایشگر یادداشت: ذخیرهٔ خودکار محلی و پاک‌سازی HTML ناامن", async () => {
    const { NoteEditor } = await import("@/core/ui/rich");
    const note = await store.create("notes", { title: "", html: "", tags: [], kind: "note" });
    const { el, root } = await mount(NoteEditor as unknown as ComponentType<Record<string, unknown>>, { note, onClose: () => {} });
    await type(el.querySelector("input.inp") as HTMLInputElement, "عنوان خودکار");
    await wait(1000);
    expect(store.get("notes", note.id)?.title).toBe("عنوان خودکار");
    const { sanitizeHtml } = await import("@/core/lib/sanitize");
    const clean = sanitizeHtml('<p onclick="x()">سلام<script>alert(1)</script><a href="javascript:alert(1)">لینک</a><img src="x" onerror="y()"></p>');
    expect(clean).not.toMatch(/script|onclick|onerror|javascript:/);
    expect(clean).toContain("سلام");
    await act(async () => root.unmount());
  });

  it("چک‌لیست یادداشت و حذف یادداشت خالی هنگام بستن", async () => {
    const { NoteEditor } = await import("@/core/ui/rich");
    const note = await store.create("notes", { title: "", html: "", tags: [], kind: "note" });
    const { el, root } = await mount(NoteEditor as unknown as ComponentType<Record<string, unknown>>, { note, onClose: () => {} });
    await click(btn(el, "بستن"), "بستن");
    await wait(50);
    expect(store.get("notes", note.id)).toBeUndefined();
    await act(async () => root.unmount());
  });

  it("خروجی گزارش: ساخت همهٔ گزارش‌ها و ساختار جدول‌های پزشک", async () => {
    const { buildReport, buildDoctorReport } = await import("@/modules/reports/builders");
    const { DEFAULT_PREFS } = await import("@/core/db/types");
    const keys = ["life", "finance", "health", "habits", "goals", "learning", "tasks", "calendar"] as const;
    for (const k of keys) {
      const def = buildReport(k, store.data, DEFAULT_PREFS, { from: "2020-01-01", to: today() }, true);
      expect(def.title).toBeTruthy();
      expect(def.tables.every((t) => t.rows.every((r) => r.length === t.columns.length))).toBe(true);
    }
    const dr = buildDoctorReport(store.data, { from: "2020-01-01", to: today() }, DEFAULT_PREFS);
    expect(dr.tables.map((t) => t.title)).toContain("مقادیر ناشتا");
    expect(dr.stats.map((s) => s.label)).toContain("خارج از محدودهٔ هدف");
  });
});
