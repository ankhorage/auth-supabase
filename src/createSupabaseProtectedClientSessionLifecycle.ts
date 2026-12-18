import type {
  ProtectedClientSessionLifecycleDependencies,
  ProtectedClientSessionLifecyclePort,
  ProtectedClientSessionRestoreResult,
} from '@ankhorage/auth';
import type { AuthSession } from '@ankhorage/contracts/auth';

import type { AuthOperationContext } from './authSessionContext.js';
import { mapSupabaseError, readResponseBody } from './errors.js';
import { normalizeSupabaseSession } from './session.js';

const PROTECTED_SESSION_KEY = 'ankhorage.supabase-auth.protected-session';

interface ProtectedSessionCredential {
  readonly accountId: string;
  readonly refreshToken: string;
}

/*** Create the protected Supabase client-session lifecycle over the paired private session context. */
export function createSupabaseProtectedClientSessionLifecycle(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
): ProtectedClientSessionLifecyclePort {
  const state = createProtectedSessionState(context, dependencies);
  return {
    clear: () => clearProtectedClientSession(context, dependencies, state.clear),
    optIn: createOptInOperation(context, dependencies, state),
    restore: createRestoreOperation(context, dependencies, state),
    suspend: () => {
      state.suspend();
      context.replaceSession(null);
      return Promise.resolve({ status: 'suspended' as const });
    },
  };
}

/*** Coordinate the protected credential's enabled state with paired session persistence. */
function createProtectedSessionState(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
) {
  let enabled = false;
  let generation = 0;
  let clearGeneration: number | undefined;
  const start = () => {
    generation += 1;
    clearGeneration = undefined;
    return generation;
  };
  const invalidate = (reason: 'clear' | 'suspend') => {
    enabled = false;
    generation += 1;
    clearGeneration = reason === 'clear' ? generation : undefined;
    context.invalidateSessionCommit();
  };
  context.setProtectedSessionPersistence(async (session) => {
    if (session?.user.id !== dependencies.expectedAccountId) {
      invalidate('clear');
      await removeProtectedCredential(dependencies);
      return true;
    }
    if (!enabled) return true;
    const writeGeneration = start();
    await writeProtectedCredential(dependencies, session);
    return await completeProtectedWrite(
      dependencies,
      generation === writeGeneration,
      clearGeneration,
    );
  });
  return {
    clear: () => invalidate('clear'),
    enable: () => {
      enabled = true;
    },
    isCurrent: (candidate: number) => candidate === generation,
    start,
    suspend: () => invalidate('suspend'),
    completeWrite: async (writeGeneration: number) =>
      await completeProtectedWrite(dependencies, generation === writeGeneration, clearGeneration),
  };
}

/*** Create an opt-in operation that only persists the current matching authenticated account. */
function createOptInOperation(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
  state: ReturnType<typeof createProtectedSessionState>,
): ProtectedClientSessionLifecyclePort['optIn'] {
  return async (input) => {
    if (!hasRequiredProtection(dependencies)) return { status: 'protection_unsatisfied' };
    const session = await readCurrentSession(context);
    if (session === null) return { status: 'not_authenticated' };
    if (input.accountId !== dependencies.expectedAccountId || session.user.id !== input.accountId) {
      return { status: 'account_mismatch' };
    }
    const writeGeneration = state.start();
    try {
      await writeProtectedCredential(dependencies, session);
      if (!(await state.completeWrite(writeGeneration))) return failedResult();
      state.enable();
      return { status: 'enabled' };
    } catch {
      return failedResult();
    }
  };
}

/*** Create a foreground-only restore operation over the host-owned protected store. */
function createRestoreOperation(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
  state: ReturnType<typeof createProtectedSessionState>,
): ProtectedClientSessionLifecyclePort['restore'] {
  return async (input) => {
    if (input.interaction === 'background') return { status: 'interaction_required' };
    if (!hasRequiredProtection(dependencies)) return { status: 'protection_unsatisfied' };
    const generation = state.start();
    const credential = await readProtectedCredential(dependencies);
    if (!state.isCurrent(generation)) return cancelledResult();
    if (!credential.ok) return credential.result;
    if (credential.data === undefined) return { status: 'not_enabled' };
    if (credential.data.accountId !== dependencies.expectedAccountId) {
      return clearMismatchedProtectedCredential(context, dependencies, state.clear);
    }
    return restoreSupabaseSession(context, dependencies, credential.data, state, generation);
  };
}

/*** Clear a protected credential and always drop the paired in-memory session. */
async function clearProtectedClientSession(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
  disable: () => void,
) {
  disable();
  context.replaceSession(null);
  try {
    const result = await dependencies.store.remove(PROTECTED_SESSION_KEY);
    return result.ok ? { status: 'cleared' as const } : failedResult();
  } catch {
    return failedResult();
  }
}

/*** Read the existing paired session without exposing ordinary storage in protected mode. */
async function readCurrentSession(context: AuthOperationContext): Promise<AuthSession | null> {
  try {
    return await context.readStoredSession();
  } catch {
    return null;
  }
}

