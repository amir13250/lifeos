// @vitest-environment jsdom
import { describe, expect, it, vi, beforeAll } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ComponentType } from "react";
import { store } from "@/core/db/store";
import { MODULES } from "@/shell/nav";
import { today, addDays } from "@/core/lib/jalali";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), usePathname: () => "/" }));
vi.mock("@/shell/providers", () => ({
  useApp: () => ({ ready: true, theme: "light", setTheme: () => {}, prefs: {}, online: true, user: null, authReady: true, fbConfigured: false, updateAvailable: false, applyUpdate: () => {} }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;
window.matchMedia = window.matchMedia || ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));

const loaders: Record<string, () => Promise<{ default: ComponentType<{ sub?: string }> }>> = {
  finance: () => import("@/modules/finance"), health: () => import("@/modules/health"), habits: () => import("@/modules/habits"), goals: () => import("@/modules/goals"),
  learning: () => import("@/modules/learning"), tasks: () => import("@/modules/tasks"), calendar: () => import("@/modules/calendar"), reports: () => import("@/modules/reports"),
  search: () => import("@/modules/search"), settings: () => import("@/modules/settings"), sync: () => import("@/modules/sync"),
};

beforeAll(async () => {
  await store.init();
  const t = today();
  const acc = await store.create("accounts", { name: "بانک ملی", type: "bank", currency: "IRT", openingBalance: 5_000_000 });
  const usd = await store.create("accounts", { name: "ارزی", type: "forex", currency: "USD", openingBalance: 100 });
  await store.create("rates", { currency: "USD", base: "IRT", rate: 60000, date: t, source: "دستی" });
  const cat = await store.create("categories", { name: "خوراک", kind: "expense" });
  await store.create("transactions", { type: "expense", amount: 200000, currency: "IRT", accountId: acc.id, categoryId: cat.id, date: t, note: "خرید" });
  await store.create("transactions", { type: "income", amount: 9000000, currency: "IRT", accountId: acc.id, date: addDays(t, -2) });
  await store.create("transactions", { type: "transfer", amount: 100000, currency: "IRT", accountId: acc.id, toAccountId: usd.id, toAmount: 2, date: t });
  await store.create("budgets", { scope: "monthly", amount: 3000000, carryOver: true });
  const h = await store.create("holdings", { name: "طلا", kind: "gold", currency: "IRT", unit: "گرم", currentPrice: 4000000, priceDate: t });
  await store.create("trades", { holdingId: h.id, side: "buy", qty: 3, price: 3500000, fee: 1000, date: addDays(t, -10) });
  const d = await store.create("debts", { kind: "loan", title: "وام خودرو", principal: 12000000, currency: "IRT", installments: 12, installmentAmount: 1100000, firstDue: addDays(t, 5) });
  await store.create("debtPayments", { debtId: d.id, amount: 1100000, date: t });
  const fg = await store.create("finGoals", { title: "سفر", target: 20000000, currency: "IRT", priority: "high" });
  await store.create("finDeposits", { goalId: fg.id, amount: 5000000, date: t });
  await store.create("recurring", { title: "اجاره", kind: "rent", direction: "expense", amount: 8000000, currency: "IRT", freq: "monthly", startDate: addDays(t, -20) });
  for (let i = 0; i < 6; i++) await store.create("glucose", { value: 90 + i * 25, date: addDays(t, -i), time: "08:00", kind: i % 2 ? "after_meal" : "fasting", note: "n" });
  await store.create("hba1c", { value: 6.4, date: addDays(t, -30) });
  await store.create("body", { date: t, weight: 80, height: 178, fat: 22, muscle: 35, water: 55, waist: 90 });
  const f = await store.create("foods", { name: "چلو مرغ", ingredients: [{ name: "برنج", qty: 100, unit: "گرم" }], calories: 600, protein: 40, carbs: 70, fat: 15, favorite: true });
  await store.create("mealPlan", { person: "a", date: t, slot: "lunch", foodId: f.id, servings: 1.5 });
  const hb = await store.create("habits", { name: "ورزش", icon: "💪", color: "#f5a524", startDate: addDays(t, -10), priority: "high", type: "boolean", target: 1, schedule: "daily", active: true });
  for (let i = 0; i < 4; i++) await store.upsert("habitLogs", `${hb.id}_${addDays(t, -i)}`, { habitId: hb.id, date: addDays(t, -i), kind: "log", value: 1, done: true });
  const g = await store.create("goals", { title: "کاهش وزن", category: "health", priority: "high", status: "active", progressMode: "milestones", manualProgress: 0, startDate: addDays(t, -30), deadline: addDays(t, 30) });
  await store.create("milestones", { goalId: g.id, title: "مرحله ۱", priority: "medium", status: "done", progress: 100, order: 1, endDate: addDays(t, 3) });
  await store.create("goalJournal", { goalId: g.id, date: t, text: "شروع" });
  const sk = await store.create("skills", { title: "React", level: 2, targetLevel: 4, priority: "medium", status: "active" });
  const tp = await store.create("topics", { skillId: sk.id, title: "هوک‌ها", done: true, doneDate: t, reviewDate: t, order: 1 });
  await store.create("notes", { title: "یادداشت", html: "<h2>تیتر</h2><p>متن <b>پررنگ</b></p>", tags: ["a"], kind: "note", skillId: sk.id });
  await store.create("studyLogs", { skillId: sk.id, topicId: tp.id, date: t, minutes: 90 });
  await store.create("studyPlans", { skillId: sk.id, weekday: 2, startTime: "18:00", minutes: 60 });
  await store.create("tasks", { title: "وظیفه ۱", priority: "high", status: "todo", subtasks: [{ id: "s1", title: "زیر", done: false }], recurrence: "weekly", due: t, goalId: g.id, blockDate: t, blockStart: "10:00", blockEnd: "11:00" });
  await store.create("tasks", { title: "وظیفه ۲", priority: "low", status: "done", subtasks: [], recurrence: "none", due: t, completedAt: new Date().toISOString() });
  await store.create("events", { title: "جلسه", date: t, allDay: false, start: "09:00", end: "10:00", color: "#f97316" });
  await store.create("widgets", { scope: "main", title: "ویجت من", metric: "tasks.completed", view: "bar", range: "last30", size: "md" });
});

async function mount(C: ComponentType<{ sub?: string }>, sub?: string) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  const errors: unknown[] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...a) => { errors.push(a); });
  await act(async () => { root.render(<C sub={sub} />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  const text = el.textContent ?? "";
  await act(async () => root.unmount());
  spy.mockRestore();
  el.remove();
  return { text, errors };
}

describe("رندر واقعی همهٔ ماژول‌ها و زیرمنوها (jsdom + IndexedDB)", () => {
  it("داشبورد جامع", async () => {
    const Home = (await import("@/app/page")).default;
    const r = await mount(Home as ComponentType);
    expect(r.errors).toEqual([]);
    expect(r.text).toContain("امتیاز زندگی");
    expect(r.text).toContain("خلاصه عملکرد امروز");
    expect(r.text).toContain("ویجت من");
  });
  for (const m of MODULES) {
    if (m.key === "dashboard") continue;
    const tabs = m.tabs.length ? m.tabs.map((t) => t.key) : [undefined];
    for (const tab of tabs) {
      it(`${m.title} / ${tab ?? "index"}`, async () => {
        const Mod = (await loaders[m.key]()).default;
        const r = await mount(Mod, tab);
        expect(r.errors).toEqual([]);
        expect(r.text.length).toBeGreaterThan(30);
      });
    }
  }
});
