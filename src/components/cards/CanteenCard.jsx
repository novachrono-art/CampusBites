import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, Store } from 'lucide-react';

export function CanteenCard({ canteen, dishCount = 0 }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(canteen.coverImage && !imageFailed);

  return (
    <Link
      to={`/canteens/${canteen.slug}`}
      className="group flex flex-col overflow-hidden rounded-[10px] border border-border bg-surface transition-colors duration-150 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className="aspect-[16/10] w-full overflow-hidden bg-surface-subtle">
        {showImage ? (
          <img
            src={canteen.coverImage}
            alt={canteen.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-surface-subtle px-4 text-center">
            <Store className="h-7 w-7 text-primary/70" aria-hidden="true" />
            <span className="mt-2 text-xs font-medium text-ink-muted">{canteen.campusZone}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-semibold leading-snug text-ink transition-colors group-hover:text-primary">
            {canteen.name}
          </h3>
          <span
            className={`shrink-0 text-xs font-medium ${
              canteen.isOpen ? 'text-veg' : 'text-ink-muted'
            }`}
          >
            {canteen.isOpen ? 'Open' : 'Closed'}
          </span>
        </div>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
          {canteen.description}
        </p>

        <div className="mt-auto space-y-1.5 border-t border-border pt-3 text-xs text-ink-muted">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
            <span className="truncate">{canteen.campusLocation}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Clock className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
              <span className="truncate">{canteen.hoursLabel}</span>
            </span>
            <span className="shrink-0 font-medium text-ink tabular-nums">
              {dishCount} {dishCount === 1 ? 'dish' : 'dishes'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
