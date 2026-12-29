// The browser copy of the app is only for testing on a computer.
export const kv = {
  get: (key: string): string | null => localStorage.getItem(key),
  set: (key: string, value: string): void => localStorage.setItem(key, value),
  remove: (key: string): void => localStorage.removeItem(key),
  keys: (): string[] => Object.keys(localStorage),
};
