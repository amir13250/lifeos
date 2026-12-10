import { describe, expect, it } from "vitest";
import { addJMonths, formatJ, fromJ, jMonthLen, jParts, weekdayIndex, startOfWeek, startOfJMonth, endOfJMonth } from "@/core/lib/jalali";
import { fa, fmtNum, normalizeSearch, parseNum, toEn, setPersianDigits } from "@/core/lib/fa";
import { previousRange, resolveRange } from "@/core/lib/ranges";
import { accountBalances, budgetStatus, holdingStats, incomeExpense, makeConverter, occurrences } from "@/modules/finance/logic";
import { dayCompletion, indexLogs, levelInfo, streakInfo, totalXp } from "@/modules/habits/logic";
import { computeLifeScore, scoreFromBudgetUsage, scoreFromSavingsRate } from "@/core/lifeScore";
import { glucoseStats, eA1c } from "@/modules/health/logic";
import { ACHIEVEMENTS } from "@/core/achievements";
import { search } from "@/core/search";
import { emptyData, rec, scoreCtx, task } from "./helpers";
import type { Data } from "@/core/db/types";

describe("تاریخ شمسی", () => {
  it("تبدیل صحیح میلادی ↔ شمسی", () => {
    expect(jParts("2025-03-21")).toMatchObject({ jy: 1404, jm: 1, jd: 1 });
    expect(jParts("2024-03-20")).toMatchObject({ jy: 1403, jm: 1, jd: 1 });
    expect(fromJ(1403, 1, 1)).toBe("2024-03-20");
    expect(fromJ(1404, 12, 29)).toBe("2026-03-20");
  });
  it("سال کبیسه و طول ماه‌ها", () => {
    expect(jMonthLen(1403, 12)).toBe(30);
    expect(jMonthLen(1404, 12)).toBe(29);
    expect(jMonthLen(1404, 1)).toBe(31);
    expect(jMonthLen(1404, 7)).toBe(30);
  });
  it("هفتهٔ شمسی از شنبه شروع می‌شود", () => {
    expect(weekdayIndex("2025-03-21")).toBe(6); // جمعه
    expect(startOfWeek("2025-03-21")).toBe("2025-03-15"); // شنبه
  });
  it("قالب‌بندی و افزودن ماه", () => {
    setPersianDigits(true);
    expect(formatJ("2025-03-21")).toBe("۱ فروردین ۱۴۰۴");
    expect(formatJ("2025-03-21", "numeric")).toBe("۱۴۰۴/۰۱/۰۱");
    expect(addJMonths("2025-03-21", 1)).toBe("2025-04-21");
    expect(startOfJMonth("2025-04-05")).toBe("2025-03-21");
    expect(endOfJMonth("2025-03-21")).toBe("2025-04-20");
  });
});

describe("اعداد فارسی و جستجو", () => {
  it("تبدیل ارقام", () => {
    setPersianDigits(true);
    expect(fa(1234)).toBe("۱۲۳۴");
    expect(toEn("۱۲۳٤")).toBe("1234");
    expect(parseNum("۱٬۲۳۴٫۵")).toBe(1234.5);
    expect(fmtNum(1234567)).toBe("۱٬۲۳۴٬۵۶۷");
    setPersianDigits(false);
    expect(fa(12)).toBe("12");
    setPersianDigits(true);
  });
  it("نرمال‌سازی جستجو: ی/ک عربی، اعداد، نیم‌فاصله", () => {
    expect(normalizeSearch("كتاب ۱۲ ي")).toBe("کتاب 12 ی");
    expect(normalizeSearch("می‌خواهم")).toBe("می خواهم");
  });
  it("جستجوی سراسری با اعداد فارسی/انگلیسی", () => {
    const d = emptyData();
    (d.tasks as unknown[]).push(rec(task("خرید ۳ کیلو سیب")));
    (d.notes as unknown[]).push(rec({ title: "یادداشت", html: "<p>كتاب خوب</p>", tags: ["مطالعه"], kind: "note" }));
    expect(search(d, "3 کیلو").map((x) => x.module)).toEqual(["وظایف"]);
    expect(search(d, "کتاب")[0]?.module).toBe("یادداشت‌ها");
    expect(search(d, "zzz")).toHaveLength(0);
  });
});

describe("بازه‌های زمانی", () => {
  it("امروز/دیروز/هفته/ماه", () => {
    const now = "2025-03-25";
    expect(resolveRange("today", undefined, now)).toEqual({ from: now, to: now });
    expect(resolveRange("last7", undefined, now)).toEqual({ from: "2025-03-19", to: now });
    expect(resolveRange("thisMonth", undefined, now)).toEqual({ from: "2025-03-21", to: now });
    expect(resolveRange("lastMonth", undefined, "2025-04-25")).toEqual({ from: "2025-03-21", to: "2025-04-20" });
    expect(resolveRange("custom", { from: "2025-02-02", to: "2025-01-01" })).toEqual({ from: "2025-01-01", to: "2025-02-02" });
    const r = resolveRange("last30", undefined, now);
    expect(previousRange("last30", r).to).toBe("2025-02-23");
  });
});

