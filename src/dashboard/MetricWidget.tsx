"use client";
import { useMemo } from "react";
import { useData, usePrefs } from "@/core/db/hooks";
import { METRIC_MAP, formatMetric, metricBreakdown, metricPoints, metricRows, type MetricCtx } from "@/core/metrics";
import { today } from "@/core/lib/jalali";
import { previousRange, resolveRange, type DateRange, type RangeKey } from "@/core/lib/ranges";
import { pctChange } from "@/core/lib/utils";
import { DeltaBadge, Empty } from "@/core/ui/kit";
import { DonutChart, SeriesChart } from "@/core/ui/charts";
import { makeConverter } from "@/modules/finance/logic";

export type ViewKind = "kpi" | "line" | "bar" | "pie" | "table" | "list";
export const VIEW_LABELS: Record<ViewKind, string> = { kpi: "عدد و KPI", line: "نمودار خطی", bar: "نمودار میله‌ای", pie: "نمودار دایره‌ای", table: "جدول", list: "فهرست" };
const POINT_IN_TIME = new Set(["fin.networth", "tasks.remaining", "goals.active", "goals.progress", "habits.bestStreak", "habits.xp", "health.hba1c", "health.weight", "fin.budget"]);
const INVERSE = new Set(["fin.expense"]);

export function useMetricCtx(range: DateRange): MetricCtx {
  const data = useData();
  const [prefs] = usePrefs();
  const conv = useMemo(() => makeConverter(data.rates ?? [], prefs.baseCurrency), [data.rates, prefs.baseCurrency]);
  return useMemo(() => ({ data, range, base: prefs.baseCurrency, prefs, conv, now: today() }), [data, range, prefs, conv]);
}

export function supportsView(metricId: string, view: ViewKind): boolean {
  const m = METRIC_MAP.get(metricId);
  if (!m) return false;
  if (view === "kpi") return !!m.scalar;
  if (view === "line" || view === "bar") return !!m.series;
  if (view === "pie") return !!(m.breakdown || m.series);
  return true;
}

export function MetricView({ metricId, view, rangeKey, range, ctx, compact }: { metricId: string; view: ViewKind; rangeKey: RangeKey; range: DateRange; ctx: MetricCtx; compact?: boolean }) {
  const m = METRIC_MAP.get(metricId);
  const c = useMemo(() => ({ ...ctx, range }), [ctx, range]);
  const out = useMemo(() => {
    if (!m) return null;
    if (view === "kpi") {
      const v = m.scalar?.(c) ?? null;
      let delta: number | null = null;
      if (v != null && !POINT_IN_TIME.has(m.id)) delta = pctChange(v, m.scalar?.({ ...c, range: previousRange(rangeKey, range) }) ?? null);
      return { v, delta, series: m.series ? metricPoints(m, c) : [] };
    }
    if (view === "line" || view === "bar") return { series: metricPoints(m, c) };
    if (view === "pie") return { slices: metricBreakdown(m, c) };
    return { rows: metricRows(m, c) };
  }, [m, c, view, rangeKey, range]);
  if (!m || !out) return <Empty title="منبع داده پیدا نشد" />;
  const fmt = (n: number) => formatMetric(n, m.unit, ctx.base);
  if (view === "kpi") {
    const o = out as { v: number | null; delta: number | null; series: { label: string; value: number }[] };
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-3">
          <span className="text-3xl font-extrabold tracking-tight">{o.v == null ? "—" : fmt(o.v)}</span>
          {o.v != null && !POINT_IN_TIME.has(m.id) && <DeltaBadge value={o.delta} inverse={INVERSE.has(m.id)} />}
        </div>
        {o.v == null && <span className="text-xs text-muted">داده‌ای در این بازه نیست</span>}
        {o.series.length > 1 && !compact && <SeriesChart data={o.series} series={[{ key: "value", name: m.title }]} kind="area" height={64} fmt={fmt} />}
      </div>
    );
  }
  if (view === "line" || view === "bar") return <SeriesChart data={(out as unknown as { series: Record<string, unknown>[] }).series} series={[{ key: "value", name: m.title }]} kind={view === "bar" ? "bar" : "area"} height={compact ? 150 : 210} fmt={fmt} />;
  if (view === "pie") return <DonutChart data={(out as { slices: { label: string; value: number }[] }).slices.map((s) => ({ name: s.label, value: s.value }))} fmt={fmt} height={compact ? 140 : 170} />;
  const rows = (out as { rows: { label: string; value: string; sub?: string }[] }).rows;
  if (!rows.length) return <div className="py-6 text-center text-sm text-muted">داده‌ای برای نمایش نیست</div>;
  if (view === "list")
    return (
      <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto">
        {rows.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{r.label}{r.sub && <span className="mr-2 text-xs text-muted">{r.sub}</span>}</span><b className="whitespace-nowrap">{r.value}</b></li>)}
      </ul>
    );
  return (
    <div className="max-h-72 overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="bg-surface-2 text-xs text-muted"><tr><th className="px-3 py-2 text-right">عنوان</th><th className="px-3 py-2 text-right">مقدار</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-2">{r.label}</td><td className="px-3 py-2 font-medium">{r.value}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
export { resolveRange };
