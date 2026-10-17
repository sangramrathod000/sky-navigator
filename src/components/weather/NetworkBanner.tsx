import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Wifi, WifiOff, RefreshCw } from "lucide-react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

export default function NetworkBanner() {
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      // Pull fresh weather/METAR/winds
      qc.invalidateQueries();
      const t = setTimeout(() => setShowReconnected(false), 2500);
      return () => clearTimeout(t);
    }
  }, [online, qc]);

  if (online && !showReconnected) return null;

  const offline = !online;
  return (
    <div
      className={`fixed top-0 left-0 right-0 z-[10000] flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold shadow-lg ${
        offline ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
      }`}
      style={{ paddingTop: "calc(0.375rem + var(--sat))" }}
      role="status"
    >
      {offline ? (
        <>
          <WifiOff className="h-3.5 w-3.5" />
          Offline — showing cached data
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          Back online — refreshing live data
        </>
      )}
    </div>
  );
}
