import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Store } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Button } from '../../components/ui/Button.jsx';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from '../../components/ui/FormField.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import {
  DAY_SCHEDULE_ORDER,
  adminCanteenFormSchema,
  buildDefaultOpeningHours,
  isValidOptionalHttpsUrl,
  managerCanteenFormSchema,
} from './canteenSchemas.js';

function getFormDefaults(canteen) {
  return {
    name: canteen?.name || '',
    slug: canteen?.slug || '',
    description: canteen?.description || '',
    campusLocation: canteen?.campusLocation || '',
    campusZone: canteen?.campusZone || '',
    coverImageUrl: canteen?.coverImageMeta?.url ?? canteen?.coverImage ?? '',
    manualStatus: canteen?.manualStatus || 'auto',
    statusNote: canteen?.statusNote || '',
    openingHours: buildDefaultOpeningHours(canteen?.openingHours),
  };
}

function CanteenFormBody({ formId, isAdmin, canteen, onSubmit, onClose }) {
  const [serverError, setServerError] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);

  const schema = isAdmin ? adminCanteenFormSchema : managerCanteenFormSchema;
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: getFormDefaults(canteen),
  });

  const coverImageUrl = useWatch({ control: form.control, name: 'coverImageUrl' });
  const descriptionValue = useWatch({ control: form.control, name: 'description' }) || '';
  const openingHoursValues = useWatch({ control: form.control, name: 'openingHours' }) || [];
  const showPreview =
    Boolean(coverImageUrl?.trim()) && isValidOptionalHttpsUrl(coverImageUrl) && !previewFailed;

  function applyMondayToWeekdays(includeSaturday = true) {
    const current = form.getValues('openingHours');
    const monday = current[0];
    if (!monday) return;
    const next = current.map((entry) => {
      const isWeekday = entry.dayOfWeek >= 1 && entry.dayOfWeek <= (includeSaturday ? 6 : 5);
      if (!isWeekday) return entry;
      return {
        ...entry,
        openTime: monday.openTime,
        closeTime: monday.closeTime,
        isClosed: monday.isClosed,
      };
    });
    form.setValue('openingHours', next, { shouldDirty: true, shouldValidate: true });
  }

  async function handleFormSubmit(values) {
    setServerError('');
    try {
      const payload = {
        description: values.description,
        campusLocation: values.campusLocation,
        campusZone: values.campusZone,
        manualStatus: values.manualStatus,
        statusNote: values.statusNote,
        openingHours: values.openingHours,
        coverImage: {
          url: values.coverImageUrl || '',
          storageRef: canteen?.coverImageMeta?.storageRef || '',
        },
      };

      if (isAdmin) {
        payload.name = values.name;
        if (values.slug) payload.slug = values.slug;
      }

      await onSubmit(payload);
      onClose?.();
    } catch (err) {
      setServerError(getUserFriendlyErrorMessage(err, 'Unable to save canteen details.'));
    }
  }

  return (
    <form
      id={formId}
      onSubmit={form.handleSubmit(handleFormSubmit)}
      className="space-y-5"
      noValidate
    >
      {serverError && (
        <div
          role="alert"
          className="rounded-md border border-sold-out/30 bg-accent-tint px-3.5 py-2.5 text-sm text-sold-out"
        >
          {serverError}
        </div>
      )}

      {isAdmin && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="canteen-name">Canteen name</FieldLabel>
            <Input
              id="canteen-name"
              className="mt-1.5"
              placeholder="e.g. Banyan Courtyard Canteen"
              {...form.register('name')}
            />
            <FieldError>{form.formState.errors.name?.message}</FieldError>
          </div>

          <div>
            <FieldLabel htmlFor="canteen-slug">URL slug (optional)</FieldLabel>
            <Input
              id="canteen-slug"
              className="mt-1.5"
              placeholder="auto-generated-from-name"
              {...form.register('slug')}
            />
            <FieldHint>Lowercase letters, numbers, and hyphens only.</FieldHint>
            <FieldError>{form.formState.errors.slug?.message}</FieldError>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="canteen-location">Campus location</FieldLabel>
          <Input
            id="canteen-location"
            className="mt-1.5"
            placeholder="e.g. Central Lawn, Beside Main Library"
            {...form.register('campusLocation')}
          />
          <FieldError>{form.formState.errors.campusLocation?.message}</FieldError>
        </div>

        <div>
          <FieldLabel htmlFor="canteen-zone">Campus zone</FieldLabel>
          <Input
            id="canteen-zone"
            className="mt-1.5"
            placeholder="e.g. Central Campus"
            {...form.register('campusZone')}
          />
          <FieldError>{form.formState.errors.campusZone?.message}</FieldError>
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <FieldLabel htmlFor="canteen-description">Description</FieldLabel>
          <span className="text-xs text-ink-muted tabular-nums">{descriptionValue.length}/500</span>
        </div>
        <Textarea
          id="canteen-description"
          className="mt-1.5"
          rows={3}
          placeholder="Describe what this canteen is known for and seating notes."
          {...form.register('description')}
        />
        <FieldError>{form.formState.errors.description?.message}</FieldError>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <FieldLabel htmlFor="canteen-cover-url">Cover image URL</FieldLabel>
          <Input
            id="canteen-cover-url"
            type="url"
            className="mt-1.5"
            placeholder="https://..."
            {...form.register('coverImageUrl', {
              onChange: () => setPreviewFailed(false),
            })}
          />
          <FieldHint>Optional HTTPS image URL displayed on the directory and menu page.</FieldHint>
          <FieldError>{form.formState.errors.coverImageUrl?.message}</FieldError>
        </div>

        <div className="sm:col-span-4">
          <span className="block text-sm font-medium text-ink">Preview</span>
          <div className="mt-1.5 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-md border border-border bg-surface-subtle">
            {showPreview ? (
              <img
                src={coverImageUrl}
                alt="Cover preview"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Store className="h-6 w-6 text-ink-subtle" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="canteen-status">Availability status</FieldLabel>
          <Select id="canteen-status" className="mt-1.5" {...form.register('manualStatus')}>
            <option value="auto">Follow weekly schedule</option>
            <option value="open">Open now (override)</option>
            <option value="temporarily_closed">Temporarily closed</option>
          </Select>
        </div>

        <div>
          <FieldLabel htmlFor="canteen-status-note">Status note (optional)</FieldLabel>
          <Input
            id="canteen-status-note"
            className="mt-1.5"
            placeholder="e.g. Closed for maintenance until 3 PM"
            {...form.register('statusNote')}
          />
          <FieldError>{form.formState.errors.statusNote?.message}</FieldError>
        </div>
      </div>

      <fieldset className="rounded-lg border border-border bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <legend className="text-sm font-semibold text-ink">Weekly opening hours</legend>
          <button
            type="button"
            onClick={() => applyMondayToWeekdays(true)}
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            Copy Monday to Mon–Sat
          </button>
        </div>

        <div className="space-y-2.5">
          {DAY_SCHEDULE_ORDER.map((day, idx) => {
            const entry = openingHoursValues[idx];
            const isClosed = Boolean(entry?.isClosed);
            return (
              <div
                key={day.dayOfWeek}
                className="grid grid-cols-1 items-center gap-2 border-t border-border pt-2.5 first:border-t-0 first:pt-0 sm:grid-cols-12"
              >
                <div className="flex items-center justify-between sm:col-span-4 sm:justify-start sm:gap-3">
                  <span className="w-24 text-sm font-medium text-ink">{day.label}</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border-strong accent-primary"
                      {...form.register(`openingHours.${idx}.isClosed`)}
                    />
                    Closed
                  </label>
                </div>

                <div className="flex items-center gap-2 sm:col-span-8">
                  <Input
                    type="time"
                    aria-label={`${day.label} opening time`}
                    disabled={isClosed}
                    className="min-h-[38px] py-1 text-xs tabular-nums"
                    {...form.register(`openingHours.${idx}.openTime`)}
                  />
                  <span className="text-xs text-ink-muted" aria-hidden="true">
                    to
                  </span>
                  <Input
                    type="time"
                    aria-label={`${day.label} closing time`}
                    disabled={isClosed}
                    className="min-h-[38px] py-1 text-xs tabular-nums"
                    {...form.register(`openingHours.${idx}.closeTime`)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>
    </form>
  );
}

export function CanteenFormDialog({
  open,
  onClose,
  mode = 'create',
  isAdmin = false,
  canteen = null,
  onSubmit,
  isSubmitting = false,
}) {
  const title = mode === 'create' ? 'Add new canteen' : `Edit ${canteen?.name || 'canteen'}`;
  const description = isAdmin
    ? 'Manage canteen details, cover imagery, campus location, and opening hours.'
    : 'Update description, location, status, and weekly opening hours for your assigned canteen.';
  const formId = 'canteen-management-form';
  const formKey = `${mode}-${canteen?.id || 'new'}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {mode === 'create' ? 'Create canteen' : 'Save changes'}
          </Button>
        </>
      }
    >
      <CanteenFormBody
        key={formKey}
        formId={formId}
        isAdmin={isAdmin}
        canteen={canteen}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Dialog>
  );
}
