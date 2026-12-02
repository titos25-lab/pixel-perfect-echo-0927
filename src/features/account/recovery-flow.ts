type AuthResult = { error: unknown };
type RecoveryAuth = {
  getUser: () => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  exchangeCodeForSession: (code: string) => Promise<AuthResult>;
  verifyOtp: (params: { type: 'recovery'; token_hash: string }) => Promise<AuthResult>;
};

// The SDK may already have exchanged the link while initializing the auth client.
export async function validateRecovery(
  auth: RecoveryAuth,
  search: URLSearchParams,
  hash: URLSearchParams,
  recoveryUserId: () => string | null,
) {
  if (search.has('error') || hash.has('error') || search.has('error_description') || hash.has('error_description')) return false;
  const tokenHash = search.get('token_hash');
  if (tokenHash && search.get('type') === 'recovery') {
    const { error } = await auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
    if (error) return false;
  }
  let result = await auth.getUser();
  const code = search.get('code');
  if ((result.error || !result.data.user) && code) {
    const { error } = await auth.exchangeCodeForSession(code);
    if (error) return false;
    result = await auth.getUser();
  }
  if (result.error || !result.data.user) return false;
  const implicitRecovery = hash.get('type') === 'recovery' && Boolean(hash.get('access_token') && hash.get('refresh_token'));
  return implicitRecovery || recoveryUserId() === result.data.user.id;
}