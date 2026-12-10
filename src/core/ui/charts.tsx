"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fa, fmtCompact, fmtNum } from "../lib/fa";

export const PALETTE = ["#6d5efc", "#14b57e", "#f5a524", "#ef4468", "#2f9bff", "#e056c1", "#0ea5a4", "#f97316", "#8b5cf6", "#64748b"];

export interface Serie { key: string; name: string; color?: string }
export interface SeriesChartProps {
  data: Record<string, unknown>[];
  series: Serie[];
  kind?: "line" | "bar" | "area";
  height?: number;
  xKey?: string;
  fmt?: (n: number) => string;
  stacked?: boolean;
  refLines?: { y: number; color?: string }[];
  refArea?: { y1: number; y2: number };
}

const tipStyle = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, color: "var(--ink)", fontFamily: "var(--font-sans)", direction: "rtl" as const, boxShadow: "var(--shadow)" };

export function SeriesChart({ data, series, kind = "line", height = 240, xKey = "label", fmt = (n) => fmtNum(n, 1), stacked, refLines, refArea }: SeriesChartProps) {
  const common = { data, margin: { top: 8, right: 0, left: 4, bottom: 0 } };
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
      <XAxis dataKey={xKey} reversed tick={{ fill: "var(--muted)", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
      <YAxis orientation="right" width={50} tick={{ fill: "var(--muted)", fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(Number(v))} />
      <Tooltip contentStyle={tipStyle} labelStyle={{ color: "var(--muted)" }} formatter={(v: unknown) => fmt(Number(v))} cursor={{ stroke: "var(--line)" }} />
      {refArea && <ReferenceArea y1={refArea.y1} y2={refArea.y2} fill="var(--good)" fillOpacity={0.08} />}
      {refLines?.map((l, i) => <ReferenceLine key={i} y={l.y} stroke={l.color ?? "var(--muted)"} strokeDasharray="4 4" />)}
    </>
  );
  if (!data.length) return <div className="grid place-items-center text-sm text-muted" style={{ height }}>داده‌ای برای نمایش نیست</div>;
  return (
    <div style={{ height }} dir="ltr" className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {kind === "bar" ? (
          <BarChart {...common}>
            {axes}
            {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? PALETTE[i % PALETTE.length]} radius={[6, 6, 0, 0]} stackId={stacked ? "a" : undefined} maxBarSize={36} />)}
          </BarChart>
        ) : kind === "area" ? (
          <AreaChart {...common}>
            <defs>{series.map((s, i) => <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color ?? PALETTE[i % PALETTE.length]} stopOpacity={0.35} /><stop offset="100%" stopColor={s.color ?? PALETTE[i % PALETTE.length]} stopOpacity={0} /></linearGradient>)}</defs>
            {axes}
            {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i % PALETTE.length]} strokeWidth={2.5} fill={`url(#g-${s.key})`} connectNulls />)}
          </AreaChart>
        ) : (
          <LineChart {...common}>
            {axes}
            {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i % PALETTE.length]} strokeWidth={2.5} dot={data.length < 25} activeDot={{ r: 5 }} connectNulls />)}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export interface Slice { name: string; value: number; color?: string }
export function DonutChart({ data, height = 200, fmt = (n) => fmtNum(n), legend = true }: { data: Slice[]; height?: number; fmt?: (n: number) => string; legend?: boolean }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((a, b) => a + b.value, 0);
  if (!rows.length) return <div className="grid place-items-center text-sm text-muted" style={{ height }}>داده‌ای برای نمایش نیست</div>;
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div style={{ height, width: height }} dir="ltr" className="shrink-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="95%" paddingAngle={2} stroke="none">
              {rows.map((r, i) => <Cell key={r.name} fill={r.color ?? PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip contentStyle={tipStyle} formatter={(v: unknown) => fmt(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {legend && (
        <ul className="grid w-full min-w-0 flex-1 gap-1.5 text-sm">
          {rows.slice(0, 8).map((r, i) => (
            <li key={r.name} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color ?? PALETTE[i % PALETTE.length] }} />
              <span className="truncate">{r.name}</span>
              <span className="mr-auto whitespace-nowrap text-xs text-muted">{fa(Math.round((r.value / total) * 100))}٪</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
