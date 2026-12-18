import type { ProtectedStorePort } from '@ankhorage/store';

export function createDeferredFetch() {
  const pending = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  return {
    fetch: Object.assign(
      () => {
        started.resolve();
        return pending.promise;
      },
      { preconnect: globalThis.fetch.preconnect },
    ) as typeof fetch,
    resolve: pending.resolve,
    started: started.promise,
  };
}

export function createProtectedStore(
  initial: Record<string, string> = {},
  authentication: ProtectedStorePort['protection']['authentication'] = 'required',
  behavior: { readonly deferWrite?: boolean; readonly read?: 'unavailable' } = {},
) {
  const values = new Map(Object.entries(initial));
  const write = Promise.withResolvers<void>();
  const writeStarted = Promise.withResolvers<void>();
  let reads = 0;
  const store: ProtectedStorePort = {
    protection: { atRest: 'platform-protected', authentication },
    read: (key) => {
      reads += 1;
      return behavior.read === 'unavailable'
        ? { ok: false, error: { code: 'unavailable', message: 'Unavailable.' } }
        : { ok: true, data: values.get(key) };
    },
    write: async (key, value) => {
      if (behavior.deferWrite) {
        writeStarted.resolve();
        await write.promise;
      }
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
    resolveWrite: write.resolve,
    writeStarted: writeStarted.promise,
  };
}
