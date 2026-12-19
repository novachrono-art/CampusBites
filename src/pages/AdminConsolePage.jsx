import { useState } from 'react';
import { Link } from 'react-router';
import { Link as RouterLink } from 'react-router-dom';
import {
  Activity,
  Archive,
  CheckCircle2,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  MessageSquareWarning,
  ShieldAlert,
  Store,
  Users,
} from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { FieldLabel, Select, Textarea } from '../components/ui/FormField.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { SearchBar } from '../components/ui/SearchBar.jsx';
import { GridSkeleton } from '../components/ui/Skeleton.jsx';
import { EmptyState, ErrorState } from '../components/ui/StateDisplay.jsx';
import { StarRatingDisplay } from '../components/ui/StarRating.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  useAdminAnalytics,
  useAdminAuditLogs,
  useAdminModerationQueue,
  useAdminModerateReview,
  useAdminOverview,
  useAdminUsers,
  useUpdateAdminUser,
} from '../features/admin/adminApi.js';
import { useAdminCanteens } from '../features/canteens/canteenApi.js';
import { ManageCategoriesDialog } from '../features/dishes/ManageCategoriesDialog.jsx';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';
import { formatInr } from '../lib/formatters.js';

const ROLE_LABELS = {
  student: 'Student',
  canteen_manager: 'Canteen manager',
  admin: 'Administrator',
};

