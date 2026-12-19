import { useState } from 'react';
import { UserMinus, UserPlus, Users } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { SearchBar } from '../../components/ui/SearchBar.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import { useToast } from '../../components/ui/Toast.jsx';
import {
  useAddCanteenManager,
  useEligibleManagers,
  useRemoveCanteenManager,
} from './canteenApi.js';

export function ManageManagersDialog({ open, onClose, canteen }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUserId, setBusyUserId] = useState('');
  const { showToast } = useToast();

  const eligibleQuery = useEligibleManagers(
    { q: searchQuery.trim(), limit: 20 },
    { enabled: open }
  );
  const addManagerMutation = useAddCanteenManager();
  const removeManagerMutation = useRemoveCanteenManager();

  const assignedManagers = canteen?.managers || [];
  const assignedIds = new Set(assignedManagers.map((m) => m.id));
  const availableManagers = (eligibleQuery.data?.items || []).filter(
    (manager) => !assignedIds.has(manager.id)
  );

  async function handleAssign(manager) {
    if (!canteen?.id) return;
    setBusyUserId(manager.id);
    try {
      await addManagerMutation.mutateAsync({ canteenId: canteen.id, userId: manager.id });
      showToast(`${manager.name} assigned to ${canteen.name}.`);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to assign manager.'), 'error');
    } finally {
      setBusyUserId('');
    }
  }

  async function handleRemove(manager) {
    if (!canteen?.id) return;
    setBusyUserId(manager.id);
    try {
      await removeManagerMutation.mutateAsync({ canteenId: canteen.id, userId: manager.id });
      showToast(`${manager.name} removed from ${canteen.name}.`);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to remove manager.'), 'error');
    } finally {
      setBusyUserId('');
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={canteen ? `Managers — ${canteen.name}` : 'Assign managers'}
      description="Assigned managers can edit this canteen's description, hours, location, and availability."
      maxWidthClass="max-w-lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-6">
        <section aria-labelledby="assigned-managers-heading" className="space-y-3">
          <h3 id="assigned-managers-heading" className="text-sm font-semibold text-ink">
            Assigned ({assignedManagers.length})
          </h3>

          {assignedManagers.length === 0 ? (
            <p className="rounded-md border border-dashed border-border bg-canvas px-4 py-4 text-sm text-ink-muted">
              No managers assigned to this canteen yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface">
              {assignedManagers.map((manager) => (
                <li key={manager.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{manager.name}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {manager.email || manager.phone || 'Canteen manager'}
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={busyUserId === manager.id && removeManagerMutation.isPending}
                    disabled={Boolean(busyUserId)}
                    onClick={() => handleRemove(manager)}
                    aria-label={`Remove ${manager.name} from ${canteen?.name || 'canteen'}`}
                  >
                    <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="available-managers-heading" className="space-y-3">
          <h3 id="available-managers-heading" className="text-sm font-semibold text-ink">
            Assign manager
          </h3>

          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search manager name or email..."
            label="Search canteen managers"
          />

          {eligibleQuery.isLoading ? (
            <p className="py-3 text-sm text-ink-muted">Loading managers...</p>
          ) : eligibleQuery.isError ? (
            <p
              role="alert"
              className="rounded-md bg-accent-tint px-3.5 py-2.5 text-sm text-sold-out"
            >
              {getUserFriendlyErrorMessage(
                eligibleQuery.error,
                'Unable to load eligible managers.'
              )}
            </p>
          ) : availableManagers.length === 0 ? (
            <div className="flex flex-col items-center rounded-md border border-dashed border-border bg-canvas px-4 py-5 text-center">
              <Users className="h-5 w-5 text-ink-subtle" aria-hidden="true" />
              <p className="mt-2 text-sm text-ink-muted">
                {searchQuery
                  ? 'No unassigned managers match your search.'
                  : 'All active canteen managers are already assigned.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface">
              {availableManagers.map((manager) => (
                <li key={manager.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{manager.name}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {manager.email || manager.phone || 'Canteen manager'}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busyUserId === manager.id && addManagerMutation.isPending}
                    disabled={Boolean(busyUserId)}
                    onClick={() => handleAssign(manager)}
                    aria-label={`Assign ${manager.name} to ${canteen?.name || 'canteen'}`}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Assign
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
