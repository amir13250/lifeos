"use client";
import { useMemo, useState } from "react";
import { Plus, Repeat } from "lucide-react";
import { useData, usePrefs, getPrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Rec } from "@/core/db/types";
import { CURRENCY_OPTIONS, CURRENCIES, fa, fmtMoney, fmtNum, fmtPct } from "@/core/lib/fa";
import { addJMonths, endOfJMonth, formatJ, today } from "@/core/lib/jalali";
import { sum } from "@/core/lib/utils";
import { DonutChart, SeriesChart } from "@/core/ui/charts";
import { CrudView } from "@/core/ui/crud";
import { Badge, Button, Card, Progress, Stat } from "@/core/ui/kit";
import { toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { accountBalances, budgetStatus, debtStats, holdingStats, makeConverter, netWorthAt, occurrences } from "./logic";
import { Landmark, Scale, TrendingUp, Wallet } from "lucide-react";

const ACC_TYPES = [["bank", "حساب بانکی"], ["cash", "پول نقد"], ["wallet", "کیف پول"], ["forex", "حساب ارزی"], ["investment", "حساب سرمایه‌گذاری"]].map(([value, label]) => ({ value, label }));
const label = (opts: { value: string; label: string }[], v?: string) => opts.find((o) => o.value === v)?.label ?? v ?? "—";
const TX_TYPES = [{ value: "income", label: "درآمد" }, { value: "expense", label: "هزینه" }, { value: "transfer", label: "انتقال" }];
const PRIORITIES = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }];
const HOLD_KINDS = [["gold", "طلا"], ["currency", "ارز"], ["crypto", "رمزارز"], ["stock", "سهام"], ["fund", "صندوق"], ["realestate", "ملک"], ["deposit", "سپرده"]].map(([value, label]) => ({ value, label }));
const DEBT_KINDS = [{ value: "loan", label: "وام" }, { value: "debt", label: "بدهی شخصی" }, { value: "receivable", label: "طلب" }];
const REC_KINDS = [["rent", "اجاره"], ["bill", "قبض"], ["subscription", "اشتراک"], ["installment", "قسط"], ["income", "درآمد تکراری"], ["other", "سایر"]].map(([value, label]) => ({ value, label }));
const FREQ = [{ value: "daily", label: "روزانه" }, { value: "weekly", label: "هفتگی" }, { value: "monthly", label: "ماهانه" }, { value: "yearly", label: "سالانه" }];
const accRef = { col: "accounts" as const, label: (r: { name: string; currency: string }) => `${r.name} (${r.currency})` };
const baseCur = () => getPrefs().baseCurrency;

function useFin() {
  const data = useData();
  const [prefs] = usePrefs();
  const conv = useMemo(() => makeConverter(data.rates, prefs.baseCurrency), [data.rates, prefs.baseCurrency]);
  const bal = useMemo(() => accountBalances(data.accounts, data.transactions), [data.accounts, data.transactions]);
  return { data, prefs, conv, bal, base: prefs.baseCurrency };
}

function Accounts() {
  const { bal } = useFin();
  return (
    <CrudView col="accounts" noun="حساب" addLabel="حساب جدید" searchText={(r) => r.name + (r.description ?? "")}
      defaults={() => ({ type: "bank", currency: baseCur(), openingBalance: 0 })}
      fields={[
        { key: "name", label: "نام حساب", type: "text", required: true },
        { key: "type", label: "نوع", type: "select", required: true, options: ACC_TYPES },
        { key: "currency", label: "ارز", type: "select", required: true, options: CURRENCY_OPTIONS },
        { key: "openingBalance", label: "موجودی اولیه", type: "number", required: true },
        { key: "description", label: "توضیحات", type: "textarea" },
      ]}
      columns={[
        { header: "نام", primary: true, render: (r) => <b>{r.name}</b> },
        { header: "نوع", render: (r) => <Badge tone="brand">{label(ACC_TYPES, r.type)}</Badge> },
        { header: "ارز", render: (r) => r.currency },
        { header: "موجودی", render: (r) => <b className={(bal.get(r.id) ?? 0) < 0 ? "text-bad" : ""}>{fmtMoney(bal.get(r.id) ?? 0, r.currency)}</b> },
        { header: "تاریخ ایجاد", render: (r) => formatJ(r.createdAt.slice(0, 10)), mobileHide: true },
      ]}
      canDelete={(r) => (store.col("transactions").some((t) => t.accountId === r.id || t.toAccountId === r.id) ? "این حساب تراکنش دارد؛ حذف آن ممکن نیست." : null)}
    />
  );
}

