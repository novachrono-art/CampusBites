import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Pencil,
  Plus,
  Star,
  Store,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/ui/Button.jsx';
import { DietaryMark } from '../components/ui/FormField.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { StarRatingDisplay } from '../components/ui/StarRating.jsx';
import { EmptyState, ErrorState } from '../components/ui/StateDisplay.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { CanteenFormDialog } from '../features/canteens/CanteenFormDialog.jsx';
import {
  useUpdateAdminCanteen,
  useUpdateManagerCanteen,
} from '../features/canteens/canteenApi.js';
import { DishFormDialog } from '../features/dishes/DishFormDialog.jsx';
import {
  useCreateDish,
  useManagedDishes,
  usePublicCategories,
} from '../features/dishes/dishApi.js';
import {
  managerQueryKeys,
  useManagerAnalytics,
  useManagerReviews,
} from '../features/manager/managerApi.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';
import { formatInr } from '../lib/formatters.js';

function formatReviewDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

function MetricCard({ label, value, subtitle, icon: Icon }) {
  return (
    <div className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-xs text-ink-subtle">{subtitle}</p>}
    </div>
  );
}

function RankingPanel({ title, icon: Icon, dishes = [], emptyText, minReviews, canteenId }) {
  return (
    <section className="flex flex-col rounded-[10px] border border-border bg-surface p-5">
      <div className="flex items-center gap-2 border-b border-border pb-3">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
        <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      </div>

      {dishes.length === 0 ? (
        <p className="py-6 text-sm text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border">
          {dishes.map((dish) => {
            const isInsufficient = dish.ratingStatus === 'insufficient';
            return (
              <li
                key={dish.id}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <DietaryMark type={dish.dietaryType} />
                    <Link
                      to={`/dishes/${dish.id}`}
                      className="truncate font-medium text-ink hover:text-primary hover:underline"
                    >
                      {dish.name}
                    </Link>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span className="tabular-nums">{formatInr(dish.priceInr)}</span>
                    {isInsufficient && (
                      <span
                        className="rounded border border-warning/30 bg-accent-tint px-1.5 py-0.5 text-[11px] font-medium text-warning"
                        title={`Fewer than ${minReviews} ratings`}
                      >
                        Insufficient ratings
                      </span>
                    )}
                    {dish.availability !== 'available' && (
                      <span className="font-medium text-sold-out">
                        {dish.availability === 'sold_out' ? 'Sold out' : 'Seasonal'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {dish.ratingCount > 0 ? (
                    <StarRatingDisplay rating={dish.averageRating} count={dish.ratingCount} />
                  ) : (
                    <span className="text-xs text-ink-subtle">Not rated yet</span>
                  )}
                  <Link
                    to={`/manage/canteens/${canteenId}/menu`}
                    className="mt-0.5 block text-[11px] font-medium text-primary hover:underline"
                  >
                    Manage
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function ManagerDashboardPage() {
  const { canteenId } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [reviewsPage, setReviewsPage] = useState(1);
  const [dishDialogOpen, setDishDialogOpen] = useState(false);
  const [canteenDialogOpen, setCanteenDialogOpen] = useState(false);

  const analyticsQuery = useManagerAnalytics(canteenId, { limit: 5, minReviews: 3 });
  const reviewsQuery = useManagerReviews(canteenId, { page: reviewsPage, limit: 8 });
  const categoriesQuery = usePublicCategories();
  const menuPreviewQuery = useManagedDishes(
    canteenId,
    { status: 'active', page: 1, limit: 6 },
    { enabled: Boolean(canteenId) }
  );

  const createDishMutation = useCreateDish();
  const updateAdminCanteen = useUpdateAdminCanteen();
  const updateManagerCanteen = useUpdateManagerCanteen();

  const analytics = analyticsQuery.data;
  const canteen = analytics?.canteen;
  const summary = analytics?.summary;
  const rankings = analytics?.rankings;
  const categories = categoriesQuery.data || [];
  const menuItems = menuPreviewQuery.data?.items || [];

  function refreshDashboard() {
    queryClient.invalidateQueries({ queryKey: managerQueryKeys.all });
  }

  async function handleCreateDish(payload) {
    const created = await createDishMutation.mutateAsync({ canteenId, body: payload });
    refreshDashboard();
    showToast(`${created?.name || 'Dish'} added to the menu.`);
  }

  async function handleUpdateCanteen(payload) {
    if (!canteenId) return;
    if (isAdmin) {
      await updateAdminCanteen.mutateAsync({ canteenId, body: payload });
    } else {
      await updateManagerCanteen.mutateAsync({ canteenId, body: payload });
    }
    refreshDashboard();
    showToast(`${canteen?.name || 'Canteen'} updated.`);
  }

  if (analyticsQuery.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading canteen dashboard">
        <div className="h-8 w-64 animate-pulse rounded bg-surface-subtle" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((k) => (
            <div key={k} className="h-28 animate-pulse rounded-[10px] bg-surface-subtle" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-64 animate-pulse rounded-[10px] bg-surface-subtle" />
          ))}
        </div>
      </div>
    );
  }

  if (analyticsQuery.isError) {
    return (
      <div className="space-y-6">
        <Link
          to="/manage/canteens"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to canteens
        </Link>
        <ErrorState
          title="Unable to load dashboard"
          description={getUserFriendlyErrorMessage(
            analyticsQuery.error,
            'You may not have access to this canteen or the server could not be reached.'
          )}
          onRetry={() => analyticsQuery.refetch()}
        />
      </div>
    );
  }

  if (!canteen || !summary) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        description="Canteen analytics could not be found."
      />
    );
  }

  const minReviews = summary.minReviewsThreshold || 3;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link
            to="/manage/canteens"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Manage canteens
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              {canteen.name}
            </h1>
            <span
              className={`rounded border px-2 py-0.5 text-xs font-medium ${
                canteen.isOpen
                  ? 'border-veg/30 bg-primary-tint text-veg'
                  : 'border-border bg-surface-subtle text-ink-muted'
              }`}
            >
              {canteen.statusLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {canteen.campusLocation}
            {canteen.hoursLabel ? ` · ${canteen.hoursLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setDishDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add dish
          </Button>
          <Link
            to={`/manage/canteens/${canteen.id}/menu`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
            Manage menu
          </Link>
          <Button variant="secondary" onClick={() => setCanteenDialogOpen(true)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit canteen
          </Button>
          {canteen.isActive && (
            <Link
              to={`/canteens/${canteen.slug}`}
              aria-label={`View public page for ${canteen.name}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <section aria-label="Canteen metrics summary" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <MetricCard
          label="Total dishes"
          value={summary.totalDishes}
          subtitle={
            summary.archivedDishes > 0
              ? `${summary.archivedDishes} archived`
              : `${summary.unratedDishes} not rated yet`
          }
          icon={Store}
        />
        <MetricCard
          label="Available"
          value={summary.availableDishes}
          subtitle="Currently orderable in person"
          icon={CheckCircle2}
        />
        <MetricCard
          label="Unavailable"
          value={summary.unavailableDishes}
          subtitle={`${summary.soldOutDishes} sold out · ${summary.seasonalDishes} seasonal`}
          icon={XCircle}
        />
        <MetricCard
          label="Average rating"
          value={summary.averageRating !== null ? summary.averageRating.toFixed(1) : '—'}
          subtitle={
            summary.totalReviews > 0
              ? `${summary.ratedDishes} rated ${summary.ratedDishes === 1 ? 'dish' : 'dishes'}`
              : 'Not rated yet'
          }
          icon={Star}
        />
        <MetricCard
          label="Total reviews"
          value={summary.totalReviews}
          subtitle="Visible student reviews"
          icon={MessageSquare}
        />
      </section>

      {summary.insufficientRatingDishes > 0 && (
        <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-xs text-ink-muted">
          {summary.insufficientRatingDishes}{' '}
          {summary.insufficientRatingDishes === 1 ? 'dish has' : 'dishes have'} fewer than{' '}
          {minReviews} student ratings and{' '}
          {summary.insufficientRatingDishes === 1 ? 'is' : 'are'} marked{' '}
          <strong className="font-semibold text-ink">Insufficient ratings</strong> below.
        </p>
      )}

      {/* Dish Performance Rankings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <RankingPanel
          title="Top-rated dishes"
          icon={TrendingUp}
          dishes={rankings?.topRated || []}
          emptyText="No dishes have been rated yet."
          minReviews={minReviews}
          canteenId={canteen.id}
        />
        <RankingPanel
          title="Lowest-rated dishes"
          icon={TrendingDown}
          dishes={rankings?.lowestRated || []}
          emptyText="No dishes have been rated yet."
          minReviews={minReviews}
          canteenId={canteen.id}
        />
        <RankingPanel
          title="Most-reviewed dishes"
          icon={MessageSquare}
          dishes={rankings?.mostReviewed || []}
          emptyText="No student reviews yet."
          minReviews={minReviews}
          canteenId={canteen.id}
        />
      </div>

      {/* Menu Quick Overview */}
      <section className="rounded-[10px] border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">Menu management</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Update prices, toggle availability, edit dish details, upload images, or archive items.
            </p>
          </div>
          <Link
            to={`/manage/canteens/${canteen.id}/menu`}
            className="text-sm font-medium text-primary hover:underline"
          >
            Open full menu editor
          </Link>
        </div>

        {menuPreviewQuery.isLoading ? (
          <div className="mt-4 h-24 animate-pulse rounded bg-surface-subtle" />
        ) : menuItems.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No active dishes yet"
              description="Add your first dish to start publishing your canteen menu."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pr-4">Dish</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Rating</th>
                  <th className="py-2.5 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {menuItems.map((dish) => (
                  <tr key={dish.id}>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <DietaryMark type={dish.dietaryType} />
                        <span className="font-medium text-ink">{dish.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">{dish.categoryName}</td>
                    <td className="py-3 pr-4 text-xs font-medium">
                      <span
                        className={
                          dish.availability === 'available'
                            ? 'text-veg'
                            : dish.availability === 'sold_out'
                              ? 'text-sold-out'
                              : 'text-warning'
                        }
                      >
                        {dish.availability === 'available'
                          ? 'Available'
                          : dish.availability === 'sold_out'
                            ? 'Sold out'
                            : 'Seasonal'}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <StarRatingDisplay rating={dish.averageRating} count={dish.ratingCount} />
                    </td>
                    <td className="py-3 text-right font-semibold text-primary tabular-nums">
                      {formatInr(dish.priceInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Student Reviews */}
      <section className="space-y-4 rounded-[10px] border border-border bg-surface p-5 sm:p-6">
        <div className="border-b border-border pb-3">
          <h2 className="font-display text-xl font-semibold text-ink">Recent student reviews</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Verified student feedback across your canteen&apos;s menu. Student contact details are
            kept private.
          </p>
        </div>

        {reviewsQuery.isLoading ? (
          <div className="h-28 animate-pulse rounded bg-surface-subtle" />
        ) : reviewsQuery.isError ? (
          <ErrorState
            title="Unable to load reviews"
            description={getUserFriendlyErrorMessage(reviewsQuery.error)}
            onRetry={() => reviewsQuery.refetch()}
          />
        ) : (reviewsQuery.data?.items || []).length === 0 ? (
          <EmptyState
            title="No student reviews yet"
            description="Reviews submitted by verified students for your dishes will appear here."
          />
        ) : (
          <ul className="divide-y divide-border">
            {reviewsQuery.data.items.map((review) => (
              <li key={review.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{review.authorName}</span>
                      <span className="text-xs text-ink-subtle">on</span>
                      <Link
                        to={`/dishes/${review.dishId}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        {review.dishName}
                      </Link>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-subtle">
                      {formatReviewDate(review.createdAt)}
                      {review.isEdited ? ' · Edited' : ''}
                    </p>
                  </div>
                  <StarRatingDisplay rating={review.rating} count={1} showCount={false} />
                </div>
                {review.comment ? (
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                    {review.comment}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-subtle">Rated without a written comment.</p>
                )}
              </li>
            ))}
          </ul>
        )}

        {reviewsQuery.data?.meta?.totalPages > 1 && (
          <Pagination
            page={reviewsQuery.data.meta.page}
            totalPages={reviewsQuery.data.meta.totalPages}
            total={reviewsQuery.data.meta.total}
            onPageChange={setReviewsPage}
          />
        )}
      </section>

      <DishFormDialog
        open={dishDialogOpen}
        onClose={() => setDishDialogOpen(false)}
        mode="create"
        canteenId={canteen.id}
        categories={categories}
        onSubmit={handleCreateDish}
        isSubmitting={createDishMutation.isPending}
      />

      <CanteenFormDialog
        open={canteenDialogOpen}
        onClose={() => setCanteenDialogOpen(false)}
        mode="edit"
        isAdmin={isAdmin}
        canteen={canteen}
        onSubmit={handleUpdateCanteen}
        isSubmitting={updateAdminCanteen.isPending || updateManagerCanteen.isPending}
      />
    </div>
  );
}
