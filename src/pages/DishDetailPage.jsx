import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, MapPin, UtensilsCrossed } from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { DietaryMark } from '../components/ui/FormField.jsx';
import { StarRatingDisplay } from '../components/ui/StarRating.jsx';
import { EmptyState, ErrorState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useSaved } from '../features/catalog/SavedContext.jsx';
import { SAMPLE_DISHES, getComparisonDishes } from '../features/catalog/sampleCatalog.js';
import { usePublicDishDetail } from '../features/dishes/dishApi.js';
import { RatingSummary } from '../features/reviews/RatingSummary.jsx';
import { ReviewForm } from '../features/reviews/ReviewForm.jsx';
import { ReviewList } from '../features/reviews/ReviewList.jsx';
import { useDishReviews, useMyDishReview } from '../features/reviews/reviewApi.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';
import { formatInr } from '../lib/formatters.js';

const AVAILABILITY_META = {
  available: { label: 'Available', className: 'text-veg' },
  sold_out: { label: 'Sold out', className: 'text-sold-out' },
  seasonal: { label: 'Seasonal', className: 'text-warning' },
};

function formatDishPrice(dish) {
  if (typeof dish.pricePaise === 'number' && dish.pricePaise % 100 !== 0) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(dish.pricePaise / 100);
  }
  return formatInr(dish.priceInr);
}

