import type { Account, Budget, Data, Debt, DebtPayment, Holding, Rate, Recurring, Rec, Trade, Transaction } from "@/core/db/types";
import { addDays, addJMonths, addJYears, diffDays, endOfJMonth, startOfJMonth, startOfWeek, today } from "@/core/lib/jalali";
import { sum } from "@/core/lib/utils";
import type { DateRange } from "@/core/lib/ranges";
import { inRange } from "@/core/lib/ranges";

/* ---------- تبدیل ارز ---------- */
export type Conv = ((amount: number, cur: string, date?: string) => number) & { missing: Set<string> };

export function makeConverter(rates: Rec<Rate>[], base: string): Conv {
  const by: Record<string, { date: string; rate: number }[]> = {};
  for (const r of rates) {
    if (r.base === base && r.rate > 0) (by[r.currency] ||= []).push({ date: r.date, rate: r.rate });
    else if (r.currency === base && r.rate > 0) (by[r.base] ||= []).push({ date: r.date, rate: 1 / r.rate });
  }
  for (const k of Object.keys(by)) by[k].sort((a, b) => (a.date < b.date ? -1 : 1));
  const missing = new Set<string>();
  const f = ((amount: number, cur: string, date?: string) => {
    if (cur === base) return amount;
    const list = by[cur];
    if (!list?.length) {
      missing.add(cur);
      return amount;
    }
    let pick = list[list.length - 1];
    if (date) {
      const le = list.filter((x) => x.date <= date);
      pick = le.length ? le[le.length - 1] : list[0];
    }
    return amount * pick.rate;
  }) as Conv;
  f.missing = missing;
  return f;
}

/* ---------- حساب‌ها ---------- */
export function accountBalances(accounts: Rec<Account>[], txs: Rec<Transaction>[], upTo?: string): Map<string, number> {
  const m = new Map<string, number>(accounts.map((a) => [a.id, a.openingBalance || 0]));
  for (const t of txs) {
    if (upTo && t.date > upTo) continue;
    if (t.type === "income") m.set(t.accountId, (m.get(t.accountId) ?? 0) + t.amount);
    else if (t.type === "expense") m.set(t.accountId, (m.get(t.accountId) ?? 0) - t.amount);
    else {
      m.set(t.accountId, (m.get(t.accountId) ?? 0) - t.amount);
      if (t.toAccountId) m.set(t.toAccountId, (m.get(t.toAccountId) ?? 0) + (t.toAmount ?? t.amount));
    }
  }
  return m;
}

/** درآمد/هزینه (انتقال بین حساب‌ها محاسبه نمی‌شود) به ارز پایه */
export function incomeExpense(txs: Rec<Transaction>[], range: DateRange, conv: Conv) {
  let income = 0;
  let expense = 0;
  const inc = new Map<string, number>();
  const exp = new Map<string, number>();
  for (const t of txs) {
    if (t.type === "transfer" || !inRange(t.date, range)) continue;
    const v = conv(t.amount, t.currency, t.date);
    if (t.type === "income") { income += v; inc.set(t.date, (inc.get(t.date) ?? 0) + v); }
    else { expense += v; exp.set(t.date, (exp.get(t.date) ?? 0) + v); }
  }
  return { income, expense, net: income - expense, inc, exp };
}

/* ---------- بودجه ---------- */
export function periodOf(scope: Budget["scope"], date: string): DateRange {
  return scope === "monthly" ? { from: startOfJMonth(date), to: endOfJMonth(date) } : { from: startOfWeek(date), to: addDays(startOfWeek(date), 6) };
}
function prevPeriodDate(scope: Budget["scope"], p: DateRange) {
  return scope === "monthly" ? addDays(p.from, -1) : addDays(p.from, -1);
}
export function budgetStatus(b: Rec<Budget>, txs: Rec<Transaction>[], conv: Conv, now = today()) {
  const spentIn = (r: DateRange) =>
    sum(txs.filter((t) => t.type === "expense" && inRange(t.date, r) && (!b.categoryId || t.categoryId === b.categoryId)).map((t) => conv(t.amount, t.currency, t.date)));
  const cur = periodOf(b.scope, now);
  let carry = 0;
  if (b.carryOver) {
    const start = periodOf(b.scope, b.createdAt.slice(0, 10)).from;
    const periods: DateRange[] = [];
    let p = periodOf(b.scope, prevPeriodDate(b.scope, cur));
    while (p.from >= start && periods.length < 60) {
      periods.unshift(p);
      p = periodOf(b.scope, prevPeriodDate(b.scope, p));
    }
    for (const per of periods) carry = Math.max(0, b.amount + carry - spentIn(per));
  }
  const spent = spentIn(cur);
  const limit = b.amount + carry;
  return { period: cur, spent, limit, carry, remaining: limit - spent, pct: limit > 0 ? (spent / limit) * 100 : 0 };
}