function Transactions() {
  const { data } = useFin();
  const an = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";
  const cn = (id?: string) => data.categories.find((a) => a.id === id)?.name ?? "—";
  return (
    <CrudView col="transactions" noun="تراکنش" addLabel="تراکنش جدید" pageSize={50}
      sort={(a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1)}
      searchText={(r) => `${r.note ?? ""} ${an(r.accountId)} ${cn(r.categoryId)} ${r.amount} ${formatJ(r.date, "numeric")}`}
      filters={[{ key: "type", label: "نوع", options: TX_TYPES, match: (r, v) => r.type === v }, { key: "acc", label: "حساب", options: data.accounts.map((a) => ({ value: a.id, label: a.name })), match: (r, v) => r.accountId === v || r.toAccountId === v }]}
      defaults={() => ({ type: "expense", date: today(), accountId: store.col("accounts")[0]?.id })}
      fields={[
        { key: "type", label: "نوع", type: "select", required: true, options: TX_TYPES },
        { key: "amount", label: "مبلغ", type: "number", required: true, min: 0 },
        { key: "accountId", label: "حساب", type: "ref", required: true, ref: accRef },
        { key: "toAccountId", label: "حساب مقصد", type: "ref", ref: accRef, showIf: (v) => v.type === "transfer" },
        { key: "toAmount", label: "مبلغ دریافتی در حساب مقصد", type: "number", help: "فقط وقتی ارز دو حساب متفاوت است", showIf: (v) => v.type === "transfer" && !!v.toAccountId && store.get("accounts", v.accountId as string)?.currency !== store.get("accounts", v.toAccountId as string)?.currency },
        { key: "categoryId", label: "دسته‌بندی", type: "ref", ref: { col: "categories", label: (r: { name: string; kind: string }) => `${r.name} (${r.kind === "income" ? "درآمد" : "هزینه"})` }, showIf: (v) => v.type !== "transfer" },
        { key: "date", label: "تاریخ", type: "date", required: true },
        { key: "note", label: "توضیحات", type: "text" },
        { key: "attachment", label: "پیوست (اختیاری)", type: "file" },
      ]}
      validate={(v) => {
        const e: Record<string, string> = {};
        if (v.type === "transfer") {
          if (!v.toAccountId) e.toAccountId = "حساب مقصد را انتخاب کنید";
          else if (v.toAccountId === v.accountId) e.toAccountId = "حساب مبدأ و مقصد نباید یکسان باشد";
          else if (store.get("accounts", v.accountId as string)?.currency !== store.get("accounts", v.toAccountId as string)?.currency && !v.toAmount) e.toAmount = "برای ارزهای متفاوت، مبلغ دریافتی را وارد کنید";
        }
        return e;
      }}
      beforeSave={(v) => {
        const acc = store.get("accounts", v.accountId as string);
        const tr = v.type === "transfer";
        return { ...v, currency: acc?.currency ?? baseCur(), categoryId: tr ? undefined : v.categoryId, toAccountId: tr ? v.toAccountId : undefined, toAmount: tr ? v.toAmount : undefined };
      }}
      columns={[
        { header: "تاریخ", render: (r) => formatJ(r.date) },
        { header: "نوع", render: (r) => <Badge tone={r.type === "income" ? "good" : r.type === "expense" ? "bad" : "info"}>{label(TX_TYPES, r.type)}</Badge> },
        { header: "مبلغ", primary: true, render: (r) => <b className={r.type === "income" ? "text-good" : r.type === "expense" ? "text-bad" : ""}>{r.type === "income" ? "+" : r.type === "expense" ? "−" : ""}{fmtMoney(r.amount, r.currency)}</b> },
        { header: "حساب", render: (r) => r.type === "transfer" ? `${an(r.accountId)} ← ${an(r.toAccountId)}` : an(r.accountId) },
        { header: "دسته", render: (r) => r.type === "transfer" ? "—" : cn(r.categoryId) },
        { header: "توضیحات", render: (r) => <span className="text-muted">{r.note ?? ""}</span>, mobileHide: true },
      ]}
    />
  );
}

