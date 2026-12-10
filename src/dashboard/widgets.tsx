"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Info } from "lucide-react";
import { useData, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import { achievementStates } from "@/core/achievements";
import { computeLifeScore, lifeScoreSeries } from "@/core/lifeScore";
import { METRIC_MAP, formatMetric } from "@/core/metrics";
import { fa, fmtNum, fmtPct } from "@/core/lib/fa";
import { addDays, formatJ, today } from "@/core/lib/jalali";
import { previousRange, resolveRange, type DateRange } from "@/core/lib/ranges";
import { pctChange, sum } from "@/core/lib/utils";
import { buildFeed, itemsOnDay } from "@/core/calendarFeed";
import { SeriesChart } from "@/core/ui/charts";
import { Badge, DeltaBadge, Empty, Progress, Ring, Segmented } from "@/core/ui/kit";
import { goalProgress } from "@/modules/goals/logic";
import { dayCompletion, indexLogs, isDoneValue, logId } from "@/modules/habits/logic";
import { setTaskDone } from "@/modules/tasks/logic";
import { useMetricCtx } from "./MetricWidget";
import { makeConverter } from "@/modules/finance/logic";

export function DailyOverview() {
  const data = useData();
  const t = today();
  const dayTasks = data.tasks.filter((x) => x.status !== "archived" && (x.due === t || x.blockDate === t));
  const doneT = dayTasks.filter((x) => x.status === "done").length;
  const hc = dayCompletion(data.habits, t, indexLogs(data.habitLogs));
  const study = sum(data.studyLogs.filter((l) => l.date === t).map((l) => l.minutes));
  const goals = data.goals.filter((g) => g.status === "active");
  const gp = goals.length ? sum(goals.map((g) => goalProgress(g, data))) / goals.length : null;
  const blocks = data.tasks.filter((x) => x.blockDate === t && x.status !== "archived");
  const blocksDone = blocks.filter((x) => x.status === "done").length;
  const tiles = [
    { label: "تکمیل وظایف امروز", pct: dayTasks.length ? (doneT / dayTasks.length) * 100 : null, text: dayTasks.length ? `${fa(doneT)} از ${fa(dayTasks.length)}` : "بدون وظیفه", color: "#6d5efc" },
    { label: "عادت‌های امروز", pct: hc.pct, text: hc.scheduled ? `${fa(hc.done)} از ${fa(hc.scheduled)}` : "بدون عادت", color: "#f5a524" },
    { label: "مطالعه امروز", pct: Math.min(100, (study / 60) * 100), text: study ? `${fa(Math.floor(study / 60))}:${fa(String(study % 60).padStart(2, "0"))} ساعت` : "ثبت نشده", color: "#0ea5a4" },
    { label: "پیشرفت اهداف", pct: gp, text: gp == null ? "هدف فعالی نیست" : fmtPct(gp), color: "#e056c1" },
    { label: "برنامه روزانه", pct: blocks.length ? (blocksDone / blocks.length) * 100 : null, text: blocks.length ? `${fa(blocksDone)} از ${fa(blocks.length)} بلوک` : "بلوکی نیست", color: "#2f9bff" },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((x) => (
        <div key={x.label} className="flex flex-col items-center gap-2 text-center">
          <Ring value={x.pct ?? 0} size={92} stroke={9} color={x.color}><span className="text-base font-extrabold">{x.pct == null ? "—" : fmtPct(x.pct)}</span></Ring>
          <div className="text-xs font-medium">{x.label}</div>
          <div className="text-xs text-muted">{x.text}</div>
        </div>
      ))}
    </div>
  );
}

