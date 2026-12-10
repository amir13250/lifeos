"use client";
import { useCallback, useSyncExternalStore } from "react";
import { store, EMPTY } from "./store";
import { DEFAULT_PREFS, type AppPrefs, type ColName, type Data, type Entities, type Rec } from "./types";

export function useCol<K extends ColName>(c: K): Rec<Entities[K]>[] {
  return useSyncExternalStore(
    store.subscribe,
    () => store.col(c),
    () => EMPTY as unknown as Rec<Entities[K]>[],
  );
}

const EMPTY_DATA = {} as Data;
export function useData(): Data {
  return useSyncExternalStore(store.subscribe, () => store.data, () => EMPTY_DATA);
}
export function useStoreRev(): number {
  return useSyncExternalStore(store.subscribe, () => store.rev, () => 0);
}
export function useConflicts() {
  return useSyncExternalStore(store.subscribe, () => store.conflicts, () => EMPTY as never[]);
}

export function mergePrefs(rows: Rec<Entities["prefs"]>[]): AppPrefs {
  const r = rows.find((x) => x.id === "app");
  return { ...DEFAULT_PREFS, ...((r?.value as Partial<AppPrefs>) ?? {}) };
}
export function getPrefs(): AppPrefs {
  return mergePrefs(store.col("prefs"));
}
export function usePrefs(): [AppPrefs, (patch: Partial<AppPrefs>) => Promise<void>] {
  const rows = useCol("prefs");
  const prefs = mergePrefs(rows);
  const set = useCallback(async (patch: Partial<AppPrefs>) => {
    await store.upsert("prefs", "app", { value: { ...getPrefs(), ...patch } });
  }, []);
  return [prefs, set];
}

export function usePref<T>(id: string, def: T): [T, (v: T) => Promise<void>] {
  const rows = useCol("prefs");
  const v = (rows.find((r) => r.id === id)?.value as T | undefined) ?? def;
  const set = useCallback(async (nv: T) => {
    await store.upsert("prefs", id, { value: nv });
  }, [id]);
  return [v, set];
}
