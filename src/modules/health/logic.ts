import type { Glucose, GlucoseKind } from "@/core/db/types";
import { avg } from "@/core/lib/utils";

export const GLUCOSE_KINDS: { value: GlucoseKind; label: string }[] = [
  { value: "fasting", label: "ناشتا" }, { value: "before_meal", label: "قبل از غذا" }, { value: "after_meal", label: "بعد از غذا" }, { value: "night", label: "شب" },
  { value: "random", label: "تصادفی" }, { value: "after_exercise", label: "بعد از ورزش" }, { value: "special", label: "موارد خاص" },
];
export const kindLabel = (k: GlucoseKind) => GLUCOSE_KINDS.find((x) => x.value === k)?.label ?? k;
export const outOfRange = (v: number, min: number, max: number) => v < min || v > max;

export function glucoseStats(list: Pick<Glucose, "value" | "kind">[], min: number, max: number) {
  const vals = list.map((g) => g.value);
  const inR = list.filter((g) => !outOfRange(g.value, min, max)).length;
  return {
    count: list.length,
    avg: avg(vals),
    min: vals.length ? Math.min(...vals) : null,
    max: vals.length ? Math.max(...vals) : null,
    inRangePct: list.length ? (inR / list.length) * 100 : null,
    outCount: list.length - inR,
    fastingAvg: avg(list.filter((g) => g.kind === "fasting").map((g) => g.value)),
    afterMealAvg: avg(list.filter((g) => g.kind === "after_meal").map((g) => g.value)),
  };
}

/** eA1c = (میانگین قند mg/dL + 46.7) / 28.7  (فرمول ADAG). فقط تخمینی است و جایگزین آزمایش HbA1c نیست. */
export const eA1c = (avgGlucose: number) => (avgGlucose + 46.7) / 28.7;
export const bmi = (kg?: number, cm?: number) => (kg && cm ? kg / Math.pow(cm / 100, 2) : null);
export const bmiLabel = (b: number | null) => (b == null ? "—" : b < 18.5 ? "کم‌وزن" : b < 25 ? "نرمال" : b < 30 ? "اضافه‌وزن" : "چاقی");

export const SLOTS: { value: "breakfast" | "snack1" | "lunch" | "snack2" | "dinner"; label: string }[] = [
  { value: "breakfast", label: "صبحانه" }, { value: "snack1", label: "میان‌وعده اول" }, { value: "lunch", label: "ناهار" }, { value: "snack2", label: "میان‌وعده دوم" }, { value: "dinner", label: "شام" },
];

export function parseIngredients(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, qty, unit] = l.split("|").map((x) => x.trim());
    const q = parseFloat((qty ?? "").replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace("٫", "."));
    return { name, qty: isFinite(q) ? q : 0, unit: unit ?? "" };
  });
}
export const ingredientsToText = (ings: { name: string; qty: number; unit: string }[] = []) => ings.map((i) => `${i.name} | ${i.qty} | ${i.unit}`).join("\n");
