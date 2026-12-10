import type { RangeKey } from "../lib/ranges";

/** فراداده‌ی هر رکورد برای ذخیره‌سازی محلی و همگام‌سازی */
export interface Meta {
  id: string;
  createdAt: string;
  updatedAt: string;
  deviceId: string;
  /** نسخهٔ محلی؛ با هر ویرایش افزایش می‌یابد */
  version: number;
  /** آخرین نسخهٔ ابری که این دستگاه از آن مطلع است */
  remoteRev: number;
  /** تغییر ارسال‌نشده دارد */
  dirty: boolean;
  deleted?: boolean;
  conflict?: boolean;
}
export type Rec<T> = T & Meta;

export type Priority = "low" | "medium" | "high";

export interface Account { name: string; type: "bank" | "cash" | "wallet" | "forex" | "investment"; currency: string; openingBalance: number; description?: string; archived?: boolean }
export interface Category { name: string; kind: "income" | "expense"; color?: string }
export interface Transaction { type: "income" | "expense" | "transfer"; amount: number; currency: string; accountId: string; toAccountId?: string; toAmount?: number; categoryId?: string; date: string; note?: string; attachment?: string; attachmentName?: string }
export interface Rate { currency: string; base: string; rate: number; date: string; source?: string }
export interface Budget { scope: "monthly" | "weekly"; categoryId?: string; amount: number; carryOver?: boolean }
export interface Holding { name: string; kind: "gold" | "currency" | "crypto" | "stock" | "fund" | "realestate" | "deposit"; currency: string; unit?: string; currentPrice: number; priceDate: string; priceSource?: string }
export interface Trade { holdingId: string; side: "buy" | "sell"; qty: number; price: number; fee: number; date: string; note?: string }
export interface Debt { kind: "loan" | "debt" | "receivable"; title: string; party?: string; principal: number; currency: string; installments?: number; installmentAmount?: number; firstDue?: string; interestRate?: number; note?: string }
export interface DebtPayment { debtId: string; amount: number; date: string; note?: string }
export interface FinGoal { title: string; target: number; currency: string; targetDate?: string; priority: Priority; accountId?: string; note?: string }
export interface FinDeposit { goalId: string; amount: number; date: string; note?: string }
export interface Recurring { title: string; kind: "rent" | "bill" | "subscription" | "installment" | "income" | "other"; direction: "income" | "expense"; amount: number; currency: string; accountId?: string; categoryId?: string; freq: "daily" | "weekly" | "monthly" | "yearly"; startDate: string; endDate?: string; note?: string }

export type GlucoseKind = "fasting" | "before_meal" | "after_meal" | "night" | "random" | "after_exercise" | "special";
export interface Glucose { value: number; date: string; time: string; kind: GlucoseKind; note?: string; tags?: string[] }
export interface Hba1c { value: number; date: string; note?: string }
export interface Body { date: string; weight?: number; height?: number; fat?: number; muscle?: number; water?: number; visceral?: number; waist?: number; hip?: number; note?: string }
export interface Ingredient { name: string; qty: number; unit: string }
export interface Food { name: string; ingredients: Ingredient[]; calories: number; protein: number; carbs: number; fat: number; recipe?: string; image?: string; favorite?: boolean }
export type MealSlot = "breakfast" | "snack1" | "lunch" | "snack2" | "dinner";
export interface MealPlan { person: "a" | "b"; date: string; slot: MealSlot; foodId?: string; name?: string; servings: number }

export interface Habit { name: string; description?: string; icon: string; color: string; category?: string; startDate: string; priority: Priority; type: "boolean" | "number" | "duration" | "count"; target: number; unit?: string; schedule: "daily" | "weekdays" | "weekly_n" | "monthly_n" | "custom"; days?: number[]; timesPer?: number; endDate?: string; active: boolean }
export interface HabitLog { habitId: string; date: string; kind: "log" | "freeze"; value: number; done: boolean; note?: string }

export type GoalCategory = "finance" | "health" | "career" | "learning" | "personal" | "relations" | "lifestyle" | "other";
export interface Goal { title: string; description?: string; category: GoalCategory; startDate?: string; deadline?: string; priority: Priority; status: "active" | "completed" | "paused" | "cancelled"; image?: string; successCriteria?: string; progressMode: "manual" | "milestones" | "finGoal" | "weight" | "skill" | "habit" | "tasks"; manualProgress: number; linkId?: string; weightStart?: number; weightTarget?: number; targetValue?: number; completedAt?: string }
export interface Milestone { goalId: string; title: string; description?: string; startDate?: string; endDate?: string; priority: Priority; status: "todo" | "doing" | "done"; progress: number; note?: string; order: number }
export interface GoalJournal { goalId: string; date: string; text: string }

