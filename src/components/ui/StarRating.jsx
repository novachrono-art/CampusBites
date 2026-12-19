import { useState } from 'react';
import { Star } from 'lucide-react';

export function StarRatingDisplay({
  rating = 0,
  count = 0,
  size = 'sm',
  showCount = true,
  className = '',
}) {
  const numericRating = Number(rating) || 0;
  const numericCount = Number(count) || 0;
  const iconClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  if (numericCount <= 0 || numericRating <= 0) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-ink-subtle ${className}`}>
        <Star className={iconClass} aria-hidden="true" />
        <span>Not rated yet</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${
        size === 'md' ? 'text-sm' : 'text-xs'
      } ${className}`}
      aria-label={`Rated ${numericRating.toFixed(1)} out of 5 based on ${numericCount} ${
        numericCount === 1 ? 'rating' : 'ratings'
      }`}
    >
      <Star className={`${iconClass} fill-accent text-accent`} aria-hidden="true" />
      <span className="font-semibold text-ink">{numericRating.toFixed(1)}</span>
      {showCount && <span className="text-ink-muted">({numericCount})</span>}
    </span>
  );
}

const RATING_LABELS = {
  1: 'Poor',
  2: 'Below average',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

/**
 * Keyboard-accessible interactive 1-5 star rating control using native radio semantics.
 */
export function StarRatingInput({
  value = 0,
  onChange,
  label = 'Your rating',
  disabled = false,
  className = '',
}) {
  const [hovered, setHovered] = useState(0);
  const activeValue = hovered || value;

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink">{label}</span>
        {activeValue > 0 && (
          <span className="text-xs font-medium text-accent tabular-nums">
            {activeValue}/5 · {RATING_LABELS[activeValue]}
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={label}
        className="mt-1.5 inline-flex items-center gap-1"
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const isFilled = star <= activeValue;
          const isChecked = star === value;

          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={`${star} ${star === 1 ? 'star' : 'stars'} — ${RATING_LABELS[star]}`}
              disabled={disabled}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(0)}
              onClick={() => onChange?.(star)}
              onKeyDown={(e) => {
                if (disabled) return;
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  onChange?.(Math.min(5, (value || 0) + 1));
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  onChange?.(Math.max(1, (value || 1) - 1));
                }
              }}
              className="flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Star
                className={`h-6 w-6 transition-colors duration-150 ${
                  isFilled ? 'fill-accent text-accent' : 'text-border-strong'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
