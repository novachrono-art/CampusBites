import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Tags,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { DietaryMark, Input, Select } from '../components/ui/FormField.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState } from '../components/ui/StateDisplay.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  useArchiveDish,
  useCreateDish,
  useManagedDishes,
  useQuickUpdateDishStatus,
  useRestoreDish,
  useUpdateDish,
} from '../features/dishes/dishApi.js';
import { DishFormDialog } from '../features/dishes/DishFormDialog.jsx';
import { ManageCategoriesDialog } from '../features/dishes/ManageCategoriesDialog.jsx';
import { inrStringToPaise, paiseToInrInput } from '../features/dishes/dishSchemas.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

const PAGE_LIMIT = 20;

function QuickEditRow({ dish, onQuickSave, isSaving, onEdit, onArchive, onRestore }) {
  const [priceInput, setPriceInput] = useState(paiseToInrInput(dish.pricePaise));
  const [availability, setAvailability] = useState(dish.availability || 'available');
  const [inlineError, setInlineError] = useState('');

  const dirty =
    priceInput !== paiseToInrInput(dish.pricePaise) ||
    availability !== (dish.availability || 'available');

  async function handleSaveInline() {
    setInlineError('');
    if (!/^\d+(?:\.\d{1,2})?$/.test(priceInput.trim())) {
      setInlineError('Enter a valid rupee amount.');
      return;
    }
    const pricePaise = inrStringToPaise(priceInput);
    if (!Number.isInteger(pricePaise) || pricePaise < 100 || pricePaise > 1_000_000) {
      setInlineError('Price must be ₹1–₹10,000.');
      return;
    }
    try {
      await onQuickSave({ dishId: dish.id, pricePaise, availability });
    } catch (err) {
      setInlineError(getUserFriendlyErrorMessage(err, 'Update failed.'));
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-[10px] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3.5">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md bg-surface-subtle">
          {dish.thumbnailUrl || dish.imageUrl ? (
            <img
              src={dish.thumbnailUrl || dish.imageUrl}
              alt={dish.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-subtle">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <DietaryMark type={dish.dietaryType} />
            <h3 className="truncate font-display text-lg font-semibold text-ink">{dish.name}</h3>
            {!dish.isActive && <span className="text-xs font-medium text-sold-out">Archived</span>}
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            {dish.categoryName}
            {dish.portionLabel ? ` · ${dish.portionLabel}` : ''}
            <span className="ml-1.5 tabular-nums">({dish.pricePaise} paise)</span>
          </p>
          {inlineError && (
            <p role="alert" className="mt-1 text-xs font-medium text-sold-out">
              {inlineError}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <div className="flex items-center gap-1.5">
          <label htmlFor={`price-${dish.id}`} className="sr-only">
            Price in rupees for {dish.name}
          </label>
          <span className="text-xs font-medium text-ink-muted">₹</span>
          <Input
            id={`price-${dish.id}`}
            type="text"
            inputMode="decimal"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
            disabled={!dish.isActive || isSaving}
            className="h-9 w-24 text-sm tabular-nums"
          />
        </div>

        <div>
          <label htmlFor={`avail-${dish.id}`} className="sr-only">
            Availability for {dish.name}
          </label>
          <Select
            id={`avail-${dish.id}`}
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
            disabled={!dish.isActive || isSaving}
            className="h-9 w-32 text-xs"
          >
            <option value="available">Available</option>
            <option value="sold_out">Sold out</option>
            <option value="seasonal">Seasonal</option>
          </Select>
        </div>

        {dirty && dish.isActive && (
          <Button size="sm" loading={isSaving} onClick={handleSaveInline}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Save
          </Button>
        )}

        {dish.isActive && (
          <Link
            to={`/dishes/${dish.id}`}
            aria-label={`View public page for ${dish.name}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onEdit(dish)}
          aria-label={`Edit ${dish.name}`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </Button>

        {dish.isActive ? (
          <Button
            variant="danger"
            size="sm"
            onClick={() => onArchive(dish)}
            aria-label={`Archive ${dish.name}`}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            Archive
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onRestore(dish)}
            aria-label={`Restore ${dish.name}`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore
          </Button>
        )}
      </div>
    </article>
  );
}

export function ManageMenuPage() {
  const { canteenId } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [formState, setFormState] = useState({ open: false, mode: 'create', dish: null });
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const menuQuery = useManagedDishes(canteenId, {
    q: searchQuery.trim(),
    category: categoryFilter,
    status: statusFilter,
    availability: availabilityFilter,
    page,
    limit: PAGE_LIMIT,
  });

  const createMutation = useCreateDish();
  const updateMutation = useUpdateDish();
  const quickUpdateMutation = useQuickUpdateDishStatus();
  const archiveMutation = useArchiveDish();
  const restoreMutation = useRestoreDish();

  const dishes = menuQuery.data?.items || [];
  const meta = menuQuery.data?.meta || { page: 1, totalPages: 1, total: 0, categories: [] };
  const canteen = meta.canteen || null;
  const categories = meta.categories || [];

  async function handleFormSubmit(payload) {
    if (formState.mode === 'create') {
      const created = await createMutation.mutateAsync({ canteenId, body: payload });
      showToast(`${created?.name || 'Dish'} added to the menu.`);
      return;
    }
    const dishId = formState.dish?.id;
    if (!dishId) return;
    await updateMutation.mutateAsync({ dishId, body: payload });
    showToast(`${payload.name || formState.dish.name} updated.`);
  }

  async function handleQuickSave({ dishId, pricePaise, availability }) {
    await quickUpdateMutation.mutateAsync({
      dishId,
      body: { pricePaise, availability },
    });
    showToast('Price and availability updated.');
  }

  async function handleConfirmArchive() {
    if (!archiveTarget?.id) return;
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`${archiveTarget.name} archived.`);
      setArchiveTarget(null);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to archive dish.'), 'error');
    }
  }

  async function handleRestore(dish) {
    try {
      await restoreMutation.mutateAsync(dish.id);
      showToast(`${dish.name} restored.`);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to restore dish.'), 'error');
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/manage/canteens"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to canteens
        </Link>

        {canteen?.slug && (
          <Link
            to={`/canteens/${canteen.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            View public menu
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            {canteen?.name ? `${canteen.name} menu` : 'Manage menu'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Add dishes, update prices in rupees, upload photos, and manage daily availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button variant="secondary" onClick={() => setCategoriesOpen(true)}>
              <Tags className="h-4 w-4" aria-hidden="true" />
              Categories
            </Button>
          )}
          <Button
            onClick={() => setFormState({ open: true, mode: 'create', dish: null })}
            disabled={menuQuery.isError || categories.length === 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add dish
          </Button>
        </div>
      </div>

      {!menuQuery.isError && categories.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter dishes by category"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          {[{ slug: 'all', name: 'All' }, ...categories].map((cat) => {
            const active = categoryFilter === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategoryFilter(cat.slug);
                  setPage(1);
                }}
                className={`min-h-[36px] shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-primary bg-primary text-surface'
                    : 'border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
          placeholder="Search dishes in this menu..."
          label="Search menu dishes"
          className="sm:max-w-sm"
        />

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter dishes by status"
            className="flex items-center gap-1 rounded-lg bg-surface-subtle p-1"
          >
            {[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'archived', label: 'Archived' },
            ].map((option) => {
              const active = statusFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatusFilter(option.id);
                    setPage(1);
                  }}
                  className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active ? 'bg-surface text-primary shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <Select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 w-36 text-xs"
          >
            <option value="all">All availability</option>
            <option value="available">Available</option>
            <option value="sold_out">Sold out</option>
            <option value="seasonal">Seasonal</option>
          </Select>
        </div>
      </div>

      {menuQuery.isLoading ? (
        <GridSkeleton count={4} variant="dish" />
      ) : menuQuery.isError ? (
        <ErrorState
          title="Unable to load menu"
          description={getUserFriendlyErrorMessage(
            menuQuery.error,
            'Could not load dishes for this canteen.'
          )}
          onRetry={() => menuQuery.refetch()}
        />
      ) : dishes.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="No dishes found"
          description={
            searchQuery ||
            categoryFilter !== 'all' ||
            statusFilter !== 'all' ||
            availabilityFilter !== 'all'
              ? 'Try clearing one of your active filters.'
              : categories.length === 0
                ? 'Create at least one food category before adding dishes.'
                : 'Add the first dish to this canteen menu.'
          }
          actionLabel={
            !searchQuery &&
            categoryFilter === 'all' &&
            statusFilter === 'all' &&
            availabilityFilter === 'all' &&
            categories.length > 0
              ? 'Add dish'
              : undefined
          }
          onAction={
            categories.length > 0
              ? () => setFormState({ open: true, mode: 'create', dish: null })
              : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {dishes.map((dish) => (
              <QuickEditRow
                key={`${dish.id}-${dish.pricePaise}-${dish.availability}-${dish.isActive}`}
                dish={dish}
                isSaving={quickUpdateMutation.isPending}
                onQuickSave={handleQuickSave}
                onEdit={(item) => setFormState({ open: true, mode: 'edit', dish: item })}
                onArchive={(item) => setArchiveTarget(item)}
                onRestore={handleRestore}
              />
            ))}
          </div>

          <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
        </>
      )}

      <DishFormDialog
        open={formState.open}
        mode={formState.mode}
        canteenId={canteenId}
        dish={formState.dish}
        categories={categories}
        isSubmitting={isSaving}
        onClose={() => setFormState({ open: false, mode: 'create', dish: null })}
        onSubmit={handleFormSubmit}
      />

      {isAdmin && (
        <ManageCategoriesDialog open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
      )}

      <Dialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={`Archive ${archiveTarget?.name || 'dish'}?`}
        description="Archived dishes are hidden from student search and the public canteen menu until restored."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setArchiveTarget(null)}
              disabled={archiveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={archiveMutation.isPending}
              onClick={handleConfirmArchive}
            >
              Archive dish
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          You can restore this dish anytime using the Archived filter.
        </p>
      </Dialog>
    </div>
  );
}
