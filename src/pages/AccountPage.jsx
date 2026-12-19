import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, LogOut, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext.jsx';
import {
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '../features/auth/AuthLayout.jsx';
import { changePasswordFormSchema, profileFormSchema } from '../features/auth/authSchemas.js';
import { getUserFriendlyErrorMessage } from '../lib/apiClient.js';

const ROLE_LABELS = {
  student: 'Student',
  canteen_manager: 'Canteen manager',
  admin: 'Administrator',
};

export function AccountPage() {
  const { user, updateProfile, changePassword, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  const [profileNotice, setProfileNotice] = useState(null);
  const [passwordNotice, setPasswordNotice] = useState(null);
  const [sessionBusy, setSessionBusy] = useState(false);

  const profileForm = useForm({
    resolver: zodResolver(profileFormSchema),
    values: {
      name: user?.name || '',
      preferredDiet: user?.preferredDiet || 'all',
      phone: user?.phone || '',
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  async function handleSaveProfile(values) {
    setProfileNotice(null);
    try {
      await updateProfile(values);
      setProfileNotice({ tone: 'success', text: 'Profile updated.' });
    } catch (err) {
      setProfileNotice({ tone: 'error', text: getUserFriendlyErrorMessage(err) });
    }
  }

  async function handleChangePassword(values) {
    setPasswordNotice(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      navigate('/login', { replace: true });
    } catch (err) {
      setPasswordNotice({ tone: 'error', text: getUserFriendlyErrorMessage(err) });
    }
  }

  async function handleLogout() {
    setSessionBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setSessionBusy(false);
    }
  }

  async function handleLogoutAll() {
    setSessionBusy(true);
    try {
      await logoutAll();
      navigate('/login', { replace: true });
    } finally {
      setSessionBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Account</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Manage your profile, preferences, and active sessions.
        </p>
      </div>

      {user?.role === 'admin' && (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Admin console</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Platform analytics, user roles and suspensions, moderation, and audit history.
              </p>
            </div>
          </div>
          <Link to="/admin" className={`${PRIMARY_BUTTON_CLASS} w-fit shrink-0 px-4`}>
            Open admin console
          </Link>
        </section>
      )}

      {(user?.role === 'admin' || user?.role === 'canteen_manager') && (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Store className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Canteen management</h2>
              <p className="mt-1 text-sm text-ink-muted">
                {user.role === 'admin'
                  ? 'Create, edit, archive, and assign managers across campus canteens.'
                  : 'Update opening hours, location, and details for your assigned canteens.'}
              </p>
            </div>
          </div>
          <Link to="/manage/canteens" className={`${SECONDARY_BUTTON_CLASS} w-fit shrink-0 px-4`}>
            Manage canteens
          </Link>
        </section>
      )}

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-semibold text-ink">Profile details</h2>

        <dl className="mt-4 grid grid-cols-1 gap-3 border-b border-border pb-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">Role</dt>
            <dd className="mt-0.5 font-medium text-ink">{ROLE_LABELS[user?.role] || 'Student'}</dd>
          </div>

          {user?.email && (
            <div>
              <dt className="text-xs text-ink-muted">Email</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-ink">
                <span className="truncate">{user.email}</span>
                {user.isEmailVerified && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-veg" aria-label="Verified" />
                )}
              </dd>
            </div>
          )}

          {user?.phone && (
            <div>
              <dt className="text-xs text-ink-muted">Mobile number</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">{user.phone}</dd>
            </div>
          )}
        </dl>

        <form
          onSubmit={profileForm.handleSubmit(handleSaveProfile)}
          className="mt-5 space-y-4"
          noValidate
        >
          {profileNotice && <FormAlert tone={profileNotice.tone}>{profileNotice.text}</FormAlert>}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-name" className="block text-sm font-medium text-ink">
                Full name
              </label>
              <input
                id="account-name"
                type="text"
                className={INPUT_CLASS}
                {...profileForm.register('name')}
              />
              {profileForm.formState.errors.name && (
                <p className="mt-1 text-xs text-sold-out">
                  {profileForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="account-diet" className="block text-sm font-medium text-ink">
                Dietary preference
              </label>
              <select
                id="account-diet"
                className={INPUT_CLASS}
                {...profileForm.register('preferredDiet')}
              >
                <option value="all">No preference</option>
                <option value="veg">Vegetarian</option>
                <option value="egg">Eggetarian</option>
                <option value="non_veg">Non-vegetarian</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="account-phone" className="block text-sm font-medium text-ink">
              Mobile number <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="account-phone"
              type="tel"
              autoComplete="tel"
              placeholder="+919876543210"
              className={INPUT_CLASS}
              {...profileForm.register('phone')}
            />
            {profileForm.formState.errors.phone && (
              <p className="mt-1 text-xs text-sold-out">
                {profileForm.formState.errors.phone.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={profileForm.formState.isSubmitting}
            className={`${PRIMARY_BUTTON_CLASS} sm:w-auto sm:px-6`}
          >
            {profileForm.formState.isSubmitting ? 'Saving...' : 'Save changes'}
          </button>
        </form>
      </section>

      {user?.email && (
        <section className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-ink">Change password</h2>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Changing your password will sign you out on all devices.
          </p>

          <form
            onSubmit={passwordForm.handleSubmit(handleChangePassword)}
            className="mt-5 space-y-4"
            noValidate
          >
            {passwordNotice && (
              <FormAlert tone={passwordNotice.tone}>{passwordNotice.text}</FormAlert>
            )}

            <div>
              <label htmlFor="current-password" className="block text-sm font-medium text-ink">
                Current password
              </label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                className={INPUT_CLASS}
                {...passwordForm.register('currentPassword')}
              />
              {passwordForm.formState.errors.currentPassword && (
                <p className="mt-1 text-xs text-sold-out">
                  {passwordForm.formState.errors.currentPassword.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-ink">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  className={INPUT_CLASS}
                  {...passwordForm.register('newPassword')}
                />
                {passwordForm.formState.errors.newPassword && (
                  <p className="mt-1 text-xs text-sold-out">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="block text-sm font-medium text-ink"
                >
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  className={INPUT_CLASS}
                  {...passwordForm.register('confirmPassword')}
                />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="mt-1 text-xs text-sold-out">
                    {passwordForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={passwordForm.formState.isSubmitting}
              className={`${SECONDARY_BUTTON_CLASS} sm:w-auto sm:px-6`}
            >
              {passwordForm.formState.isSubmitting ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-semibold text-ink">Sessions</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Sign out from this browser or revoke every active session across your devices.
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={sessionBusy}
            onClick={handleLogout}
            className={`${SECONDARY_BUTTON_CLASS} gap-2`}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>

          <button
            type="button"
            disabled={sessionBusy}
            onClick={handleLogoutAll}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-sold-out/30 bg-surface px-4 py-2.5 text-sm font-medium text-sold-out transition-colors hover:bg-accent-tint disabled:cursor-not-allowed disabled:opacity-60"
          >
            Sign out from all devices
          </button>
        </div>
      </section>
    </div>
  );
}
