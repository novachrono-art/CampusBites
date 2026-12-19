import { AlertCircle, Info, UtensilsCrossed } from 'lucide-react';
import { Button } from './Button.jsx';

export function EmptyState({
  icon: Icon = UtensilsCrossed,
  title = 'Nothing found',
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center rounded-[10px] border border-border bg-surface px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-subtle text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold text-ink">{title}</h2>
      {description && (
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">{description}</p>
      )}
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="secondary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load content',
  description = 'Something went wrong while fetching this page. Please try again.',
  retryLabel = 'Try again',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-md flex-col items-center rounded-[10px] border border-sold-out/25 bg-accent-tint px-6 py-10 text-center"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-sold-out">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">{description}</p>
      {onRetry && (
        <div className="mt-5">
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Restrained single-line banner indicating sample preview menus are shown
 * while the live menu API is unavailable.
 */
export function SampleDataNotice({ message }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-md border border-border bg-surface-subtle px-3.5 py-2 text-xs text-ink-muted"
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
      <span>
        {message || 'Showing labelled sample menus because the live menu service is not connected.'}
      </span>
    </div>
  );
}
