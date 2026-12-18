import { expect, it } from 'bun:test';

import type { ProtectedStorePort } from '@ankhorage/store';

import { createSupabaseAuthAdapter } from './createSupabaseAuthAdapter.js';
import {
  createFetch,
  createMemoryStorage,
  jsonResponse,
} from './createSupabaseAuthAdapter.support.test.js';
import {
  createDeferredFetch,
  createProtectedStore,
} from './protectedClientSessionLifecycle.support.test.js';

const PROTECTED_SESSION_KEY = 'ankhorage.supabase-auth.protected-session';

it('persists only a refresh credential after explicit matching-account opt-in', async () => {
  const ordinary = createMemoryStorage();
  const protectedStore = createProtectedStore();
  const adapter = createAdapter(protectedStore.store, ordinary, [sessionResponse('account-a')]);

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account@example.com' },
    password: 'password',
  });
  const result = await requireLifecycle(adapter).optIn({ accountId: 'account-a' });

  expect(result).toEqual({ status: 'enabled' });
  expect(await ordinary.getItem('ankhorage.supabase-auth.session')).toBeNull();
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).toContain('refresh-account-a');
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).not.toContain('access-account-a');
});

it('restores only in the foreground, refreshes the credential, and exposes no session secret', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({
      accountId: 'account-a',
      refreshToken: 'old-refresh',
    }),
  });
  const ordinary = createMemoryStorage();
  const adapter = createAdapter(protectedStore.store, ordinary, [
    sessionResponse('account-a', 'new'),
  ]);
  const lifecycle = requireLifecycle(adapter);

  expect(await lifecycle.restore({ interaction: 'background' })).toEqual({
    status: 'interaction_required',
  });
  expect(protectedStore.reads).toBe(0);
  const restored = await lifecycle.restore({ interaction: 'foreground' });

  expect(restored).toEqual({
    status: 'restored',
    user: { email: 'account-a@example.com', id: 'account-a' },
  });
  expect(JSON.stringify(restored)).not.toContain('new-refresh');
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).toContain('new-refresh-account-a');
  expect(await ordinary.getItem('ankhorage.supabase-auth.session')).toBeNull();
});

it('rejects a refreshed session for another account and clears the stale protected credential', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'refresh-a' }),
  });
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-b'),
  ]);

  const result = await requireLifecycle(adapter).restore({ interaction: 'foreground' });

  expect(result).toEqual({ status: 'account_mismatch' });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
});

it('suspends local access without deleting the protected credential and logout clears it', async () => {
  const protectedStore = createProtectedStore();
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-a'),
    jsonResponse({}),
  ]);
  const lifecycle = requireLifecycle(adapter);

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account@example.com' },
    password: 'password',
  });
  await lifecycle.optIn({ accountId: 'account-a' });
  expect(await lifecycle.suspend()).toEqual({ status: 'suspended' });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(true);
  expect(await adapter.signOut()).toEqual({ ok: true });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('clears a persisted credential on sign-out and before an account mismatch can be replaced', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'refresh-a' }),
  });
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-b'),
    jsonResponse({}),
    sessionResponse('account-a'),
  ]);

  expect(await adapter.signOut()).toEqual({ ok: true });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account-b@example.com' },
    password: 'password',
  });
  await adapter.signOut();
  await adapter.signIn({
    identifier: { kind: 'email', value: 'account-a@example.com' },
    password: 'password',
  });

  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('does not re-enable protected persistence after a refreshed account mismatch', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'refresh-a' }),
  });
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-b'),
    sessionResponse('account-a'),
  ]);
  const lifecycle = requireLifecycle(adapter);

  expect(await lifecycle.restore({ interaction: 'foreground' })).toEqual({
    status: 'account_mismatch',
  });
  await adapter.signIn({
    identifier: { kind: 'email', value: 'account-a@example.com' },
    password: 'password',
  });

  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('does not attach or persist a restore that completes after suspension', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'refresh-a' }),
  });
  const deferred = createDeferredFetch();
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [], deferred.fetch);
  const lifecycle = requireLifecycle(adapter);
  const restore = lifecycle.restore({ interaction: 'foreground' });

  await deferred.started;
  expect(await lifecycle.suspend()).toEqual({ status: 'suspended' });
  deferred.resolve(sessionResponse('account-a', 'new'));

  expect(await restore).toEqual({ status: 'cancelled' });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.get(PROTECTED_SESSION_KEY)).toContain('refresh-a');
});

it('does not attach or persist a restore that completes after clearing', async () => {
  const protectedStore = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'refresh-a' }),
  });
  const deferred = createDeferredFetch();
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [], deferred.fetch);
  const lifecycle = requireLifecycle(adapter);
  const restore = lifecycle.restore({ interaction: 'foreground' });

  await deferred.started;
  expect(await lifecycle.clear({ reason: 'sign_out' })).toEqual({ status: 'cleared' });
  deferred.resolve(sessionResponse('account-a', 'new'));

  expect(await restore).toEqual({ status: 'cancelled' });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('does not reattach a delayed AuthPort refresh after suspension', async () => {
  const protectedStore = createProtectedStore();
  const deferred = createDeferredRefreshFetch(sessionResponse('account-a'));
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [], deferred.fetch);
  const lifecycle = requireLifecycle(adapter);

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account@example.com' },
    password: 'password',
  });
  await lifecycle.optIn({ accountId: 'account-a' });
  const refresh = adapter.refreshSession();

  await deferred.started;
  expect(await lifecycle.suspend()).toEqual({ status: 'suspended' });
  deferred.resolve(sessionResponse('account-a', 'rotated'));

  expect(await refresh).toEqual({ ok: true, data: null });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(true);
});

