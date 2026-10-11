import { useEffect, useState, useRef } from "react";

export function usePersistedState<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  // Always start with `initial` so server-rendered HTML matches the first client render.
  // Hydrate from localStorage in an effect to avoid SSR hydration mismatches.
  const [value, setValue] = useState<T>(initial);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw != null) setValue(JSON.parse(raw) as T);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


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
