import { fromSupabaseUrl } from '@supabase/server';
import {
  createAdminClient,
  createContextClient,
  resolveEnv,
  verifyCredentials,
} from '@supabase/server/core';
import type { SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let supabaseHealthy = false;
let lastSupabaseError: string | null = null;

export interface SupabaseStatus {
  configured: boolean;
  connected: boolean;
  hasUrl: boolean;
  hasPublishableKey: boolean;
  hasSecretKey: boolean;
  hasJwks: boolean;
  lastError: string | null;
}

export function getSupabaseStatus(): SupabaseStatus {
  const { data: env } = resolveEnv();
  const hasUrl = Boolean(env?.url);
  const hasPublishableKey = Boolean(env?.publishableKeys && Object.keys(env.publishableKeys).length > 0);
  const hasSecretKey = Boolean(env?.secretKeys && Object.keys(env.secretKeys).length > 0);
  const hasJwks = Boolean(env?.jwks || process.env.SUPABASE_JWKS_URL?.trim());
  const configured = hasUrl && hasSecretKey;

  return {
    configured,
    connected: configured && supabaseHealthy,
    hasUrl,
    hasPublishableKey,
    hasSecretKey,
    hasJwks,
    lastError: lastSupabaseError,
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const { data: env, error } = resolveEnv();
  if (error || !env?.url || !env.secretKeys || Object.keys(env.secretKeys).length === 0) {
    return null;
  }
  const secretKey = env.secretKeys.default ?? Object.values(env.secretKeys)[0];
  if (secretKey && secretKey.startsWith('sb_publishable_')) {
    lastSupabaseError =
      'SUPABASE_SECRET_KEY is set to a publishable key; replace it with the sb_secret_ key from Supabase API Keys.';
    return null;
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createAdminClient();
  }
  return cachedAdminClient;
}

export function createUserScopedSupabaseClient(token?: string | null): SupabaseClient | null {
  const { data: env, error } = resolveEnv();
  if (error || !env?.url || !env.publishableKeys || Object.keys(env.publishableKeys).length === 0) {
    return null;
  }
  return token ? createContextClient({ auth: { token } }) : createContextClient();
}

export async function verifySupabaseJwt(token: string) {
  const { data: env, error: envError } = resolveEnv();
  if (envError || !env?.url) {
    return { data: null, error: envError ?? new Error('Supabase URL not configured.') };
  }
  return verifyCredentials(
    { token, apikey: null },
    {
      auth: 'user',
      issuer: fromSupabaseUrl(env.url),
    },
  );
}

export function markSupabaseHealthy(healthy: boolean, errorMessage?: string | null): void {
  supabaseHealthy = healthy;
  lastSupabaseError = healthy ? null : (errorMessage ?? null);
}

export function runSupabaseSync(label: string, task: (client: SupabaseClient) => PromiseLike<{ error: { message: string } | null }>): void {
  const client = getSupabaseAdmin();
  if (!client) return;

  Promise.resolve(task(client))
    .then(({ error }) => {
      if (error) {
        lastSupabaseError = `${label}: ${error.message}`;
        console.warn(`[Supabase sync warning] ${label}: ${error.message}`);
      } else {
        supabaseHealthy = true;
        lastSupabaseError = null;
      }
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      lastSupabaseError = `${label}: ${message}`;
      console.warn(`[Supabase sync warning] ${label}: ${message}`);
    });
}
