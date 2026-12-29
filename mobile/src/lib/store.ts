import { useMemo, useSyncExternalStore } from "react";
import { kv } from "@/lib/kv";

// What the phone keeps, as named JSON documents, with screens that follow every change.
// Anything a person made here (an order, a visit, attendance) is one document of its own, so
// saving one can never damage another.
const values = new Map<string, unknown>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version += 1;
  listeners.forEach((l) => l());
}

export function read<T>(key: string): T | undefined {
  if (!values.has(key)) {
    const raw = kv.get(key);
    let value: unknown;
    try {
      value = raw === null ? undefined : JSON.parse(raw);
    } catch {
      value = undefined;
    }
    values.set(key, value);
  }
  return values.get(key) as T | undefined;
}

export function write(key: string, value: unknown): void {
  kv.set(key, JSON.stringify(value)); // first: a failure to save must be heard
  values.set(key, value);
  changed();
}

export function remove(key: string): void {
  kv.remove(key);
  values.delete(key);
  changed();
}

export function readAll<T>(prefix: string): T[] {
  return kv
    .keys()
    .filter((k) => k.startsWith(prefix))
    .map((k) => read<T>(k))
    .filter((v): v is T => v !== undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getVersion = () => version;

export function useStored<T>(key: string): T | undefined {
  return useSyncExternalStore(subscribe, () => read<T>(key), () => undefined);
}

export function useStoredAll<T>(prefix: string): T[] {
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => readAll<T>(prefix), [prefix, v]);
}

export function removeAll(prefix: string): void {
  kv.keys()
    .filter((k) => k.startsWith(prefix))
    .forEach((k) => {
      kv.remove(k);
      values.delete(k);
    });
  changed();
}
