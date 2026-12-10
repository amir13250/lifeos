let persian = true;
export function setPersianDigits(v: boolean) {
  persian = v;
}
export function isPersianDigits() {
  return persian;
}

const FA = "۰۱۲۳۴۵۶۷۸۹";

/** تبدیل ارقام به فارسی (در صورت فعال بودن تنظیم) */
export function fa(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return persian ? s.replace(/\d/g, (d) => FA[+d]) : s;
}

/** تبدیل ارقام فارسی و عربی به انگلیسی */
export function toEn(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function fmtNum(n: number | null | undefined, dec = 0): string {
  if (n == null || !isFinite(n)) return "—";
  const s = new Intl.NumberFormat("en-US", { maximumFractionDigits: dec, minimumFractionDigits: 0 }).format(n);
  return fa(persian ? s.replace(/,/g, "٬").replace(".", "٫") : s);
}

export function fmtCompact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return fmtNum(n / 1e9, 1) + " م‌م";
  if (a >= 1e6) return fmtNum(n / 1e6, 1) + " م";
  if (a >= 1e3) return fmtNum(n / 1e3, 1) + " هزار";
  return fmtNum(n, 1);
}

export function fmtPct(n: number | null | undefined, dec = 0): string {
  if (n == null || !isFinite(n)) return "—";
  return fmtNum(n, dec) + "٪";
}

export function fmtSigned(n: number | null | undefined, dec = 0): string {
  if (n == null || !isFinite(n)) return "—";
  return (n > 0 ? "+" : "") + fmtNum(n, dec);
}

export const CURRENCIES: Record<string, { label: string; symbol: string; dec: number }> = {
  IRT: { label: "تومان", symbol: "تومان", dec: 0 },
  IRR: { label: "ریال", symbol: "ریال", dec: 0 },
  USD: { label: "دلار آمریکا", symbol: "$", dec: 2 },
  EUR: { label: "یورو", symbol: "€", dec: 2 },
  GBP: { label: "پوند", symbol: "£", dec: 2 },
  AED: { label: "درهم امارات", symbol: "درهم", dec: 2 },
  TRY: { label: "لیر ترکیه", symbol: "لیر", dec: 2 },
  CAD: { label: "دلار کانادا", symbol: "C$", dec: 2 },
  USDT: { label: "تتر", symbol: "USDT", dec: 2 },
  BTC: { label: "بیت‌کوین", symbol: "BTC", dec: 6 },
};
export const CURRENCY_OPTIONS = Object.entries(CURRENCIES).map(([value, c]) => ({ value, label: `${c.label} (${value})` }));

export function fmtMoney(n: number | null | undefined, cur = "IRT"): string {
  if (n == null || !isFinite(n)) return "—";
  const c = CURRENCIES[cur];
  return `${fmtNum(n, c ? c.dec : 2)} ${c ? c.symbol : cur}`;
}

/** نرمال‌سازی متن برای جستجو: ارقام، ی/ک عربی، اعراب، نیم‌فاصله */
export function normalizeSearch(s: string): string {
  return toEn(String(s ?? ""))
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ/g, "ه")
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .replace(/\u200c/g, " ")
    .replace(/<[^>]+>/g, " ");
}

export function parseNum(s: string): number | null {
  const t = toEn(s).replace(/[٬,\s]/g, "").replace(/٫/g, ".");
  if (t === "" || t === "-" || t === ".") return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

export function fmtDuration(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${fmtNum(h)} ساعت و ${fmtNum(r)} دقیقه`;
  if (h) return `${fmtNum(h)} ساعت`;
  return `${fmtNum(r)} دقیقه`;
}
