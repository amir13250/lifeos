"use client";
import { useMemo, useState } from "react";
import { useData, usePrefs } from "@/core/db/hooks";
import { RangePicker, useRange } from "@/core/ui/range";
import { ReportActions, ReportView } from "@/core/ui/report";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { buildReport, type ReportKey } from "./builders";

export default function ReportsModule({ sub }: { sub?: string }) {
  const tab = useTab("reports", sub) as ReportKey;
  const data = useData();
  const [prefs] = usePrefs();
  const [sel, setSel, range] = useRange("last30");
  const [compare, setCompare] = useState(false);
  const def = useMemo(() => buildReport(tab, data, prefs, range, compare), [tab, data, prefs, range, compare]);
  return (
    <ModuleFrame mod="reports" sub={sub}>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <RangePicker value={sel} onChange={setSel} />
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={compare} onChange={(e) => setCompare(e.target.checked)} />مقایسه با بازهٔ قبل</label>
        </div>
        <ReportActions def={def} filename={`LifeOS-${tab}-${range.from}_${range.to}`} />
      </div>
      <ReportView def={def} />
    </ModuleFrame>
  );
}
