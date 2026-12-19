import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, UtensilsCrossed } from 'lucide-react';
import { DietaryMark } from '../ui/FormField.jsx';
import { StarRatingDisplay } from '../ui/StarRating.jsx';
import { formatInr } from '../../lib/formatters.js';

const AVAILABILITY_META = {
  available: { label: 'Available', className: 'text-veg' },
  sold_out: { label: 'Sold out', className: 'text-sold-out' },
  seasonal: { label: 'Seasonal', className: 'text-warning' },
};

export function DishCard({ dish, saved = false, onToggleSave, onSelect }) {
  const [imageFailed, setImageFailed] = useState(false);
  const availability = AVAILABILITY_META[dish.availability] || AVAILABILITY_META.available;
  const isSoldOut = dish.availability === 'sold_out';
  const displayImageUrl = dish.thumbnailUrl || dish.optimisedImageUrl || dish.imageUrl;
  const showImage = Boolean(displayImageUrl && !imageFailed);

  return (
    <article className="group flex flex-col overflow-hidden rounded-[10px] border border-border bg-surface transition-colors duration-150 hover:border-border-strong">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-subtle">
        <button
          type="button"
          onClick={() => onSelect?.(dish)}
          aria-label={`View details for ${dish.name}`}
          className="block h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          {showImage ? (
            <img
              src={displayImageUrl}
              alt={`${dish.name} from ${dish.canteenName}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                isSoldOut ? 'opacity-65 grayscale-[20%]' : ''
              }`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-surface-subtle px-4 text-center">
              <UtensilsCrossed className="h-6 w-6 text-ink-subtle" aria-hidden="true" />
              <span className="mt-2 font-display text-sm font-medium text-ink-muted">
                {dish.categoryName}
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleSave?.(dish)}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${dish.name} from saved` : `Save ${dish.name} to favourites`}
          className="absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-ink transition-colors duration-150 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Heart
            className={`h-4 w-4 transition-colors ${
              saved ? 'fill-accent text-accent' : 'text-ink-muted'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelect?.(dish)}
            className="line-clamp-1 text-left text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-primary"
          >
            {dish.name}
          </button>
          <DietaryMark type={dish.dietaryType} className="mt-0.5" />
        </div>

        <Link
          to={`/canteens/${dish.canteenSlug}`}
          className="mt-1 line-clamp-1 w-fit text-xs text-ink-muted transition-colors hover:text-primary hover:underline"
        >
          {dish.canteenName}
        </Link>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="text-base font-bold text-primary tabular-nums">
            {formatInr(dish.priceInr)}
          </span>
          <StarRatingDisplay rating={dish.averageRating} count={dish.ratingCount} />
        </div>

        <div className="mt-2 flex items-center gap-1.5 border-t border-border pt-2 text-xs">
          <span className={`font-medium ${availability.className}`}>{availability.label}</span>
          <span className="text-border-strong" aria-hidden="true">
            ·
          </span>
          <span className="truncate text-ink-muted">{dish.portionLabel}</span>
        </div>
      </div>
    </article>
  );
}
