import { describe, expect, it } from 'vitest';
import { authSearchSchema, confirmationRedirect, authErrorMessage, recoveryRedirect, newPasswordError } from '@/features/account/auth-flow';

describe('Account confirmation', () => {
  it('returns confirmation links to the same site public sign-in page', () => {
    expect(confirmationRedirect('https://pixel-perfect-echo-0927.lovable.app')).toBe('https://pixel-perfect-echo-0927.lovable.app/auth?mode=login');
  });
  it('allows redirects to sign-in without mandatory search parameters', () => {
    expect(authSearchSchema.parse({})).toEqual({ mode: 'login' });
  });
  it('does not treat an unconfirmed account as signed in', () => {
    expect(authErrorMessage({ code: 'email_not_confirmed' })).toContain('Confirma o teu email antes de entrar');
  });
});

describe('Password recovery', () => {
  it('sends recovery links to the same-origin public reset page', () => {
    expect(recoveryRedirect('https://pixel-perfect-echo-0927.lovable.app')).toBe('https://pixel-perfect-echo-0927.lovable.app/reset-password');
  });
  it('allows requesting a recovery email independently from login', () => {
    expect(authSearchSchema.parse({ mode: 'recovery' })).toEqual({ mode: 'recovery' });
  });
  it('requires at least eight characters for a new password', () => {
    expect(newPasswordError('1234567', '1234567')).not.toBe('');
    expect(newPasswordError('12345678', '12345678')).toBe('');
  });
  it('requires matching new passwords', () => {
    expect(newPasswordError('12345678', '87654321')).not.toBe('');
  });
});