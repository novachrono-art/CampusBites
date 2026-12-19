import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  AuthLayout,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { loginEmailFormSchema } from '../features/auth/authSchemas.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

export function LoginPage() {
  const { isAuthenticated, loginWithEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [errorMessage, setErrorMessage] = useState('');
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState('');

  const redirectTo = location.state?.from || '/account';

  const form = useForm({
    resolver: zodResolver(loginEmailFormSchema),
    defaultValues: { email: '', password: '' },
  });

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleEmailLogin(values) {
    setErrorMessage('');
    setNeedsVerificationEmail('');
    try {
      await loginWithEmail(values);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err?.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerificationEmail(values.email);
      }
      setErrorMessage(getUserFriendlyErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Access your CampusBites account with your email and password."
      footer={
        <>
          New to CampusBites?{' '}
          <Link to="/register" className="font-medium text-primary underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={form.handleSubmit(handleEmailLogin)} className="space-y-4" noValidate>
        {errorMessage && (
          <FormAlert>
            <p>{errorMessage}</p>
            {needsVerificationEmail && (
              <Link
                to={`/verify-email?email=${encodeURIComponent(needsVerificationEmail)}`}
                className="mt-1.5 inline-block font-medium underline underline-offset-2"
              >
                Verify your email address
              </Link>
            )}
          </FormAlert>
        )}

        <div>
          <label htmlFor="login-email" className="block text-sm font-medium text-ink">
            Email address
          </label>
          <input
            id="login-email"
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
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm font-medium text-ink">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            className={INPUT_CLASS}
            {...form.register('password')}
          />
          {form.formState.errors.password && (
            <p className="mt-1 text-xs text-sold-out">{form.formState.errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={form.formState.isSubmitting}
          className={PRIMARY_BUTTON_CLASS}
        >
          {form.formState.isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
