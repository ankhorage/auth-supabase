import type { AuthOAuthProviderId } from '@ankhorage/contracts/auth';
import type { SecretPayload, SecretStoreResult } from '@ankhorage/contracts/secrets';

export const SUPABASE_OAUTH_PROVIDER_IDS = ['google', 'apple'] as const;
export type SupabaseOAuthProviderId = (typeof SUPABASE_OAUTH_PROVIDER_IDS)[number];

export type SupabaseOAuthSecretPayload = SecretPayload & {
  readonly clientId: string;
  readonly clientSecret: string;
};

export interface SupabaseOAuthSecretFieldDefinition {
  label: string;
  name: 'clientId' | 'clientSecret';
  secret: boolean;
}

export interface SupabaseOAuthRuntimeEnvironmentDefinition {
  clientId: string;
  clientSecret: string;
  enabled: string;
  redirectUri: string;
}

export interface SupabaseOAuthProviderDefinition {
  defaultScopes: readonly string[];
  id: SupabaseOAuthProviderId;
  label: string;
  runtimeEnvironment: SupabaseOAuthRuntimeEnvironmentDefinition;
  secretFields: readonly SupabaseOAuthSecretFieldDefinition[];
}

const SHARED_SECRET_FIELDS = [
  { label: 'Client ID', name: 'clientId', secret: false },
  { label: 'Client secret', name: 'clientSecret', secret: true },
] as const satisfies readonly SupabaseOAuthSecretFieldDefinition[];

export const SUPABASE_OAUTH_PROVIDER_DEFINITIONS = {
  google: {
    id: 'google',
    label: 'Google',
    defaultScopes: ['openid', 'email', 'profile'],
    secretFields: SHARED_SECRET_FIELDS,
    runtimeEnvironment: {
      clientId: 'GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID',
      clientSecret: 'GOTRUE_EXTERNAL_GOOGLE_SECRET',
      enabled: 'GOTRUE_EXTERNAL_GOOGLE_ENABLED',
      redirectUri: 'GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI',
    },
  },
  apple: {
    id: 'apple',
    label: 'Apple',
    defaultScopes: ['name', 'email'],
    secretFields: SHARED_SECRET_FIELDS,
    runtimeEnvironment: {
      clientId: 'GOTRUE_EXTERNAL_APPLE_CLIENT_ID',
      clientSecret: 'GOTRUE_EXTERNAL_APPLE_SECRET',
      enabled: 'GOTRUE_EXTERNAL_APPLE_ENABLED',
      redirectUri: 'GOTRUE_EXTERNAL_APPLE_REDIRECT_URI',
    },
  },
} as const satisfies Record<SupabaseOAuthProviderId, SupabaseOAuthProviderDefinition>;

const SUPABASE_OAUTH_PROVIDER_DEFINITION_MAP = new Map<
  SupabaseOAuthProviderId,
  SupabaseOAuthProviderDefinition
>(
  Object.entries(SUPABASE_OAUTH_PROVIDER_DEFINITIONS) as [
    SupabaseOAuthProviderId,
    SupabaseOAuthProviderDefinition,
  ][],
);

export function isSupabaseOAuthProviderId(
  provider: AuthOAuthProviderId,
): provider is SupabaseOAuthProviderId {
  return (SUPABASE_OAUTH_PROVIDER_IDS as readonly string[]).includes(provider);
}

export function getSupabaseOAuthProviderDefinition(
  provider: AuthOAuthProviderId,
): null | SupabaseOAuthProviderDefinition {
  return isSupabaseOAuthProviderId(provider)
    ? (SUPABASE_OAUTH_PROVIDER_DEFINITION_MAP.get(provider) ?? null)
    : null;
}

export function validateSupabaseOAuthSecretPayload(
  provider: AuthOAuthProviderId,
  payload: SecretPayload,
): SecretStoreResult<SupabaseOAuthSecretPayload> {
  const definition = getSupabaseOAuthProviderDefinition(provider);
  if (definition === null) {
    return {
      ok: false,
      error: {
        code: 'invalid_config',
        message: `Supabase OAuth provider "${provider}" is not supported by the current provider registry.`,
      },
    };
  }

  const { clientId } = payload;
  const { clientSecret } = payload;
  const missingFields = definition.secretFields
    .map((field) => field.name)
    .filter((field) => {
      const value: unknown = Reflect.get(payload, field);
      return typeof value !== 'string' || value.trim().length === 0;
    });

  if (
    missingFields.length > 0 ||
    typeof clientId !== 'string' ||
    typeof clientSecret !== 'string'
  ) {
    return {
      ok: false,
      error: {
        code: 'invalid_payload',
        message: `OAuth credentials for "${provider}" are missing required fields: ${missingFields.join(', ')}.`,
      },
    };
  }

  return {
    ok: true,
    data: {
      ...payload,
      clientId,
      clientSecret,
    },
  };
}

export function materializeSupabaseOAuthEnvironment(input: {
  payload: SecretPayload;
  provider: AuthOAuthProviderId;
  redirectUri: string;
}): SecretStoreResult<Readonly<Record<string, string>>> {
  const definition = getSupabaseOAuthProviderDefinition(input.provider);
  if (definition === null) {
    return {
      ok: false,
      error: {
        code: 'invalid_config',
        message: `Supabase OAuth provider "${input.provider}" is not supported by the current provider registry.`,
      },
    };
  }

  const payloadResult = validateSupabaseOAuthSecretPayload(input.provider, input.payload);
  if (!payloadResult.ok) return payloadResult;

  const redirectUri = input.redirectUri.trim();
  if (redirectUri.length === 0) {
    return {
      ok: false,
      error: {
        code: 'invalid_config',
        message: `OAuth provider "${input.provider}" requires a redirect URI.`,
      },
    };
  }

  return {
    ok: true,
    data: {
      [definition.runtimeEnvironment.enabled]: 'true',
      [definition.runtimeEnvironment.clientId]: payloadResult.data.clientId,
      [definition.runtimeEnvironment.clientSecret]: payloadResult.data.clientSecret,
      [definition.runtimeEnvironment.redirectUri]: redirectUri,
    },
  };
}
