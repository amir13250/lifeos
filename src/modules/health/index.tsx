"use client";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Plus, Star, Trash2 } from "lucide-react";
import { useData, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { MealSlot, Rec, MealPlan } from "@/core/db/types";
import { fa, fmtNum, fmtPct } from "@/core/lib/fa";
import { addDays, formatJ, nowTime, startOfWeek, today } from "@/core/lib/jalali";
import { inRange, previousRange, resolveRange } from "@/core/lib/ranges";
import { avg, cn } from "@/core/lib/utils";
import { SeriesChart } from "@/core/ui/charts";
import { CrudView } from "@/core/ui/crud";
import { DataForm, NumberInput } from "@/core/ui/form";
import { Badge, Button, Card, DeltaBadge, Empty, Modal, Segmented, Stat } from "@/core/ui/kit";
import { RangePicker, useRange } from "@/core/ui/range";
import { ReportActions, ReportView } from "@/core/ui/report";
import { toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { pctChange } from "@/core/lib/utils";
import { buildDoctorReport } from "../reports/builders";
import { GLUCOSE_KINDS, SLOTS, bmi, bmiLabel, eA1c, glucoseStats, ingredientsToText, kindLabel, outOfRange, parseIngredients } from "./logic";

function TargetRange() {
  const [prefs, setPrefs] = usePrefs();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">محدودهٔ هدف قند:</span>
      <div className="w-24"><NumberInput value={prefs.glucoseMin} onChange={(v) => v != null && setPrefs({ glucoseMin: v })} /></div>
      <span>تا</span>
      <div className="w-24"><NumberInput value={prefs.glucoseMax} onChange={(v) => v != null && setPrefs({ glucoseMax: v })} /></div>
      <span className="text-muted">mg/dL</span>
    </div>
  );
}

function Glucose() {
  const data = useData();
  const [prefs] = usePrefs();
  const [sel, setSel, range] = useRange("last30");
  const [group, setGroup] = useState<"day" | "week" | "month">("day");
  const list = useMemo(() => data.glucose.filter((g) => inRange(g.date, range)).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1)), [data.glucose, range]);
  const st = glucoseStats(list, prefs.glucoseMin, prefs.glucoseMax);
  const points = list.map((g) => ({ label: `${formatJ(g.date, "dayMonth")} ${fa(g.time)}`, value: g.value }));
  const grouped = useMemo(() => {
    const m = new Map<string, number[]>();
    const keyOf = (d: string) => (group === "day" ? d : group === "week" ? startOfWeek(d) : d.slice(0, 7));
    for (const g of list) (m.get(keyOf(g.date)) ?? m.set(keyOf(g.date), []).get(keyOf(g.date))!).push(g.value);
    return Array.from(m, ([k, v]) => ({ label: group === "month" ? k : formatJ(k.length === 7 ? k + "-01" : k, "dayMonth"), avg: Math.round(avg(v)!) }));
  }, [list, group]);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><RangePicker value={sel} onChange={setSel} /><TargetRange /></div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat label="میانگین" value={st.avg == null ? "—" : fmtNum(st.avg)} />
        <Stat label="حداقل" value={st.min == null ? "—" : fmtNum(st.min)} />
        <Stat label="حداکثر" value={st.max == null ? "—" : fmtNum(st.max)} />
        <Stat label="تعداد" value={fa(st.count)} />
        <Stat label="داخل محدوده" value={fmtPct(st.inRangePct)} color="#14b57e" />
        <Stat label="میانگین ناشتا" value={st.fastingAvg == null ? "—" : fmtNum(st.fastingAvg)} />
        <Stat label="میانگین بعد از غذا" value={st.afterMealAvg == null ? "—" : fmtNum(st.afterMealAvg)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="روند قند خون"><SeriesChart data={points} series={[{ key: "value", name: "قند خون", color: "#ef4468" }]} refArea={{ y1: prefs.glucoseMin, y2: prefs.glucoseMax }} fmt={(n) => `${fmtNum(n)} mg/dL`} /></Card>
        <Card title="میانگین‌ها" action={<Segmented value={group} onChange={setGroup} options={[{ value: "day", label: "روزانه" }, { value: "week", label: "هفتگی" }, { value: "month", label: "ماهانه" }]} />}><SeriesChart kind="bar" data={grouped} series={[{ key: "avg", name: "میانگین", color: "#6d5efc" }]} fmt={(n) => `${fmtNum(n)} mg/dL`} /></Card>
      </div>
      <CrudView col="glucose" title="اندازه‌گیری‌ها" noun="اندازه‌گیری" addLabel="ثبت قند خون" pageSize={40}
        filter={(r) => inRange(r.date, range)} sort={(a, b) => (a.date + a.time < b.date + b.time ? 1 : -1)}
        searchText={(r) => `${r.value} ${kindLabel(r.kind)} ${r.note ?? ""} ${(r.tags ?? []).join(" ")}`}
        filters={[{ key: "kind", label: "نوع", options: GLUCOSE_KINDS, match: (r, v) => r.kind === v }]}
        defaults={() => ({ date: today(), time: nowTime(), kind: "fasting" })}
        fields={[
          { key: "value", label: "مقدار (mg/dL)", type: "number", required: true, min: 10, max: 900 },
          { key: "kind", label: "نوع اندازه‌گیری", type: "select", required: true, options: GLUCOSE_KINDS },
          { key: "date", label: "تاریخ", type: "date", required: true },
          { key: "time", label: "ساعت", type: "time", required: true },
          { key: "tags", label: "برچسب‌ها", type: "tags" },
          { key: "note", label: "توضیحات", type: "textarea" },
        ]}
        columns={[
          { header: "تاریخ", render: (r) => formatJ(r.date) },
          { header: "ساعت", render: (r) => fa(r.time) },
          { header: "مقدار", primary: true, render: (r) => <b className={outOfRange(r.value, prefs.glucoseMin, prefs.glucoseMax) ? "text-bad" : "text-good"}>{fmtNum(r.value)} {outOfRange(r.value, prefs.glucoseMin, prefs.glucoseMax) && <Badge tone="bad">خارج از محدوده</Badge>}</b> },
          { header: "نوع", render: (r) => kindLabel(r.kind) },
          { header: "برچسب", render: (r) => (r.tags ?? []).map((t) => <Badge key={t} tone="brand" className="ml-1">{t}</Badge>), mobileHide: true },
          { header: "توضیحات", render: (r) => <span className="text-muted">{r.note ?? ""}</span>, mobileHide: true },
        ]}
      />
    </div>
  );
}

