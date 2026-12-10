import { BarChart3, CalendarDays, CheckSquare, Flame, GraduationCap, HeartPulse, LayoutDashboard, RefreshCw, Search, Settings, Target, Wallet, type LucideIcon } from "lucide-react";

export interface TabDef { key: string; title: string }
export interface ModuleDef {
  key: string;
  title: string;
  href: string;
  icon: LucideIcon;
  color: string;
  tabs: TabDef[];
  description: string;
}

export const MODULES: ModuleDef[] = [
  { key: "dashboard", title: "داشبورد", href: "/", icon: LayoutDashboard, color: "#6d5efc", tabs: [], description: "نمای کلی زندگی شما" },
  { key: "finance", title: "مالی", href: "/finance", icon: Wallet, color: "#14b57e", description: "حساب‌ها، تراکنش‌ها، بودجه و سرمایه‌گذاری", tabs: [
    { key: "dashboard", title: "داشبورد" }, { key: "accounts", title: "حساب‌ها" }, { key: "transactions", title: "تراکنش‌ها" }, { key: "budgets", title: "بودجه" },
    { key: "networth", title: "خالص دارایی" }, { key: "portfolio", title: "سرمایه‌گذاری" }, { key: "debts", title: "بدهی و اقساط" }, { key: "goals", title: "اهداف مالی" },
    { key: "recurring", title: "پرداخت‌های تکرارشونده" }, { key: "settings", title: "دسته‌ها و نرخ ارز" } ] },
  { key: "health", title: "سلامت", href: "/health", icon: HeartPulse, color: "#ef4468", description: "قند خون، آزمایش‌ها، وزن و برنامه غذایی", tabs: [
    { key: "dashboard", title: "داشبورد" }, { key: "glucose", title: "قند خون" }, { key: "hba1c", title: "HbA1c" }, { key: "body", title: "وزن و ترکیب بدن" }, { key: "meals", title: "برنامه غذایی" }, { key: "report", title: "گزارش پزشک" } ] },
  { key: "habits", title: "عادت‌ها", href: "/habits", icon: Flame, color: "#f5a524", description: "استمرار، XP و سطح", tabs: [
    { key: "dashboard", title: "امروز" }, { key: "manage", title: "مدیریت عادت‌ها" }, { key: "calendar", title: "تقویم و تاریخچه" }, { key: "analytics", title: "تحلیل" } ] },
  { key: "goals", title: "اهداف", href: "/goals", icon: Target, color: "#e056c1", description: "اهداف، مراحل و ژورنال", tabs: [
    { key: "dashboard", title: "داشبورد" }, { key: "list", title: "اهداف" }, { key: "timeline", title: "خط زمانی" }, { key: "analytics", title: "تحلیل" } ] },
  { key: "learning", title: "یادگیری", href: "/learning", icon: GraduationCap, color: "#0ea5a4", description: "مهارت‌ها، یادداشت‌ها و مطالعه", tabs: [
    { key: "dashboard", title: "داشبورد" }, { key: "skills", title: "مهارت‌ها" }, { key: "knowledge", title: "دانشنامه" }, { key: "study", title: "زمان مطالعه" }, { key: "planner", title: "برنامه مطالعه" }, { key: "analytics", title: "تحلیل" } ] },
  { key: "tasks", title: "وظایف", href: "/tasks", icon: CheckSquare, color: "#2f9bff", description: "لیست، کانبان، تقویم و روزانه", tabs: [
    { key: "list", title: "لیست" }, { key: "kanban", title: "کانبان" }, { key: "calendar", title: "تقویم" }, { key: "daily", title: "روزانه" }, { key: "analytics", title: "تحلیل" } ] },
  { key: "calendar", title: "تقویم", href: "/calendar", icon: CalendarDays, color: "#f97316", description: "تقویم شمسی مرکزی", tabs: [
    { key: "month", title: "ماه" }, { key: "week", title: "هفته" }, { key: "day", title: "روز" } ] },
  { key: "reports", title: "گزارش‌ها", href: "/reports", icon: BarChart3, color: "#8b5cf6", description: "گزارش‌های استاندارد با خروجی PDF و Excel", tabs: [
    { key: "life", title: "امتیاز زندگی" }, { key: "finance", title: "مالی" }, { key: "health", title: "سلامت" }, { key: "habits", title: "عادت‌ها" }, { key: "goals", title: "اهداف" }, { key: "learning", title: "یادگیری" }, { key: "tasks", title: "وظایف" }, { key: "calendar", title: "تقویم" } ] },
  { key: "search", title: "جستجو", href: "/search", icon: Search, color: "#64748b", tabs: [], description: "جستجوی سراسری" },
  { key: "settings", title: "تنظیمات", href: "/settings", icon: Settings, color: "#64748b", description: "حساب، پشتیبان‌گیری، ظاهر و نسخه", tabs: [
    { key: "account", title: "حساب کاربری" }, { key: "firebase", title: "همگام‌سازی Firebase" }, { key: "backup", title: "پشتیبان‌گیری و بازیابی" }, { key: "appearance", title: "ظاهر و تم" }, { key: "locale", title: "زبان و تقویم" }, { key: "modules", title: "تنظیمات ماژول‌ها" }, { key: "about", title: "نسخه و تغییرات" } ] },
  { key: "sync", title: "همگام‌سازی", href: "/sync", icon: RefreshCw, color: "#6d5efc", tabs: [], description: "همگام‌سازی دستی دوطرفه" },
];

export const MODULE_MAP = Object.fromEntries(MODULES.map((m) => [m.key, m]));
export const BOTTOM_NAV = ["dashboard", "tasks", "habits", "finance"];
/** ماژول‌هایی که در سایدبار اصلی نمایش داده می‌شوند (همگام‌سازی در هدر است) */
export const SIDEBAR_MODULES = MODULES.filter((m) => m.key !== "sync");

export function tabHref(m: ModuleDef, tab: string): string {
  return tab === m.tabs[0]?.key ? m.href : `${m.href}/${tab}`;
}
export function allRoutes(): string[] {
  const out = ["/", "/search", "/sync"];
  for (const m of MODULES) {
    if (m.key === "dashboard" || !m.tabs.length) continue;
    out.push(m.href);
    for (const t of m.tabs) out.push(`${m.href}/${t.key}`);
  }
  return out;
}