function Budgets() {
  const { data, conv, base } = useFin();
  return (
    <CrudView col="budgets" noun="بودجه" addLabel="بودجه جدید" defaults={() => ({ scope: "monthly", carryOver: false })}
      fields={[
        { key: "scope", label: "دوره", type: "select", required: true, options: [{ value: "monthly", label: "ماهانه" }, { value: "weekly", label: "هفتگی" }] },
        { key: "categoryId", label: "دسته‌بندی (خالی = کل هزینه‌ها)", type: "ref", ref: { col: "categories", label: (r: { name: string }) => r.name, filter: (r: { kind: string }) => r.kind === "expense" } },
        { key: "amount", label: `سقف بودجه (${CURRENCIES[base]?.label ?? base})`, type: "number", required: true, min: 1 },
        { key: "carryOver", label: "انتقال مانده به دوره بعد", type: "bool" },
      ]}
      columns={[
        { header: "بودجه", primary: true, render: (r) => <b>{data.categories.find((c) => c.id === r.categoryId)?.name ?? "کل هزینه‌ها"} • {r.scope === "monthly" ? "ماهانه" : "هفتگی"}</b> },
        { header: "سقف", render: (r) => fmtMoney(budgetStatus(r, data.transactions, conv).limit, base) },
        { header: "هزینه واقعی", render: (r) => fmtMoney(budgetStatus(r, data.transactions, conv).spent, base) },
        { header: "مانده", render: (r) => { const s = budgetStatus(r, data.transactions, conv); return <span className={s.remaining < 0 ? "text-bad" : "text-good"}>{fmtMoney(s.remaining, base)}</span>; } },
        { header: "مصرف", className: "min-w-40", render: (r) => { const s = budgetStatus(r, data.transactions, conv); return <div className="flex items-center gap-2"><Progress value={s.pct} color={s.pct > 100 ? "var(--bad)" : s.pct > 80 ? "var(--warn)" : "var(--good)"} /><span className="text-xs">{fmtPct(s.pct)}</span></div>; } },
        { header: "انتقال", render: (r) => (r.carryOver ? <Badge tone="info">فعال</Badge> : "—"), mobileHide: true },
      ]}
    />
  );
}

function NetWorth() {
  const { data, conv, base } = useFin();
  const now = netWorthAt(data, conv);
  const series = useMemo(() => Array.from({ length: 12 }, (_, i) => { const m = addJMonths(today(), -(11 - i)); const d = i === 11 ? today() : endOfJMonth(m); const r = netWorthAt(data, conv, d); return { label: formatJ(d, "monthYear"), assets: r.assets, liabilities: r.liabilities, net: r.net }; }), [data, conv]);
  const bal = accountBalances(data.accounts, data.transactions);
  const comp: Record<string, number> = {};
  for (const a of data.accounts) { const v = conv(bal.get(a.id) ?? 0, a.currency); if (v > 0) comp[label(ACC_TYPES, a.type)] = (comp[label(ACC_TYPES, a.type)] ?? 0) + v; }
  for (const h of data.holdings) { const v = conv(holdingStats(h, data.trades).value, h.currency); if (v > 0) comp[label(HOLD_KINDS, h.kind)] = (comp[label(HOLD_KINDS, h.kind)] ?? 0) + v; }
  for (const d of data.debts) if (d.kind === "receivable") { const v = conv(debtStats(d, data.debtPayments).remaining, d.currency); if (v > 0) comp["طلب‌ها"] = (comp["طلب‌ها"] ?? 0) + v; }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="مجموع دارایی‌ها" value={fmtMoney(now.assets, base)} icon={<Wallet className="size-5" />} color="#14b57e" />
        <Stat label="مجموع بدهی‌ها" value={fmtMoney(now.liabilities, base)} icon={<Landmark className="size-5" />} color="#ef4468" />
        <Stat label="خالص دارایی" value={fmtMoney(now.net, base)} icon={<Scale className="size-5" />} color="#6d5efc" />
      </div>
      {conv.missing.size > 0 && <p className="rounded-xl bg-warn/15 p-3 text-sm text-warn">برای ارزهای {Array.from(conv.missing).join("، ")} نرخ تبدیل ثبت نشده؛ مبالغ آن‌ها بدون تبدیل جمع شده‌اند. نرخ‌ها را در «دسته‌ها و نرخ ارز» ثبت کنید.</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="تغییرات تاریخی (۱۲ ماه اخیر)" className="lg:col-span-2"><SeriesChart data={series} kind="area" series={[{ key: "net", name: "خالص دارایی", color: "#6d5efc" }, { key: "assets", name: "دارایی", color: "#14b57e" }, { key: "liabilities", name: "بدهی", color: "#ef4468" }]} fmt={(n) => fmtMoney(n, base)} height={280} />
          <p className="mt-2 text-xs text-muted">ارزش تاریخی سرمایه‌گذاری‌ها با قیمت فعلی و تعداد داشتهٔ آن روز برآورد می‌شود.</p></Card>
        <Card title="ترکیب دارایی‌ها"><DonutChart data={Object.entries(comp).map(([name, value]) => ({ name, value }))} fmt={(n) => fmtMoney(n, base)} /></Card>
      </div>
    </div>
  );
}

