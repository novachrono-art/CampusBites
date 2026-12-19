import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AuthLayout,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { resetPasswordFormSchema } from '../features/auth/authSchemas.js';
import { apiClient, getUserFriendlyErrorMessage } from '../lib/apiClient.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const [errorMessage, setErrorMessage] = useState('');
  const [completedMessage, setCompletedMessage] = useState('');

  const form = useForm({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { token: initialToken, newPassword: '', confirmPassword: '' },
  });

  async function handleSubmit(values) {
    setErrorMessage('');
    try {
      const response = await apiClient.post('/auth/reset-password', {
        token: values.token,
        newPassword: values.newPassword,
      });
      setCompletedMessage(
        response?.data?.message ||
          'Your password has been updated. Please sign in with your new password.'
      );
      form.reset();
    } catch (err) {
      setErrorMessage(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Updating your password signs you out on other devices for security."
      footer={
        <Link to="/login" className="font-medium text-primary underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {completedMessage ? (
        <div className="space-y-4">
          <FormAlert tone="success">{completedMessage}</FormAlert>
          <Link to="/login" className={PRIMARY_BUTTON_CLASS}>
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4" noValidate>
          {errorMessage && <FormAlert>{errorMessage}</FormAlert>}

          {!initialToken && (
            <div>
              <label htmlFor="reset-token" className="block text-sm font-medium text-ink">
                Reset token
              </label>
              <input
                id="reset-token"
                type="text"
                placeholder="Paste the token from your reset email"
                className={INPUT_CLASS}
                {...form.register('token')}
              />
              {form.formState.errors.token && (
                <p className="mt-1 text-xs text-sold-out">{form.formState.errors.token.message}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="reset-password" className="block text-sm font-medium text-ink">
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={INPUT_CLASS}
              {...form.register('newPassword')}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Include at least one letter and one number.
            </p>
            {form.formState.errors.newPassword && (
              <p className="mt-1 text-xs text-sold-out">
                {form.formState.errors.newPassword.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reset-confirm-password" className="block text-sm font-medium text-ink">
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              className={INPUT_CLASS}
              {...form.register('confirmPassword')}
            />
            {form.formState.errors.confirmPassword && (
              <p className="mt-1 text-xs text-sold-out">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className={PRIMARY_BUTTON_CLASS}
          >
            {form.formState.isSubmitting ? 'Updating password...' : 'Update password'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
