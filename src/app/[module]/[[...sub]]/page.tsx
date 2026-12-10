import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import { MODULES } from "@/shell/nav";

type Loader = () => Promise<{ default: ComponentType<{ sub?: string }> }>;
// بارگذاری تنبل: هر ماژول در بستهٔ جداگانه
const loaders: Record<string, Loader> = {
  finance: () => import("@/modules/finance"),
  health: () => import("@/modules/health"),
  habits: () => import("@/modules/habits"),
  goals: () => import("@/modules/goals"),
  learning: () => import("@/modules/learning"),
  tasks: () => import("@/modules/tasks"),
  calendar: () => import("@/modules/calendar"),
  reports: () => import("@/modules/reports"),
  search: () => import("@/modules/search"),
  settings: () => import("@/modules/settings"),
  sync: () => import("@/modules/sync"),
};

export const dynamicParams = false;

export function generateStaticParams() {
  const out: { module: string; sub: string[] }[] = [];
  for (const m of MODULES) {
    if (m.key === "dashboard") continue;
    out.push({ module: m.key, sub: [] });
    for (const t of m.tabs) out.push({ module: m.key, sub: [t.key] });
  }
  return out;
}

export default async function ModulePage({ params }: { params: Promise<{ module: string; sub?: string[] }> }) {
  const { module, sub } = await params;
  const load = loaders[module];
  if (!load) notFound();
  const Mod = (await load()).default;
  return <Mod sub={sub?.[0]} />;
}
