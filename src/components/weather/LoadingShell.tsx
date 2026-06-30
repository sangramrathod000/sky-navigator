interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return <div className={`bg-slate-700/40 animate-pulse rounded ${className}`} />;
}

export function SkeletonRow() {
  return (
    <div className="space-y-2 p-3">
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <Skeleton className="h-3 w-1/4" />
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-3 w-3/4" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

export function SkeletonStrip() {
  return (
    <div className="flex gap-2 p-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-20" />
      ))}
    </div>
  );
}
