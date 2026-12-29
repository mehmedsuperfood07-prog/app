import Storage from "expo-sqlite/kv-store";

// Small named values kept on the phone (SQLite, so nothing is lost if the phone switches off).
export const kv = {
  get: (key: string): string | null => Storage.getItemSync(key),
  set: (key: string, value: string): void => Storage.setItemSync(key, value),
  remove: (key: string): void => void Storage.removeItemSync(key),
  keys: (): string[] => Storage.getAllKeysSync(),
};
