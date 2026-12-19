import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Store,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState } from '../components/ui/StateDisplay.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  useAdminCanteens,
  useArchiveCanteen,
  useCreateCanteen,
  useManagerCanteens,
  useRestoreCanteen,
  useUpdateAdminCanteen,
  useUpdateManagerCanteen,
} from '../features/canteens/canteenApi.js';
import { CanteenFormDialog } from '../features/canteens/CanteenFormDialog.jsx';
import { ManageManagersDialog } from '../features/canteens/ManageManagersDialog.jsx';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

const PAGE_LIMIT = 12;

export function ManageCanteensPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [formState, setFormState] = useState({ open: false, mode: 'create', canteen: null });
  const [managersTarget, setManagersTarget] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const adminQuery = useAdminCanteens(
    { q: searchQuery.trim(), status: statusFilter, page, limit: PAGE_LIMIT },
    { enabled: isAdmin }
  );
  const managerQuery = useManagerCanteens(
    { q: searchQuery.trim(), page, limit: PAGE_LIMIT },
    { enabled: !isAdmin }
  );

  const activeQuery = isAdmin ? adminQuery : managerQuery;
  const canteens = activeQuery.data?.items || [];
  const meta = activeQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  const createMutation = useCreateCanteen();
  const updateAdminMutation = useUpdateAdminCanteen();
  const updateManagerMutation = useUpdateManagerCanteen();
  const archiveMutation = useArchiveCanteen();
  const restoreMutation = useRestoreCanteen();

  const activeManagersDialogCanteen = managersTarget
    ? canteens.find((item) => item.id === managersTarget.id) || managersTarget
    : null;

  async function handleFormSubmit(payload) {
    if (formState.mode === 'create' && isAdmin) {
      const created = await createMutation.mutateAsync(payload);
      showToast(`${created?.name || 'Canteen'} created.`);
      return;
    }

    const canteenId = formState.canteen?.id;
    if (!canteenId) return;

    if (isAdmin) {
      await updateAdminMutation.mutateAsync({ canteenId, body: payload });
    } else {
      await updateManagerMutation.mutateAsync({ canteenId, body: payload });
    }
    showToast(`${formState.canteen.name} updated.`);
  }

  async function handleConfirmArchive() {
    if (!archiveTarget?.id) return;
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`${archiveTarget.name} archived.`);
      setArchiveTarget(null);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to archive canteen.'), 'error');
    }
  }

  async function handleRestore(canteen) {
    try {
      await restoreMutation.mutateAsync(canteen.id);
      showToast(`${canteen.name} restored.`);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to restore canteen.'), 'error');
    }
  }

  const isSaving =
    createMutation.isPending || updateAdminMutation.isPending || updateManagerMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Manage canteens
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {isAdmin
              ? 'Create, edit, archive, and assign managers across all university canteens.'
              : 'Update description, location, imagery, and opening hours for your assigned canteens.'}
          </p>
        </div>

        {isAdmin && (
          <Button
            onClick={() => setFormState({ open: true, mode: 'create', canteen: null })}
            className="w-fit"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add canteen
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
          placeholder="Search canteens or locations..."
          label="Search managed canteens"
          className="sm:max-w-sm"
        />

        {isAdmin && (
          <div
            role="group"
            aria-label="Filter canteens by status"
            className="flex w-fit items-center gap-1 rounded-lg bg-surface-subtle p-1"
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
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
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
        )}
      </div>

      {activeQuery.isLoading ? (
        <GridSkeleton count={4} variant="canteen" />
      ) : activeQuery.isError ? (
        <ErrorState
          title="Unable to load canteen management"
          description={getUserFriendlyErrorMessage(
            activeQuery.error,
            'Could not load canteens from the server. Please try again.'
          )}
          onRetry={() => activeQuery.refetch()}
        />
      ) : canteens.length === 0 ? (
        <EmptyState
          icon={Store}
          title={isAdmin ? 'No canteens found' : 'No assigned canteens'}
          description={
            isAdmin
              ? searchQuery || statusFilter !== 'all'
                ? 'Try adjusting your search or status filter.'
                : 'Add your first university canteen to get started.'
              : 'No active canteens are currently assigned to your account. Contact a campus administrator.'
          }
          actionLabel={
            isAdmin && !searchQuery && statusFilter === 'all' ? 'Add canteen' : undefined
          }
          onAction={
            isAdmin && !searchQuery && statusFilter === 'all'
              ? () => setFormState({ open: true, mode: 'create', canteen: null })
              : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {canteens.map((canteen) => (
              <article
                key={canteen.id}
                className="flex flex-col rounded-[10px] border border-border bg-surface p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span
                        className={
                          !canteen.isActive
                            ? 'font-medium text-sold-out'
                            : canteen.isOpen
                              ? 'font-medium text-veg'
                              : 'font-medium text-ink-muted'
                        }
                      >
                        {!canteen.isActive ? 'Archived' : canteen.statusLabel || 'Closed'}
                      </span>
                      {canteen.campusZone && (
                        <>
                          <span className="text-ink-subtle" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-ink-muted">{canteen.campusZone}</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 truncate font-display text-xl font-semibold text-ink">
                      {canteen.name}
                    </h2>
                  </div>

                  {canteen.isActive && (
                    <Link
                      to={`/canteens/${canteen.slug}`}
                      aria-label={`View public page for ${canteen.name}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>

                {canteen.description && (
                  <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{canteen.description}</p>
                )}

                <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-xs text-ink-muted">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                    <dd className="truncate">{canteen.campusLocation}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 truncate">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                      <dd className="truncate">{canteen.hoursLabel}</dd>
                    </div>
                    <span className="shrink-0 font-medium text-ink tabular-nums">
                      {canteen.dishCount ?? 0} {canteen.dishCount === 1 ? 'dish' : 'dishes'}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                      <dd className="truncate">
                        {canteen.managers?.length
                          ? canteen.managers.map((m) => m.name).join(', ')
                          : 'No manager assigned'}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Link
                    to={`/manage/canteens/${canteen.id}/dashboard`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-primary/25 bg-primary-tint px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-primary/40"
                  >
                    Dashboard
                  </Link>

                  <Link
                    to={`/manage/canteens/${canteen.id}/menu`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                  >
                    <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                    Manage menu
                  </Link>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setFormState({ open: true, mode: 'edit', canteen })}
                    disabled={!isAdmin && !canteen.isActive}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>

                  {isAdmin && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setManagersTarget(canteen)}
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        Managers
                      </Button>

                      {canteen.isActive ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setArchiveTarget(canteen)}
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          Archive
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={restoreMutation.isPending}
                          onClick={() => handleRestore(canteen)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Restore
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>

          <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
        </>
      )}

      <CanteenFormDialog
        open={formState.open}
        mode={formState.mode}
        isAdmin={isAdmin}
        canteen={formState.canteen}
        isSubmitting={isSaving}
        onClose={() => setFormState({ open: false, mode: 'create', canteen: null })}
        onSubmit={handleFormSubmit}
      />

      {isAdmin && (
        <ManageManagersDialog
          open={Boolean(activeManagersDialogCanteen)}
          canteen={activeManagersDialogCanteen}
          onClose={() => setManagersTarget(null)}
        />
      )}

      <Dialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={`Archive ${archiveTarget?.name || 'canteen'}?`}
        description="Archived canteens are hidden from the public directory and student search until restored."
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
              Archive canteen
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          You can restore this canteen anytime from the Archived filter.
        </p>
      </Dialog>
    </div>
  );
}
