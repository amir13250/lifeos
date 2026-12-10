import * as jal from "jalaali-js";
import { fa } from "./fa";

type JalLib = {
  toJalaali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number };
  toGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number };
  jalaaliMonthLength(jy: number, jm: number): number;
};
const J = ((jal as unknown as { default?: JalLib }).default ?? (jal as unknown as JalLib)) as JalLib;

export const JMONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
/** هفته از شنبه شروع می‌شود (اندیس ۰ = شنبه) */
export const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
export const WEEKDAYS_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

export const pad = (n: number) => String(n).padStart(2, "0");

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseISO(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const today = () => toISO(new Date());
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function diffDays(a: string, b: string): number {
  const x = parseISO(a);
  const y = parseISO(b);
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
}
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  const n = diffDays(from, to);
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

export function jParts(iso: string) {
  const d = parseISO(iso);
  return J.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
export function fromJ(jy: number, jm: number, jd: number): string {
  const g = J.toGregorian(jy, jm, jd);
  return `${g.gy}-${pad(g.gm)}-${pad(g.gd)}`;
}
export function jMonthLen(jy: number, jm: number): number {
  return J.jalaaliMonthLength(jy, jm);
}

/** اندیس روز هفته: ۰=شنبه … ۶=جمعه */
export function weekdayIndex(iso: string): number {
  return (parseISO(iso).getDay() + 1) % 7;
}
export const startOfWeek = (iso: string) => addDays(iso, -weekdayIndex(iso));
export const endOfWeek = (iso: string) => addDays(startOfWeek(iso), 6);
export function startOfJMonth(iso: string): string {
  const p = jParts(iso);
  return fromJ(p.jy, p.jm, 1);
}
export function endOfJMonth(iso: string): string {
  const p = jParts(iso);
  return fromJ(p.jy, p.jm, J.jalaaliMonthLength(p.jy, p.jm));
}
export function startOfJYear(iso: string): string {
  return fromJ(jParts(iso).jy, 1, 1);
}
export function endOfJYear(iso: string): string {
  const y = jParts(iso).jy;
  return fromJ(y, 12, J.jalaaliMonthLength(y, 12));
}
export function addJMonths(iso: string, n: number): string {
  const p = jParts(iso);
  const t = p.jy * 12 + (p.jm - 1) + n;
  const jy = Math.floor(t / 12);
  const jm = (t % 12) + 1;
  return fromJ(jy, jm, Math.min(p.jd, J.jalaaliMonthLength(jy, jm)));
}
export function addJYears(iso: string, n: number): string {
  return addJMonths(iso, n * 12);
}

export type DateStyle = "full" | "numeric" | "dayMonth" | "monthYear" | "weekday" | "withWeekday";
export function formatJ(iso: string | null | undefined, style: DateStyle = "full"): string {
  if (!iso) return "—";
  const p = jParts(iso);
  switch (style) {
    case "numeric":
      return fa(`${p.jy}/${pad(p.jm)}/${pad(p.jd)}`);
    case "dayMonth":
      return fa(`${p.jd} ${JMONTHS[p.jm - 1]}`);
    case "monthYear":
      return fa(`${JMONTHS[p.jm - 1]} ${p.jy}`);
    case "weekday":
      return fa(`${WEEKDAYS[weekdayIndex(iso)]} ${p.jd} ${JMONTHS[p.jm - 1]}`);
    case "withWeekday":
      return fa(`${WEEKDAYS[weekdayIndex(iso)]}، ${p.jd} ${JMONTHS[p.jm - 1]} ${p.jy}`);
    default:
      return fa(`${p.jd} ${JMONTHS[p.jm - 1]} ${p.jy}`);
  }
}
export const formatTime = (t?: string | null) => (t ? fa(t) : "—");
export function formatDateTime(iso: string, time?: string) {
  return time ? `${formatJ(iso)} - ${fa(time)}` : formatJ(iso);
}

/** تبدیل ISO کامل (زمان) به رشتهٔ شمسی با ساعت */
export function formatStamp(stamp: string | null | undefined): string {
  if (!stamp) return "—";
  const d = new Date(stamp);
  if (isNaN(d.getTime())) return "—";
  return `${formatJ(toISO(d))} ، ${fa(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}`;
}

export function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}
export function minToTime(m: number): string {
  const x = Math.max(0, Math.min(1439, Math.round(m)));
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
}
