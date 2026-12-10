import type { Data } from "./db/types";
import { formatJ } from "./lib/jalali";
import { normalizeSearch } from "./lib/fa";

export interface SearchItem {
  id: string;
  module: string;
  type: string;
  title: string;
  subtitle?: string;
  href: string;
  text: string;
  tl: string;
}

const KIND_FA: Record<string, string> = { fasting: "ناشتا", before_meal: "قبل از غذا", after_meal: "بعد از غذا", night: "شب", random: "تصادفی", after_exercise: "بعد از ورزش", special: "موارد خاص" };

export function buildIndex(d: Data): SearchItem[] {
  const out: SearchItem[] = [];
  const add = (id: string, module: string, type: string, title: string, href: string, extra = "", subtitle?: string) => {
    const t = normalizeSearch(title);
    out.push({ id, module, type, title, subtitle, href, text: t + " " + normalizeSearch(extra), tl: t });
  };
  const acc = new Map(d.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(d.categories.map((c) => [c.id, c.name]));
  const skill = new Map(d.skills.map((s) => [s.id, s.title]));
  for (const t of d.tasks) add(t.id, "وظایف", "وظیفه", t.title, "/tasks", `${t.description ?? ""} ${t.category ?? ""} ${t.project ?? ""} ${t.note ?? ""}`, t.due ? `مهلت ${formatJ(t.due)}` : undefined);
  for (const e of d.events) add(e.id, "تقویم", "رویداد", e.title, "/calendar", `${e.note ?? ""} ${e.location ?? ""} ${formatJ(e.date, "numeric")}`, formatJ(e.date));
  for (const g of d.goals) add(g.id, "اهداف", "هدف", g.title, "/goals/list", `${g.description ?? ""} ${g.successCriteria ?? ""}`);
  for (const m of d.milestones) add(m.id, "اهداف", "مرحله", m.title, "/goals/list", `${m.description ?? ""} ${m.note ?? ""}`);
  for (const h of d.habits) add(h.id, "عادت‌ها", "عادت", h.name, "/habits/manage", `${h.description ?? ""} ${h.category ?? ""}`);
  for (const n of d.notes) add(n.id, "یادداشت‌ها", "یادداشت", n.title || "بدون عنوان", "/learning/knowledge", `${n.html} ${n.tags.join(" ")}`, n.skillId ? skill.get(n.skillId) : undefined);
  for (const s of d.skills) add(s.id, "یادگیری", "مهارت", s.title, "/learning/skills", `${s.description ?? ""} ${s.category ?? ""} ${s.resources ?? ""}`);
  for (const t of d.topics) add(t.id, "یادگیری", "موضوع", t.title, "/learning/skills", `${t.description ?? ""}`, skill.get(t.skillId));
  for (const t of d.transactions) add(t.id, "مالی", "تراکنش", `${t.note || cat.get(t.categoryId ?? "") || (t.type === "income" ? "درآمد" : t.type === "expense" ? "هزینه" : "انتقال")}`, "/finance/transactions", `${t.amount} ${acc.get(t.accountId) ?? ""} ${cat.get(t.categoryId ?? "") ?? ""} ${formatJ(t.date, "numeric")}`, `${formatJ(t.date)} • ${acc.get(t.accountId) ?? ""}`);
  for (const a of d.accounts) add(a.id, "مالی", "حساب", a.name, "/finance/accounts", `${a.description ?? ""} ${a.currency}`);
  for (const h of d.holdings) add(h.id, "مالی", "دارایی", h.name, "/finance/portfolio");
  for (const x of d.debts) add(x.id, "مالی", "بدهی/طلب", x.title, "/finance/debts", `${x.party ?? ""} ${x.note ?? ""}`);
  for (const g of d.glucose) add(g.id, "سلامت", "قند خون", `قند خون ${g.value} (${KIND_FA[g.kind]})`, "/health/glucose", `${g.note ?? ""} ${(g.tags ?? []).join(" ")} ${formatJ(g.date, "numeric")}`, formatJ(g.date));
  for (const h of d.hba1c) add(h.id, "سلامت", "HbA1c", `HbA1c ${h.value}`, "/health/hba1c", `${h.note ?? ""} ${formatJ(h.date, "numeric")}`, formatJ(h.date));
  for (const f of d.foods) add(f.id, "سلامت", "غذا", f.name, "/health/meals", `${f.ingredients.map((i) => i.name).join(" ")} ${f.recipe ?? ""}`);
  return out;
}

let cache: { key: unknown; items: SearchItem[] } | null = null;
export function getIndex(d: Data): SearchItem[] {
  if (cache && cache.key === d) return cache.items;
  cache = { key: d, items: buildIndex(d) };
  return cache.items;
}

export function search(d: Data, q: string, limit = 60): SearchItem[] {
  const toks = normalizeSearch(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const res: { it: SearchItem; s: number }[] = [];
  for (const it of getIndex(d)) {
    if (!toks.every((t) => it.text.includes(t))) continue;
    let s = 1;
    if (toks.every((t) => it.tl.includes(t))) s += 2;
    if (it.tl.startsWith(toks[0])) s += 2;
    res.push({ it, s });
  }
  return res.sort((a, b) => b.s - a.s).slice(0, limit).map((r) => r.it);
}
