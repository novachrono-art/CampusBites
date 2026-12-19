import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AuthLayout,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { forgotPasswordFormSchema } from '../features/auth/authSchemas.js';
import { apiClient, getUserFriendlyErrorMessage } from '../lib/apiClient.js';

export function ForgotPasswordPage() {
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const form = useForm({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: { email: '' },
  });

  async function handleSubmit(values) {
    setErrorMessage('');
    setSubmittedMessage('');
    try {
      const response = await apiClient.post('/auth/forgot-password', { email: values.email });
      setSubmittedMessage(
        response?.data?.message ||
          'If an account matches that email, a password reset link has been sent.'
      );
      form.reset();
    } catch (err) {
      setErrorMessage(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Enter your email address and we will send you a link to set a new password."
      footer={
        <Link to="/login" className="font-medium text-primary underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {submittedMessage ? (
        <div className="space-y-4">
          <FormAlert tone="success">{submittedMessage}</FormAlert>
          <Link to="/login" className={PRIMARY_BUTTON_CLASS}>
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4" noValidate>
          {errorMessage && <FormAlert>{errorMessage}</FormAlert>}

          <div>
            <label htmlFor="forgot-email" className="block text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              className={INPUT_CLASS}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="mt-1 text-xs text-sold-out">{form.formState.errors.email.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className={PRIMARY_BUTTON_CLASS}
          >
            {form.formState.isSubmitting ? 'Sending link...' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
