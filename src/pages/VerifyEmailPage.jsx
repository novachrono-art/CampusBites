import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  AuthLayout,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { verifyEmailFormSchema } from '../features/auth/authSchemas.js';
import { useCountdown } from '../features/auth/useCountdown.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

export function VerifyEmailPage() {
  const { verifyEmail, resendEmailVerification } = useAuth();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [verified, setVerified] = useState(false);
  const [resending, setResending] = useState(false);
  const cooldown = useCountdown(0);

  const form = useForm({
    resolver: zodResolver(verifyEmailFormSchema),
    defaultValues: { email: initialEmail, otp: '' },
  });

  async function handleVerify(values) {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const data = await verifyEmail({ email: values.email, otp: values.otp });
      setVerified(true);
      setStatusMessage(data?.message || 'Your email address has been verified.');
    } catch (err) {
      setErrorMessage(getUserFriendlyErrorMessage(err));
    }
  }

  async function handleResend() {
    const email = form.getValues('email')?.trim();
    if (!email) {
      setErrorMessage('Enter your email address to resend the verification code.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');
    setResending(true);
    try {
      const data = await resendEmailVerification({ email });
      cooldown.start(data?.cooldownSeconds ?? 60);
      setStatusMessage(
        data?.message || 'If an unverified account exists, a new 6-digit code was sent.'
      );
    } catch (err) {
      if (err?.code === 'RESEND_COOLDOWN' && err?.details?.[0]?.message) {
        cooldown.start(Number(err.details[0].message));
      }
      setErrorMessage(getUserFriendlyErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Enter the 6-digit verification code we sent to your inbox."
      footer={
        <Link to="/login" className="font-medium text-primary underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {verified ? (
        <div className="space-y-4">
          <FormAlert tone="success">{statusMessage}</FormAlert>
          <Link to="/login" className={PRIMARY_BUTTON_CLASS}>
            Continue to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit(handleVerify)} className="space-y-4" noValidate>
          {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
          {statusMessage && <FormAlert tone="success">{statusMessage}</FormAlert>}

          <div>
            <label htmlFor="verify-email" className="block text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="verify-email"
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
            <label htmlFor="verify-otp" className="block text-sm font-medium text-ink">
              6-digit verification code
            </label>
            <input
              id="verify-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className={`${INPUT_CLASS} tracking-[0.25em] tabular-nums`}
              {...form.register('otp')}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Codes expire after 10 minutes. Check your spam folder if you do not see the email.
            </p>
            {form.formState.errors.otp && (
              <p className="mt-1 text-xs text-sold-out">{form.formState.errors.otp.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className={PRIMARY_BUTTON_CLASS}
          >
            {form.formState.isSubmitting ? 'Verifying...' : 'Verify email'}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown.isActive}
            className={`${SECONDARY_BUTTON_CLASS} w-full`}
          >
            {cooldown.isActive
              ? `Resend code in ${cooldown.secondsLeft}s`
              : resending
                ? 'Sending code...'
                : 'Resend verification code'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
