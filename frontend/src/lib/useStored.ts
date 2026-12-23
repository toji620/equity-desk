import { useState } from "react";

/** State kept in this browser. Falls back to memory if storage is blocked. */
export function useStored<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      return isValid(saved) ? saved : initial;
    } catch {
      return initial;
    }
  });

  function save(next: T) {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private windows can refuse. The choice then lasts until reload.
    }
  }
  return [value, save];
}

export const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean";

export const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");