function Hba1c() {
  const data = useData();
  const list = [...data.hba1c].sort((a, b) => (a.date < b.date ? -1 : 1));
  const last90 = data.glucose.filter((g) => inRange(g.date, { from: addDays(today(), -89), to: today() }));
  const a = avg(last90.map((g) => g.value));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="روند نتایج آزمایشگاهی HbA1c" className="lg:col-span-2"><SeriesChart data={list.map((h) => ({ label: formatJ(h.date, "monthYear") + " " + fa(formatJ(h.date, "dayMonth").split(" ")[0]), value: h.value }))} series={[{ key: "value", name: "HbA1c", color: "#8b5cf6" }]} fmt={(n) => fmtPct(n, 1)} /></Card>
        <Card title="برآورد eA1c (غیر آزمایشگاهی)">
          <div className="flex flex-col gap-2 text-sm">
            <div className="text-3xl font-black text-muted">{a != null && last90.length >= 10 ? fmtPct(eA1c(a), 1) : "—"}</div>
            <p className="leading-7 text-muted">میانگین {fa(last90.length)} اندازه‌گیری قند ۹۰ روز اخیر: {a == null ? "—" : fmtNum(a)} mg/dL</p>
            <p className="rounded-xl bg-warn/12 p-3 text-xs leading-6 text-warn">فرمول: eA1c = (میانگین قند + ۴۶٫۷) ÷ ۲۸٫۷ (ADAG). این عدد فقط یک برآورد از اندازه‌گیری‌های پراکندهٔ شماست، حداقل ۱۰ اندازه‌گیری لازم است و <b>جایگزین آزمایش HbA1c نیست</b>؛ برای تصمیم‌های درمانی فقط به نتیجهٔ آزمایشگاه و نظر پزشک تکیه کنید.</p>
          </div>
        </Card>
      </div>
      <CrudView col="hba1c" title="نتایج آزمایش" noun="نتیجه" addLabel="ثبت نتیجه آزمایش" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
        fields={[{ key: "value", label: "مقدار HbA1c (٪)", type: "number", required: true, min: 3, max: 20 }, { key: "date", label: "تاریخ آزمایش", type: "date", required: true }, { key: "note", label: "توضیحات", type: "textarea" }]}
        columns={[{ header: "تاریخ آزمایش", render: (r) => formatJ(r.date) }, { header: "HbA1c", primary: true, render: (r) => <b>{fmtPct(r.value, 1)}</b> }, { header: "توضیحات", render: (r) => r.note ?? "" }]}
      />
    </div>
  );
}

