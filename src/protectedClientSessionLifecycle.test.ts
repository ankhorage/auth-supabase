import type { ProtectedStorePort } from '@ankhorage/store';
import { expect, it } from 'bun:test';

import { createSupabaseAuthAdapter } from './createSupabaseAuthAdapter.js';
import {
  createFetch,
  createMemoryStorage,
  jsonResponse,
} from './createSupabaseAuthAdapter.support.test.js';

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
    user: { id: 'account-a', email: 'account-a@example.com' },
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
) {
  return createSupabaseAuthAdapter({
    url: 'https://example.supabase.co',
    anonKey: 'anon',
    storage,
    fetch: createFetch(responses),
    protectedClientSession: { expectedAccountId: 'account-a', store },
  });
}

function createProtectedStore(
  initial: Record<string, string> = {},
  authentication: ProtectedStorePort['protection']['authentication'] = 'required',
  failure: { readonly read?: 'unavailable' } = {},
) {
  const values = new Map(Object.entries(initial));
  let reads = 0;
  const store: ProtectedStorePort = {
    protection: { atRest: 'platform-protected', authentication },
    read: (key) => {
      reads += 1;
      return failure.read === 'unavailable'
        ? { ok: false, error: { code: 'unavailable', message: 'Unavailable.' } }
        : { ok: true, data: values.get(key) };
    },
    write: (key, value) => {
      values.set(key, value);
      return { ok: true, data: undefined };
    },
    remove: (key) => {
      values.delete(key);
      return { ok: true, data: undefined };
    },
  };
  return {
    store,
    values,
    get reads() {
      return reads;
    },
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
