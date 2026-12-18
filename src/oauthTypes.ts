import type { AuthSession } from '@ankhorage/contracts/auth';

import type { SupabaseOAuthProviderId } from './oauthProviderDefinitions.js';
import type {
  SupabaseAuthFetch,
  SupabaseAuthRandomBytes,
  SupabaseAuthStorage,
  SupabaseOAuthLifecycleObserver,
  SupabaseOAuthProfileVerifier,
} from './types.js';

export const ATTEMPT_VERSION = 4;
export const DEFAULT_ATTEMPT_LIFETIME_MS = 10 * 60 * 1000;
export const CONSUMED_CALLBACKS_VERSION = 1;
export const CONSUMED_CALLBACK_RETENTION_MS = 24 * 60 * 60 * 1000;
export const MAX_CONSUMED_CALLBACKS = 32;

export interface CreateSupabaseOAuthAdapterInput {
  anonKey: string;
  fetch: SupabaseAuthFetch;
  providers: readonly SupabaseOAuthProviderId[];
  storage: SupabaseAuthStorage;
  storageKey: string;
  url: string;
  attemptLifetimeMs?: number;
  onLifecycleEvent?: SupabaseOAuthLifecycleObserver;
  randomBytes?: SupabaseAuthRandomBytes;
  verifyProfile?: SupabaseOAuthProfileVerifier;
  persistSession(session: AuthSession): Promise<void>;
  now?: () => number;
}

export interface StoredOAuthAttempt {
  createdAt: number;
  expiresAt: number;
  id: string;
  provider: SupabaseOAuthProviderId;
  redirectUri: string;
  status: 'completed' | 'completing' | 'pending';
  version: typeof ATTEMPT_VERSION;
  callbackFingerprint?: string;
}

export interface StoredConsumedOAuthCallback {
  expiresAt: number;
  fingerprint: string;
}

export interface StoredConsumedOAuthCallbacks {
  callbacks: readonly StoredConsumedOAuthCallback[];
  version: typeof CONSUMED_CALLBACKS_VERSION;
}

export type StoredOAuthAttemptReadResult =
  { attempt: StoredOAuthAttempt; type: 'valid' } | { type: 'invalid' } | { type: 'missing' };
