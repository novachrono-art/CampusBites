import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { FieldError, FieldLabel, Textarea } from '../../components/ui/FormField.jsx';
import { StarRatingInput } from '../../components/ui/StarRating.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import { reviewFormSchema } from './reviewSchemas.js';
import { useCreateReview, useDeleteReview, useUpdateReview } from './reviewApi.js';

export function ReviewForm({ dishId, dishName, user, existingReview, isPreview = false }) {
  const { showToast } = useToast();
  const createMutation = useCreateReview(dishId);
  const updateMutation = useUpdateReview(dishId);
  const deleteMutation = useDeleteReview(dishId);

  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');

  if (isPreview) {
    return (
      <div className="rounded-lg border border-border bg-canvas p-4 text-sm text-ink-muted">
        Connect the live database to submit, edit, or delete student ratings and written reviews.
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ink">Have you tried {dishName}?</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Sign in with a verified student account to rate and review this dish.
          </p>
        </div>
        <Link
          to="/login"
          className="inline-flex min-h-[40px] w-fit shrink-0 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          Sign in to review
        </Link>
      </div>
    );
  }

  if (user.role !== 'student') {
    return (
      <div className="rounded-lg border border-border bg-canvas p-4 text-sm text-ink-muted">
        Ratings and written reviews are restricted to verified student accounts.
      </div>
    );
  }

  if (!user.isEmailVerified) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-accent-tint/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ink">Verify your email to submit reviews</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Only verified student accounts can rate and review dishes.
          </p>
        </div>
        <Link
          to={`/verify-email?email=${encodeURIComponent(user.email || '')}`}
          className="inline-flex min-h-[40px] w-fit shrink-0 items-center justify-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
        >
          Verify email
        </Link>
      </div>
    );
  }

  if (existingReview && !isEditing) {
    const isModerated =
      existingReview.moderationStatus === 'hidden' ||
      existingReview.moderationStatus === 'removed';

    return (
      <div className="rounded-lg border border-border bg-canvas p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink">Your review</p>
            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
              You rated this {existingReview.rating}/5
              {existingReview.isEdited ? ' · Edited' : ''}
            </p>
            {isModerated && (
              <p className="mt-1 text-xs font-medium text-sold-out">
                This review has been moderated by an administrator and is hidden from public view.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isModerated && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRating(Number(existingReview.rating) || 0);
                  setComment(existingReview.comment || '');
                  setFormError('');
                  setFieldErrors({});
                  setIsEditing(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="text-sold-out hover:bg-accent-tint"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          </div>
        </div>

        {existingReview.comment && (
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink">
            {existingReview.comment}
          </p>
        )}

        <Dialog
          open={confirmDeleteOpen}
          onClose={() => setConfirmDeleteOpen(false)}
          title="Delete your review?"
          description="This will remove your rating and review and recalculate the dish average."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                onClick={async () => {
                  try {
                    await deleteMutation.mutateAsync(existingReview.id);
                    setRating(0);
                    setComment('');
                    setIsEditing(false);
                    setConfirmDeleteOpen(false);
                    showToast({ tone: 'success', message: 'Your review has been deleted.' });
                  } catch (err) {
                    showToast({ tone: 'error', message: getUserFriendlyErrorMessage(err) });
                  }
                }}
              >
                Delete review
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink-muted">
            You can submit a new rating and review for {dishName} later if you change your mind.
          </p>
        </Dialog>
      </div>
    );
  }

  const isBusy = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const parsed = reviewFormSchema.safeParse({ rating, comment });
    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] || 'form';
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    try {
      if (existingReview && isEditing) {
        await updateMutation.mutateAsync({
          reviewId: existingReview.id,
          body: { rating: parsed.data.rating, comment: parsed.data.comment },
        });
        setIsEditing(false);
        showToast({ tone: 'success', message: 'Review updated.' });
      } else {
        await createMutation.mutateAsync({
          rating: parsed.data.rating,
          comment: parsed.data.comment,
        });
        setRating(0);
        setComment('');
        showToast({ tone: 'success', message: 'Thanks for rating this dish.' });
      }
    } catch (err) {
      setFormError(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border bg-canvas p-4 sm:p-5"
      noValidate
    >
      <div>
        <StarRatingInput
          label={existingReview ? 'Update your rating' : 'Rate this dish'}
          value={rating}
          onChange={(val) => {
            setRating(val);
            if (fieldErrors.rating) setFieldErrors((prev) => ({ ...prev, rating: undefined }));
          }}
          disabled={isBusy}
        />
        <FieldError>{fieldErrors.rating}</FieldError>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={`review-comment-${dishId}`}>
            Written review <span className="font-normal text-ink-muted">(optional)</span>
          </FieldLabel>
          <span className="text-xs text-ink-subtle tabular-nums">{comment.length}/1000</span>
        </div>
        <Textarea
          id={`review-comment-${dishId}`}
          rows={3}
          maxLength={1000}
          placeholder="Share how it tasted, portion size, or value for money..."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          disabled={isBusy}
          className="mt-1.5"
        />
        <FieldError>{fieldErrors.comment}</FieldError>
      </div>

      {formError && (
        <p role="alert" className="text-sm font-medium text-sold-out">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" loading={isBusy}>
          {existingReview ? 'Save changes' : 'Submit review'}
        </Button>
        {isEditing && (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => {
              setIsEditing(false);
              setFormError('');
              setFieldErrors({});
            }}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