export interface Skill { title: string; description?: string; category?: string; image?: string; level: number; targetLevel: number; startDate?: string; deadline?: string; priority: Priority; resources?: string; status: "active" | "paused" | "done" }
export interface Topic { skillId: string; title: string; description?: string; done: boolean; startDate?: string; doneDate?: string; reviewDate?: string; order: number }
export interface NoteFile { name: string; dataUrl: string }
export interface Note { title: string; html: string; tags: string[]; kind: "note" | "main"; skillId?: string; topicId?: string; category?: string; favorite?: boolean; important?: boolean; archived?: boolean; files?: NoteFile[] }
export interface StudyLog { skillId: string; topicId?: string; date: string; minutes: number; note?: string }
export interface StudyPlan { skillId: string; topicId?: string; weekday: number; startTime?: string; minutes: number; note?: string }

export interface Subtask { id: string; title: string; done: boolean }
export interface Task { title: string; description?: string; startDate?: string; due?: string; priority: "low" | "medium" | "high" | "urgent"; category?: string; status: "todo" | "doing" | "done" | "archived"; goalId?: string; milestoneId?: string; skillId?: string; topicId?: string; project?: string; subtasks: Subtask[]; estimateMin?: number; spentMin?: number; note?: string; recurrence: "none" | "daily" | "weekly" | "monthly"; blockDate?: string; blockStart?: string; blockEnd?: string; completedAt?: string }
export interface CalEvent { title: string; date: string; endDate?: string; start?: string; end?: string; allDay: boolean; color: string; note?: string; location?: string }

export interface WidgetCfg { scope: string; title: string; metric: string; view: "kpi" | "line" | "bar" | "pie" | "table" | "list"; range: RangeKey; customFrom?: string; customTo?: string; size: "sm" | "md" | "lg" | "full" }
export interface Achievement { key: string; earnedAt: string }
export interface Pref { value: unknown }

export interface Entities {
  accounts: Account; categories: Category; transactions: Transaction; rates: Rate; budgets: Budget; holdings: Holding; trades: Trade;
  debts: Debt; debtPayments: DebtPayment; finGoals: FinGoal; finDeposits: FinDeposit; recurring: Recurring;
  glucose: Glucose; hba1c: Hba1c; body: Body; foods: Food; mealPlan: MealPlan;
  habits: Habit; habitLogs: HabitLog;
  goals: Goal; milestones: Milestone; goalJournal: GoalJournal;
  skills: Skill; topics: Topic; notes: Note; studyLogs: StudyLog; studyPlans: StudyPlan;
  tasks: Task; events: CalEvent;
  widgets: WidgetCfg; achievements: Achievement; prefs: Pref;
}
export type ColName = keyof Entities;
export type Data = { [K in ColName]: Rec<Entities[K]>[] };

export const COLS: ColName[] = [
  "accounts", "categories", "transactions", "rates", "budgets", "holdings", "trades", "debts", "debtPayments", "finGoals", "finDeposits", "recurring",
  "glucose", "hba1c", "body", "foods", "mealPlan", "habits", "habitLogs", "goals", "milestones", "goalJournal",
  "skills", "topics", "notes", "studyLogs", "studyPlans", "tasks", "events", "widgets", "achievements", "prefs",
];

export const COL_LABELS: Record<ColName, string> = {
  accounts: "حساب‌ها", categories: "دسته‌بندی‌ها", transactions: "تراکنش‌ها", rates: "نرخ‌های تبدیل", budgets: "بودجه‌ها", holdings: "دارایی‌های سرمایه‌گذاری", trades: "معاملات",
  debts: "بدهی و اقساط", debtPayments: "پرداخت اقساط", finGoals: "اهداف مالی", finDeposits: "واریز به اهداف", recurring: "پرداخت‌های تکرارشونده",
  glucose: "قند خون", hba1c: "HbA1c", body: "ترکیب بدن", foods: "غذاها", mealPlan: "برنامه غذایی",
  habits: "عادت‌ها", habitLogs: "ثبت عادت‌ها", goals: "اهداف", milestones: "مراحل اهداف", goalJournal: "ژورنال اهداف",
  skills: "مهارت‌ها", topics: "موضوعات", notes: "یادداشت‌ها", studyLogs: "زمان مطالعه", studyPlans: "برنامه مطالعه",
  tasks: "وظایف", events: "رویدادها", widgets: "ویجت‌ها", achievements: "دستاوردها", prefs: "تنظیمات",
};

/** تنظیمات کاربر (در prefs با شناسهٔ app ذخیره می‌شود) */
export interface AppPrefs {
  baseCurrency: string;
  persianDigits: boolean;
  glucoseMin: number;
  glucoseMax: number;
  freezePerMonth: number;
  dailyStudyTargetMin: number;
  weightGoal?: number;
  height?: number;
  personA: string;
  personB: string;
  quickActions: string[];
  taskView: "list" | "kanban" | "calendar" | "daily";
}
export const DEFAULT_PREFS: AppPrefs = {
  baseCurrency: "IRT",
  persianDigits: true,
  glucoseMin: 70,
  glucoseMax: 180,
  freezePerMonth: 2,
  dailyStudyTargetMin: 60,
  personA: "نفر اول",
  personB: "نفر دوم",
  quickActions: ["expense", "income", "glucose", "task", "habit", "study", "note", "goal"],
  taskView: "list",
};