function Body() {
  const data = useData();
  const [prefs, setPrefs] = usePrefs();
  const [sel, setSel, range] = useRange("last3m");
  const list = data.body.filter((b) => inRange(b.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const prev = data.body.filter((b) => inRange(b.date, previousRange(sel.key, range)));
  const cmp = (k: "weight" | "fat" | "muscle" | "waist") => ({ cur: avg(list.filter((b) => b[k] != null).map((b) => b[k]!)), prev: avg(prev.filter((b) => b[k] != null).map((b) => b[k]!)) });
  const series = list.map((b) => ({ label: formatJ(b.date, "dayMonth"), weight: b.weight ?? null, fat: b.fat ?? null, muscle: b.muscle ?? null, water: b.water ?? null }));
  const lastW = [...data.body].filter((b) => b.weight != null).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const h = lastW?.height ?? prefs.height;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <RangePicker value={sel} onChange={setSel} />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">هدف وزن (کیلوگرم):</span><div className="w-24"><NumberInput value={prefs.weightGoal} onChange={(v) => setPrefs({ weightGoal: v })} /></div>
          <span className="text-muted">قد (سانتی‌متر):</span><div className="w-24"><NumberInput value={prefs.height} onChange={(v) => setPrefs({ height: v })} /></div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="آخرین وزن" value={lastW ? `${fmtNum(lastW.weight, 1)} کیلوگرم` : "—"} sub={lastW ? formatJ(lastW.date) : undefined} />
        <Stat label="BMI" value={fmtNum(bmi(lastW?.weight, h), 1)} sub={bmiLabel(bmi(lastW?.weight, h))} />
        <Stat label="تا هدف وزن" value={prefs.weightGoal && lastW?.weight ? `${fmtNum(Math.abs(lastW.weight - prefs.weightGoal), 1)} کیلوگرم` : "—"} sub={prefs.weightGoal ? `هدف: ${fmtNum(prefs.weightGoal, 1)}` : "هدف تعیین نشده"} />
        <Stat label="تعداد ثبت در بازه" value={fa(list.length)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="تغییر وزن"><SeriesChart data={series} series={[{ key: "weight", name: "وزن", color: "#6d5efc" }]} refLines={prefs.weightGoal ? [{ y: prefs.weightGoal, color: "var(--good)" }] : []} fmt={(n) => `${fmtNum(n, 1)} kg`} /></Card>
        <Card title="روند ترکیب بدن"><SeriesChart data={series} kind="line" series={[{ key: "fat", name: "چربی ٪", color: "#f5a524" }, { key: "muscle", name: "عضله", color: "#14b57e" }, { key: "water", name: "آب ٪", color: "#2f9bff" }]} /></Card>
      </div>
      <Card title="مقایسه با بازهٔ قبلی هم‌طول">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([["weight", "میانگین وزن"], ["fat", "چربی بدن"], ["muscle", "توده عضلانی"], ["waist", "دور کمر"]] as const).map(([k, l]) => { const c = cmp(k); return <div key={k} className="rounded-2xl bg-surface-2 p-3 text-sm"><div className="text-xs text-muted">{l}</div><div className="font-bold">{c.cur == null ? "—" : fmtNum(c.cur, 1)}</div><div className="mt-1 flex items-center gap-2 text-xs text-muted">قبل: {c.prev == null ? "—" : fmtNum(c.prev, 1)} <DeltaBadge value={pctChange(c.cur, c.prev)} inverse /></div></div>; })}
        </div>
      </Card>
      <CrudView col="body" title="ثبت‌ها" noun="ثبت" addLabel="ثبت جدید" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today(), height: prefs.height })}
        fields={[
          { key: "date", label: "تاریخ", type: "date", required: true },
          { key: "weight", label: "وزن (kg)", type: "number", min: 20, max: 400 },
          { key: "height", label: "قد (cm)", type: "number", min: 80, max: 250 },
          { key: "fat", label: "درصد چربی", type: "number", min: 1, max: 80 },
          { key: "muscle", label: "توده عضلانی (kg)", type: "number", min: 1 },
          { key: "water", label: "درصد آب بدن", type: "number", min: 1, max: 90 },
          { key: "visceral", label: "چربی احشایی", type: "number", min: 0 },
          { key: "waist", label: "دور کمر (cm)", type: "number", min: 20 },
          { key: "hip", label: "دور باسن (cm)", type: "number", min: 20 },
          { key: "note", label: "توضیحات", type: "text" },
        ]}
        validate={(v) => (v.weight == null && v.fat == null && v.muscle == null && v.waist == null && v.water == null ? { weight: "حداقل یکی از مقادیر را وارد کنید" } : undefined)}
        columns={[
          { header: "تاریخ", render: (r) => formatJ(r.date) },
          { header: "وزن", primary: true, render: (r) => (r.weight != null ? <b>{fmtNum(r.weight, 1)}</b> : "—") },
          { header: "BMI", render: (r) => fmtNum(bmi(r.weight, r.height ?? prefs.height), 1) },
          { header: "چربی ٪", render: (r) => fmtNum(r.fat, 1) },
          { header: "عضله", render: (r) => fmtNum(r.muscle, 1) },
          { header: "آب ٪", render: (r) => fmtNum(r.water, 1), mobileHide: true },
          { header: "احشایی", render: (r) => fmtNum(r.visceral, 0), mobileHide: true },
          { header: "کمر", render: (r) => fmtNum(r.waist, 1) },
          { header: "باسن", render: (r) => fmtNum(r.hip, 1), mobileHide: true },
        ]}
      />
    </div>
  );
}