function Portfolio() {
  const { data, conv, base } = useFin();
  const stats = data.holdings.map((h) => ({ h, s: holdingStats(h, data.trades) }));
  const total = sum(stats.map((x) => conv(x.s.value, x.h.currency)));
  const cost = sum(stats.map((x) => conv(x.s.cost, x.h.currency)));
  const realized = sum(stats.map((x) => conv(x.s.realized, x.h.currency)));
  const hn = (id: string) => data.holdings.find((h) => h.id === id)?.name ?? "—";
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="ارزش فعلی پرتفوی" value={fmtMoney(total, base)} icon={<TrendingUp className="size-5" />} color="#6d5efc" />
        <Stat label="بهای تمام‌شده" value={fmtMoney(cost, base)} color="#64748b" />
        <Stat label="سود/زیان تحقق‌نیافته" value={<span className={total - cost >= 0 ? "text-good" : "text-bad"}>{fmtMoney(total - cost, base)}</span>} />
        <Stat label="سود/زیان تحقق‌یافته" value={<span className={realized >= 0 ? "text-good" : "text-bad"}>{fmtMoney(realized, base)}</span>} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="ارزش و بهای تمام‌شده هر دارایی" className="lg:col-span-2"><SeriesChart kind="bar" data={stats.map(({ h, s }) => ({ label: h.name, value: conv(s.value, h.currency), cost: conv(s.cost, h.currency) }))} series={[{ key: "value", name: "ارزش فعلی", color: "#6d5efc" }, { key: "cost", name: "بهای تمام‌شده", color: "#9a98b8" }]} fmt={(n) => fmtMoney(n, base)} /></Card>
        <Card title="ترکیب پرتفوی"><DonutChart data={stats.map(({ h, s }) => ({ name: h.name, value: conv(s.value, h.currency) }))} fmt={(n) => fmtMoney(n, base)} /></Card>
      </div>
      <CrudView col="holdings" title="دارایی‌ها" noun="دارایی" addLabel="دارایی جدید" defaults={() => ({ kind: "gold", currency: baseCur(), priceDate: today(), currentPrice: 0 })}
        fields={[
          { key: "name", label: "نام دارایی", type: "text", required: true },
          { key: "kind", label: "نوع", type: "select", required: true, options: HOLD_KINDS },
          { key: "currency", label: "ارز قیمت‌گذاری", type: "select", required: true, options: CURRENCY_OPTIONS },
          { key: "unit", label: "واحد (گرم، سهم، عدد…)", type: "text" },
          { key: "currentPrice", label: "قیمت فعلی هر واحد", type: "number", required: true, min: 0 },
          { key: "priceDate", label: "تاریخ قیمت", type: "date", required: true },
          { key: "priceSource", label: "منبع قیمت", type: "text", default: "ثبت دستی" },
        ]}
        cascade={[["trades", "holdingId"]]}
        columns={[
          { header: "دارایی", primary: true, render: (r) => <b>{r.name}</b> },
          { header: "نوع", render: (r) => label(HOLD_KINDS, r.kind) },
          { header: "مقدار", render: (r) => `${fmtNum(holdingStats(r, data.trades).qty, 4)} ${r.unit ?? ""}` },
          { header: "میانگین خرید", render: (r) => fmtMoney(holdingStats(r, data.trades).avgCost, r.currency) },
          { header: "قیمت فعلی", render: (r) => <span>{fmtMoney(r.currentPrice, r.currency)}<span className="block text-xs text-muted">{formatJ(r.priceDate)}</span></span> },
          { header: "ارزش", render: (r) => fmtMoney(holdingStats(r, data.trades).value, r.currency) },
          { header: "سود/زیان تحقق‌نیافته", render: (r) => { const u = holdingStats(r, data.trades).unrealized; return <span className={u >= 0 ? "text-good" : "text-bad"}>{fmtMoney(u, r.currency)}</span>; } },
          { header: "تحقق‌یافته", render: (r) => fmtMoney(holdingStats(r, data.trades).realized, r.currency) },
          { header: "بازده", render: (r) => { const x = holdingStats(r, data.trades).roi; return x == null ? "—" : <span className={x >= 0 ? "text-good" : "text-bad"}>{fmtPct(x, 1)}</span>; } },
        ]}
      />
      <CrudView col="trades" title="خرید و فروش" noun="معامله" addLabel="معامله جدید" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ side: "buy", date: today(), fee: 0 })}
        fields={[
          { key: "holdingId", label: "دارایی", type: "ref", required: true, ref: { col: "holdings", label: (r: { name: string }) => r.name } },
          { key: "side", label: "نوع", type: "select", required: true, options: [{ value: "buy", label: "خرید" }, { value: "sell", label: "فروش" }] },
          { key: "qty", label: "مقدار/تعداد", type: "number", required: true, min: 0 },
          { key: "price", label: "قیمت هر واحد", type: "number", required: true, min: 0 },
          { key: "fee", label: "کارمزد", type: "number", min: 0 },
          { key: "date", label: "تاریخ", type: "date", required: true },
          { key: "note", label: "توضیحات", type: "text" },
        ]}
        validate={(v) => {
          if (v.side !== "sell" || !v.holdingId) return;
          const h = store.get("holdings", v.holdingId as string);
          if (h && (v.qty as number) > holdingStats(h, store.col("trades").filter((t) => t.date <= (v.date as string))).qty + 1e-9) return { qty: "مقدار فروش از موجودی بیشتر است" };
        }}
        columns={[
          { header: "تاریخ", render: (r) => formatJ(r.date) },
          { header: "دارایی", primary: true, render: (r) => hn(r.holdingId) },
          { header: "نوع", render: (r) => <Badge tone={r.side === "buy" ? "good" : "warn"}>{r.side === "buy" ? "خرید" : "فروش"}</Badge> },
          { header: "مقدار", render: (r) => fmtNum(r.qty, 4) },
          { header: "قیمت", render: (r) => fmtNum(r.price, 2) },
          { header: "کارمزد", render: (r) => fmtNum(r.fee, 2) },
        ]}
      />
    </div>
  );
}

