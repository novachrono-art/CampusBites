import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex max-w-lg flex-1 flex-col justify-center space-y-4">
      <p className="text-xs font-medium text-ink-muted">404</p>
      <h1 className="font-display text-3xl font-bold tracking-tight text-primary">
        Page not found
      </h1>
      <p className="text-sm leading-relaxed text-ink-muted">
        The page you requested could not be found.
      </p>
      <div className="pt-2">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
