import { z } from 'zod';

export const authSearchSchema = z.object({
  mode: z.enum(['login', 'register', 'recovery']).default('login').catch('login'),
});

export function confirmationRedirect(origin: string) {
  return `${origin}/auth?mode=login`;
}

export function recoveryRedirect(origin: string) {
  return new URL('/reset-password', origin).toString();
}

export const recoverySessionKey = 'agape-recovery';

export function newPasswordError(password: string, confirmation: string) {
  if (password.length < 8) return 'A palavra-passe deve ter pelo menos 8 caracteres.';
  if (password !== confirmation) return 'As palavras-passe não coincidem.';
  return '';
}

export function authErrorMessage(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : '';
  const message = error instanceof Error ? error.message : '';
  if (/Missing Supabase environment variable/i.test(message)) {
    return 'O serviço de autenticação do Ágape ainda não está ligado ao Supabase. A equipa técnica deve ligar o projecto Supabase no Lovable Cloud e configurar VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY antes de tentar novamente.';
  }
  if (code === 'email_not_confirmed') return 'Confirma o teu email antes de entrar. Podes solicitar uma nova mensagem.';
  if (code === 'invalid_credentials') return 'Email ou palavra-passe incorrectos.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Foram feitas muitas tentativas. Aguarda alguns minutos e tenta novamente.';
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return 'O registo está temporariamente indisponível. Tenta novamente mais tarde.';
  if (code === 'weak_password') return 'Escolhe uma palavra-passe mais forte, com pelo menos 8 caracteres.';
  if (code === 'same_password') return 'Escolhe uma palavra-passe diferente da anterior.';
  if (code === 'otp_expired' || code === 'flow_state_expired' || code === 'flow_state_not_found') return 'Esta ligação expirou ou já foi utilizada. Solicita uma nova ligação.';
  if (error instanceof Error && !code) return error.message;
  return 'Não foi possível concluir a operação. Verifica os dados e tenta novamente.';
}
