import { useId, useRef } from 'react';
import { Search, X } from 'lucide-react';

export function SearchBar({
  value = '',
  onChange,
  onSubmit,
  placeholder = 'Search dishes, snacks, or canteens...',
  label = 'Search dishes and canteens',
  autoFocus = false,
  className = '',
}) {
  const inputRef = useRef(null);
  const inputId = useId();

  function handleFormSubmit(event) {
    event.preventDefault();
    onSubmit?.(value.trim());
  }

  function handleClear() {
    onChange?.('');
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      onSubmit={handleFormSubmit}
      className={`relative flex w-full items-center ${className}`}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-subtle"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            handleClear();
          }
        }}
        placeholder={placeholder}
        className="block min-h-[44px] w-full rounded-md border border-border-strong bg-surface py-2 pl-10 pr-10 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-primary focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-1 flex h-9 w-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
