"use client";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { PageHeader } from "@/core/ui/kit";
import { LayoutDashboard } from "lucide-react";
import { formatJ, today } from "@/core/lib/jalali";

export default function HomePage() {
  return (
    <div>
      <PageHeader title="داشبورد" subtitle={formatJ(today(), "withWeekday")} icon={<LayoutDashboard className="size-6" />} />
      <DashboardGrid scope="main" builtins={SCOPE_BUILTINS.main} defaultRange="last7" />
    </div>
  );
}