/* ------------------------- برنامه غذایی ------------------------- */
const nutri = (e: Rec<MealPlan>, foods: ReturnType<typeof useData>["foods"]) => {
  const f = foods.find((x) => x.id === e.foodId);
  return { name: f?.name ?? e.name ?? "—", cal: (f?.calories ?? 0) * e.servings, p: (f?.protein ?? 0) * e.servings, c: (f?.carbs ?? 0) * e.servings, f: (f?.fat ?? 0) * e.servings };
};

function Meals() {
  const data = useData();
  const [prefs] = usePrefs();
  const [view, setView] = useState<"plan" | "foods" | "shop">("plan");
  const [person, setPerson] = useState<"a" | "b">("a");
  const [week, setWeek] = useState(startOfWeek(today()));
  const [edit, setEdit] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [copy, setCopy] = useState<{ date: string; slot?: MealSlot } | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const names = { a: prefs.personA, b: prefs.personB };
  const entries = data.mealPlan.filter((e) => e.person === person && e.date >= days[0] && e.date <= days[6]);

  async function copyEntries(v: Record<string, unknown>) {
    const src = data.mealPlan.filter((e) => e.person === person && e.date === copy!.date && (!copy!.slot || e.slot === copy!.slot));
    const toPerson = (v.toPerson as "a" | "b") ?? person;
    for (const e of src) await store.create("mealPlan", { person: toPerson, date: v.targetDate as string, slot: copy!.slot ? ((v.targetSlot as MealSlot) ?? e.slot) : e.slot, foodId: e.foodId, name: e.name, servings: e.servings });
    toast.success(`${fa(src.length)} مورد کپی شد`);
    setCopy(null);
  }
  const shop = useMemo(() => {
    const persons = ["a", "b"] as const;
    const m = new Map<string, { name: string; unit: string; qty: number }>();
    for (const e of data.mealPlan) {
      if (e.date < days[0] || e.date > days[6]) continue;
      const f = data.foods.find((x) => x.id === e.foodId);
      if (!f || !persons.includes(e.person)) continue;
      for (const i of f.ingredients) { const k = `${i.name}|${i.unit}`; const cur = m.get(k) ?? { name: i.name, unit: i.unit, qty: 0 }; cur.qty += i.qty * e.servings; m.set(k, cur); }
    }
    return Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name, "fa"));
  }, [data.mealPlan, data.foods, week]); // eslint-disable-line react-hooks/exhaustive-deps
  const [checked, setChecked] = useState<Set<string>>(new Set());

  return (
    <div className="flex flex-col gap-4">
      <Segmented value={view} onChange={setView} options={[{ value: "plan", label: "برنامه هفتگی" }, { value: "foods", label: "غذاها و دستور پخت" }, { value: "shop", label: "فهرست خرید" }]} />
      {view !== "foods" && (
        <div className="flex flex-wrap items-center gap-3">
          {view === "plan" && <Segmented value={person} onChange={setPerson} options={[{ value: "a", label: names.a }, { value: "b", label: names.b }]} />}
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={() => setWeek(addDays(week, -7))} aria-label="هفته قبل"><ChevronRight className="size-5" /></Button>
            <span className="min-w-44 text-center text-sm font-medium">{formatJ(days[0], "dayMonth")} تا {formatJ(days[6])}</span>
            <Button variant="outline" size="icon" onClick={() => setWeek(addDays(week, 7))} aria-label="هفته بعد"><ChevronLeft className="size-5" /></Button>
            <Button variant="ghost" size="sm" onClick={() => setWeek(startOfWeek(today()))}>این هفته</Button>
          </div>
        </div>
      )}
      {view === "plan" && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {days.map((d) => {
            const es = entries.filter((e) => e.date === d);
            const tot = es.reduce((a, e) => { const n = nutri(e, data.foods); return { cal: a.cal + n.cal, p: a.p + n.p, c: a.c + n.c, f: a.f + n.f }; }, { cal: 0, p: 0, c: 0, f: 0 });
            return (
              <Card key={d} className={d === today() ? "ring-2 ring-brand/50" : ""} title={formatJ(d, "weekday")} action={<button className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2" onClick={() => setCopy({ date: d })} title="کپی کل روز"><Copy className="size-4" /></button>}>
                <div className="flex flex-col gap-2.5">
                  {SLOTS.map((s) => {
                    const se = es.filter((e) => e.slot === s.value);
                    return (
                      <div key={s.value} className="rounded-xl bg-surface-2/60 p-2.5">
                        <div className="mb-1 flex items-center justify-between text-xs font-bold text-muted">{s.label}
                          <span className="flex">
                            {se.length > 0 && <button className="grid size-7 place-items-center rounded-lg hover:bg-surface" onClick={() => setCopy({ date: d, slot: s.value })} title="کپی وعده"><Copy className="size-3.5" /></button>}
                            <button className="grid size-7 place-items-center rounded-lg hover:bg-surface" onClick={() => setEdit({ date: d, slot: s.value })} title="افزودن"><Plus className="size-4" /></button>
                          </span>
                        </div>
                        {se.map((e) => { const n = nutri(e, data.foods); return (
                          <div key={e.id} className="flex items-center gap-2 py-0.5 text-sm">
                            <span className="flex-1 truncate">{n.name}{e.servings !== 1 && <span className="text-xs text-muted"> ×{fmtNum(e.servings, 2)}</span>}</span>
                            <span className="text-xs text-muted">{fmtNum(n.cal)}</span>
                            <button onClick={() => store.remove("mealPlan", e.id)} className="text-bad/80" aria-label="حذف"><Trash2 className="size-3.5" /></button>
                          </div>); })}
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap gap-1.5 border-t border-line pt-2 text-xs"><Badge tone="warn">{fmtNum(tot.cal)} کالری</Badge><Badge>پروتئین {fmtNum(tot.p)}</Badge><Badge>کربوهیدرات {fmtNum(tot.c)}</Badge><Badge>چربی {fmtNum(tot.f)}</Badge></div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {view === "foods" && (
        <CrudView col="foods" noun="غذا" addLabel="غذای جدید" searchText={(r) => r.name + r.ingredients.map((i) => i.name).join(" ")} sort={(a, b) => Number(!!b.favorite) - Number(!!a.favorite)}
          filters={[{ key: "fav", label: "علاقه‌مندی", options: [{ value: "1", label: "فقط موردعلاقه" }], match: (r) => !!r.favorite }]}
          defaults={() => ({ calories: 0, protein: 0, carbs: 0, fat: 0 })}
          prepare={(r) => ({ ...r, ingredientsText: ingredientsToText(r.ingredients) })}
          fields={[
            { key: "name", label: "نام غذا", type: "text", required: true },
            { key: "calories", label: "کالری (هر پرس)", type: "number", min: 0 }, { key: "protein", label: "پروتئین (گرم)", type: "number", min: 0 },
            { key: "carbs", label: "کربوهیدرات (گرم)", type: "number", min: 0 }, { key: "fat", label: "چربی (گرم)", type: "number", min: 0 },
            { key: "ingredientsText", label: "مواد اولیه (هر خط: نام | مقدار | واحد)", type: "textarea", placeholder: "برنج | 100 | گرم\nمرغ | 150 | گرم", help: "مقدار برای یک پرس است." },
            { key: "recipe", label: "دستور پخت", type: "textarea" },
            { key: "image", label: "تصویر غذا", type: "image" },
            { key: "favorite", label: "غذای موردعلاقه", type: "bool" },
          ]}
          beforeSave={(v) => { const { ingredientsText, ...rest } = v; return { ...rest, ingredients: parseIngredients((ingredientsText as string) ?? "") }; }}
          columns={[
            { header: "غذا", primary: true, render: (r) => <span className="flex items-center gap-2">{r.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.image} alt="" className="size-10 rounded-lg object-cover" />}<b>{r.name}</b></span> },
            { header: "کالری", render: (r) => fmtNum(r.calories) }, { header: "پروتئین", render: (r) => fmtNum(r.protein) }, { header: "کربوهیدرات", render: (r) => fmtNum(r.carbs) }, { header: "چربی", render: (r) => fmtNum(r.fat) },
            { header: "مواد", render: (r) => <span className="text-xs text-muted">{r.ingredients.map((i) => i.name).join("، ")}</span>, mobileHide: true },
          ]}
          rowActions={(r) => <button onClick={() => store.update("foods", r.id, { favorite: !r.favorite })} className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" aria-label="علاقه‌مندی"><Star className={cn("size-4", r.favorite && "fill-warn text-warn")} /></button>}
        />
      )}
      {view === "shop" && (
        <Card title="فهرست خرید هفته (برای هر دو نفر)" action={<Button variant="outline" size="sm" onClick={() => window.print()}>چاپ</Button>}>
          {shop.length === 0 ? <Empty title="فهرست خرید خالی است" text="غذاهایی که مواد اولیه دارند را در برنامه هفتگی قرار دهید." /> : (
            <ul className="divide-y divide-line">{shop.map((s) => { const k = s.name + s.unit; const on = checked.has(k); return (
              <li key={k}><label className="flex cursor-pointer items-center gap-3 py-2.5"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={on} onChange={() => setChecked((p) => { const n = new Set(p); on ? n.delete(k) : n.add(k); return n; })} /><span className={cn("flex-1", on && "text-muted line-through")}>{s.name}</span><b>{fmtNum(s.qty, 1)} {s.unit}</b></label></li>); })}</ul>
          )}
        </Card>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `${SLOTS.find((s) => s.value === edit.slot)?.label} • ${formatJ(edit.date, "weekday")} • ${names[person]}` : ""}>
        {edit && <DataForm compact fields={[
          { key: "foodId", label: "غذا (از فهرست غذاها)", type: "ref", ref: { col: "foods", label: (r: { name: string; favorite?: boolean }) => `${r.favorite ? "★ " : ""}${r.name}` } },
          { key: "name", label: "یا نام آزاد", type: "text", showIf: (v) => !v.foodId },
          { key: "servings", label: "مقدار مصرف (تعداد پرس)", type: "number", required: true, min: 0.1, help: "برای غذای مشترک، مقدار هر نفر جداگانه ثبت می‌شود" },
        ]} initial={{ servings: 1 }} validate={(v) => (!v.foodId && !v.name ? { foodId: "یک غذا انتخاب یا نام وارد کنید" } : undefined)} onCancel={() => setEdit(null)}
          onSubmit={async (v) => { await store.create("mealPlan", { person, date: edit.date, slot: edit.slot, foodId: v.foodId as string | undefined, name: v.name as string | undefined, servings: (v.servings as number) ?? 1 }); setEdit(null); toast.success("به برنامه اضافه شد"); }} />}
      </Modal>
      <Modal open={!!copy} onClose={() => setCopy(null)} title={copy?.slot ? "کپی وعده" : "کپی روز"}>
        {copy && <DataForm compact fields={[
          { key: "targetDate", label: "تاریخ مقصد", type: "date", required: true },
          { key: "targetSlot", label: "وعدهٔ مقصد", type: "select", required: true, options: SLOTS, showIf: () => !!copy.slot },
          { key: "toPerson", label: "برای", type: "select", required: true, options: [{ value: "a", label: names.a }, { value: "b", label: names.b }] },
        ]} initial={{ targetDate: addDays(copy.date, 1), targetSlot: copy.slot, toPerson: person }} submitLabel="کپی" onCancel={() => setCopy(null)} onSubmit={copyEntries} />}
      </Modal>
    </div>
  );
}

function DoctorReport() {
  const data = useData();
  const [prefs] = usePrefs();
  const [sel, setSel, range] = useRange("last30");
  const def = useMemo(() => buildDoctorReport(data, range, prefs), [data, range, prefs]);
  return (
    <div className="flex flex-col gap-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3"><RangePicker value={sel} onChange={setSel} /><ReportActions def={def} filename={`گزارش-قند-خون-${range.from}_${range.to}`} /></div>
      <p className="no-print rounded-xl bg-brand-soft p-3 text-xs leading-6 text-brand">این گزارش صرفاً مرور اندازه‌گیری‌های ثبت‌شدهٔ شماست و برای ارائه به پزشک آماده شده است؛ تفسیر و تصمیم درمانی با پزشک است.</p>
      <ReportView def={def} />
    </div>
  );
}

export default function HealthModule({ sub }: { sub?: string }) {
  const tab = useTab("health", sub);
  return (
    <ModuleFrame mod="health" sub={sub}>
      {tab === "dashboard" && <DashboardGrid scope="health" builtins={SCOPE_BUILTINS.health} defaultRange="last30" />}
      {tab === "glucose" && <Glucose />}
      {tab === "hba1c" && <Hba1c />}
      {tab === "body" && <Body />}
      {tab === "meals" && <Meals />}
      {tab === "report" && <DoctorReport />}
    </ModuleFrame>
  );
}
export { resolveRange };
