export function DishCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-[10px] border border-border bg-surface"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] w-full animate-pulse bg-surface-subtle" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-3/4 animate-pulse rounded bg-surface-subtle" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-surface-subtle" />
        <div className="flex items-center justify-between pt-2">
          <div className="h-4 w-16 animate-pulse rounded bg-surface-subtle" />
          <div className="h-3 w-20 animate-pulse rounded bg-surface-subtle" />
        </div>
      </div>
    </div>
  );
}

export function CanteenCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-[10px] border border-border bg-surface"
      aria-hidden="true"
    >
      <div className="aspect-[16/10] w-full animate-pulse bg-surface-subtle" />
      <div className="space-y-2.5 p-4">
        <div className="h-5 w-2/3 animate-pulse rounded bg-surface-subtle" />
        <div className="h-3.5 w-full animate-pulse rounded bg-surface-subtle" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-surface-subtle" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 6, variant = 'dish' }) {
  const Item = variant === 'canteen' ? CanteenCardSkeleton : DishCardSkeleton;
  const gridClass =
    variant === 'canteen'
      ? 'grid grid-cols-1 gap-5 md:grid-cols-2'
      : 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className={gridClass} role="status" aria-label="Loading items">
      {Array.from({ length: count }).map((_, index) => (
        <Item key={index} />
      ))}
    </div>
  );
}
