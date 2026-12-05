'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { authApi, getApiErrorMessage } from '../../../app/lib/authApi';

type FormValues = { currentPassword: string; newPassword: string; confirmPassword: string };

export function ChangePassword() {
  const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting } } = useForm<FormValues>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const submit = async (values: FormValues) => {
    setError(''); setMessage('');
    try {
      await authApi.post('/api/change-password', values, { requireAuth: true });
      reset(); setMessage('Password updated successfully.');
    } catch (requestError) { setError(getApiErrorMessage(requestError)); }
  };
  return (
    <section className="profile-panel" aria-labelledby="change-password-title">
      <div className="profile-panel-heading">
        <div>
          <p className="catalog-eyebrow">ACCOUNT SECURITY</p>
          <h2 id="change-password-title">Change password</h2>
        </div>
      </div>
      <form className="max-w-md mx-auto space-y-6" onSubmit={handleSubmit(submit)}>
        <label>Current password<input type="password" {...register('currentPassword', { required: 'Current password is required.' })} />{errors.currentPassword && <small className="auth-error">{errors.currentPassword.message}</small>}</label>
        <label>New password<input type="password" {...register('newPassword', { required: 'New password is required.', minLength: { value: 8, message: 'Use at least 8 characters.' }, pattern: { value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, message: 'Include a lowercase letter, uppercase letter and number.' } })} />{errors.newPassword && <small className="auth-error">{errors.newPassword.message}</small>}</label>
        <label>Confirm password<input type="password" {...register('confirmPassword', { required: 'Confirm your password.', validate: (value) => value === watch('newPassword') || 'Passwords do not match.' })} />{errors.confirmPassword && <small className="auth-error">{errors.confirmPassword.message}</small>}</label>
        <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Updating…' : 'Update password'}</button>
        {message && <p className="profile-success" role="status">{message}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
