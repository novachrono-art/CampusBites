import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Plus, RotateCcw } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { FieldError, FieldLabel, Input } from '../../components/ui/FormField.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { getUserFriendlyErrorMessage } from '../../lib/apiClient.js';
import { useAdminCategories, useCreateCategory, useUpdateCategory } from './dishApi.js';
import { categoryFormSchema } from './dishSchemas.js';

export function ManageCategoriesDialog({ open, onClose }) {
  const { showToast } = useToast();
  const [serverError, setServerError] = useState('');
  const categoriesQuery = useAdminCategories({ enabled: open });
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();

  const form = useForm({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: '', description: '', displayOrder: 0 },
  });

  async function handleCreate(values) {
    setServerError('');
    try {
      await createMutation.mutateAsync(values);
      form.reset({ name: '', description: '', displayOrder: 0 });
      showToast(`Category "${values.name}" added.`);
    } catch (err) {
      setServerError(getUserFriendlyErrorMessage(err, 'Unable to create category.'));
    }
  }

  async function handleToggleActive(category) {
    try {
      await updateMutation.mutateAsync({
        categoryId: category.id,
        body: { isActive: !category.isActive },
      });
      showToast(
        category.isActive ? `"${category.name}" archived.` : `"${category.name}" restored.`
      );
    } catch (err) {
      showToast(getUserFriendlyErrorMessage(err, 'Unable to update category.'), 'error');
    }
  }

  const categories = categoriesQuery.data || [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Food categories"
      description="Organise menu sections across all university canteens."
      maxWidthClass="max-w-lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-6">
        <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-3" noValidate>
          <h3 className="text-sm font-semibold text-ink">Add category</h3>
          {serverError && (
            <p role="alert" className="rounded-md bg-accent-tint px-3 py-2 text-xs text-sold-out">
              {serverError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <FieldLabel htmlFor="new-category-name" className="text-xs">
                Category name
              </FieldLabel>
              <Input
                id="new-category-name"
                className="mt-1 min-h-[40px]"
                placeholder="e.g. South Indian"
                {...form.register('name')}
              />
              <FieldError>{form.formState.errors.name?.message}</FieldError>
            </div>
            <div className="sm:col-span-4">
              <FieldLabel htmlFor="new-category-order" className="text-xs">
                Order
              </FieldLabel>
              <Input
                id="new-category-order"
                type="number"
                className="mt-1 min-h-[40px] tabular-nums"
                {...form.register('displayOrder')}
              />
              <FieldError>{form.formState.errors.displayOrder?.message}</FieldError>
            </div>
          </div>

          <Button type="submit" size="sm" loading={createMutation.isPending}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add category
          </Button>
        </form>

        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-ink">Existing ({categories.length})</h3>
          {categoriesQuery.isLoading ? (
            <p className="text-sm text-ink-muted">Loading categories...</p>
          ) : categoriesQuery.isError ? (
            <p role="alert" className="rounded-md bg-accent-tint px-3 py-2 text-xs text-sold-out">
              {getUserFriendlyErrorMessage(categoriesQuery.error, 'Unable to load categories.')}
            </p>
          ) : categories.length === 0 ? (
            <p className="text-sm text-ink-muted">No categories created yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface">
              {categories.map((cat) => (
                <li key={cat.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-medium ${
                        cat.isActive ? 'text-ink' : 'text-ink-muted line-through'
                      }`}
                    >
                      {cat.name}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Order {cat.displayOrder} · {cat.slug}
                    </p>
                  </div>
                  <Button
                    variant={cat.isActive ? 'danger' : 'secondary'}
                    size="sm"
                    disabled={updateMutation.isPending}
                    onClick={() => handleToggleActive(cat)}
                  >
                    {cat.isActive ? (
                      <>
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        Archive
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore
                      </>
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
