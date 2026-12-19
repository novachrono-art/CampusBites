import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Settings2,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { DishCard } from '../components/cards/DishCard.jsx';
import { DishDetailDialog } from '../components/cards/DishDetailDialog.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { EmptyState, ErrorState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useSaved } from '../features/catalog/SavedContext.jsx';
import { usePublicCanteenDetail, usePublicCanteenDishes } from '../features/canteens/canteenApi.js';
import { SAMPLE_DISHES, getCanteenBySlug } from '../features/catalog/sampleCatalog.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

const DISHES_PAGE_LIMIT = 12;

export function CanteenDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated } = useAuth();
  const { isSaved, toggleSaved } = useSaved();

  const [selectedDish, setSelectedDish] = useState(null);
  const [showSchedule, setShowSchedule] = useState(false);

  const selectedCategory = searchParams.get('category') || 'all';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const detailQuery = usePublicCanteenDetail(slug);
  const isPreviewFallback =
    import.meta.env.DEV &&
    detailQuery.isError &&
    detailQuery.error?.code === 'SERVICE_NOT_CONFIGURED';

  const dishesQuery = usePublicCanteenDishes(
    slug,
    {
      category: selectedCategory,
      page,
      limit: DISHES_PAGE_LIMIT,
    },
    {
      enabled: Boolean(detailQuery.data?.canteen) && !isPreviewFallback,
    }
  );

  function updateParam(updates) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (!value || value === 'all') {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    }
    if (!('page' in updates)) {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  }

  const previewBundle = useMemo(() => {
    if (!isPreviewFallback) return null;
    const canteen = getCanteenBySlug(slug);
    if (!canteen) return null;

    const allDishes = SAMPLE_DISHES.filter((dish) => dish.canteenSlug === canteen.slug);
    const catMap = new Map();
    for (const dish of allDishes) {
      const existing = catMap.get(dish.categorySlug);
      if (existing) {
        existing.dishCount += 1;
      } else {
        catMap.set(dish.categorySlug, {
          slug: dish.categorySlug,
          name: dish.categoryName,
          dishCount: 1,
        });
      }
    }
    const categories = Array.from(catMap.values());
    const filteredDishes =
      selectedCategory === 'all'
        ? allDishes
        : allDishes.filter((dish) => dish.categorySlug === selectedCategory);
    const total = filteredDishes.length;
    const totalPages = Math.max(1, Math.ceil(total / DISHES_PAGE_LIMIT));
    const safePage = Math.min(page, totalPages);
    const dishes = filteredDishes.slice(
      (safePage - 1) * DISHES_PAGE_LIMIT,
      safePage * DISHES_PAGE_LIMIT
    );

    return {
      canteen: {
        ...canteen,
        statusLabel: canteen.isOpen ? 'Open now' : 'Closed',
        weeklySchedule: [],
      },
      categories,
      totalAllDishes: allDishes.length,
      dishes,
      total,
      totalPages,
      page: safePage,
    };
  }, [isPreviewFallback, page, selectedCategory, slug]);

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-5 w-28 animate-pulse rounded bg-surface-subtle" />
        <div className="h-56 w-full animate-pulse rounded-[10px] bg-surface-subtle" />
        <GridSkeleton count={6} variant="dish" />
      </div>
    );
  }

  if (detailQuery.isError && !isPreviewFallback) {
    if (detailQuery.error?.status === 404) {
      return (
        <EmptyState
          icon={Store}
          title="Canteen not found"
          description="The canteen you are looking for is not available or has been archived."
          actionLabel="Browse all canteens"
          onAction={() => navigate('/canteens')}
        />
      );
    }

    return (
      <ErrorState
        title="Unable to load canteen"
        description={getUserFriendlyErrorMessage(
          detailQuery.error,
          'Could not load this canteen menu right now. Please try again.'
        )}
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const canteen = isPreviewFallback ? previewBundle?.canteen : detailQuery.data?.canteen;
  if (!canteen) {
    return (
      <EmptyState
        icon={Store}
        title="Canteen not found"
        description="The canteen you are looking for is not available in the directory."
        actionLabel="Browse all canteens"
        onAction={() => navigate('/canteens')}
      />
    );
  }

  const categories = isPreviewFallback
    ? previewBundle.categories
    : detailQuery.data?.categories || [];
  const totalAllDishes = isPreviewFallback
    ? previewBundle.totalAllDishes
    : (canteen.dishCount ?? (detailQuery.data?.dishes?.length || 0));

  const dishes = isPreviewFallback
    ? previewBundle.dishes
    : dishesQuery.data?.items ||
      (selectedCategory === 'all' && page === 1 ? detailQuery.data?.dishes || [] : []);
  const dishTotal = isPreviewFallback
    ? previewBundle.total
    : (dishesQuery.data?.meta?.total ?? dishes.length);
  const totalPages = isPreviewFallback
    ? previewBundle.totalPages
    : dishesQuery.data?.meta?.totalPages || 1;
  const currentPage = isPreviewFallback ? previewBundle.page : dishesQuery.data?.meta?.page || page;

  const isAssignedManager =
    isAuthenticated &&
    user?.role === 'canteen_manager' &&
    Array.isArray(user.assignedCanteenIds) &&
    user.assignedCanteenIds.includes(canteen.id);
  const canEdit = (isAuthenticated && user?.role === 'admin') || isAssignedManager;

  const weeklySchedule = Array.isArray(canteen.weeklySchedule) ? canteen.weeklySchedule : [];
  const todayDayOfWeek = new Date().getDay();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/canteens"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All canteens
        </Link>

        {canEdit && (
          <Link
            to="/manage/canteens"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            <Settings2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Manage canteen
          </Link>
        )}
      </div>

      {isPreviewFallback && (
        <SampleDataNotice message="Showing labelled sample menu data for this canteen while the live database is not connected." />
      )}

      <section className="overflow-hidden rounded-[10px] border border-border bg-surface p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-surface-subtle">
              {canteen.coverImage ? (
                <img
                  src={canteen.coverImage}
                  alt={canteen.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-ink-muted">
                  <Store className="h-8 w-8 text-primary/70" aria-hidden="true" />
                  <span className="mt-2 text-xs font-medium">
                    {canteen.campusZone || 'Campus dining'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
              <span
                className={canteen.isOpen ? 'font-medium text-veg' : 'font-medium text-ink-muted'}
              >
                {canteen.statusLabel || (canteen.isOpen ? 'Open now' : 'Closed')}
              </span>
              {canteen.campusZone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{canteen.campusZone}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              {canteen.name}
            </h1>

            {canteen.description && (
              <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                {canteen.description}
              </p>
            )}

            {canteen.statusNote && (
              <p className="rounded-md bg-surface-subtle px-3 py-2 text-xs font-medium text-ink">
                {canteen.statusNote}
              </p>
            )}

            <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-3 text-sm text-ink-muted">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
                <dd>{canteen.campusLocation}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
                <dd>{canteen.hoursLabel}</dd>
                {weeklySchedule.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={showSchedule}
                    onClick={() => setShowSchedule((prev) => !prev)}
                    className="ml-1 inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
                  >
                    Weekly hours
                    {showSchedule ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            </dl>
          </div>
        </div>

        {showSchedule && weeklySchedule.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Weekly opening hours
            </h2>
            <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {weeklySchedule.map((entry) => {
                const isToday = entry.dayOfWeek === todayDayOfWeek;
                return (
                  <div
                    key={entry.dayOfWeek}
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                      isToday
                        ? 'border-primary/40 bg-canvas font-semibold text-ink'
                        : 'border-border bg-canvas/50 text-ink-muted'
                    }`}
                  >
                    <dt>{entry.dayLabel}</dt>
                    <dd className="tabular-nums">{entry.hoursLabel}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        )}
      </section>

      <section aria-labelledby="canteen-menu-heading" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
          <h2 id="canteen-menu-heading" className="font-display text-2xl font-semibold text-ink">
            Menu
          </h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {dishTotal} {dishTotal === 1 ? 'dish' : 'dishes'}
          </span>
        </div>

        {categories.length > 0 && (
          <nav aria-label="Menu categories" className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => updateParam({ category: 'all' })}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === 'all'
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              All ({totalAllDishes})
            </button>
            {categories.map((category) => {
              const active = selectedCategory === category.slug;
              return (
                <button
                  key={category.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateParam({ category: category.slug })}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                  }`}
                >
                  {category.name} ({category.dishCount})
                </button>
              );
            })}
          </nav>
        )}

        {!isPreviewFallback && dishesQuery.isLoading ? (
          <GridSkeleton count={6} variant="dish" />
        ) : !isPreviewFallback && dishesQuery.isError ? (
          <ErrorState
            title="Unable to load menu"
            description={getUserFriendlyErrorMessage(
              dishesQuery.error,
              'Could not load dishes for this canteen.'
            )}
            onRetry={() => dishesQuery.refetch()}
          />
        ) : dishes.length === 0 ? (
          <EmptyState
            icon={UtensilsCrossed}
            title="No dishes listed"
            description={
              selectedCategory !== 'all'
                ? 'There are no dishes in this category right now.'
                : 'This canteen has not published any dishes yet.'
            }
            actionLabel={selectedCategory !== 'all' ? 'Show all dishes' : undefined}
            onAction={
              selectedCategory !== 'all' ? () => updateParam({ category: 'all' }) : undefined
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {dishes.map((dish) => (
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
              page={currentPage}
              totalPages={totalPages}
              onPageChange={(nextPage) => updateParam({ page: nextPage })}
            />
          </>
        )}
      </section>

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
