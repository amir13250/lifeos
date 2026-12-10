"use client";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { DonutChart, SeriesChart, type Serie, type Slice } from "./charts";
import { Button, DeltaBadge } from "./kit";
import { toast } from "./toast";
import { downloadText } from "../backup";
import { fa, fmtNum } from "../lib/fa";
import { formatJ, formatStamp } from "../lib/jalali";
import type { DateRange } from "../lib/ranges";

export interface ReportStat { label: string; value: string; sub?: string; delta?: number | null; inverse?: boolean }
export interface ReportChart { title: string; kind: "line" | "bar" | "area" | "pie"; data?: Record<string, unknown>[]; series?: Serie[]; slices?: Slice[]; fmt?: (n: number) => string; refArea?: { y1: number; y2: number } }
export interface ReportTable { title: string; columns: string[]; rows: (string | number | null)[][]; note?: string }
export interface ReportDef {
  title: string;
  range: DateRange;
  compare?: DateRange;
  stats: ReportStat[];
  charts?: ReportChart[];
  tables: ReportTable[];
  notes?: string[];
  generatedAt: string;
}

export function ReportView({ def }: { def: ReportDef }) {
  return (
    <article className="card p-5 sm:p-7" id="report-area">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="mb-1 text-xs font-bold text-brand">LifeOS</div>
          <h2 className="text-xl font-extrabold">{def.title}</h2>
          <p className="mt-1 text-sm text-muted">بازه گزارش: {formatJ(def.range.from)} تا {formatJ(def.range.to)}{def.compare && <> • مقایسه با {formatJ(def.compare.from)} تا {formatJ(def.compare.to)}</>}</p>
        </div>
        <div className="text-xs text-muted">تاریخ تهیه گزارش: {formatStamp(def.generatedAt)}</div>
      </header>
      {def.stats.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {def.stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-line bg-surface-2/50 p-3.5">
              <div className="text-xs text-muted">{s.label}</div>
              <div className="mt-1 text-lg font-extrabold">{s.value}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">{s.delta !== undefined && <DeltaBadge value={s.delta} inverse={s.inverse} />}{s.sub}</div>
            </div>
          ))}
        </div>
      )}
      {def.charts?.map((c) => (
        <section key={c.title} className="mb-6 break-inside-avoid">
          <h3 className="mb-2 text-sm font-bold">{c.title}</h3>
          {c.kind === "pie" ? <DonutChart data={c.slices ?? []} fmt={c.fmt} /> : <SeriesChart data={c.data ?? []} series={c.series ?? []} kind={c.kind} fmt={c.fmt} refArea={c.refArea} height={240} />}
        </section>
      ))}
      {def.tables.map((t) => (
        <section key={t.title} className="mb-6">
          <h3 className="mb-2 text-sm font-bold">{t.title} <span className="font-normal text-muted">({fa(t.rows.length)} ردیف)</span></h3>
          {t.rows.length === 0 ? <p className="text-sm text-muted">داده‌ای در این بازه وجود ندارد.</p> : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface-2 text-xs text-muted"><tr>{t.columns.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 text-right font-medium">{c}</th>)}</tr></thead>
                <tbody>{t.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className="px-3 py-1.5">{typeof v === "number" ? fmtNum(v, 2) : v ?? "—"}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          {t.note && <p className="mt-1 text-xs text-muted">{t.note}</p>}
        </section>
      ))}
      {def.notes?.map((n, i) => <p key={i} className="text-xs leading-6 text-muted">• {n}</p>)}
    </article>
  );
}

export async function exportXlsx(def: ReportDef, filename: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const sum = XLSX.utils.aoa_to_sheet([
    [def.title], ["بازه گزارش", `${formatJ(def.range.from)} تا ${formatJ(def.range.to)}`], ["تاریخ تهیه", formatStamp(def.generatedAt)], [],
    ["شاخص", "مقدار", "توضیح"], ...def.stats.map((s) => [s.label, s.value, s.sub ?? (s.delta != null ? `تغییر: ${fa(Math.round(s.delta * 10) / 10)}٪` : "")]),
  ]);
  sum["!cols"] = [{ wch: 34 }, { wch: 28 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, sum, "خلاصه");
  const used = new Set<string>(["خلاصه"]);
  def.tables.forEach((t, i) => {
    let name = t.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 28) || `جدول ${i + 1}`;
    while (used.has(name)) name = name.slice(0, 26) + fa(` ${i + 1}`);
    used.add(name);
    const ws = XLSX.utils.aoa_to_sheet([t.columns, ...t.rows]);
    ws["!cols"] = t.columns.map((c, ci) => ({ wch: Math.max(12, c.length + 4, ...t.rows.slice(0, 50).map((r) => String(r[ci] ?? "").length + 2)) }));
    ws["!views"] = [{ RTL: true }] as never;
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function ReportActions({ def, filename }: { def: ReportDef; filename: string }) {
  const print = () => window.print();
  return (
    <div className="no-print flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={print}><Printer className="size-4" />چاپ</Button>
      <Button variant="outline" size="sm" onClick={() => { toast.info("در پنجرهٔ چاپ، مقصد را «ذخیره به‌صورت PDF» انتخاب کنید"); setTimeout(print, 400); }}><FileText className="size-4" />خروجی PDF</Button>
      <Button variant="outline" size="sm" onClick={() => exportXlsx(def, filename).then(() => toast.success("فایل Excel آماده شد")).catch(() => toast.error("ساخت فایل Excel ناموفق بود"))}><FileSpreadsheet className="size-4" />خروجی Excel</Button>
      <Button variant="ghost" size="sm" onClick={() => { downloadText("\ufeff" + [def.tables[0]?.columns ?? [], ...(def.tables[0]?.rows ?? [])].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), `${filename}.csv`, "text/csv"); }}>CSV</Button>
    </div>
  );
}
