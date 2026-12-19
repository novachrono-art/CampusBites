import { Link } from 'react-router-dom';
import { Heart, UtensilsCrossed } from 'lucide-react';
import { Dialog } from '../ui/Dialog.jsx';
import { Button } from '../ui/Button.jsx';
import { DietaryMark } from '../ui/FormField.jsx';
import { StarRatingDisplay } from '../ui/StarRating.jsx';
import { formatInr } from '../../lib/formatters.js';
import { getComparisonDishes } from '../../features/catalog/sampleCatalog.js';

export function DishDetailDialog({ dish, open, onClose, saved = false, onToggleSave }) {
  if (!dish) return null;
  const comparisons = getComparisonDishes(dish);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={dish.name}
      description={`${dish.canteenName} · ${dish.categoryName}`}
      footer={
        <>
          <Link
            to={`/dishes/${dish.id}`}
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle hover:text-primary"
          >
            View dish &amp; reviews
          </Link>
          <Button variant="secondary" onClick={() => onToggleSave?.(dish)} aria-pressed={saved}>
            <Heart
              className={`h-4 w-4 ${saved ? 'fill-accent text-accent' : ''}`}
              aria-hidden="true"
            />
            {saved ? 'Saved' : 'Save dish'}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="aspect-[16/9] max-h-48 w-full overflow-hidden rounded-lg bg-surface-subtle">
          {dish.imageUrl ? (
            <img
              src={dish.imageUrl}
              alt={`${dish.name} from ${dish.canteenName}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-ink-muted">
              <UtensilsCrossed className="h-7 w-7 text-ink-subtle" aria-hidden="true" />
              <span className="mt-2 text-xs">{dish.categoryName}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-primary tabular-nums">
              {formatInr(dish.priceInr)}
            </span>
            <DietaryMark type={dish.dietaryType} showLabel />
          </div>
          <StarRatingDisplay rating={dish.averageRating} count={dish.ratingCount} size="md" />
        </div>

        <p className="text-sm leading-relaxed text-ink-muted">{dish.description}</p>

        {comparisons.length > 0 && (
          <div className="border-t border-border pt-3">
            <h3 className="text-sm font-semibold text-ink">Compare across canteens</h3>
            <ul className="mt-1.5 divide-y divide-border rounded-md border border-border">
              {comparisons.map((alt) => (
                <li
                  key={alt.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/canteens/${alt.canteenSlug}`}
                      onClick={onClose}
                      className="block truncate font-medium text-ink hover:text-primary hover:underline"
                    >
                      {alt.canteenName}
                    </Link>
                    <span className="text-xs text-ink-muted">
                      {alt.name} · {alt.availability === 'sold_out' ? 'Sold out' : 'Available'}
                    </span>
                  </div>
                  <span className="shrink-0 font-bold text-primary tabular-nums">
                    {formatInr(alt.priceInr)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