export function DishDetailPage() {
  const { dishId } = useParams();
  const { user } = useAuth();
  const { isSaved, toggleSaved } = useSaved();
  const [imageFailed, setImageFailed] = useState(false);
  const [reviewSort, setReviewSort] = useState('newest');
  const [reviewPage, setReviewPage] = useState(1);

  const detailQuery = usePublicDishDetail(dishId);

  const isServiceUnavailable =
    detailQuery.isError && detailQuery.error?.code === 'SERVICE_NOT_CONFIGURED';
  const useSampleFallback = Boolean(import.meta.env.DEV && isServiceUnavailable);

  const sampleDish = useSampleFallback
    ? SAMPLE_DISHES.find((item) => item.id === dishId || item.slug === dishId) || null
    : null;

  const dish = useSampleFallback ? sampleDish : detailQuery.data?.dish || null;
  const comparisons = useSampleFallback
    ? sampleDish
      ? getComparisonDishes(sampleDish)
      : []
    : detailQuery.data?.comparisons || [];

  const liveDishId = !useSampleFallback && dish?.id ? dish.id : '';
  const reviewsQuery = useDishReviews(liveDishId, {
    sort: reviewSort,
    page: reviewPage,
    limit: 10,
  });
  const myReviewQuery = useMyDishReview(liveDishId, user);

  const saved = dish ? isSaved(dish.id) : false;
  const availability = AVAILABILITY_META[dish?.availability] || AVAILABILITY_META.available;

  const canManageMenu =
    Boolean(user && dish?.canteenId && !useSampleFallback) &&
    (user.role === 'admin' ||
      (user.role === 'canteen_manager' &&
        Array.isArray(user.assignedCanteenIds) &&
        user.assignedCanteenIds.map(String).includes(String(dish.canteenId))));

  const ratingSummary = !useSampleFallback
    ? reviewsQuery.data?.summary || {
        ratingCount: dish?.ratingCount || 0,
        averageRating: dish?.averageRating || 0,
        weightedRating: dish?.weightedRating || 0,
        ratingBreakdown: dish?.ratingBreakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      }
    : {
        ratingCount: dish?.ratingCount || 0,
        averageRating: dish?.averageRating || 0,
        weightedRating: dish?.weightedRating || 0,
        ratingBreakdown: dish?.ratingBreakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      };

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dish details">
        <div className="h-5 w-32 animate-pulse rounded bg-surface-subtle" />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="aspect-[4/3] animate-pulse rounded-[10px] bg-surface-subtle lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="h-8 w-3/4 animate-pulse rounded bg-surface-subtle" />
            <div className="h-5 w-1/2 animate-pulse rounded bg-surface-subtle" />
            <div className="h-10 w-28 animate-pulse rounded bg-surface-subtle" />
            <div className="h-20 w-full animate-pulse rounded bg-surface-subtle" />
          </div>
        </div>
      </div>
    );
  }

  if (detailQuery.isError && !useSampleFallback) {
    const isNotFound = detailQuery.error?.status === 404;
    if (isNotFound) {
      return (
        <div className="space-y-6">
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to explore
          </Link>
          <EmptyState
            title="Dish not found"
            description="This dish may have been archived or removed from the menu."
          />
        </div>
      );
    }
    return (
      <div className="space-y-6">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to explore
        </Link>
        <ErrorState
          title="Unable to load dish"
          description={getUserFriendlyErrorMessage(
            detailQuery.error,
            'Could not load dish details from the server.'
          )}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  if (!dish) {
    return (
      <div className="space-y-6">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to explore
        </Link>
        <EmptyState
          title="Dish not found"
          description="We could not find a dish matching that link."
        />
      </div>
    );
  }

  const displayImageUrl = dish.optimisedImageUrl || dish.imageUrl;
  const showImage = Boolean(displayImageUrl && !imageFailed);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to explore
        </Link>

        {canManageMenu && (
          <Link
            to={`/manage/canteens/${dish.canteenId}/menu`}
            className="inline-flex min-h-[36px] items-center rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle hover:text-primary"
          >
            Manage menu
          </Link>
        )}
      </div>

      {useSampleFallback && (
        <SampleDataNotice message="Showing a labelled sample dish for preview while the live menu database is not connected." />
      )}

      <article className="grid grid-cols-1 gap-8 rounded-[10px] border border-border bg-surface p-5 sm:p-7 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-[8px] bg-surface-subtle">
            {showImage ? (
              <img
                src={displayImageUrl}
                alt={`${dish.name} from ${dish.canteenName}`}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className={`h-full w-full object-cover ${
                  dish.availability === 'sold_out' ? 'opacity-70 grayscale-[20%]' : ''
                }`}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center text-ink-muted">
                <UtensilsCrossed className="h-10 w-10 text-ink-subtle" aria-hidden="true" />
                <span className="mt-2 font-display text-base font-medium text-ink-muted">
                  {dish.categoryName}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:col-span-6">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className={`font-medium ${availability.className}`}>{availability.label}</span>
            <span className="text-ink-subtle" aria-hidden="true">
              ·
            </span>
            <span className="text-ink-muted">{dish.categoryName}</span>
            {dish.portionLabel && (
              <>
                <span className="text-ink-subtle" aria-hidden="true">
                  ·
                </span>
                <span className="text-ink-muted">{dish.portionLabel}</span>
              </>
            )}
          </div>

          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {dish.name}
          </h1>

          <Link
            to={`/canteens/${dish.canteenSlug}`}
            className="mt-2 inline-flex w-fit items-center gap-1.5 text-sm text-ink-muted transition-colors hover:text-primary hover:underline"
          >
            <MapPin className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
            <span>{dish.canteenName}</span>
          </Link>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl font-bold text-primary tabular-nums">
                {formatDishPrice(dish)}
              </span>
              <DietaryMark type={dish.dietaryType} showLabel />
            </div>
            <StarRatingDisplay rating={dish.averageRating} count={dish.ratingCount} size="md" />
          </div>

          {dish.description && (
            <p className="mt-5 text-sm leading-relaxed text-ink-muted">{dish.description}</p>
          )}

          {Array.isArray(dish.tags) && dish.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5" aria-label="Dish tags">
              {dish.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-border bg-surface-subtle px-2 py-0.5 text-xs text-ink-muted"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant={saved ? 'secondary' : 'primary'}
              onClick={() => toggleSaved(dish)}
              aria-pressed={saved}
            >
              <Heart
                className={`h-4 w-4 ${saved ? 'fill-accent text-accent' : ''}`}
                aria-hidden="true"
              />
              {saved ? 'Saved to favourites' : 'Save dish'}
            </Button>
            <Link
              to={`/canteens/${dish.canteenSlug}`}
              className="inline-flex min-h-[40px] items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
            >
              View full canteen menu
            </Link>
          </div>
        </div>
      </article>

      <section
        aria-labelledby="ratings-reviews-heading"
        className="space-y-6 rounded-[10px] border border-border bg-surface p-5 sm:p-7"
      >
        <div className="border-b border-border pb-3">
          <h2 id="ratings-reviews-heading" className="font-display text-xl font-semibold text-ink">
            Ratings &amp; reviews
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Ratings are submitted exclusively by verified university students.
          </p>
        </div>

        <RatingSummary summary={ratingSummary} />

        <ReviewForm
          dishId={dish.id}
          dishName={dish.name}
          user={user}
          existingReview={myReviewQuery.data || null}
          isPreview={useSampleFallback}
        />

        {!useSampleFallback && (
          <ReviewList
            dishId={dish.id}
            items={reviewsQuery.data?.items || []}
            meta={reviewsQuery.data?.meta}
            sort={reviewSort}
            onSortChange={(nextSort) => {
              setReviewSort(nextSort);
              setReviewPage(1);
            }}
            onPageChange={setReviewPage}
            isLoading={reviewsQuery.isLoading}
            isError={reviewsQuery.isError}
            error={reviewsQuery.error}
            onRetry={() => reviewsQuery.refetch()}
            currentUser={user}
          />
        )}
      </section>

      {comparisons.length > 0 && (
        <section className="rounded-[10px] border border-border bg-surface p-5 sm:p-6">
          <div className="border-b border-border pb-3">
            <h2 className="font-display text-xl font-semibold text-ink">
              Compare prices across canteens
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Same or similar dish served at other campus canteens.
            </p>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pr-4">Canteen</th>
                  <th className="py-2.5 pr-4">Dish</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Rating</th>
                  <th className="py-2.5 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparisons.map((alt) => {
                  const altStatus =
                    AVAILABILITY_META[alt.availability] || AVAILABILITY_META.available;
                  return (
                    <tr key={alt.id}>
                      <td className="py-3 pr-4">
                        <Link
                          to={`/canteens/${alt.canteenSlug}`}
                          className="font-medium text-ink hover:text-primary hover:underline"
                        >
                          {alt.canteenName}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          to={`/dishes/${alt.id}`}
                          className="text-ink-muted hover:text-primary hover:underline"
                        >
                          {alt.name}
                        </Link>
                      </td>
                      <td className={`py-3 pr-4 text-xs font-medium ${altStatus.className}`}>
                        {altStatus.label}
                      </td>
                      <td className="py-3 pr-4">
                        <StarRatingDisplay rating={alt.averageRating} count={alt.ratingCount} />
                      </td>
                      <td className="py-3 text-right font-bold text-primary tabular-nums">
                        {formatDishPrice(alt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
