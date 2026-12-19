import { Star } from 'lucide-react';

const STAR_LEVELS = [5, 4, 3, 2, 1];

export function RatingSummary({ summary }) {
  const ratingCount = Number(summary?.ratingCount || 0);
  const averageRating = Number(summary?.averageRating || 0);
  const weightedRating = Number(summary?.weightedRating || 0);
  const breakdown = summary?.ratingBreakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
      <div className="sm:col-span-4">
        {ratingCount > 0 ? (
          <div>
            <div className="flex items-center gap-2">
              <span className="text-4xl font-bold tracking-tight text-ink tabular-nums">
                {averageRating.toFixed(1)}
              </span>
              <Star className="h-6 w-6 fill-accent text-accent" aria-hidden="true" />
            </div>
            <p className="mt-1 text-sm text-ink-muted tabular-nums">
              {ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'}
            </p>
            {weightedRating > 0 && (
              <p className="mt-1 text-xs text-ink-subtle tabular-nums">
                Ranking score: {weightedRating.toFixed(2)} / 5
              </p>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 text-ink-muted">
              <Star className="h-5 w-5 text-ink-subtle" aria-hidden="true" />
              <span className="font-display text-xl font-semibold text-ink">Not rated yet</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Be the first verified student to rate this dish.
            </p>
          </div>
        )}
      </div>

      <ul
        className="space-y-2 sm:col-span-8"
        aria-label="Rating distribution from 5 stars to 1 star"
      >
        {STAR_LEVELS.map((star) => {
          const count = Number(breakdown[star] || 0);
          const percent = ratingCount > 0 ? Math.round((count / ratingCount) * 100) : 0;

          return (
            <li key={star} className="flex items-center gap-3 text-xs">
              <span className="inline-flex w-9 shrink-0 items-center gap-1 font-medium text-ink tabular-nums">
                {star}
                <Star className="h-3 w-3 fill-accent text-accent" aria-hidden="true" />
              </span>
              <div
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-subtle"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${star} star ratings: ${count} (${percent}%)`}
              >
                <div
                  className="h-full rounded-full bg-accent transition-all duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="w-8 shrink-0 text-right text-ink-muted tabular-nums">{count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
