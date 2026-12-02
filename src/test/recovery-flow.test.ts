import { describe, it, expect, vi } from 'vitest';
import { validateRecovery } from '@/features/account/recovery-flow';

function auth(userId: string | null) {
  return {
    getUser: vi.fn(async () => ({ data: { user: userId ? { id: userId } : null }, error: null })),
    exchangeCodeForSession: vi.fn(async (_code: string) => ({ error: null })),
    verifyOtp: vi.fn(async (_params: { type: 'recovery'; token_hash: string }) => ({ error: null })),
  };
}

describe('Recovery link initialization', () => {
  it('accepts recovery captured before the page mounted without exchanging a consumed code twice', async () => {
    const client = auth('recovery-user');
    expect(await validateRecovery(client, new URLSearchParams('code=consumed'), new URLSearchParams(), () => 'recovery-user')).toBe(true);
    expect(client.exchangeCodeForSession).not.toHaveBeenCalled();
  });
  it('does not accept an ordinary signed-in session', async () => {
    expect(await validateRecovery(auth('member'), new URLSearchParams(), new URLSearchParams('type=recovery'), () => null)).toBe(false);
  });
  it('does not reuse recovery state for another account', async () => {
    expect(await validateRecovery(auth('other-member'), new URLSearchParams(), new URLSearchParams(), () => 'recovery-user')).toBe(false);
  });
  it('rejects an expired recovery link even with an existing session', async () => {
    expect(await validateRecovery(auth('member'), new URLSearchParams('error=access_denied'), new URLSearchParams(), () => 'member')).toBe(false);
  });
  it('exchanges a pending PKCE code when no session exists yet', async () => {
    const client = auth(null);
    client.getUser.mockResolvedValueOnce({ data: { user: null }, error: null }).mockResolvedValueOnce({ data: { user: { id: 'recovery-user' } }, error: null });
    expect(await validateRecovery(client, new URLSearchParams('code=pending'), new URLSearchParams(), () => 'recovery-user')).toBe(true);
    expect(client.exchangeCodeForSession).toHaveBeenCalledWith('pending');
  });
});