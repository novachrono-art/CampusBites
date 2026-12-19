import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Settings2, Store } from 'lucide-react';
import { CanteenCard } from '../components/cards/CanteenCard.jsx';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { EmptyState, ErrorState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { usePublicCanteens } from '../features/canteens/canteenApi.js';
import { SAMPLE_CANTEENS, getDishCountForCanteen } from '../features/catalog/sampleCatalog.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

const PAGE_LIMIT = 12;

export function CanteensPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated } = useAuth();

  const q = searchParams.get('q') || '';
  const selectedZone = searchParams.get('zone') || 'all';
  const openNow = searchParams.get('openNow') === 'true';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const canManage = isAuthenticated && (user?.role === 'admin' || user?.role === 'canteen_manager');

  const query = usePublicCanteens({
    q: q.trim(),
    campusZone: selectedZone,
    openNow,
    page,
    limit: PAGE_LIMIT,
  });

  const isPreviewFallback =
    import.meta.env.DEV && query.isError && query.error?.code === 'SERVICE_NOT_CONFIGURED';

  function updateParam(updates) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (
        value === '' ||
        value === null ||
        value === undefined ||
        value === 'all' ||
        value === false
      ) {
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

  const previewData = useMemo(() => {
    if (!isPreviewFallback) return null;
    const term = q.trim().toLowerCase();
    const zones = Array.from(new Set(SAMPLE_CANTEENS.map((item) => item.campusZone))).sort();
    const filtered = SAMPLE_CANTEENS.filter((item) => {
      if (selectedZone !== 'all' && item.campusZone !== selectedZone) return false;
      if (openNow && !item.isOpen) return false;
      if (term) {
        const hay =
          `${item.name} ${item.campusLocation} ${item.campusZone} ${item.description}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    }).map((item) => ({
      ...item,
      dishCount: getDishCountForCanteen(item.slug),
    }));

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * PAGE_LIMIT, safePage * PAGE_LIMIT);

    return { items, zones, total, totalPages, page: safePage };
  }, [isPreviewFallback, openNow, page, q, selectedZone]);

  const canteens = isPreviewFallback ? previewData.items : query.data?.items || [];
  const zones = isPreviewFallback ? previewData.zones : query.data?.meta?.zones || [];
  const totalPages = isPreviewFallback ? previewData.totalPages : query.data?.meta?.totalPages || 1;
  const totalCount = isPreviewFallback ? previewData.total : query.data?.meta?.total || 0;
  const currentPage = isPreviewFallback ? previewData.page : query.data?.meta?.page || page;

  const hasActiveFilters = Boolean(q.trim() || selectedZone !== 'all' || openNow);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Campus canteens
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Opening hours, campus locations, and complete menus across every dining hall.
          </p>
        </div>

        {canManage && (
          <Link
            to="/manage/canteens"
            className="inline-flex min-h-[40px] w-fit items-center gap-2 whitespace-nowrap rounded-md border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
            Manage canteens
          </Link>
        )}
      </div>

      {isPreviewFallback && (
        <SampleDataNotice message="Showing labelled sample canteens while the live database is not connected." />
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBar
          value={q}
          onChange={(val) => updateParam({ q: val })}
          placeholder="Search canteens or buildings..."
          label="Search campus canteens"
          className="md:max-w-sm"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle">
            <input
              type="checkbox"
              checked={openNow}
              onChange={(e) => updateParam({ openNow: e.target.checked })}
              className="h-4 w-4 rounded border-border-strong accent-primary"
            />
            Open now
          </label>

          {!query.isLoading && (
            <span className="text-xs text-ink-muted tabular-nums">
              {totalCount} {totalCount === 1 ? 'canteen' : 'canteens'}
            </span>
          )}
        </div>
      </div>

      {zones.length > 0 && (
        <div
          role="group"
          aria-label="Filter canteens by campus zone"
          className="flex flex-wrap items-center gap-1.5 rounded-lg bg-surface-subtle p-1 w-fit"
        >
          <button
            type="button"
            aria-pressed={selectedZone === 'all'}
            onClick={() => updateParam({ zone: 'all' })}
            className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedZone === 'all'
                ? 'bg-surface text-primary shadow-[0_1px_2px_rgba(27,67,50,0.08)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            All zones
          </button>
          {zones.map((zone) => {
            const active = selectedZone === zone;
            return (
              <button
                key={zone}
                type="button"
                aria-pressed={active}
                onClick={() => updateParam({ zone })}
                className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-surface text-primary shadow-[0_1px_2px_rgba(27,67,50,0.08)]'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {zone}
              </button>
            );
          })}
        </div>
      )}

      {query.isLoading ? (
        <GridSkeleton count={4} variant="canteen" />
      ) : query.isError && !isPreviewFallback ? (
        <ErrorState
          title="Unable to load canteens"
          description={getUserFriendlyErrorMessage(
            query.error,
            'We could not fetch campus canteens right now. Please try again.'
          )}
          onRetry={() => query.refetch()}
        />
      ) : canteens.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No matching canteens"
          description={
            hasActiveFilters
              ? 'Try clearing your search or choosing a different campus zone.'
              : 'No active canteens are published yet.'
          }
          actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
          onAction={
            hasActiveFilters
              ? () => setSearchParams(new URLSearchParams(), { replace: true })
              : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {canteens.map((canteen) => (
              <CanteenCard key={canteen.id} canteen={canteen} dishCount={canteen.dishCount ?? 0} />
            ))}
          </div>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            onPageChange={(nextPage) => updateParam({ page: nextPage })}
          />
        </>
      )}
    </div>
  );
}