describe("مالی", () => {
  const acc = (id: string, opening: number) => rec({ id, name: id, type: "bank" as const, currency: "IRT", openingBalance: opening });
  it("انتقال بین حساب‌ها درآمد/هزینه حساب نمی‌شود", () => {
    const accounts = [acc("A", 100), acc("B", 0)];
    const tx = [
      rec({ type: "income" as const, amount: 50, currency: "IRT", accountId: "A", date: "2025-01-02" }),
      rec({ type: "expense" as const, amount: 20, currency: "IRT", accountId: "A", date: "2025-01-03" }),
      rec({ type: "transfer" as const, amount: 30, currency: "IRT", accountId: "A", toAccountId: "B", date: "2025-01-04" }),
    ];
    const bal = accountBalances(accounts, tx);
    expect(bal.get("A")).toBe(100);
    expect(bal.get("B")).toBe(30);
    const ie = incomeExpense(tx, { from: "2025-01-01", to: "2025-01-31" }, makeConverter([], "IRT"));
    expect(ie.income).toBe(50);
    expect(ie.expense).toBe(20);
  });
  it("تبدیل ارز با نرخ تاریخ‌دار", () => {
    const conv = makeConverter([rec({ currency: "USD", base: "IRT", rate: 50000, date: "2025-01-01" }), rec({ currency: "USD", base: "IRT", rate: 60000, date: "2025-02-01" })], "IRT");
    expect(conv(2, "USD", "2025-01-15")).toBe(100000);
    expect(conv(2, "USD")).toBe(120000);
    expect(conv(5, "IRT")).toBe(5);
    conv(1, "EUR");
    expect(conv.missing.has("EUR")).toBe(true);
  });
  it("میانگین بهای تمام‌شده و سود/زیان", () => {
    const h = rec({ id: "H", name: "طلا", kind: "gold" as const, currency: "IRT", currentPrice: 250, priceDate: "2025-01-01" });
    const trades = [
      rec({ holdingId: "H", side: "buy" as const, qty: 10, price: 100, fee: 10, date: "2025-01-01" }),
      rec({ holdingId: "H", side: "buy" as const, qty: 10, price: 200, fee: 0, date: "2025-01-02" }),
      rec({ holdingId: "H", side: "sell" as const, qty: 5, price: 300, fee: 5, date: "2025-01-03" }),
    ];
    const s = holdingStats(h, trades);
    expect(s.qty).toBe(15);
    expect(s.avgCost).toBeCloseTo(150.5);
    expect(s.realized).toBeCloseTo(742.5);
    expect(s.unrealized).toBeCloseTo(3750 - 2257.5);
  });
  it("بودجه و انتقال مانده", () => {
    const now = "2025-04-25"; // اردیبهشت ۱۴۰۴
    const b = rec({ scope: "monthly" as const, amount: 1000, carryOver: true, createdAt: "2025-03-25T00:00:00.000Z" });
    const tx = [
      rec({ type: "expense" as const, amount: 400, currency: "IRT", accountId: "A", date: "2025-03-30" }),
      rec({ type: "expense" as const, amount: 300, currency: "IRT", accountId: "A", date: "2025-04-23" }),
    ];
    const s = budgetStatus(b, tx, makeConverter([], "IRT"), now);
    expect(s.carry).toBe(600);
    expect(s.limit).toBe(1600);
    expect(s.remaining).toBe(1300);
  });
  it("تکرارشونده‌ها در تقویم شمسی", () => {
    expect(occurrences({ freq: "monthly", startDate: "2025-03-21" }, "2025-03-01", "2025-06-30")).toEqual(["2025-03-21", "2025-04-21", "2025-05-22", "2025-06-22"]);
    expect(occurrences({ freq: "weekly", startDate: "2025-01-01", endDate: "2025-01-16" }, "2025-01-05", "2025-02-01")).toEqual(["2025-01-08", "2025-01-15"]);
  });
});

