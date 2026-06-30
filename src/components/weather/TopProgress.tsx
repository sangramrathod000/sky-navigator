import { useIsFetching } from "@tanstack/react-query";

export default function TopProgress() {
  const fetching = useIsFetching();
  if (!fetching) return null;
  return (
    <div
      aria-hidden
      className="fixed top-0 left-0 right-0 z-[9999] h-0.5 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/3 bg-cyan-400 animate-[progress_1.2s_ease-in-out_infinite]" />
      <style>{`
        @keyframes progress {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(150%); }
          100% { transform: translateX(350%); }
        }
      `}</style>
    </div>
  );
}
