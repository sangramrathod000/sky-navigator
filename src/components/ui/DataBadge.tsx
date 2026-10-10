import type { HTMLAttributes } from "react";

export type DataKind = "OBSERVED" | "MODEL" | "SIMULATED" | "CACHED";

export function DataBadge({ source, kind, ageMin, className = "", ...props }: {
  source: string;
  kind: DataKind;
  ageMin?: number | null;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={`inline-flex items-center gap-1 rounded border border-border/50 bg-background/60 px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground ${className}`} {...props}>
      <span className="font-bold text-foreground">{kind}</span>
      <span>{source}</span>
      {ageMin != null && <span>· {ageMin} min old</span>}
    </span>
  );
}
