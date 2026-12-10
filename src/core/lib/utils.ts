export function cn(...a: unknown[]): string {
  return a.filter((x) => typeof x === "string" && x).join(" ");
}

export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const avg = (xs: number[]): number | null => (xs.length ? sum(xs) / xs.length : null);
export const round = (n: number, d = 1) => {
  const p = Math.pow(10, d);
  return Math.round(n * p) / p;
};

export function groupBy<T>(xs: T[], f: (x: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const x of xs) {
    const k = f(x);
    (out[k] ||= []).push(x);
  }
  return out;
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  const d = (...a: A) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.flush = (...a: A) => {
    if (t) clearTimeout(t);
    fn(...a);
  };
  d.cancel = () => t && clearTimeout(t);
  return d;
}

/** درصد تغییر؛ اگر مبنا صفر یا نامعلوم باشد null برمی‌گرداند */
export function pctChange(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

export function readFileAsDataUrl(file: File, maxImageDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error("خواندن فایل ناموفق بود"));
    r.onload = () => {
      const url = String(r.result);
      if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return resolve(url);
      const img = new Image();
      img.onerror = () => resolve(url);
      img.onload = () => {
        const k = Math.min(1, maxImageDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.src = url;
    };
    r.readAsDataURL(file);
  });
}
