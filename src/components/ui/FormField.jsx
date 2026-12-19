import { forwardRef } from 'react';

export const FIELD_INPUT_CLASS =
  'block w-full min-h-[44px] rounded-md border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle transition-colors duration-150 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle';

export function FieldLabel({ htmlFor, children, className = '' }) {
  return (
    <label htmlFor={htmlFor} className={`block text-sm font-medium text-ink ${className}`}>
      {children}
    </label>
  );
}

export function FieldHint({ id, children }) {
  return (
    <p id={id} className="mt-1.5 text-xs leading-relaxed text-ink-muted">
      {children}
    </p>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-sold-out">
      {children}
    </p>
  );
}

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return <input ref={ref} className={`${FIELD_INPUT_CLASS} ${className}`} {...props} />;
});

export const Select = forwardRef(function Select({ className = '', children, ...props }, ref) {
  return (
    <select ref={ref} className={`${FIELD_INPUT_CLASS} ${className}`} {...props}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', rows = 3, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={`block w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle transition-colors duration-150 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle ${className}`}
      {...props}
    />
  );
});

const DIETARY_META = {
  veg: {
    label: 'Vegetarian',
    border: 'border-veg',
    dot: 'bg-veg',
    shape: 'rounded-full',
  },
  egg: {
    label: 'Contains egg',
    border: 'border-warning',
    dot: 'bg-warning',
    shape: 'rounded-full',
  },
  non_veg: {
    label: 'Non-vegetarian',
    border: 'border-nonveg',
    dot: 'bg-nonveg',
    shape: 'rounded-full',
  },
};

/**
 * Standard Indian FSSAI-inspired square-and-dot dietary indicator
 * always accompanied by an accessible label so state is never hue-only.
 */
export function DietaryMark({ type = 'veg', showLabel = false, className = '' }) {
  const meta = DIETARY_META[type] || DIETARY_META.veg;

  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 ${className}`}>
      <span
        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border-[1.5px] bg-surface ${meta.border}`}
        aria-hidden="true"
      >
        <span className={`h-1.5 w-1.5 ${meta.shape} ${meta.dot}`} />
      </span>
      <span className={showLabel ? 'text-xs text-ink-muted' : 'sr-only'}>{meta.label}</span>
    </span>
  );
}