/* ---------- سرمایه‌گذاری ---------- */
export function holdingStats(h: Rec<Holding>, trades: Rec<Trade>[]) {
  const ts = trades.filter((t) => t.holdingId === h.id).sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? -1 : 1) : a.date < b.date ? -1 : 1));
  let qty = 0, cost = 0, realized = 0, fees = 0, invested = 0;
  for (const t of ts) {
    fees += t.fee || 0;
    if (t.side === "buy") {
      const c = t.qty * t.price + (t.fee || 0);
      cost += c; invested += c; qty += t.qty;
    } else {
      const avg = qty > 0 ? cost / qty : 0;
      const q = Math.min(t.qty, qty);
      realized += t.qty * t.price - (t.fee || 0) - avg * q;
      cost -= avg * q; qty -= q;
    }
  }
  if (qty < 1e-12) { qty = 0; cost = 0; }
  const value = qty * h.currentPrice;
  const unrealized = value - cost;
  return { qty, avgCost: qty > 0 ? cost / qty : 0, cost, value, unrealized, realized, fees, invested, roi: invested > 0 ? ((realized + unrealized) / invested) * 100 : null };
}

/* ---------- بدهی و اقساط ---------- */
export function debtStats(d: Rec<Debt>, pays: Rec<DebtPayment>[], now = today()) {
  const paid = sum(pays.filter((p) => p.debtId === d.id).map((p) => p.amount));
  const total = d.installments && d.installmentAmount ? d.installments * d.installmentAmount : d.principal;
  const remaining = Math.max(0, total - paid);
  const paidCount = d.installmentAmount ? Math.floor(paid / d.installmentAmount + 1e-9) : 0;
  const nextDue = d.firstDue && d.installments && paidCount < d.installments ? addJMonths(d.firstDue, paidCount) : undefined;
  return { paid, total, remaining, paidCount, nextDue, overdue: !!nextDue && nextDue < now && remaining > 0, pct: total > 0 ? (paid / total) * 100 : 0 };
}
export function debtDueDates(d: Rec<Debt>, pays: Rec<DebtPayment>[], range: DateRange): string[] {
  const s = debtStats(d, pays);
  if (!d.firstDue || !d.installments) return [];
  const out: string[] = [];
  for (let i = s.paidCount; i < d.installments; i++) {
    const dt = addJMonths(d.firstDue, i);
    if (dt > range.to) break;
    if (dt >= range.from) out.push(dt);
  }
  return out;
}

/* ---------- پرداخت‌های تکرارشونده ---------- */
export function occurrences(r: Pick<Recurring, "freq" | "startDate" | "endDate">, from: string, to: string): string[] {
  const out: string[] = [];
  const end = r.endDate && r.endDate < to ? r.endDate : to;
  let i = 0;
  if (r.freq === "daily") i = Math.max(0, diffDays(r.startDate, from));
  if (r.freq === "weekly") i = Math.max(0, Math.floor(diffDays(r.startDate, from) / 7));
  for (let guard = 0; guard < 1500; guard++, i++) {
    const d = r.freq === "daily" ? addDays(r.startDate, i) : r.freq === "weekly" ? addDays(r.startDate, i * 7) : r.freq === "monthly" ? addJMonths(r.startDate, i) : addJYears(r.startDate, i);
    if (d > end) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/* ---------- خالص دارایی ---------- */
export function netWorthAt(data: Data, conv: Conv, date?: string) {
  const bal = accountBalances(data.accounts.filter((a) => !a.archived || true), data.transactions, date);
  let assets = 0, liabilities = 0;
  for (const a of data.accounts) {
    const v = conv(bal.get(a.id) ?? 0, a.currency, date);
    if (v >= 0) assets += v; else liabilities += -v;
  }
  let portfolio = 0;
  for (const h of data.holdings) {
    const ts = date ? data.trades.filter((t) => t.date <= date) : data.trades;
    portfolio += conv(holdingStats(h, ts).qty * h.currentPrice, h.currency, date);
  }
  assets += portfolio;
  for (const d of data.debts) {
    if (date && d.createdAt.slice(0, 10) > date) continue;
    const pays = date ? data.debtPayments.filter((p) => p.date <= date) : data.debtPayments;
    const rem = debtStats(d, pays).remaining;
    if (d.kind === "receivable") assets += conv(rem, d.currency, date);
    else liabilities += conv(rem, d.currency, date);
  }
  return { assets, liabilities, net: assets - liabilities, portfolio };
}
