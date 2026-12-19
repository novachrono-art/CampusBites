import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { FilterControls } from '../components/ui/FilterControls.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { DishCard } from '../components/cards/DishCard.jsx';
import { DishDetailDialog } from '../components/cards/DishDetailDialog.jsx';
import { useSaved } from '../features/catalog/SavedContext.jsx';
import { usePublicDishes } from '../features/dishes/dishApi.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';
import {
  SAMPLE_CANTEENS,
  SAMPLE_CATEGORIES,
  SAMPLE_DISHES,
} from '../features/catalog/sampleCatalog.js';

const PAGE_SIZE = 6;

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedDish, setSelectedDish] = useState(null);
  const { isSaved, toggleSaved } = useSaved();

  const urlQuery = searchParams.get('q') || '';
  const diet = searchParams.get('diet') || 'all';
  const category = searchParams.get('category') || 'all';
  const canteen = searchParams.get('canteen') || 'all';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || 'all';
  const sort = searchParams.get('sort') || 'rating';
  const onlyAvailable = searchParams.get('available') === '1';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(urlQuery);
  const debouncedSearch = useDebounce(searchInput, 300);

  // Sync debounced search input into URL query parameters (resets page to 1).
  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === urlQuery) return;
    const next = new URLSearchParams(searchParams);
    if (trimmed) {
      next.set('q', trimmed);
    } else {
      next.delete('q');
    }
    next.delete('page');
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, urlQuery, searchParams, setSearchParams]);

  const minPriceNum = minPrice !== '' ? Number(minPrice) : undefined;
  const maxPriceNum = maxPrice !== '' ? Number(maxPrice) : undefined;
  const priceRangeError =
    minPriceNum !== undefined &&
    maxPriceNum !== undefined &&
    Number.isFinite(minPriceNum) &&
    Number.isFinite(maxPriceNum) &&
    minPriceNum > maxPriceNum
      ? 'Min cannot exceed max.'
      : '';

  const dishesQuery = usePublicDishes(
    {
      q: urlQuery.trim(),
      diet,
      category,
      canteen,
      minPrice: minPrice !== '' && Number.isFinite(minPriceNum) ? minPriceNum : '',
      maxPrice: maxPrice !== '' && Number.isFinite(maxPriceNum) ? maxPriceNum : '',
      minRating,
      sort,
      onlyAvailable,
      page,
      limit: PAGE_SIZE,
    },
    { enabled: !priceRangeError }
  );

  const isServiceUnavailable =
    dishesQuery.isError && dishesQuery.error?.code === 'SERVICE_NOT_CONFIGURED';
  const useSampleFallback = Boolean(import.meta.env.DEV && isServiceUnavailable);

  function updateParams(patch) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (
        value === undefined ||
        value === null ||
        value === '' ||
        value === 'all' ||
        value === false
      ) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    }
    if (!('page' in patch)) {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  }

  function resetAll() {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  }

  const sampleFiltered = useMemo(() => {
    if (!useSampleFallback || priceRangeError) return [];
    const q = urlQuery.trim().toLowerCase();
    const minRatingNum = minRating !== 'all' ? Number(minRating) : 0;

    const list = SAMPLE_DISHES.filter((dish) => {
      if (diet !== 'all' && dish.dietaryType !== diet) return false;
      if (category !== 'all' && dish.categorySlug !== category) return false;
      if (canteen !== 'all' && dish.canteenSlug !== canteen) return false;
      if (onlyAvailable && dish.availability !== 'available') return false;
      if (minPriceNum !== undefined && Number.isFinite(minPriceNum) && dish.priceInr < minPriceNum) {
        return false;
      }
      if (maxPriceNum !== undefined && Number.isFinite(maxPriceNum) && dish.priceInr > maxPriceNum) {
        return false;
      }
      if (minRatingNum > 0 && (dish.ratingCount <= 0 || dish.averageRating < minRatingNum)) {
        return false;
      }
      if (q) {
        const haystack =
          `${dish.name} ${dish.description} ${dish.canteenName} ${dish.categoryName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sort === 'newest') return [...list].reverse();
    return [...list].sort((a, b) => {
      if (sort === 'price_asc') return a.priceInr - b.priceInr;
      if (sort === 'price_desc') return b.priceInr - a.priceInr;
      if (sort === 'popular') return b.ratingCount - a.ratingCount;
      return b.averageRating - a.averageRating;
    });
  }, [
    useSampleFallback,
    priceRangeError,
    urlQuery,
    diet,
    category,
    canteen,
    onlyAvailable,
    minPriceNum,
    maxPriceNum,
    minRating,
    sort,
  ]);

  const categories = useSampleFallback
    ? SAMPLE_CATEGORIES
    : dishesQuery.data?.meta?.categories || [];
  const canteens = useSampleFallback
    ? SAMPLE_CANTEENS
    : dishesQuery.data?.meta?.canteens || [];

  const totalCount = useSampleFallback
    ? sampleFiltered.length
    : dishesQuery.data?.meta?.total || 0;
  const totalPages = useSampleFallback
    ? Math.max(1, Math.ceil(sampleFiltered.length / PAGE_SIZE))
    : dishesQuery.data?.meta?.totalPages || 1;
  const safePage = Math.min(page, totalPages);
  const pageItems = useSampleFallback
    ? sampleFiltered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : dishesQuery.data?.items || [];

  const hasActiveFilters = Boolean(
    urlQuery ||
      searchInput.trim() ||
      diet !== 'all' ||
      category !== 'all' ||
      canteen !== 'all' ||
      minPrice !== '' ||
      maxPrice !== '' ||
      minRating !== 'all' ||
      onlyAvailable
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Explore dishes</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Search by dish, canteen, or category, and filter by price, rating, and availability.
        </p>
      </div>

      {useSampleFallback && (
        <SampleDataNotice message="Showing labelled sample dishes for browsing and filtering while the live menu database is not connected." />
      )}

      <div className="space-y-5 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
        <SearchBar
          value={searchInput}
          onChange={setSearchInput}
          onSubmit={(val) => {
            setSearchInput(val);
            updateParams({ q: val.trim() });
          }}
          placeholder="Search dishes, canteens, or categories..."
        />

        <FilterControls
          diet={diet}
          onDietChange={(val) => updateParams({ diet: val })}
          category={category}
          onCategoryChange={(val) => updateParams({ category: val })}
          categories={categories}
          canteen={canteen}
          onCanteenChange={(val) => updateParams({ canteen: val })}
          canteens={canteens}
          minPrice={minPrice}
          onMinPriceChange={(val) => updateParams({ minPrice: val })}
          maxPrice={maxPrice}
          onMaxPriceChange={(val) => updateParams({ maxPrice: val })}
          priceRangeError={priceRangeError}
          minRating={minRating}
          onMinRatingChange={(val) => updateParams({ minRating: val })}
          sort={sort}
          onSortChange={(val) => updateParams({ sort: val })}
          onlyAvailable={onlyAvailable}
          onOnlyAvailableChange={(val) => updateParams({ available: val ? '1' : false })}
          onReset={resetAll}
          hasActiveFilters={hasActiveFilters}
        />
      </div>

      {priceRangeError ? (
        <EmptyState
          title="Adjust your price range"
          description="Your minimum price is higher than your maximum price."
          actionLabel="Clear price range"
          onAction={() => updateParams({ minPrice: '', maxPrice: '' })}
        />
      ) : dishesQuery.isLoading ? (
        <GridSkeleton count={6} variant="dish" />
      ) : dishesQuery.isError && !useSampleFallback ? (
        <ErrorState
          title="Unable to load dishes"
          description={getUserFriendlyErrorMessage(
            dishesQuery.error,
            'Could not load the dish directory from the server.'
          )}
          onRetry={() => dishesQuery.refetch()}
        />
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="tabular-nums">
              {totalCount} {totalCount === 1 ? 'dish' : 'dishes'} found
            </span>
            {totalPages > 1 && (
              <span className="tabular-nums">
                Page {safePage} of {totalPages}
              </span>
            )}
          </div>

          {pageItems.length === 0 ? (
            <EmptyState
              title="No matching dishes"
              description="Try broadening your search or clearing one of your active filters."
              actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
              onAction={hasActiveFilters ? resetAll : undefined}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {pageItems.map((dish) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    saved={isSaved(dish.id)}
                    onToggleSave={toggleSaved}
                    onSelect={setSelectedDish}
                  />
                ))}
              </div>

              <Pagination
                page={safePage}
                totalPages={totalPages}
                onPageChange={(nextPage) => {
                  updateParams({ page: nextPage });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </>
      )}

      <DishDetailDialog
        dish={selectedDish}
        open={Boolean(selectedDish)}
        onClose={() => setSelectedDish(null)}
        saved={selectedDish ? isSaved(selectedDish.id) : false}
        onToggleSave={toggleSaved}
      />
    </div>
  );
}