const STATUS_LABELS = {
  active: 'Active',
  suspended: 'Suspended',
  deleted: 'Deleted',
};

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: Activity },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'moderation', label: 'Moderation', icon: MessageSquareWarning },
  { id: 'canteens', label: 'Canteens', icon: Store },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'audit', label: 'Audit log', icon: ClipboardList },
];

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }).format(date);
  } catch {
    return date.toLocaleString();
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

function RoleBadge({ role }) {
  return (
    <span className="rounded border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-muted">
      {ROLE_LABELS[role] || role}
    </span>
  );
}

function StatusBadge({ status }) {
  const tone =
    status === 'active'
      ? 'border-veg/30 bg-primary-tint text-veg'
      : status === 'suspended'
        ? 'border-warning/30 bg-accent-tint text-warning'
        : 'border-sold-out/30 bg-accent-tint text-sold-out';
  return (
    <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${tone}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function OverviewPanel() {
  const overviewQuery = useAdminOverview();
  const moderationQuery = useAdminModerationQueue({ status: 'flagged', page: 1, limit: 5 });

  if (overviewQuery.isLoading) {
    return <GridSkeleton count={6} variant="canteen" />;
  }
  if (overviewQuery.isError) {
    return (
      <ErrorState
        title="Unable to load platform overview"
        description={getUserFriendlyErrorMessage(overviewQuery.error)}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }
  const data = overviewQuery.data;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <section aria-label="Platform totals" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          label="Registered users"
          value={data.users.total}
          subtitle={`${data.users.active} active · ${data.users.suspended} suspended`}
          icon={Users}
        />
        <MetricCard
          label="Canteens"
          value={data.canteens.total}
          subtitle={`${data.canteens.active} active`}
          icon={Store}
        />
        <MetricCard
          label="Active dishes"
          value={data.dishes.active}
          subtitle={`${data.dishes.available} available now`}
          icon={CheckCircle2}
        />
        <MetricCard
          label="Visible reviews"
          value={data.reviews.visible}
          subtitle={`${data.reviews.last7Days} in the last 7 days`}
          icon={MessageSquareWarning}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Students"
          value={data.users.students}
          subtitle="Verified and unverified accounts"
          icon={Users}
        />
        <MetricCard
          label="Canteen managers"
          value={data.users.managers}
          subtitle="Assigned or eligible managers"
          icon={Users}
        />
        <MetricCard
          label="Active administrators"
          value={data.users.admins}
          subtitle="Protected: last admin cannot be removed"
          icon={ShieldAlert}
        />
        <MetricCard
          label="Flagged reviews"
          value={data.reviews.flagged}
          subtitle={`${data.reviews.moderatedAway} hidden or removed in total`}
          icon={MessageSquareWarning}
        />
      </section>

      <section className="rounded-[10px] border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h2 className="font-display text-lg font-semibold text-ink">Flagged reviews need review</h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {moderationQuery.data?.meta?.total ?? 0} flagged
          </span>
        </div>
        {moderationQuery.isLoading ? (
          <div className="mt-4 h-20 animate-pulse rounded bg-surface-subtle" />
        ) : (moderationQuery.data?.items || []).length === 0 ? (
          <p className="py-5 text-sm text-ink-muted">No flagged reviews are waiting for moderation.</p>
        ) : (
          <ul className="divide-y divide-border">
            {moderationQuery.data.items.map((review) => (
              <li key={review.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink">{review.dishName || 'Dish'}</span>
                  <StarRatingDisplay rating={review.rating} count={1} showCount={false} />
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                  {review.comment || 'Rated without a written comment.'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AnalyticsPanel() {
  const analyticsQuery = useAdminAnalytics({ limit: 5 });

  if (analyticsQuery.isLoading) {
    return <GridSkeleton count={4} variant="canteen" />;
  }
  if (analyticsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load platform analytics"
        description={getUserFriendlyErrorMessage(analyticsQuery.error)}
        onRetry={() => analyticsQuery.refetch()}
      />
    );
  }
  const data = analyticsQuery.data;
  if (!data) return null;

  const totalRated = data.reviews.visibleCount || 0;
  const maxRating = Math.max(1, ...Object.values(data.reviews.ratingBreakdown || {}));

  return (
    <div className="space-y-5">
      <section aria-label="Analytics summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          label="Total users"
          value={data.users.total}
          subtitle={`${data.users.newLast30Days} new in the last 30 days`}
          icon={Users}
        />
        <MetricCard
          label="Platform average rating"
          value={data.reviews.averageRating !== null ? data.reviews.averageRating.toFixed(2) : '—'}
          subtitle={totalRated > 0 ? `${totalRated} visible reviews` : 'Not rated yet'}
          icon={Activity}
        />
        <MetricCard
          label="Visible reviews"
          value={data.reviews.byStatus.visible}
          subtitle={`${data.reviews.byStatus.flagged} flagged`}
          icon={MessageSquareWarning}
        />
        <MetricCard
          label="Moderated reviews"
          value={data.reviews.byStatus.hidden + data.reviews.byStatus.removed}
          subtitle={`${data.reviews.byStatus.hidden} hidden · ${data.reviews.byStatus.removed} removed`}
          icon={ShieldAlert}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-[10px] border border-border bg-surface p-5">
          <h2 className="border-b border-border pb-3 font-display text-lg font-semibold text-ink">
            Rating distribution
          </h2>
          {totalRated === 0 ? (
            <p className="py-6 text-sm text-ink-muted">No visible student ratings yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = data.reviews.ratingBreakdown?.[star] || 0;
                return (
                  <li key={star} className="flex items-center gap-3 text-xs">
                    <span className="w-12 shrink-0 text-ink-muted tabular-nums">{star} star</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.round((count / maxRating) * 100)}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right font-medium text-ink tabular-nums">
                      {count}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-5">
          <h2 className="border-b border-border pb-3 font-display text-lg font-semibold text-ink">
            Accounts by role and status
          </h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {Object.entries(ROLE_LABELS).map(([role, label]) => (
              <div key={role} className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {data.users.byRole?.[role] || 0}
                </dd>
              </div>
            ))}
            <div className="col-span-2 my-1 border-t border-border" aria-hidden="true" />
            {Object.entries(STATUS_LABELS).map(([status, label]) => (
              <div key={status} className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {data.users.byStatus?.[status] || 0}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-[10px] border border-border bg-surface p-5">
          <h2 className="border-b border-border pb-3 font-display text-lg font-semibold text-ink">
            Most-reviewed canteens
          </h2>
          {data.topCanteens.length === 0 ? (
            <p className="py-6 text-sm text-ink-muted">No canteens created yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.topCanteens.map((canteen) => (
                <li key={canteen.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{canteen.name}</p>
                    <p className="text-xs text-ink-muted">
                      {canteen.campusZone || 'Campus'} · {canteen.dishCount} dishes
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-ink-muted tabular-nums">
                    <p className="font-medium text-ink">{canteen.totalReviews} reviews</p>
                    <p>
                      {canteen.totalReviews > 0 ? `${canteen.avgRating.toFixed(2)} avg` : 'Not rated'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-5">
          <h2 className="border-b border-border pb-3 font-display text-lg font-semibold text-ink">
            Top-rated dishes
          </h2>
          {data.topDishes.length === 0 ? (
            <p className="py-6 text-sm text-ink-muted">No rated dishes yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.topDishes.map((dish) => (
                <li key={dish.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <Link
                      to={`/dishes/${dish.id}`}
                      className="block truncate font-medium text-ink hover:text-primary hover:underline"
                    >
                      {dish.name}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {dish.canteenName || 'Canteen'} · {formatInr(dish.priceInr)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-ink-muted tabular-nums">
                    <p className="font-medium text-ink">{dish.weightedRating.toFixed(2)} weighted</p>
                    <p>{dish.ratingCount} ratings</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function UsersPanel() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [roleTarget, setRoleTarget] = useState(null);
  const [nextRole, setNextRole] = useState('student');
  const [statusTarget, setStatusTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('suspended');
  const [reason, setReason] = useState('');

  const usersQuery = useAdminUsers({
    q: searchQuery.trim(),
    role: roleFilter,
    status: statusFilter,
    page,
    limit: 15,
  });
  const updateMutation = useUpdateAdminUser();

  const users = usersQuery.data?.items || [];
  const meta = usersQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  function openRoleDialog(user) {
    setRoleTarget(user);
    setNextRole(user.role);
    setReason('');
  }

  function openStatusDialog(user, status) {
    setStatusTarget(user);
    setNextStatus(status);
    setReason('');
  }

  async function handleRoleChange() {
    if (!roleTarget) return;
    if (nextRole === roleTarget.role) {
      setRoleTarget(null);
      return;
    }
    try {
      await updateMutation.mutateAsync({
        userId: roleTarget.id,
        body: { role: nextRole, reason: reason.trim() || undefined },
      });
      showToast(`${roleTarget.name} is now ${ROLE_LABELS[nextRole] || nextRole}.`);
      setRoleTarget(null);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to update role.'), 'error');
    }
  }

  async function handleStatusChange() {
    if (!statusTarget) return;
    try {
      await updateMutation.mutateAsync({
        userId: statusTarget.id,
        body: { accountStatus: nextStatus, reason: reason.trim() || undefined },
      });
      showToast(`${statusTarget.name} account marked ${STATUS_LABELS[nextStatus].toLowerCase()}.`);
      setStatusTarget(null);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to update account status.'), 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
          placeholder="Search users by name, email, or phone..."
          label="Search users"
          className="sm:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel htmlFor="admin-user-role-filter" className="sr-only">
            Filter by role
          </FieldLabel>
          <Select
            id="admin-user-role-filter"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
          >
            <option value="all">All roles</option>
            <option value="student">Students</option>
            <option value="canteen_manager">Canteen managers</option>
            <option value="admin">Administrators</option>
          </Select>
          <FieldLabel htmlFor="admin-user-status-filter" className="sr-only">
            Filter by account status
          </FieldLabel>
          <Select
            id="admin-user-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-36"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deleted">Deleted</option>
          </Select>
        </div>
      </div>

      {usersQuery.isLoading ? (
        <div className="h-56 animate-pulse rounded-lg bg-surface-subtle" />
      ) : usersQuery.isError ? (
        <ErrorState
          title="Unable to load users"
          description={getUserFriendlyErrorMessage(usersQuery.error)}
          onRetry={() => usersQuery.refetch()}
        />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No users found"
          description="Try adjusting your search or filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-ink-muted">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((user) => {
                const isSelf = currentUser?.id === user.id;
                return (
                  <tr key={user.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">
                        {user.name}
                        {isSelf && <span className="ml-1.5 text-xs text-ink-subtle">(you)</span>}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {user.email || user.phone || 'No contact'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={user.role} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={user.accountStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {formatDateTime(user.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openRoleDialog(user)}>
                          Change role
                        </Button>
                        {user.accountStatus === 'active' ? (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => openStatusDialog(user, 'suspended')}
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openStatusDialog(user, 'active')}
                          >
                            Activate
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />

      <Dialog
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={`Change role for ${roleTarget?.name || 'user'}?`}
        description="Role changes immediately change what this account can access and are written to the audit log."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setRoleTarget(null)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button loading={updateMutation.isPending} onClick={handleRoleChange}>
              Save role
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="admin-change-role">New role</FieldLabel>
            <Select
              id="admin-change-role"
              value={nextRole}
              onChange={(e) => setNextRole(e.target.value)}
              className="mt-1.5"
            >
              <option value="student">Student</option>
              <option value="canteen_manager">Canteen manager</option>
              <option value="admin">Administrator</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="admin-role-reason">Reason (optional)</FieldLabel>
            <Textarea
              id="admin-role-reason"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5"
              placeholder="Explain why this role is changing"
            />
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={
          nextStatus === 'suspended'
            ? `Suspend ${statusTarget?.name || 'account'}?`
            : `Activate ${statusTarget?.name || 'account'}?`
        }
        description={
          nextStatus === 'suspended'
            ? 'Suspending signs this account out everywhere and blocks future sign-ins until reactivated.'
            : 'Activating lets this account sign in and use CampusBites again.'
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setStatusTarget(null)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant={nextStatus === 'suspended' ? 'danger' : 'primary'}
              loading={updateMutation.isPending}
              onClick={handleStatusChange}
            >
              {nextStatus === 'suspended' ? 'Suspend account' : 'Activate account'}
            </Button>
          </>
        }
      >
        <div>
          <FieldLabel htmlFor="admin-status-reason">Reason (optional)</FieldLabel>
          <Textarea
            id="admin-status-reason"
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1.5"
            placeholder="Add an internal note for the audit log"
          />
        </div>
      </Dialog>
    </div>
  );
}

function ModerationPanel() {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('flagged');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState(null);
  const [moderationStatus, setModerationStatus] = useState('hidden');
  const [moderationReason, setModerationReason] = useState('');

  const queueQuery = useAdminModerationQueue({ status: statusFilter, page, limit: 15 });
  const moderateMutation = useAdminModerateReview();
  const items = queueQuery.data?.items || [];
  const meta = queueQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  function openModeration(review, preset = 'hidden') {
    setTarget(review);
    setModerationStatus(preset);
    setModerationReason(review.moderationReason || '');
  }

  async function handleConfirm() {
    if (!target) return;
    try {
      await moderateMutation.mutateAsync({
        reviewId: target.id,
        body: {
          moderationStatus,
          moderationReason: moderationReason.trim() || undefined,
        },
      });
      showToast('Review moderation updated.');
      setTarget(null);
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to moderate review.'), 'error');
    }
  }

  const isDestructive = moderationStatus === 'hidden' || moderationStatus === 'removed';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          Hidden and removed reviews are excluded from public listings and rating calculations.
        </p>
        <div role="group" aria-label="Filter reviews by moderation status" className="flex flex-wrap gap-1 rounded-lg bg-surface-subtle p-1">
          {['flagged', 'visible', 'hidden', 'removed', 'all'].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => {
                setStatusFilter(status);
                setPage(1);
              }}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-surface text-primary shadow-[0_1px_2px_rgba(27,67,50,0.08)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {queueQuery.isLoading ? (
        <div className="h-56 animate-pulse rounded-lg bg-surface-subtle" />
      ) : queueQuery.isError ? (
        <ErrorState
          title="Unable to load review moderation queue"
          description={getUserFriendlyErrorMessage(queueQuery.error)}
          onRetry={() => queueQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="No reviews in this queue"
          description="Student reviews matching this moderation status will appear here."
        />
      ) : (
        <ul className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {items.map((review) => (
            <li key={review.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {review.authorName || 'Student'}
                    </span>
                    <StarRatingDisplay rating={review.rating} count={1} showCount={false} />
                    <StatusBadge status={review.moderationStatus} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {review.dishName || 'Dish'}
                    {review.canteenName ? ` · ${review.canteenName}` : ''} ·{' '}
                    {formatDateTime(review.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="secondary" size="sm" onClick={() => openModeration(review, 'visible')}>
                    Set status
                  </Button>
                  {review.moderationStatus !== 'hidden' && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => openModeration(review, 'hidden')}
                    >
                      Hide
                    </Button>
                  )}
                </div>
              </div>
              {review.comment ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {review.comment}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-ink-subtle">Rated without a written comment.</p>
              )}
              {review.moderationStatus !== 'visible' && review.moderationReason && (
                <p className="mt-1.5 text-xs text-ink-muted">
                  Moderator note: {review.moderationReason}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />

      <Dialog
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Moderate review"
        description={
          isDestructive
            ? 'This hides or removes the review from public listings and rating calculations. Confirm this action.'
            : 'Update the moderation status for this review.'
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setTarget(null)}
              disabled={moderateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant={isDestructive ? 'danger' : 'primary'}
              loading={moderateMutation.isPending}
              onClick={handleConfirm}
            >
              Confirm moderation
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="admin-moderation-status">Moderation status</FieldLabel>
            <Select
              id="admin-moderation-status"
              value={moderationStatus}
              onChange={(e) => setModerationStatus(e.target.value)}
              className="mt-1.5"
            >
              <option value="flagged">Flagged (keep visible, mark for review)</option>
              <option value="visible">Visible (restore)</option>
              <option value="hidden">Hidden (exclude from ratings)</option>
              <option value="removed">Removed (exclude from ratings)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="admin-moderation-reason">Reason (optional)</FieldLabel>
            <Textarea
              id="admin-moderation-reason"
              rows={2}
              maxLength={300}
              value={moderationReason}
              onChange={(e) => setModerationReason(e.target.value)}
              className="mt-1.5"
              placeholder="Note why this review was moderated"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function CanteensPanel() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const canteensQuery = useAdminCanteens({
    q: searchQuery.trim(),
    status: statusFilter,
    page,
    limit: 10,
  });
  const items = canteensQuery.data?.items || [];
  const meta = canteensQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          Create canteens, update details, archive or restore them, and assign canteen managers.
        </p>
        <RouterLink
          to="/manage/canteens"
          className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          Open canteen manager
        </RouterLink>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
          placeholder="Search canteens..."
          label="Search canteens"
          className="sm:max-w-sm"
        />
        <Select
          aria-label="Filter canteens by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-40"
        >
          <option value="all">All canteens</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      {canteensQuery.isLoading ? (
        <div className="h-48 animate-pulse rounded-lg bg-surface-subtle" />
      ) : canteensQuery.isError ? (
        <ErrorState
          title="Unable to load canteens"
          description={getUserFriendlyErrorMessage(canteensQuery.error)}
          onRetry={() => canteensQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No canteens found"
          description="Open the canteen manager to create your first canteen."
        />
      ) : (
        <ul className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {items.map((canteen) => (
            <li key={canteen.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-ink">{canteen.name}</p>
                  <StatusBadge status={canteen.isActive ? 'active' : 'deleted'} />
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {canteen.campusLocation}
                  {canteen.campusZone ? ` · ${canteen.campusZone}` : ''} ·{' '}
                  {canteen.managers?.length
                    ? canteen.managers.map((m) => m.name).join(', ')
                    : 'No manager assigned'}
                </p>
              </div>
              <RouterLink
                to="/manage/canteens"
                className="inline-flex min-h-[36px] items-center rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
              >
                Manage
              </RouterLink>
            </li>
          ))}
        </ul>
      )}

      <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
    </div>
  );
}

function CategoriesPanel() {
  const [open, setOpen] = useState(true);
  return (
    <div className="space-y-4">
      <div className="rounded-[10px] border border-border bg-surface p-5">
        <h2 className="font-display text-lg font-semibold text-ink">Food categories</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Organise menu sections across all university canteens. Archive a category to hide it from
          new dish forms without deleting existing dishes.
        </p>
        <Button className="mt-4" onClick={() => setOpen(true)}>
          <FolderTree className="h-4 w-4" aria-hidden="true" />
          Open category manager
        </Button>
      </div>
      <ManageCategoriesDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function AuditLogPanel() {
  const [actionFilter, setActionFilter] = useState('');
  const [targetType, setTargetType] = useState('all');
  const [page, setPage] = useState(1);

  const logsQuery = useAdminAuditLogs(
    {
      action: actionFilter,
      targetType,
      page,
      limit: 20,
    },
    { enabled: true }
  );
  const items = logsQuery.data?.items || [];
  const meta = logsQuery.data?.meta || { page: 1, totalPages: 1, total: 0, actions: [] };
  const actions = meta.actions || [];

  // Fetch all distinct actions independently of current filter.
  const allLogsQuery = useAdminAuditLogs({ targetType: 'all', page: 1, limit: 1 });
  const actionOptions = allLogsQuery.data?.meta?.actions || actions;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          Sensitive operations such as role changes, suspensions, moderation, and canteen changes are
          recorded here.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel htmlFor="admin-audit-action" className="sr-only">
            Filter by action
          </FieldLabel>
          <Select
            id="admin-audit-action"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="w-52"
          >
            <option value="">All actions</option>
            {actionOptions.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </Select>
          <FieldLabel htmlFor="admin-audit-target" className="sr-only">
            Filter by target type
          </FieldLabel>
          <Select
            id="admin-audit-target"
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value);
              setPage(1);
            }}
            className="w-40"
          >
            <option value="all">All targets</option>
            <option value="user">Users</option>
            <option value="review">Reviews</option>
            <option value="canteen">Canteens</option>
            <option value="category">Categories</option>
            <option value="rating">Ratings</option>
            <option value="system">System</option>
          </Select>
        </div>
      </div>

      {logsQuery.isLoading ? (
        <div className="h-56 animate-pulse rounded-lg bg-surface-subtle" />
      ) : logsQuery.isError ? (
        <ErrorState
          title="Unable to load audit log"
          description={getUserFriendlyErrorMessage(logsQuery.error)}
          onRetry={() => logsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No audit entries found"
          description="Sensitive administrative operations will be recorded here."
        />
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-ink-muted">
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-ink">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-ink">{log.actorName || 'System'}</p>
                    <p className="text-ink-muted">{ROLE_LABELS[log.actorRole] || log.actorRole}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-ink">{log.targetType}</p>
                    <p className="truncate text-ink-muted">{log.targetId || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    {log.summary || '—'}
                    {log.metadata?.reason ? ` Reason: ${log.metadata.reason}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
    </div>
  );
}

export function AdminConsolePage() {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-primary" aria-hidden="true" />
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Admin console
          </h1>
        </div>
        <p className="mt-1.5 text-sm text-ink-muted">
          Platform overview, user management, canteen administration, moderation, and audit history.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Admin console sections"
        className="flex gap-1 overflow-x-auto rounded-lg bg-surface-subtle p-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-surface text-primary shadow-[0_1px_2px_rgba(27,67,50,0.08)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={TABS.find((t) => t.id === activeTab)?.label}>
        {activeTab === 'overview' && <OverviewPanel />}
        {activeTab === 'analytics' && <AnalyticsPanel />}
        {activeTab === 'users' && <UsersPanel />}
        {activeTab === 'moderation' && <ModerationPanel />}
        {activeTab === 'canteens' && <CanteensPanel />}
        {activeTab === 'categories' && <CategoriesPanel />}
        {activeTab === 'audit' && <AuditLogPanel />}
      </div>
    </div>
  );
}