it('does not reattach or retain a delayed AuthPort refresh after clearing', async () => {
  const protectedStore = createProtectedStore();
  const deferred = createDeferredRefreshFetch(sessionResponse('account-a'));
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [], deferred.fetch);
  const lifecycle = requireLifecycle(adapter);

  await adapter.signIn({
    identifier: { kind: 'email', value: 'account@example.com' },
    password: 'password',
  });
  await lifecycle.optIn({ accountId: 'account-a' });
  const refresh = adapter.refreshSession();

  await deferred.started;
  expect(await lifecycle.clear({ reason: 'sign_out' })).toEqual({ status: 'cleared' });
  deferred.resolve(sessionResponse('account-a', 'rotated'));

  expect(await refresh).toEqual({ ok: true, data: null });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('preserves a credential when suspension interrupts its protected-store write', async () => {
  const protectedStore = createProtectedStore(
    {
      [PROTECTED_SESSION_KEY]: JSON.stringify({
        accountId: 'account-a',
        refreshToken: 'refresh-a',
      }),
    },
    'required',
    { deferWrite: true },
  );
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-a'),
  ]);
  const lifecycle = requireLifecycle(adapter);
  const restore = lifecycle.restore({ interaction: 'foreground' });

  await protectedStore.writeStarted;
  expect(await lifecycle.suspend()).toEqual({ status: 'suspended' });
  protectedStore.resolveWrite();

  expect(await restore).toEqual({ status: 'cancelled' });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(true);
});

it('removes a credential when clearing interrupts its protected-store write', async () => {
  const protectedStore = createProtectedStore(
    {
      [PROTECTED_SESSION_KEY]: JSON.stringify({
        accountId: 'account-a',
        refreshToken: 'refresh-a',
      }),
    },
    'required',
    { deferWrite: true },
  );
  const adapter = createAdapter(protectedStore.store, createMemoryStorage(), [
    sessionResponse('account-a'),
  ]);
  const lifecycle = requireLifecycle(adapter);
  const restore = lifecycle.restore({ interaction: 'foreground' });

  await protectedStore.writeStarted;
  expect(await lifecycle.clear({ reason: 'sign_out' })).toEqual({ status: 'cleared' });
  protectedStore.resolveWrite();

  expect(await restore).toEqual({ status: 'cancelled' });
  expect(await adapter.getSession()).toEqual({ ok: true, data: null });
  expect(protectedStore.values.has(PROTECTED_SESSION_KEY)).toBe(false);
});

it('fails closed for unsupported protection, unavailable reads, and rejected refreshes', async () => {
  const unsupported = createProtectedStore({}, 'not-required');
  const adapter = createAdapter(unsupported.store, createMemoryStorage(), []);
  expect(await requireLifecycle(adapter).optIn({ accountId: 'account-a' })).toEqual({
    status: 'protection_unsatisfied',
  });

  const unavailable = createProtectedStore({}, 'required', { read: 'unavailable' });
  const unavailableAdapter = createAdapter(unavailable.store, createMemoryStorage(), []);
  expect(await requireLifecycle(unavailableAdapter).restore({ interaction: 'foreground' })).toEqual(
    {
      status: 'access_unavailable',
    },
  );

  const rejected = createProtectedStore({
    [PROTECTED_SESSION_KEY]: JSON.stringify({ accountId: 'account-a', refreshToken: 'revoked' }),
  });
  const rejectedAdapter = createAdapter(rejected.store, createMemoryStorage(), [
    jsonResponse({ message: 'invalid refresh token' }, { status: 401 }),
  ]);
  expect(await requireLifecycle(rejectedAdapter).restore({ interaction: 'foreground' })).toEqual({
    status: 'rejected',
    error: { code: 'provider_rejected' },
  });
});

function createAdapter(
  store: ProtectedStorePort,
  storage: ReturnType<typeof createMemoryStorage>,
  responses: Response[],
  fetch: typeof globalThis.fetch = createFetch(responses),
) {
  return createSupabaseAuthAdapter({
    url: 'https://example.supabase.co',
    anonKey: 'anon',
    storage,
    fetch,
    protectedClientSession: { expectedAccountId: 'account-a', store },
  });
}

function createDeferredRefreshFetch(initialResponse: Response) {
  const deferred = createDeferredFetch();
  let calls = 0;
  return {
    fetch: Object.assign(
      () => {
        calls += 1;
        return calls === 1 ? Promise.resolve(initialResponse) : deferred.fetch();
      },
      { preconnect: globalThis.fetch.preconnect },
    ) as typeof fetch,
    resolve: deferred.resolve,
    started: deferred.started,
  };
}

function requireLifecycle(adapter: ReturnType<typeof createSupabaseAuthAdapter>) {
  if (adapter.protectedClientSession === undefined) throw new Error('Missing protected lifecycle.');
  return adapter.protectedClientSession;
}

function sessionResponse(accountId: string, prefix = 'access'): Response {
  return jsonResponse({
    access_token: `${prefix}-account-${accountId.slice(-1)}`,
    refresh_token: `${prefix === 'new' ? 'new-refresh' : 'refresh'}-${accountId}`,
    expires_in: 3600,
    user: { id: accountId, email: `${accountId}@example.com` },
  });
}
