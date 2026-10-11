import { useEffect, useState } from "react";
import { Plane } from "lucide-react";

interface Props {
  onDone?: () => void;
}

export default function SplashScreen({ onDone }: Props) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const seen = (() => {
      try {
        return window.localStorage.getItem("trilok.splashSeen") === "1";
      } catch {
        return false;
      }
    })();
    const hold = seen ? 800 : 1600;
    const t1 = setTimeout(() => setFading(true), hold);
    const t2 = setTimeout(() => {
      setVisible(false);
      try {
        window.localStorage.setItem("trilok.splashSeen", "1");
      } catch {
        /* ignore */
      }
      onDone?.();
    }, hold + 400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[20000] flex items-center justify-center bg-slate-950 transition-opacity duration-400 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      aria-hidden
    >
      <div className="relative flex flex-col items-center gap-4">
        <div className="relative h-32 w-32 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-cyan-500/30" />
          <div className="absolute inset-2 rounded-full border border-cyan-500/20" />
          <div className="absolute inset-4 rounded-full border border-cyan-500/10" />
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, rgba(34,211,238,0.5) 60deg, transparent 90deg)",
              animation: "spin 2s linear infinite",
            }}
          />
          <Plane className="relative h-10 w-10 text-cyan-300" />
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold tracking-wide text-cyan-100">TRILOK</div>
          <div className="text-[11px] tracking-[0.3em] text-cyan-400/70 mt-1">
            WEATHER · INTELLIGENCE
          </div>
        </div>
        <div className="h-0.5 w-48 bg-slate-800 overflow-hidden rounded-full mt-2">
          <div
            className="h-full bg-cyan-400"
            style={{ animation: "splash-bar 1.6s ease-out forwards" }}
          />
        </div>
      </div>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes splash-bar { from { width: 0%; } to { width: 100%; } }
      `}</style>
    </div>
  );
}
