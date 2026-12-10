"use client";
import type { ReactNode } from "react";
import { LinkTabs, PageHeader } from "@/core/ui/kit";
import { MODULE_MAP, tabHref } from "./nav";

export function useTab(mod: string, sub?: string): string {
  const m = MODULE_MAP[mod];
  return m.tabs.find((t) => t.key === sub)?.key ?? m.tabs[0]?.key ?? "";
}

export function ModuleFrame({ mod, sub, children, actions, hideTabs }: { mod: string; sub?: string; children: ReactNode; actions?: ReactNode; hideTabs?: boolean }) {
  const m = MODULE_MAP[mod];
  const cur = useTab(mod, sub);
  const tab = m.tabs.find((t) => t.key === cur);
  return (
    <div>
      <PageHeader title={m.title} subtitle={tab ? tab.title : m.description} icon={<m.icon className="size-6" />} color={m.color} actions={actions} />
      {!hideTabs && m.tabs.length > 0 && <LinkTabs color={m.color} tabs={m.tabs.map((t) => ({ href: tabHref(m, t.key), label: t.title, active: t.key === cur }))} />}
      <div key={cur} className="anim-in">{children}</div>
    </div>
  );
}