function Debts() {
  const { data } = useFin();
  const dn = (id: string) => data.debts.find((d) => d.id === id)?.title ?? "—";
  return (
    <div className="flex flex-col gap-6">
      <CrudView col="debts" noun="مورد" addLabel="وام/بدهی/طلب جدید" defaults={() => ({ kind: "loan", currency: baseCur() })} cascade={[["debtPayments", "debtId"]]}
        fields={[
          { key: "title", label: "عنوان", type: "text", required: true },
          { key: "kind", label: "نوع", type: "select", required: true, options: DEBT_KINDS },
          { key: "party", label: "طرف حساب / بانک", type: "text" },
          { key: "principal", label: "مبلغ اولیه", type: "number", required: true, min: 0 },
          { key: "currency", label: "ارز", type: "select", required: true, options: CURRENCY_OPTIONS },
          { key: "installments", label: "تعداد اقساط", type: "number", min: 1 },
          { key: "installmentAmount", label: "مبلغ هر قسط", type: "number", min: 0 },
          { key: "firstDue", label: "سررسید اولین قسط", type: "date" },
          { key: "interestRate", label: "نرخ بهره (٪ سالانه)", type: "number", min: 0 },
          { key: "note", label: "توضیحات", type: "textarea" },
        ]}
        columns={[
          { header: "عنوان", primary: true, render: (r) => <span><b>{r.title}</b><span className="block text-xs text-muted">{r.party}</span></span> },
          { header: "نوع", render: (r) => <Badge tone={r.kind === "receivable" ? "good" : "bad"}>{label(DEBT_KINDS, r.kind)}</Badge> },
          { header: "مبلغ اولیه", render: (r) => fmtMoney(r.principal, r.currency) },
          { header: "مانده", render: (r) => <b>{fmtMoney(debtStats(r, data.debtPayments).remaining, r.currency)}</b> },
          { header: "اقساط", render: (r) => r.installments ? `${fa(debtStats(r, data.debtPayments).paidCount)} از ${fa(r.installments)}` : "—" },
          { header: "پرداخت‌شده", className: "min-w-32", render: (r) => <Progress value={debtStats(r, data.debtPayments).pct} color="var(--good)" /> },
          { header: "سررسید بعدی", render: (r) => { const s = debtStats(r, data.debtPayments); return s.nextDue ? <span className={s.overdue ? "text-bad" : ""}>{formatJ(s.nextDue)}</span> : "—"; } },
        ]}
      />
      <CrudView col="debtPayments" title="پرداخت‌های انجام‌شده" noun="پرداخت" addLabel="ثبت پرداخت" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
        fields={[
          { key: "debtId", label: "وام/بدهی", type: "ref", required: true, ref: { col: "debts", label: (r: { title: string }) => r.title } },
          { key: "amount", label: "مبلغ پرداخت", type: "number", required: true, min: 0 },
          { key: "date", label: "تاریخ", type: "date", required: true },
          { key: "note", label: "توضیحات", type: "text" },
        ]}
        columns={[{ header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "مورد", primary: true, render: (r) => dn(r.debtId) }, { header: "مبلغ", render: (r) => { const d = data.debts.find((x) => x.id === r.debtId); return fmtMoney(r.amount, d?.currency ?? baseCur()); } }, { header: "توضیحات", render: (r) => r.note ?? "" }]}
      />
    </div>
  );
}