describe("عادت‌ها", () => {
  const habit = rec({ id: "h1", name: "ورزش", icon: "💪", color: "#fff", startDate: "2025-01-01", priority: "high" as const, type: "boolean" as const, target: 1, schedule: "daily" as const, active: true });
  const log = (date: string, kind: "log" | "freeze" = "log") => rec({ habitId: "h1", date, kind, value: 1, done: kind === "log" });
  it("استمرار با روز ناموفق", () => {
    const idx = indexLogs(["2025-01-01", "2025-01-02", "2025-01-03", "2025-01-05", "2025-01-06"].map((d) => log(d)));
    const s = streakInfo(habit, idx, "2025-01-07");
    expect(s.best).toBe(3);
    expect(s.current).toBe(2);
    expect(s.failed).toBe(1);
  });
  it("روز استراحت (Freeze) استمرار را حفظ می‌کند", () => {
    const idx = indexLogs([log("2025-01-01"), log("2025-01-02"), log("2025-01-03"), log("2025-01-04", "freeze"), log("2025-01-05"), log("2025-01-06")]);
    const s = streakInfo(habit, idx, "2025-01-07");
    expect(s.current).toBe(5);
    expect(s.failed).toBe(0);
  });
  it("فقط عادت‌های برنامه‌ریزی‌شده در درصد تکمیل حساب می‌شوند", () => {
    const wd = rec({ ...habit, id: "h2", schedule: "weekdays" as const, days: [0] }); // فقط شنبه
    const idx = indexLogs([log("2025-01-02")]); // پنجشنبه
    const c = dayCompletion([habit, wd], "2025-01-02", idx, "2025-01-07"); // h2 برنامه‌ریزی نشده
    expect(c.scheduled).toBe(1);
    expect(c.pct).toBe(100);
  });
  it("عادت چندبار در هفته: استمرار هفتگی", () => {
    const flex = rec({ ...habit, schedule: "weekly_n" as const, timesPer: 2, startDate: "2025-01-04" });
    const idx = indexLogs([log("2025-01-04"), log("2025-01-06"), log("2025-01-11"), log("2025-01-12")]);
    const s = streakInfo(flex, idx, "2025-01-16");
    expect(s.unit).toBe("هفته");
    expect(s.best).toBe(2);
  });
  it("XP و سطح", () => {
    const logs = [log("2025-01-01"), log("2025-01-02")];
    expect(totalXp([habit], logs, "2025-01-07")).toBe(Math.round(2 * 10 * 1.5 + 2 * 20));
    expect(levelInfo(0).level).toBe(1);
    expect(levelInfo(50).level).toBe(2);
    expect(levelInfo(200).level).toBe(3);
  });
});

describe("امتیاز زندگی (Life Score)", () => {
  const range = { from: "2025-01-01", to: "2025-01-07" };
  it("بدون داده: «داده کافی نیست» (نه امتیاز صفر)", () => {
    const r = computeLifeScore(scoreCtx(emptyData()), range);
    expect(r.score).toBeNull();
    expect(r.status).toBe("insufficient");
    expect(r.contributing).toBe(0);
  });
  it("ماژول بدون داده کنار گذاشته می‌شود و صفر حساب نمی‌شود", () => {
    const d = emptyData();
    (d.tasks as unknown[]).push(...["2025-01-02", "2025-01-03", "2025-01-04", "2025-01-05"].map((due, i) => rec(task("t" + i, { due, status: i < 3 ? "done" : "todo", completedAt: due + "T10:00:00Z" }))));
    const r = computeLifeScore(scoreCtx(d), range);
    expect(r.score).toBe(75);
    expect(r.contributing).toBe(1);
    expect(r.modules.find((m) => m.id === "health")?.score).toBeNull();
    expect(r.modules.find((m) => m.id === "tasks")?.share).toBe(100);
  });
  it("میانگین وزنی بین ماژول‌های دارای داده بازتوزیع می‌شود", () => {
    const d = emptyData();
    (d.tasks as unknown[]).push(...["2025-01-02", "2025-01-03"].map((due) => rec(task("t", { due, status: "done", completedAt: due + "T10:00:00Z" }))));
    (d.glucose as unknown[]).push(...[100, 120, 250].map((value, i) => rec({ value, date: "2025-01-0" + (i + 1), time: "08:00", kind: "fasting" as const })));
    const r = computeLifeScore(scoreCtx(d), range);
    // (0.2×100 + 0.15×66.67) / 0.35 = 85.7
    expect(r.score).toBe(86);
    expect(r.contributing).toBe(2);
  });
  it("توابع نمره پس‌انداز و بودجه", () => {
    expect(scoreFromSavingsRate(0.3)).toBe(100);
    expect(scoreFromSavingsRate(0)).toBe(50);
    expect(scoreFromSavingsRate(-0.5)).toBe(0);
    expect(scoreFromBudgetUsage(0.5)).toBe(100);
    expect(scoreFromBudgetUsage(2)).toBe(0);
  });
});

describe("سلامت و دستاوردها", () => {
  it("آمار قند خون و eA1c", () => {
    const s = glucoseStats([{ value: 100, kind: "fasting" }, { value: 200, kind: "after_meal" }, { value: 60, kind: "random" }], 70, 180);
    expect(s.avg).toBeCloseTo(120);
    expect(s.outCount).toBe(2);
    expect(s.fastingAvg).toBe(100);
    expect(eA1c(154)).toBeCloseTo(7, 0);
  });
  it("دستاورد «۱۰۰ وظیفه» تاریخ کسب را از دادهٔ واقعی می‌گیرد", () => {
    const d = emptyData();
    (d.tasks as unknown[]).push(...Array.from({ length: 100 }, (_, i) => rec(task("t" + i, { status: "done", completedAt: `2025-01-${String((i % 28) + 1).padStart(2, "0")}T10:00:00Z` }))));
    const a = ACHIEVEMENTS.find((x) => x.key === "tasks_100")!;
    expect(a.evaluate(d as Data)).toBe("2025-01-28");
    expect(ACHIEVEMENTS.find((x) => x.key === "study_100")!.evaluate(d as Data)).toBeNull();
  });
});
