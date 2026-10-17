import * as React from "react";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);

  React.useEffect(() => {
    const check = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT || window.innerHeight < 500);
    };

    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px), (max-height: 500px)`);
    mql.addEventListener("change", check);
    window.addEventListener("resize", check);
    window.addEventListener("orientationchange", check);
    check();
    return () => {
      mql.removeEventListener("change", check);
      window.removeEventListener("resize", check);
      window.removeEventListener("orientationchange", check);
    };
  }, []);

  return !!isMobile;
}
