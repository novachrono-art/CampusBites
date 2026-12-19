import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { ErrorState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { DishCard } from '../components/cards/DishCard.jsx';
import { CanteenCard } from '../components/cards/CanteenCard.jsx';
import { DishDetailDialog } from '../components/cards/DishDetailDialog.jsx';
import { useSaved } from '../features/catalog/SavedContext.jsx';
import { useDiscoveryHome } from '../features/dishes/dishApi.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';
import {
  SAMPLE_CANTEENS,
  SAMPLE_CATEGORIES,
  SAMPLE_DISHES,
  getDishCountForCanteen,
} from '../features/catalog/sampleCatalog.js';
import courtyardHeroImg from '../assets/images/canteen_courtyard_1797672406810.jpg';

const SECTION_LIMIT = 4;
const BUDGET_MAX_INR = 80;

function DishSection({
  id,
  title,
  subtitle,
  seeAllTo,
  seeAllLabel = 'See all',
  items = [],
  isLoading = false,
  emptyMessage,
  isSaved,
  onToggleSave,
  onSelect,
}) {
  return (
    <section aria-labelledby={id} className="space-y-5">
      <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
        <div>
          <h2 id={id} className="font-display text-2xl font-semibold tracking-tight text-ink">
            {title}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
        </div>
        <Link
          to={seeAllTo}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary hover:underline"
        >
          <span>{seeAllLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {isLoading ? (
        <GridSkeleton count={SECTION_LIMIT} variant="dish" />
      ) : items.length === 0 ? (
        <div className="rounded-[10px] border border-border bg-surface px-5 py-8 text-center text-sm text-ink-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((dish) => (
            <DishCard
              key={dish.id}
              dish={dish}
              saved={isSaved(dish.id)}
              onToggleSave={onToggleSave}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function DiscoverPage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDish, setSelectedDish] = useState(null);
  const { isSaved, toggleSaved } = useSaved();

  const homeQuery = useDiscoveryHome({ limit: SECTION_LIMIT, maxBudgetInr: BUDGET_MAX_INR });

  const isServiceUnavailable =
    homeQuery.isError && homeQuery.error?.code === 'SERVICE_NOT_CONFIGURED';
  const useSampleFallback = Boolean(import.meta.env.DEV && isServiceUnavailable);

  const sampleSections = useMemo(() => {
    if (!useSampleFallback) return null;
    const reviewed = SAMPLE_DISHES.filter((d) => Number(d.ratingCount || 0) > 0);
    const popular = [...reviewed]
      .sort((a, b) => b.ratingCount - a.ratingCount || b.averageRating - a.averageRating)
      .slice(0, SECTION_LIMIT);
    const highlyRated = [...reviewed]
      .sort((a, b) => b.averageRating - a.averageRating || b.ratingCount - a.ratingCount)
      .slice(0, SECTION_LIMIT);
    const budgetFriendly = SAMPLE_DISHES.filter(
      (d) => d.availability === 'available' && d.priceInr <= BUDGET_MAX_INR
    )
      .sort((a, b) => a.priceInr - b.priceInr || b.averageRating - a.averageRating)
      .slice(0, SECTION_LIMIT);
    const recentDishes = [...SAMPLE_DISHES].slice(-SECTION_LIMIT).reverse();

    return {
      popular,
      highlyRated,
      budgetFriendly,
      recentDishes,
      canteens: SAMPLE_CANTEENS.slice(0, 4).map((c) => ({
        ...c,
        dishCount: getDishCountForCanteen(c.slug),
      })),
      categories: SAMPLE_CATEGORIES,
      maxBudgetInr: BUDGET_MAX_INR,
    };
  }, [useSampleFallback]);

  const data = useSampleFallback ? sampleSections : homeQuery.data;
  const categories = data?.categories || [];
  const canteens = data?.canteens || [];
  const popular = data?.popular || [];
  const highlyRated = data?.highlyRated || [];
  const budgetFriendly = data?.budgetFriendly || [];
  const recentDishes = data?.recentDishes || [];
  const maxBudgetInr = data?.maxBudgetInr || BUDGET_MAX_INR;

  function handleSearchSubmit(query) {
    const trimmed = (query || '').trim();
    if (trimmed) {
      navigate(`/explore?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/explore');
    }
  }

  return (
    <div className="space-y-10 md:space-y-14">
      {useSampleFallback && (
        <SampleDataNotice message="Sample preview catalog — fictional campus canteens, dishes, and ratings shown while the live database is not connected." />
      )}

      {/* Balanced 2-column editorial opening */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="flex flex-col justify-center lg:col-span-6">
          <h1 className="font-display text-3xl font-bold leading-[1.15] tracking-tight text-ink sm:text-4xl lg:text-[42px]">
            Compare campus canteens before you walk over.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-muted sm:text-[15px]">
            Browse daily menus, check prices in rupees, filter vegetarian or egg options, and see
            which dishes students actually rate highest.
          </p>

          <div className="mt-6 max-w-lg">
            <SearchBar
              value={searchTerm}
              onChange={setSearchTerm}
              onSubmit={handleSearchSubmit}
              placeholder="Search dishes, canteens, or categories..."
            />
          </div>

          {categories.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
              <span className="font-medium text-ink">Browse:</span>
              {categories.slice(0, 4).map((category) => (
                <Link
                  key={category.slug}
                  to={`/explore?category=${encodeURIComponent(category.slug)}`}
                  className="underline decoration-border-strong underline-offset-4 transition-colors hover:text-primary hover:decoration-primary"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="aspect-[16/10] w-full overflow-hidden rounded-[10px] border border-border bg-surface-subtle lg:aspect-auto lg:h-full lg:min-h-[300px]">
            <img
              src={courtyardHeroImg}
              alt="Sunlit campus courtyard canteen with wooden benches beneath banyan trees"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {homeQuery.isError && !useSampleFallback ? (
        <ErrorState
          title="Unable to load campus menus"
          description={getUserFriendlyErrorMessage(
            homeQuery.error,
            'Could not load discovery sections from the server. Please try again.'
          )}
          onRetry={() => homeQuery.refetch()}
        />
      ) : (
        <>
          <DishSection
            id="popular-dishes-heading"
            title="Popular dishes"
            subtitle="Most reviewed meals and snacks from students across campus."
            seeAllTo="/explore?sort=popular"
            items={popular}
            isLoading={homeQuery.isLoading}
            emptyMessage="No dishes have received student reviews yet."
            isSaved={isSaved}
            onToggleSave={toggleSaved}
            onSelect={setSelectedDish}
          />

          <DishSection
            id="highly-rated-heading"
            title="Highly rated dishes"
            subtitle="Highest-rated dishes backed by real student reviews."
            seeAllTo="/explore?sort=rating&minRating=4"
            items={highlyRated}
            isLoading={homeQuery.isLoading}
            emptyMessage="Rated dishes will appear here once students start leaving reviews."
            isSaved={isSaved}
            onToggleSave={toggleSaved}
            onSelect={setSelectedDish}
          />

          <DishSection
            id="budget-friendly-heading"
            title="Budget-friendly dishes"
            subtitle={`Available right now for ₹${maxBudgetInr} or less.`}
            seeAllTo={`/explore?maxPrice=${maxBudgetInr}&available=1&sort=price_asc`}
            items={budgetFriendly}
            isLoading={homeQuery.isLoading}
            emptyMessage={`No currently available dishes are priced at ₹${maxBudgetInr} or under.`}
            isSaved={isSaved}
            onToggleSave={toggleSaved}
            onSelect={setSelectedDish}
          />

          {/* Explore canteens */}
          <section aria-labelledby="canteens-heading" className="space-y-5">
            <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
              <div>
                <h2
                  id="canteens-heading"
                  className="font-display text-2xl font-semibold tracking-tight text-ink"
                >
                  Explore canteens
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Check opening hours, locations, and full menus before heading out.
                </p>
              </div>
              <Link
                to="/canteens"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary hover:underline"
              >
                <span>View all</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {homeQuery.isLoading ? (
              <GridSkeleton count={2} variant="canteen" />
            ) : canteens.length === 0 ? (
              <div className="rounded-[10px] border border-border bg-surface px-5 py-8 text-center text-sm text-ink-muted">
                No campus canteens are published yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {canteens.slice(0, 4).map((canteen) => (
                  <CanteenCard
                    key={canteen.id}
                    canteen={canteen}
                    dishCount={canteen.dishCount}
                  />
                ))}
              </div>
            )}
          </section>

          <DishSection
            id="recent-dishes-heading"
            title="Recently added dishes"
            subtitle="New menu items recently published by campus canteens."
            seeAllTo="/explore?sort=newest"
            items={recentDishes}
            isLoading={homeQuery.isLoading}
            emptyMessage="Newly added dishes will appear here once canteens publish menus."
            isSaved={isSaved}
            onToggleSave={toggleSaved}
            onSelect={setSelectedDish}
          />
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
