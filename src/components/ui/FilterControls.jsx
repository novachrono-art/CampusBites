import { useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Input, Select } from './FormField.jsx';

const DIET_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'veg', label: 'Veg' },
  { value: 'egg', label: 'Egg' },
  { value: 'non_veg', label: 'Non-veg' },
];

const SORT_OPTIONS = [
  { value: 'rating', label: 'Highest rated' },
  { value: 'popular', label: 'Most reviewed' },
  { value: 'price_asc', label: 'Price: Low to high' },
  { value: 'price_desc', label: 'Price: High to low' },
  { value: 'newest', label: 'Recently added' },
];

const RATING_OPTIONS = [
  { value: 'all', label: 'Any rating' },
  { value: '4.5', label: '4.5★ & up' },
  { value: '4', label: '4.0★ & up' },
  { value: '3.5', label: '3.5★ & up' },
  { value: '3', label: '3.0★ & up' },
];

export function FilterControls({
  diet = 'all',
  onDietChange,
  category = 'all',
  onCategoryChange,
  categories = [],
  canteen = 'all',
  onCanteenChange,
  canteens = [],
  minPrice = '',
  onMinPriceChange,
  maxPrice = '',
  onMaxPriceChange,
  priceRangeError = '',
  minRating = 'all',
  onMinRatingChange,
  sort = 'rating',
  onSortChange,
  onlyAvailable = false,
  onOnlyAvailableChange,
  onReset,
  hasActiveFilters = false,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeAdvancedCount = [
    category !== 'all',
    canteen !== 'all',
    minPrice !== '',
    maxPrice !== '',
    minRating !== 'all',
    sort !== 'rating',
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Dietary preference filter"
          className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle p-1"
        >
          {DIET_OPTIONS.map((option) => {
            const active = diet === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onDietChange?.(option.value)}
                className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-surface text-primary shadow-[0_1px_2px_rgba(27,67,50,0.08)]'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-[40px] cursor-pointer select-none items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => onOnlyAvailableChange?.(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong text-primary accent-primary focus:ring-primary"
            />
            <span>Available now</span>
          </label>

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="explore-advanced-filters"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle sm:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>{mobileOpen ? 'Hide filters' : 'Filters'}</span>
            {activeAdvancedCount > 0 && (
              <span className="font-semibold text-primary tabular-nums">({activeAdvancedCount})</span>
            )}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      <div
        id="explore-advanced-filters"
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 ${
          mobileOpen ? 'grid' : 'hidden sm:grid'
        }`}
      >
        <div>
          <label
            htmlFor="filter-category"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Category
          </label>
          <Select
            id="filter-category"
            value={category}
            onChange={(e) => onCategoryChange?.(e.target.value)}
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label
            htmlFor="filter-canteen"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Canteen
          </label>
          <Select
            id="filter-canteen"
            value={canteen}
            onChange={(e) => onCanteenChange?.(e.target.value)}
          >
            <option value="all">All canteens</option>
            {canteens.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <span className="mb-1 block text-xs font-medium text-ink-muted">Price range (₹)</span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-min-price" className="sr-only">
              Minimum price in rupees
            </label>
            <Input
              id="filter-min-price"
              type="number"
              min="0"
              max="10000"
              step="1"
              inputMode="numeric"
              placeholder="Min"
              value={minPrice}
              onChange={(e) => onMinPriceChange?.(e.target.value)}
              className="tabular-nums"
            />
            <span className="text-xs text-ink-subtle" aria-hidden="true">
              –
            </span>
            <label htmlFor="filter-max-price" className="sr-only">
              Maximum price in rupees
            </label>
            <Input
              id="filter-max-price"
              type="number"
              min="0"
              max="10000"
              step="1"
              inputMode="numeric"
              placeholder="Max"
              value={maxPrice}
              onChange={(e) => onMaxPriceChange?.(e.target.value)}
              className="tabular-nums"
            />
          </div>
          {priceRangeError && (
            <p role="alert" className="mt-1 text-xs font-medium text-sold-out">
              {priceRangeError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="filter-min-rating"
            className="mb-1 block text-xs font-medium text-ink-muted"
          >
            Minimum rating
          </label>
          <Select
            id="filter-min-rating"
            value={minRating}
            onChange={(e) => onMinRatingChange?.(e.target.value)}
          >
            {RATING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="filter-sort" className="mb-1 block text-xs font-medium text-ink-muted">
            Sort by
          </label>
          <Select id="filter-sort" value={sort} onChange={(e) => onSortChange?.(e.target.value)}>
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
}
