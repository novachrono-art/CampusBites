import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Trash2, Upload, UtensilsCrossed } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Button } from '../../components/ui/Button.jsx';
import {
  DietaryMark,
  FieldError,
  FieldHint,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from '../../components/ui/FormField.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import { useDeleteDishImage, useUploadDishImage } from './dishApi.js';
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  dishFormSchema,
  inrStringToPaise,
  isValidOptionalHttpsUrl,
  paiseToInrInput,
} from './dishSchemas.js';

function getDishFormDefaults(dish, categories) {
  return {
    name: dish?.name || '',
    slug: dish?.slug || '',
    canonicalKey: dish?.canonicalKey || '',
    categoryId: dish?.categoryId || categories?.[0]?.id || '',
    description: dish?.description || '',
    priceInr: dish?.pricePaise ? paiseToInrInput(dish.pricePaise) : '',
    portionLabel: dish?.portionLabel || '',
    dietaryType: dish?.dietaryType || 'veg',
    availability: dish?.availability || 'available',
    tagsText: Array.isArray(dish?.tags) ? dish.tags.join(', ') : '',
    imageUrl: dish?.imageUrl || '',
  };
}

function DishFormBody({ formId, canteenId, dish, categories, onSubmit, onClose }) {
  const fileInputRef = useRef(null);
  const [storageRef, setStorageRef] = useState(dish?.storageRef || '');
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);

  const uploadMutation = useUploadDishImage();
  const deleteImageMutation = useDeleteDishImage();

  const form = useForm({
    resolver: zodResolver(dishFormSchema),
    defaultValues: getDishFormDefaults(dish, categories),
  });

  const imageUrl = useWatch({ control: form.control, name: 'imageUrl' });
  const priceInr = useWatch({ control: form.control, name: 'priceInr' });
  const descriptionValue = useWatch({ control: form.control, name: 'description' }) || '';
  const dietaryType = useWatch({ control: form.control, name: 'dietaryType' });

  const previewPaise =
    priceInr && /^\d+(?:\.\d{1,2})?$/.test(priceInr.trim()) ? inrStringToPaise(priceInr) : null;
  const showPreview =
    Boolean(imageUrl?.trim()) && isValidOptionalHttpsUrl(imageUrl) && !previewFailed;

  async function handleFileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError('');

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setUploadError('Please choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setUploadError('Image file must be 5 MB or smaller.');
      return;
    }

    try {
      const result = await uploadMutation.mutateAsync({ canteenId, file });
      form.setValue('imageUrl', result.optimisedUrl || result.imageUrl, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setStorageRef(result.storageRef || '');
      setPreviewFailed(false);
    } catch (err) {
      setUploadError(getUserFriendlyErrorMessage(err, 'Unable to upload image.'));
    }
  }

  async function handleRemoveImage() {
    setUploadError('');
    if (storageRef && storageRef !== dish?.storageRef) {
      // Remove freshly uploaded, unsaved Cloudinary image right away.
      try {
        await deleteImageMutation.mutateAsync({ canteenId, storageRef });
      } catch (err) {
        setUploadError(getUserFriendlyErrorMessage(err, 'Could not remove uploaded image.'));
        return;
      }
    }
    form.setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
    setStorageRef('');
    setPreviewFailed(false);
  }

  async function handleFormSubmit(values) {
    setServerError('');
    const pricePaise = inrStringToPaise(values.priceInr);
    const tags = values.tagsText
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);

    const payload = {
      name: values.name,
      categoryId: values.categoryId,
      description: values.description,
      pricePaise,
      portionLabel: values.portionLabel,
      dietaryType: values.dietaryType,
      availability: values.availability,
      tags,
      imageUrl: values.imageUrl || '',
      storageRef: storageRef || '',
      canonicalKey: values.canonicalKey || '',
    };
    if (values.slug) payload.slug = values.slug;

    try {
      await onSubmit(payload);
      onClose?.();
    } catch (err) {
      setServerError(getUserFriendlyErrorMessage(err, 'Unable to save dish.'));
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="dish-name">Dish name</FieldLabel>
          <Input
            id="dish-name"
            className="mt-1.5"
            placeholder="e.g. Masala Dosa"
            {...form.register('name')}
          />
          <FieldError>{form.formState.errors.name?.message}</FieldError>
        </div>

        <div>
          <FieldLabel htmlFor="dish-category">Category</FieldLabel>
          <Select id="dish-category" className="mt-1.5" {...form.register('categoryId')}>
            <option value="">Select category</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
          <FieldError>{form.formState.errors.categoryId?.message}</FieldError>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <FieldLabel htmlFor="dish-price">Price (₹ INR)</FieldLabel>
          <Input
            id="dish-price"
            type="text"
            inputMode="decimal"
            className="mt-1.5 tabular-nums"
            placeholder="60"
            {...form.register('priceInr')}
          />
          {previewPaise !== null && Number.isInteger(previewPaise) && previewPaise >= 100 && (
            <FieldHint>Stored precisely as {previewPaise} paise</FieldHint>
          )}
          <FieldError>{form.formState.errors.priceInr?.message}</FieldError>
        </div>

        <div>
          <FieldLabel htmlFor="dish-portion">Portion label</FieldLabel>
          <Input
            id="dish-portion"
            className="mt-1.5"
            placeholder="e.g. 1 Regular Plate"
            {...form.register('portionLabel')}
          />
          <FieldError>{form.formState.errors.portionLabel?.message}</FieldError>
        </div>

        <div>
          <FieldLabel htmlFor="dish-availability">Availability</FieldLabel>
          <Select id="dish-availability" className="mt-1.5" {...form.register('availability')}>
            <option value="available">Available</option>
            <option value="sold_out">Sold out</option>
            <option value="seasonal">Seasonal</option>
          </Select>
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink">Dietary classification</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            { value: 'veg', label: 'Vegetarian' },
            { value: 'egg', label: 'Contains egg' },
            { value: 'non_veg', label: 'Non-vegetarian' },
          ].map((option) => {
            const active = dietaryType === option.value;
            return (
              <label
                key={option.value}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md border px-3.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-primary bg-surface-subtle text-ink'
                    : 'border-border-strong bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <input
                  type="radio"
                  value={option.value}
                  className="sr-only"
                  {...form.register('dietaryType')}
                />
                <DietaryMark type={option.value} />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <div className="flex items-baseline justify-between">
          <FieldLabel htmlFor="dish-description">Description</FieldLabel>
          <span className="text-xs text-ink-muted tabular-nums">{descriptionValue.length}/600</span>
        </div>
        <Textarea
          id="dish-description"
          className="mt-1.5"
          rows={3}
          placeholder="Briefly describe ingredients, accompaniments, or spice level."
          {...form.register('description')}
        />
        <FieldError>{form.formState.errors.description?.message}</FieldError>
      </div>

      <div className="rounded-lg border border-border bg-canvas p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-md border border-border bg-surface-subtle sm:w-40">
            {showPreview ? (
              <img
                src={imageUrl}
                alt="Dish preview"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center text-ink-subtle">
                <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
                <span className="mt-1 text-[11px]">No photo</span>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelected}
                className="sr-only"
                aria-label="Upload dish photograph"
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={uploadMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {imageUrl ? 'Replace photo' : 'Upload photo'}
              </Button>

              {imageUrl && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={deleteImageMutation.isPending}
                  onClick={handleRemoveImage}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              )}
            </div>

            <FieldHint>JPEG, PNG, or WebP up to 5 MB. Optimised automatically on upload.</FieldHint>
            {uploadError && <FieldError>{uploadError}</FieldError>}

            <div>
              <FieldLabel htmlFor="dish-image-url" className="text-xs text-ink-muted">
                Or paste HTTPS image URL
              </FieldLabel>
              <Input
                id="dish-image-url"
                type="url"
                className="mt-1 min-h-[38px] py-1 text-xs"
                placeholder="https://..."
                {...form.register('imageUrl', {
                  onChange: () => {
                    setPreviewFailed(false);
                    setStorageRef('');
                  },
                })}
              />
              <FieldError>{form.formState.errors.imageUrl?.message}</FieldError>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="dish-tags">Tags (comma-separated)</FieldLabel>
          <Input
            id="dish-tags"
            className="mt-1.5"
            placeholder="breakfast, crispy, spicy"
            {...form.register('tagsText')}
          />
          <FieldHint>Up to 8 short search keywords.</FieldHint>
        </div>

        <div>
          <FieldLabel htmlFor="dish-canonical-key">Comparison key (optional)</FieldLabel>
          <Input
            id="dish-canonical-key"
            className="mt-1.5"
            placeholder="e.g. masala-dosa"
            {...form.register('canonicalKey')}
          />
          <FieldHint>Groups similar dishes across canteens for price comparison.</FieldHint>
          <FieldError>{form.formState.errors.canonicalKey?.message}</FieldError>
        </div>
      </div>
    </form>
  );
}

export function DishFormDialog({
  open,
  onClose,
  mode = 'create',
  canteenId,
  dish = null,
  categories = [],
  onSubmit,
  isSubmitting = false,
}) {
  const formId = 'dish-management-form';
  const formKey = `${mode}-${dish?.id || 'new'}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Add dish' : `Edit ${dish?.name || 'dish'}`}
      description="Manage pricing, dietary classification, availability, description, and photography."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {mode === 'create' ? 'Add dish' : 'Save changes'}
          </Button>
        </>
      }
    >
      <DishFormBody
        key={formKey}
        formId={formId}
        canteenId={canteenId}
        dish={dish}
        categories={categories}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Dialog>
  );
}