function FinGoals() {
  const { data } = useFin();
  const cur = (id: string) => sum(data.finDeposits.filter((d) => d.goalId === id).map((d) => d.amount));
  return (
    <div className="flex flex-col gap-6">
      <CrudView col="finGoals" noun="هدف مالی" addLabel="هدف مالی جدید" defaults={() => ({ currency: baseCur(), priority: "medium" })} cascade={[["finDeposits", "goalId"]]}
        fields={[
          { key: "title", label: "عنوان", type: "text", required: true },
          { key: "target", label: "مبلغ هدف", type: "number", required: true, min: 1 },
          { key: "currency", label: "ارز", type: "select", required: true, options: CURRENCY_OPTIONS },
          { key: "targetDate", label: "تاریخ هدف", type: "date" },
          { key: "priority", label: "اولویت", type: "select", required: true, options: PRIORITIES },
          { key: "accountId", label: "حساب مرتبط", type: "ref", ref: accRef },
          { key: "note", label: "توضیحات", type: "textarea" },
        ]}
        columns={[
          { header: "هدف", primary: true, render: (r) => <b>{r.title}</b> },
          { header: "اولویت", render: (r) => label(PRIORITIES, r.priority) },
          { header: "مبلغ فعلی / هدف", render: (r) => `${fmtMoney(cur(r.id), r.currency)} / ${fmtMoney(r.target, r.currency)}` },
          { header: "مراحل", className: "min-w-44", render: (r) => { const p = Math.min(100, (cur(r.id) / r.target) * 100); return <div><Progress value={p} color="var(--good)" /><div className="mt-1 flex gap-1">{[25, 50, 75, 100].map((m) => <Badge key={m} tone={p >= m ? "good" : "neutral"}>{fa(m)}٪</Badge>)}</div></div>; } },
          { header: "تاریخ هدف", render: (r) => formatJ(r.targetDate) },
        ]}
      />
      <CrudView col="finDeposits" title="تاریخچه واریزها" noun="واریز" addLabel="ثبت واریز" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
        fields={[
          { key: "goalId", label: "هدف", type: "ref", required: true, ref: { col: "finGoals", label: (r: { title: string }) => r.title } },
          { key: "amount", label: "مبلغ", type: "number", required: true, min: 0 },
          { key: "date", label: "تاریخ", type: "date", required: true },
          { key: "note", label: "توضیحات", type: "text" },
        ]}
        columns={[{ header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "هدف", primary: true, render: (r) => data.finGoals.find((g) => g.id === r.goalId)?.title ?? "—" }, { header: "مبلغ", render: (r) => fmtMoney(r.amount, data.finGoals.find((g) => g.id === r.goalId)?.currency ?? baseCur()) }, { header: "توضیحات", render: (r) => r.note ?? "" }]}
      />
    </div>
  );
}

