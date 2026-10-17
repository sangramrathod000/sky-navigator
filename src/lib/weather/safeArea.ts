import { useState, useEffect } from "react";

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const ZERO_INSETS: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Measures the platform's safe-area insets dynamically via a hidden DOM probe.
 * Works with Android 15+ SystemBars, WebView env(), and simulated CSS variables.
 * SSR-safe: returns zeros before mount.
 */
export function useSafeAreaInsets(): SafeAreaInsets {
  const [insets, setInsets] = useState<SafeAreaInsets>(ZERO_INSETS);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    // In dev / test environments, allow ?simulate_insets=true to simulate Android system bars
    if (window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("simulate_insets") === "true") {
        document.documentElement.style.setProperty("--safe-area-inset-top", "32px");
        document.documentElement.style.setProperty("--safe-area-inset-bottom", "24px");
        document.documentElement.style.setProperty("--safe-area-inset-left", "0px");
        document.documentElement.style.setProperty("--safe-area-inset-right", "0px");
      }
    }

    // Create a hidden probe element attached to document.body
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.position = "fixed";
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    probe.style.top = "0";
    probe.style.left = "0";
    probe.style.paddingTop = "var(--sat)";
    probe.style.paddingRight = "var(--sar)";
    probe.style.paddingBottom = "var(--sab)";
    probe.style.paddingLeft = "var(--sal)";
    probe.style.width = "0px";
    probe.style.height = "0px";
    probe.style.zIndex = "-9999";
    document.body.appendChild(probe);

    const measure = () => {
      const computed = window.getComputedStyle(probe);
      const top = parseFloat(computed.paddingTop) || 0;
      const right = parseFloat(computed.paddingRight) || 0;
      const bottom = parseFloat(computed.paddingBottom) || 0;
      const left = parseFloat(computed.paddingLeft) || 0;

      setInsets((prev) => {
        if (
          prev.top === top &&
          prev.right === right &&
          prev.bottom === bottom &&
          prev.left === left
        ) {
          return prev;
        }
        return { top, right, bottom, left };
      });
    };

    measure();

    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("orientationchange", measure, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", measure, { passive: true });
    }

    // Also observe style mutations on documentElement (e.g. simulated insets via devtools / script)
    const observer = new MutationObserver(measure);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });

    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", measure);
      }
      observer.disconnect();
      if (probe.parentNode) {
        probe.parentNode.removeChild(probe);
      }
    };
  }, []);

  return insets;
}