/*** Restore a protected refresh credential through Supabase and rotate it before attaching a session. */
async function restoreSupabaseSession(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
  credential: ProtectedSessionCredential,
  state: ReturnType<typeof createProtectedSessionState>,
  generation: number,
): Promise<ProtectedClientSessionRestoreResult> {
  try {
    const response = await context.request('token?grant_type=refresh_token', {
      body: { refresh_token: credential.refreshToken },
    });
    const body = await readResponseBody(response);
    if (!state.isCurrent(generation)) return cancelledResult();
    if (!response.ok) return providerFailure(mapSupabaseError(response, body).code);
    const session = normalizeSupabaseSession(body);
    if (session === null) return { status: 'rejected', error: { code: 'provider_rejected' } };
    if (session.user.id !== dependencies.expectedAccountId) {
      return await clearMismatchedProtectedCredential(context, dependencies, state.clear);
    }
    try {
      if (!state.isCurrent(generation)) return cancelledResult();
      const writeGeneration = state.start();
      await writeProtectedCredential(dependencies, session);
      if (!(await state.completeWrite(writeGeneration))) return cancelledResult();
    } catch {
      context.replaceSession(null);
      return failedResult();
    }
    state.enable();
    context.replaceSession(session);
    return { status: 'restored', user: protectedAccount(session) };
  } catch {
    return failedResult();
  }
}

/*** Preserve suspended credentials and remove only a late write left by the current clear transition. */
async function completeProtectedWrite(
  dependencies: ProtectedClientSessionLifecycleDependencies,
  isCurrent: boolean,
  clearGeneration: number | undefined,
): Promise<boolean> {
  if (isCurrent) return true;
  if (clearGeneration !== undefined) await removeProtectedCredential(dependencies);
  return false;
}

/*** Remove a credential that targets a different account before it can be reused. */
async function clearMismatchedProtectedCredential(
  context: AuthOperationContext,
  dependencies: ProtectedClientSessionLifecycleDependencies,
  disable: () => void,
): Promise<ProtectedClientSessionRestoreResult> {
  disable();
  context.replaceSession(null);
  try {
    const result = await dependencies.store.remove(PROTECTED_SESSION_KEY);
    return result.ok ? { status: 'account_mismatch' } : failedResult();
  } catch {
    return failedResult();
  }
}

/*** Convert a protected store read into a credential-free lifecycle result. */
async function readProtectedCredential(
  dependencies: ProtectedClientSessionLifecycleDependencies,
): Promise<
  | { readonly data: ProtectedSessionCredential | undefined; readonly ok: true }
  | { readonly ok: false; readonly result: ProtectedClientSessionRestoreResult }
> {
  try {
    const result = await dependencies.store.read(PROTECTED_SESSION_KEY);
    if (!result.ok) {
      return {
        ok: false,
        result:
          result.error.code === 'unavailable' ? { status: 'access_unavailable' } : failedResult(),
      };
    }
    const credential = parseProtectedCredential(result.data);
    return credential === null && result.data !== undefined
      ? { ok: false, result: failedResult() }
      : { ok: true, data: credential ?? undefined };
  } catch {
    return { ok: false, result: failedResult() };
  }
}

/*** Persist only a resumable refresh credential in the host-owned protected store. */
async function writeProtectedCredential(
  dependencies: ProtectedClientSessionLifecycleDependencies,
  session: AuthSession,
): Promise<void> {
  if (session.user.id !== dependencies.expectedAccountId || session.refreshToken === undefined) {
    throw new Error('The current Supabase session is not resumable for the expected account.');
  }
  const result = await dependencies.store.write(
    PROTECTED_SESSION_KEY,
    JSON.stringify({ accountId: session.user.id, refreshToken: session.refreshToken }),
  );
  if (!result.ok) throw new Error('The protected Supabase credential could not be persisted.');
}

/*** Delete a protected credential without depending on currently available biometric access. */
async function removeProtectedCredential(
  dependencies: ProtectedClientSessionLifecycleDependencies,
): Promise<void> {
  const result = await dependencies.store.remove(PROTECTED_SESSION_KEY);
  if (!result.ok) throw new Error('The protected Supabase credential could not be cleared.');
}

/*** Parse the private protected-store payload without accepting arbitrary serialized credentials. */
function parseProtectedCredential(value: string | undefined): null | ProtectedSessionCredential {
  if (value === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed)) return null;
    if (typeof parsed.accountId !== 'string' || typeof parsed.refreshToken !== 'string')
      return null;
    if (parsed.accountId.length === 0 || parsed.refreshToken.length === 0) return null;
    return { accountId: parsed.accountId, refreshToken: parsed.refreshToken };
  } catch {
    return null;
  }
}

/*** Project only the public account fields permitted by the lifecycle contract. */
function protectedAccount(session: AuthSession) {
  const { user } = session;
  return {
    id: user.id,
    ...(user.avatarUrl === undefined ? {} : { avatarUrl: user.avatarUrl }),
    ...(user.displayName === undefined ? {} : { displayName: user.displayName }),
    ...(user.email === undefined ? {} : { email: user.email }),
    ...(user.phone === undefined ? {} : { phone: user.phone }),
    ...(user.username === undefined ? {} : { username: user.username }),
  };
}

/*** Recognize the only protection level that permits protected session persistence. */
function hasRequiredProtection(dependencies: ProtectedClientSessionLifecycleDependencies): boolean {
  return dependencies.store.protection.authentication === 'required';
}

/*** Return a normalized operation failure without a provider cause or credential. */
function failedResult() {
  return { status: 'failed' as const, error: { code: 'operation_failed' as const } };
}

/*** Report a lifecycle operation invalidated by suspend, clear, logout, or account switching. */
function cancelledResult() {
  return { status: 'cancelled' as const };
}

/*** Map provider rejections while keeping all provider detail private. */
function providerFailure(errorCode: string): ProtectedClientSessionRestoreResult {
  return errorCode === 'network_error'
    ? failedResult()
    : { status: 'rejected', error: { code: 'provider_rejected' } };
}

/*** Identify untrusted parsed protected-store values. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