function Recurring() {
  const next = (r: Rec<{ freq: "daily" | "weekly" | "monthly" | "yearly"; startDate: string; endDate?: string }>) => occurrences(r, today(), addJMonths(today(), 14))[0];
  const pay = async (r: Rec<import("@/core/db/types").Recurring>) => {
    const acc = store.get("accounts", r.accountId ?? "") ?? store.col("accounts")[0];
    if (!acc) return toast.error("ابتدا یک حساب بسازید");
    await store.create("transactions", { type: r.direction, amount: r.amount, currency: acc.currency, accountId: acc.id, categoryId: r.categoryId, date: today(), note: r.title });
    toast.success("تراکنش ثبت شد");
  };
  return (
    <CrudView col="recurring" noun="مورد" addLabel="پرداخت/درآمد تکراری" defaults={() => ({ kind: "bill", direction: "expense", currency: baseCur(), freq: "monthly", startDate: today() })}
      fields={[
        { key: "title", label: "عنوان", type: "text", required: true },
        { key: "kind", label: "نوع", type: "select", required: true, options: REC_KINDS },
        { key: "direction", label: "جهت", type: "select", required: true, options: [{ value: "expense", label: "پرداخت" }, { value: "income", label: "دریافت" }] },
        { key: "amount", label: "مبلغ", type: "number", required: true, min: 0 },
        { key: "currency", label: "ارز", type: "select", required: true, options: CURRENCY_OPTIONS },
        { key: "freq", label: "تکرار", type: "select", required: true, options: FREQ },
        { key: "startDate", label: "تاریخ شروع", type: "date", required: true },
        { key: "endDate", label: "تاریخ پایان", type: "date" },
        { key: "accountId", label: "حساب", type: "ref", ref: accRef },
        { key: "categoryId", label: "دسته‌بندی", type: "ref", ref: { col: "categories", label: (r: { name: string }) => r.name } },
        { key: "note", label: "توضیحات", type: "text" },
      ]}
      columns={[
        { header: "عنوان", primary: true, render: (r) => <b>{r.title}</b> },
        { header: "نوع", render: (r) => label(REC_KINDS, r.kind) },
        { header: "مبلغ", render: (r) => <span className={r.direction === "income" ? "text-good" : ""}>{fmtMoney(r.amount, r.currency)}</span> },
        { header: "تکرار", render: (r) => label(FREQ, r.freq) },
        { header: "سررسید بعدی", render: (r) => formatJ(next(r)) },
      ]}
      rowActions={(r) => <Button variant="soft" size="sm" onClick={() => pay(r)} title="ثبت تراکنش امروز"><Repeat className="size-4" />ثبت</Button>}
    />
  );
}

