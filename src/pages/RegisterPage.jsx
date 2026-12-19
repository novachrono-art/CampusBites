import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  AuthLayout,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { registerEmailFormSchema } from '../features/auth/authSchemas.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

export function RegisterPage() {
  const { isAuthenticated, registerWithEmail } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');
  const [successEmail, setSuccessEmail] = useState('');

  const form = useForm({
    resolver: zodResolver(registerEmailFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  if (isAuthenticated) {
    return <Navigate to="/account" replace />;
  }

  async function handleEmailRegister(values) {
    setErrorMessage('');
    try {
      await registerWithEmail({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      setSuccessEmail(values.email);
      form.reset();
    } catch (err) {
      setErrorMessage(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Create account"
      subtitle="Join CampusBites with your email address to save favourites and rate dishes."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      {successEmail ? (
        <div className="space-y-4">
          <FormAlert tone="success">
            Account created for <span className="font-medium">{successEmail}</span>. Check your
            inbox for a 6-digit verification code before signing in.
          </FormAlert>
          <Link
            to={`/verify-email?email=${encodeURIComponent(successEmail)}`}
            className={PRIMARY_BUTTON_CLASS}
          >
            Enter verification code
          </Link>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit(handleEmailRegister)} className="space-y-4" noValidate>
          {errorMessage && <FormAlert>{errorMessage}</FormAlert>}

          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-ink">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              className={INPUT_CLASS}
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-xs text-sold-out">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="reg-email"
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

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-ink">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={INPUT_CLASS}
              {...form.register('password')}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Include at least one letter and one number.
            </p>
            {form.formState.errors.password && (
              <p className="mt-1 text-xs text-sold-out">{form.formState.errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-ink">
              Confirm password
            </label>
            <input
              id="reg-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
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
            {form.formState.isSubmitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
