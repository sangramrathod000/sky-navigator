import { useEffect, useState, useRef } from "react";

export function usePersistedState<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw == null) return initial;
      return JSON.parse(raw) as T;
    } catch {
      return initial;
    }
  });

  // Keep a ref of the current value to check against changes in the storage listener
  const valueRef = useRef<T>(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const currentRaw = window.localStorage.getItem(key);
      const newRaw = JSON.stringify(value);
      if (currentRaw !== newRaw) {
        window.localStorage.setItem(key, newRaw);
      }
    } catch {
      // ignore quota/serialization errors
    }
  }, [key, value]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    
    const handleStorage = (e: StorageEvent) => {
      if (e.key === key) {
        try {
          const newValue = e.newValue === null ? initial : (JSON.parse(e.newValue) as T);
          // Only update state if it is different from our current state
          if (JSON.stringify(valueRef.current) !== JSON.stringify(newValue)) {
            setValue(newValue);
          }
        } catch {
          // ignore parsing errors
        }
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [key, initial]);

  return [value, setValue];
}