export function LifeScoreWidget() {
  const data = useData();
  const [prefs] = usePrefs();
  const conv = useMemo(() => makeConverter(data.rates, prefs.baseCurrency), [data.rates, prefs.baseCurrency]);
  const [p, setP] = useState<"day" | "week" | "month">("week");
  const ctx = { data, prefs, conv };
  const range = p === "day" ? resolveRange("today") : p === "week" ? resolveRange("last7") : resolveRange("last30");
  const res = useMemo(() => computeLifeScore(ctx, range), [data, prefs, conv, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const series = useMemo(() => lifeScoreSeries(ctx, 14).filter((x) => x.score != null).map((x) => ({ label: formatJ(x.date, "dayMonth"), value: x.score })), [data, prefs, conv]); // eslint-disable-line react-hooks/exhaustive-deps
  const col = res.score == null ? "var(--muted)" : res.score >= 75 ? "var(--good)" : res.score >= 50 ? "var(--warn)" : "var(--bad)";
  return (
    <div className="flex flex-col gap-4">
      <Segmented value={p} onChange={setP} options={[{ value: "day", label: "روزانه" }, { value: "week", label: "هفتگی" }, { value: "month", label: "ماهانه" }]} />
      <div className="flex flex-wrap items-center gap-5">
        <Ring value={res.score ?? 0} size={132} stroke={13} color={col}>
          {res.score == null ? <span className="px-3 text-xs font-medium text-muted">داده کافی نیست</span> : <div><div className="text-4xl font-black">{fa(res.score)}</div><div className="text-[11px] text-muted">از ۱۰۰</div></div>}
        </Ring>
        <div className="min-w-48 flex-1 text-sm">
          <div className="mb-2"><Badge tone={res.status === "ok" ? "brand" : "warn"}>{fa(res.contributing)} از {fa(res.total)} ماژول در محاسبه</Badge></div>
          {res.strengths.length > 0 && <p className="mb-1"><b className="text-good">نقاط قوت: </b>{res.strengths.join("، ")}</p>}
          {res.attention.length > 0 && <p><b className="text-bad">نیازمند توجه: </b>{res.attention.join("، ")}</p>}
          {res.status === "insufficient" && <p className="text-muted">برای محاسبه امتیاز در این بازه، در ماژول‌ها داده ثبت کنید. نبود داده «امتیاز صفر» حساب نمی‌شود.</p>}
        </div>
      </div>
      <div className="grid gap-2.5">
        {res.modules.map((m) => (
          <div key={m.id} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm" title={m.reason}>
            <span>{m.title}</span>
            {m.score == null ? <span className="text-xs text-muted">{m.reason ?? "داده کافی نیست"}</span> : <Progress value={m.score} color={m.score >= 75 ? "var(--good)" : m.score >= 50 ? "var(--warn)" : "var(--bad)"} />}
            <span className="w-24 whitespace-nowrap text-left text-xs text-muted">{m.score == null ? "کنار گذاشته شد" : `${fa(Math.round(m.score))} • سهم ${fa(Math.round(m.share))}٪`}</span>
          </div>
        ))}
      </div>
      {series.length > 1 && (<div><div className="mb-1 text-xs text-muted">روند امتیاز (میانگین متحرک ۷ روزه)</div><SeriesChart data={series} series={[{ key: "value", name: "امتیاز" }]} kind="area" height={140} fmt={(n) => fmtNum(n)} /></div>)}
      <details className="rounded-xl bg-surface-2 p-3 text-xs leading-6 text-muted">
        <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-ink"><Info className="size-4" />فرمول محاسبه</summary>
        امتیاز = میانگین وزنی امتیاز ماژول‌هایی که داده کافی دارند. وزن‌ها: وظایف ۲۰٪، عادت‌ها ۲۰٪، سلامت ۱۵٪، مالی ۱۵٪، اهداف ۱۵٪، یادگیری ۱۵٪ و بین ماژول‌های مشارکت‌کننده بازتوزیع می‌شود.
        وظایف: درصد انجام‌شده‌ها · عادت‌ها: میانگین درصد تکمیل روزهای دارای برنامه · سلامت: درصد قند داخل محدودهٔ هدف · مالی: نرخ پس‌انداز و رعایت بودجه · اهداف: پیشرفت نسبت به زمان · یادگیری: مطالعه نسبت به هدف روزانه.
      </details>
    </div>
  );
}

const PERF: { id: string; inverse?: boolean }[] = [{ id: "tasks.completed" }, { id: "habits.completion" }, { id: "learn.hours" }, { id: "goals.progress" }, { id: "fin.income" }, { id: "fin.expense", inverse: true }, { id: "fin.net" }, { id: "health.glucoseAvg", inverse: true }, { id: "health.glucoseInRange" }];
export function PerformanceComparison() {
  const [mode, setMode] = useState<"week" | "month">("week");
  const key = mode === "week" ? "thisWeek" : "thisMonth";
  const range: DateRange = resolveRange(key);
  const prev = previousRange(key, range);
  const ctx = useMetricCtx(range);
  const rows = PERF.map((p) => {
    const m = METRIC_MAP.get(p.id)!;
    const cur = m.scalar!({ ...ctx, range });
    const old = m.scalar!({ ...ctx, range: prev });
    return { m, cur, old, delta: pctChange(cur, old), inverse: p.inverse };
  });
  const tc = METRIC_MAP.get("tasks.completed")!;
  const hs = METRIC_MAP.get("learn.hours")!;
  const a = tc.series!({ ...ctx, range }), b = tc.series!({ ...ctx, range: prev });
  const sa = hs.series!({ ...ctx, range }), sb = hs.series!({ ...ctx, range: prev });
  const merge = (x: { label: string; value: number }[], y: { label: string; value: number }[]) => Array.from({ length: Math.max(x.length, y.length) }, (_, i) => ({ label: x[i]?.label ?? `#${fa(i + 1)}`, cur: x[i]?.value ?? null, prev: y[i]?.value ?? null }));
  return (
    <div className="flex flex-col gap-4">
      <Segmented value={mode} onChange={setMode} options={[{ value: "week", label: "هفته جاری ↔ هفته قبل" }, { value: "month", label: "ماه جاری ↔ ماه قبل" }]} />
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-xs text-muted"><tr><th className="px-3 py-2 text-right">شاخص</th><th className="px-3 py-2 text-right">اکنون</th><th className="px-3 py-2 text-right">قبل</th><th className="px-3 py-2 text-right">تغییر</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.m.id} className="border-t border-line">
                  <td className="px-3 py-2">{r.m.title}</td>
                  <td className="px-3 py-2 font-medium">{formatMetric(r.cur, r.m.unit, ctx.base)}</td>
                  <td className="px-3 py-2 text-muted">{formatMetric(r.old, r.m.unit, ctx.base)}</td>
                  <td className="px-3 py-2"><DeltaBadge value={r.delta} inverse={r.inverse} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-4">
          <div><div className="mb-1 text-xs text-muted">وظایف تکمیل‌شده (آبی: دوره جاری، خاکستری: دوره قبل)</div><SeriesChart data={merge(a, b)} series={[{ key: "cur", name: "دوره جاری", color: "#6d5efc" }, { key: "prev", name: "دوره قبل", color: "#9a98b8" }]} kind="line" height={150} /></div>
          <div><div className="mb-1 text-xs text-muted">ساعات مطالعه</div><SeriesChart data={merge(sa, sb)} series={[{ key: "cur", name: "دوره جاری", color: "#0ea5a4" }, { key: "prev", name: "دوره قبل", color: "#9a98b8" }]} kind="bar" height={150} fmt={(n) => fmtNum(n, 1)} /></div>
        </div>
      </div>
    </div>
  );
}

export function AchievementsWidget() {
  const data = useData();
  const list = achievementStates(data);
  const earned = list.filter((a) => a.earnedAt).length;
  return (
    <div>
      <div className="mb-3 text-sm text-muted">{fa(earned)} از {fa(list.length)} دستاورد کسب شده</div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((a) => (
          <div key={a.key} className={`flex items-center gap-3 rounded-2xl border p-3 ${a.earnedAt ? "border-brand/30 bg-brand-soft/50" : "border-line opacity-60"}`}>
            <div className={`grid size-12 shrink-0 place-items-center rounded-2xl text-2xl ${a.earnedAt ? "bg-surface shadow" : "bg-surface-2 grayscale"}`}>{a.icon}</div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{a.title}</div>
              <div className="truncate text-xs text-muted">{a.description}</div>
              <div className="text-[11px] text-muted">{a.earnedAt ? `کسب‌شده: ${formatJ(a.earnedAt)}` : "کسب‌نشده"}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TodayTasks() {
  const data = useData();
  const t = today();
  const list = data.tasks.filter((x) => x.status !== "archived" && ((x.due && x.due <= t && x.status !== "done") || x.due === t || x.blockDate === t)).sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
  if (!list.length) return <Empty title="وظیفه‌ای برای امروز نیست" text="از دکمه + یک وظیفه بسازید." />;
  return (
    <ul className="flex max-h-80 flex-col divide-y divide-line overflow-y-auto">
      {list.map((x) => (
        <li key={x.id} className="flex items-center gap-3 py-2.5">
          <button onClick={() => setTaskDone(x, x.status !== "done")} aria-label="تکمیل" className={`grid size-6 shrink-0 place-items-center rounded-lg border-2 transition ${x.status === "done" ? "border-brand bg-brand text-white" : "border-line"}`}>{x.status === "done" && <Check className="size-4" />}</button>
          <span className={`flex-1 truncate text-sm ${x.status === "done" ? "text-muted line-through" : ""}`}>{x.title}</span>
          {x.due && x.due < t && x.status !== "done" && <Badge tone="bad">عقب‌افتاده</Badge>}
        </li>
      ))}
    </ul>
  );
}

export function HabitsToday() {
  const data = useData();
  const t = today();
  const idx = indexLogs(data.habitLogs);
  const hs = data.habits.filter((h) => h.active && dayCompletion([h], t, idx).scheduled > 0 || (idx.get(h.id)?.get(t)?.done ?? false));
  if (!hs.length) return <Empty title="عادتی برای امروز برنامه‌ریزی نشده" action={<Link href="/habits/manage" className="text-sm text-brand">افزودن عادت</Link>} />;
  return (
    <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
      {hs.map((h) => {
        const l = idx.get(h.id)?.get(t);
        const done = !!l?.done;
        return (
          <li key={h.id}>
            <button onClick={() => (h.type === "boolean" ? store.upsert("habitLogs", logId(h.id, t), { habitId: h.id, date: t, kind: "log", value: done ? 0 : 1, done: !done }) : store.upsert("habitLogs", logId(h.id, t), { habitId: h.id, date: t, kind: "log", value: done ? 0 : h.target, done: !done && isDoneValue(h, h.target) }))} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-right transition active:scale-[0.98] ${done ? "border-transparent text-white" : "border-line"}`} style={done ? { background: h.color } : undefined}>
              <span className="text-xl">{h.icon}</span><span className="flex-1 truncate text-sm font-medium">{h.name}</span>{done && <Check className="size-5" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function UpcomingWidget() {
  const data = useData();
  const [prefs] = usePrefs();
  const t = today();
  const feed = useMemo(() => buildFeed(data, { from: t, to: addDays(t, 6) }, prefs.baseCurrency).filter((i) => i.kind !== "habit"), [data, prefs.baseCurrency, t]);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(t, i)).map((d) => ({ d, items: itemsOnDay(feed, d) })).filter((x) => x.items.length);
  if (!days.length) return <Empty title="هفتهٔ پیش‌رو خالی است" />;
  return (
    <div className="flex max-h-80 flex-col gap-3 overflow-y-auto">
      {days.map(({ d, items }) => (
        <div key={d}>
          <div className="mb-1 text-xs font-bold text-muted">{d === t ? "امروز" : formatJ(d, "weekday")}</div>
          <ul className="flex flex-col gap-1">
            {items.slice(0, 6).map((i) => (
              <li key={i.id}><Link href={i.href} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-surface-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} /><span className="truncate">{i.title}</span>{i.start && <span className="mr-auto text-xs text-muted">{fa(i.start)}</span>}</Link></li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