function FinSettings() {
  const { data, base, conv } = useFin();
  const [, setX] = useState(0);
  void setX;
  const used = Array.from(new Set([...data.accounts.map((a) => a.currency), ...data.debts.map((a) => a.currency), ...data.holdings.map((a) => a.currency)])).filter((c) => c !== base);
  const missing = used.filter((c) => conv(1, c) === 1 && !data.rates.some((r) => r.currency === c || r.base === c));
  return (
    <div className="flex flex-col gap-6">
      {missing.length > 0 && <p className="rounded-xl bg-warn/15 p-3 text-sm text-warn">برای ارزهای {missing.join("، ")} هنوز نرخ تبدیل به {CURRENCIES[base]?.label ?? base} ثبت نشده است.</p>}
      <CrudView col="categories" title="دسته‌بندی‌های شخصی" noun="دسته‌بندی" addLabel="دسته‌بندی جدید" defaults={() => ({ kind: "expense", color: "#6d5efc" })}
        fields={[{ key: "name", label: "نام", type: "text", required: true }, { key: "kind", label: "نوع", type: "select", required: true, options: [{ value: "expense", label: "هزینه" }, { value: "income", label: "درآمد" }] }, { key: "color", label: "رنگ", type: "color" }]}
        canDelete={(r) => (store.col("transactions").some((t) => t.categoryId === r.id) ? "این دسته در تراکنش‌ها استفاده شده است." : null)}
        columns={[{ header: "نام", primary: true, render: (r) => <span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: r.color }} />{r.name}</span> }, { header: "نوع", render: (r) => <Badge tone={r.kind === "income" ? "good" : "bad"}>{r.kind === "income" ? "درآمد" : "هزینه"}</Badge> }]}
        toolbar={data.categories.length === 0 ? <Button variant="soft" onClick={async () => { for (const [n, k] of [["خوراک", "expense"], ["حمل‌ونقل", "expense"], ["مسکن", "expense"], ["سلامت", "expense"], ["تفریح", "expense"], ["حقوق", "income"], ["سایر درآمدها", "income"]] as const) await store.create("categories", { name: n, kind: k }); toast.success("دسته‌های پیشنهادی افزوده شد"); }}><Plus className="size-4" />افزودن دسته‌های پیشنهادی</Button> : undefined}
      />
      <CrudView col="rates" title={`نرخ تبدیل به ${CURRENCIES[base]?.label ?? base} (ارز پایه)`} noun="نرخ" addLabel="نرخ جدید" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ base, date: today(), source: "ثبت دستی" })}
        fields={[
          { key: "currency", label: "ارز", type: "select", required: true, options: CURRENCY_OPTIONS.filter((o) => o.value !== base) },
          { key: "rate", label: `ارزش هر واحد به ${CURRENCIES[base]?.label ?? base}`, type: "number", required: true, min: 0 },
          { key: "date", label: "تاریخ نرخ", type: "date", required: true },
          { key: "source", label: "منبع نرخ", type: "text", required: true },
          { key: "base", label: "", type: "text", showIf: () => false, default: base },
        ]}
        columns={[{ header: "ارز", primary: true, render: (r) => <b>{r.currency}</b> }, { header: "نرخ", render: (r) => `${fmtNum(r.rate, 4)} ${CURRENCIES[r.base]?.symbol ?? r.base}` }, { header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "منبع", render: (r) => r.source ?? "—" }]}
      />
    </div>
  );
}

export default function FinanceModule({ sub }: { sub?: string }) {
  const tab = useTab("finance", sub);
  return (
    <ModuleFrame mod="finance" sub={sub}>
      {tab === "dashboard" && <DashboardGrid scope="finance" builtins={SCOPE_BUILTINS.finance} defaultRange="thisMonth" />}
      {tab === "accounts" && <Accounts />}
      {tab === "transactions" && <Transactions />}
      {tab === "budgets" && <Budgets />}
      {tab === "networth" && <NetWorth />}
      {tab === "portfolio" && <Portfolio />}
      {tab === "debts" && <Debts />}
      {tab === "goals" && <FinGoals />}
      {tab === "recurring" && <Recurring />}
      {tab === "settings" && <FinSettings />}
    </ModuleFrame>
  );
}
