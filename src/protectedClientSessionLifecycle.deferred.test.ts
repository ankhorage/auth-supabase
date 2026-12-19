import { expect, it } from 'bun:test';

import { createSupabaseAuthAdapter } from './createSupabaseAuthAdapter.js';
import {
  createFetch,
  createMemoryStorage,
  jsonResponse,
} from './createSupabaseAuthAdapter.support.test.js';
import { createProtectedStore } from './protectedClientSessionLifecycle.support.test.js';

const PROTECTED_SESSION_KEY = 'ankhorage.supabase-auth.protected-session';

it('binds deferred protected persistence after sign-in without using ordinary storage', async () => {
  const ordinary = createMemoryStorage();
  const protectedStore = createProtectedStore();
  const adapter = createSupabaseAuthAdapter({
    url: 'https://example.supabase.co',
    anonKey: 'anon',
    storage: ordinary,
    fetch: createFetch([sessionResponse('account-a')]),
    protectedClientSession: { mode: 'deferred' },
  });

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account@example.com' },
    password: 'password',
  });
  const lifecycle = requireDeferredLifecycle(adapter)({
    expectedAccountId: 'account-a',
    store: protectedStore.store,
  });

  expect(await ordinary.getItem('ankhorage.supabase-auth.session')).toBeNull();
  expect(await lifecycle.optIn({ accountId: 'account-a' })).toEqual({ status: 'enabled' });
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).toContain('refresh-account-a');
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).not.toContain('access-account-a');
});

it('retains cold-start protected-session composition without exposing deferred binding', () => {
  const adapter = createSupabaseAuthAdapter({
    url: 'https://example.supabase.co',
    anonKey: 'anon',
    protectedClientSession: { expectedAccountId: 'account-a', store: createProtectedStore().store },
  });

  expect(adapter.protectedClientSession).toBeDefined();
  expect(adapter.createProtectedClientSessionLifecycle).toBeUndefined();
});

/*** Return the deferred binding factory after proving this adapter selected protected-session mode. */
function requireDeferredLifecycle(adapter: ReturnType<typeof createSupabaseAuthAdapter>) {
  if (adapter.createProtectedClientSessionLifecycle === undefined) {
    throw new Error('Missing deferred protected lifecycle factory.');
  }
  return adapter.createProtectedClientSessionLifecycle;
}

/*** Return a minimal authenticated Supabase session response for the selected account. */
function sessionResponse(accountId: string): Response {
  return jsonResponse({
    access_token: `access-${accountId}`,
    refresh_token: `refresh-${accountId}`,
    expires_in: 3600,
    user: { id: accountId, email: `${accountId}@example.com` },
  });
}
