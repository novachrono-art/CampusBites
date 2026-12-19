import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { FieldError, FieldLabel, Select, Textarea } from '../../components/ui/FormField.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { StarRatingDisplay } from '../../components/ui/StarRating.jsx';
import { EmptyState, ErrorState } from '../../components/ui/StateDisplay.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import { moderationFormSchema } from './reviewSchemas.js';
import { useModerateReview } from './reviewApi.js';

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

export function ReviewList({
  dishId,
  items = [],
  meta,
  sort = 'newest',
  onSortChange,
  onPageChange,
  isLoading = false,
  isError = false,
  error = null,
  onRetry,
  currentUser = null,
}) {
  const { showToast } = useToast();
  const moderateMutation = useModerateReview(dishId);
  const [targetReview, setTargetReview] = useState(null);
  const [moderationStatus, setModerationStatus] = useState('hidden');
  const [moderationReason, setModerationReason] = useState('');
  const [modError, setModError] = useState('');

  const isAdmin = currentUser?.role === 'admin';

  function openModerationDialog(review) {
    setTargetReview(review);
    setModerationStatus('hidden');
    setModerationReason('');
    setModError('');
  }

  async function handleModerateSubmit(event) {
    event.preventDefault();
    if (!targetReview) return;
    setModError('');

    const parsed = moderationFormSchema.safeParse({ moderationStatus, moderationReason });
    if (!parsed.success) {
      setModError(parsed.error.issues[0]?.message || 'Check the moderation fields.');
      return;
    }

    try {
      await moderateMutation.mutateAsync({
        reviewId: targetReview.id,
        body: parsed.data,
      });
      setTargetReview(null);
      showToast({ tone: 'success', message: 'Review moderation status updated.' });
    } catch (err) {
      setModError(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-ink tabular-nums">
          Student reviews {meta?.total ? `(${meta.total})` : ''}
        </h3>

        <div className="flex items-center gap-2">
          <FieldLabel htmlFor={`review-sort-${dishId}`} className="sr-only">
            Sort reviews
          </FieldLabel>
          <Select
            id={`review-sort-${dishId}`}
            value={sort}
            onChange={(e) => onSortChange?.(e.target.value)}
            className="w-40"
          >
            <option value="newest">Newest</option>
            <option value="highest">Highest rated</option>
            <option value="lowest">Lowest rated</option>
            <option value="oldest">Oldest</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading reviews">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="h-24 animate-pulse rounded-lg border border-border bg-surface-subtle"
            />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Unable to load reviews"
          description={getUserFriendlyErrorMessage(error, 'Please try loading reviews again.')}
          onRetry={onRetry}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          description="Once verified students rate and review this dish, their feedback will appear here."
        />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {items.map((review) => (
            <li key={review.id} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {review.authorName || 'Student'}
                    </span>
                    <StarRatingDisplay rating={review.rating} count={1} showCount={false} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-subtle">
                    {formatReviewDate(review.createdAt)}
                    {review.isEdited ? ' · Edited' : ''}
                  </p>
                </div>

                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openModerationDialog(review)}
                    className="text-ink-muted hover:text-sold-out"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Moderate
                  </Button>
                )}
              </div>

              {review.comment ? (
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {review.comment}
                </p>
              ) : (
                <p className="mt-2 text-xs text-ink-subtle">Rated without a written comment.</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          onPageChange={onPageChange}
        />
      )}

      <Dialog
        open={Boolean(targetReview)}
        onClose={() => setTargetReview(null)}
        title="Moderate review"
        description="Hidden or removed reviews are excluded from public display and rating aggregates."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setTargetReview(null)}
              disabled={moderateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={moderateMutation.isPending}
              onClick={handleModerateSubmit}
            >
              Save status
            </Button>
          </>
        }
      >
        <form onSubmit={handleModerateSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="mod-status">Moderation status</FieldLabel>
            <Select
              id="mod-status"
              value={moderationStatus}
              onChange={(e) => setModerationStatus(e.target.value)}
              className="mt-1.5"
            >
              <option value="hidden">Hidden (exclude from ratings)</option>
              <option value="removed">Removed (exclude from ratings)</option>
              <option value="flagged">Flagged (keep visible, mark for review)</option>
              <option value="visible">Visible (restore)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="mod-reason">Reason (optional)</FieldLabel>
            <Textarea
              id="mod-reason"
              rows={2}
              maxLength={300}
              placeholder="Note why this review was moderated"
              value={moderationReason}
              onChange={(e) => setModerationReason(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <FieldError>{modError}</FieldError>
        </form>
      </Dialog>
    </div>
  );
}
