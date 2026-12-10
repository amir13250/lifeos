import { idbGet, idbGetAll, idbPut, txDone } from "./idb";
import { COLS, type ColName } from "./types";

/** نسخهٔ ساختار دادهٔ رکوردها (جدا از نسخهٔ ساختاری IndexedDB و نسخهٔ اپ) */
export const SCHEMA_VERSION = 1;

export interface DataMigration {
  to: number;
  description: string;
  /** باید خالص و بدون حذف داده باشد؛ رکورد جدید را برمی‌گرداند */
  migrate: (col: ColName, rec: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * فهرست مهاجرت‌های داده. نسخهٔ ۱ مبنای اولیه است.
 * نمونه برای آینده:
 *  { to: 2, description: "افزودن فیلد X", migrate: (col, r) => col === "tasks" ? { ...r, x: r.x ?? 0 } : r }
 */
export const DATA_MIGRATIONS: DataMigration[] = [];

export function migrateRecord(col: ColName, rec: Record<string, unknown>, from: number, to = SCHEMA_VERSION, list: DataMigration[] = DATA_MIGRATIONS) {
  let r = rec;
  for (const m of [...list].sort((a, b) => a.to - b.to)) if (m.to > from && m.to <= to) r = m.migrate(col, r);
  return r;
}

export async function getSchemaVersion(db: IDBDatabase): Promise<number | undefined> {
  const row = await idbGet<{ key: string; value: number }>(db, "meta", "schemaVersion");
  return row?.value;
}

/**
 * اجرای امن مهاجرت داده: ابتدا اسنپ‌شات کامل، سپس اعمال در یک تراکنش واحد (در صورت خطا هیچ تغییری ثبت نمی‌شود).
 */
export async function runDataMigrations(db: IDBDatabase, list: DataMigration[] = DATA_MIGRATIONS, target = SCHEMA_VERSION): Promise<{ from: number; to: number; migrated: number }> {
  const current = await getSchemaVersion(db);
  if (current === undefined) {
    await idbPut(db, "meta", { key: "schemaVersion", value: target });
    return { from: target, to: target, migrated: 0 };
  }
  if (current >= target) return { from: current, to: current, migrated: 0 };

  const all: Record<string, unknown[]> = {};
  for (const c of COLS) all[c] = await idbGetAll(db, c);
  await idbPut(db, "snapshots", { key: `pre-migration-v${current}`, createdAt: new Date().toISOString(), schemaVersion: current, data: all });

  const tx = db.transaction([...COLS, "meta"], "readwrite");
  let migrated = 0;
  try {
    for (const c of COLS) {
      const st = tx.objectStore(c);
      for (const rec of all[c] as Record<string, unknown>[]) {
        st.put(migrateRecord(c, rec, current, target, list));
        migrated++;
      }
    }
    tx.objectStore("meta").put({ key: "schemaVersion", value: target });
  } catch (e) {
    tx.abort();
    throw e;
  }
  await txDone(tx);
  return { from: current, to: target, migrated };
}
