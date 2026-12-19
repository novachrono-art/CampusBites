export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-4 sm:py-8">
      <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p>}
        </div>

        {children}
      </div>

      {footer && <div className="mt-5 text-center text-sm text-ink-muted">{footer}</div>}
    </section>
  );
}

export function FormAlert({ tone = 'error', children }) {
  const toneClasses =
    tone === 'success'
      ? 'border-veg/25 bg-primary-tint text-primary'
      : 'border-sold-out/25 bg-accent-tint text-sold-out';

  return (
    <div
      role={tone === 'success' ? 'status' : 'alert'}
      className={`rounded-lg border px-3.5 py-2.5 text-sm leading-snug ${toneClasses}`}
    >
      {children}
    </div>
  );
}

export const INPUT_CLASS =
  'mt-1.5 block w-full min-h-[44px] rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-primary focus:outline-none';

export const PRIMARY_BUTTON_CLASS =
  'inline-flex w-full min-h-[44px] items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60';

export const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60';
