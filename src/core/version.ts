export const APP_VERSION = "1.0.0";

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "1405-02-01",
    title: "انتشار اولیه LifeOS",
    items: [
      "ماژول‌های مالی، سلامت، عادت‌ها، اهداف، یادگیری، وظایف، تقویم و گزارش‌ها",
      "داشبورد قابل شخصی‌سازی با ویجت‌های آماده و سفارشی، امتیاز زندگی و دستاوردها",
      "ذخیره‌سازی آفلاین در IndexedDB و همگام‌سازی دستی دوطرفه با Firebase",
      "پشتیبان‌گیری و بازیابی نسخه‌بندی‌شده، نصب به‌صورت PWA",
    ],
  },
];

/** مقایسهٔ نسخه‌های عددی مانند 1.0 و 1.2.3 (۱ اگر a>b) */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
