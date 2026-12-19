# Public API

## createSupabaseAuthAdapter

Kind: `function`
Module: `src/createSupabaseAuthAdapter.ts`
Source: `src/createSupabaseAuthAdapter.ts:36:1`

Create a Supabase implementation of the provider-neutral authentication port.

### Signatures

- `(config: SupabaseAuthConfig) => SupabaseAuthAdapter`
  - config: `SupabaseAuthConfig`
  - returns: `SupabaseAuthAdapter`

## createSupabaseOAuthProfileVerifier

Kind: `function`
Module: `src/profileVerification.ts`
Source: `src/profileVerification.ts:33:1`

### Signatures

- `(input: { anonKey: string; config: SupabaseAuthProfileVerificationConfig; fetch: SupabaseAuthFetch; url: string; }) => SupabaseOAuthProfileVerifier`
  - input: `{ anonKey: string; config: SupabaseAuthProfileVerificationConfig; fetch: SupabaseAuthFetch; url: string; }`
  - returns: `SupabaseOAuthProfileVerifier`

## createSupabaseServerCallerAuthenticationPort

Kind: `function`
Module: `src/createSupabaseServerCallerAuthenticationPort.ts`
Source: `src/createSupabaseServerCallerAuthenticationPort.ts:9:1`

Create a server-only Supabase adapter that asks the provider to verify each opaque credential.

### Signatures

- `(config: SupabaseServerCallerAuthenticationConfig) => ServerCallerAuthenticationPort`
  - config: `SupabaseServerCallerAuthenticationConfig`
  - returns: `ServerCallerAuthenticationPort`

## getSupabaseOAuthProviderDefinition

Kind: `function`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:81:1`

### Signatures

- `(provider: AuthOAuthProviderId) => SupabaseOAuthProviderDefinition | null`
  - provider: `AuthOAuthProviderId`
  - returns: `SupabaseOAuthProviderDefinition | null`

## isSupabaseOAuthProviderId

Kind: `function`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:75:1`

### Signatures

- `(provider: AuthOAuthProviderId) => boolean`
  - provider: `AuthOAuthProviderId`
  - returns: `boolean`

## materializeSupabaseOAuthEnvironment

Kind: `function`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:137:1`

### Signatures

- `(input: { payload: SecretPayload; provider: AuthOAuthProviderId; redirectUri: string; }) => SecretStoreResult<Readonly<Record<string, string>>>`
  - input: `{ payload: SecretPayload; provider: AuthOAuthProviderId; redirectUri: string; }`
  - returns: `SecretStoreResult<Readonly<Record<string, string>>>`

## normalizeSupabaseAuthProfileVerificationConfig

Kind: `function`
Module: `src/profileVerification.ts`
Source: `src/profileVerification.ts:130:1`

### Signatures

- `(config: SupabaseAuthProfileVerificationConfig) => NormalizedSupabaseAuthProfileVerificationConfig`
  - config: `SupabaseAuthProfileVerificationConfig`
  - returns: `NormalizedSupabaseAuthProfileVerificationConfig`

## resolveSupabaseOAuthSetupPlan

Kind: `function`
Module: `src/oauthSetupRequirements.ts`
Source: `src/oauthSetupRequirements.ts:21:1`

### Signatures

- `(input: { readonly environment: AuthOAuthSetupPlan["environment"]; readonly provider: AuthOAuthProviderId; readonly targets: AuthOAuthSetupPlan["targets"]; readonly transport: AuthOAuthTransportId; }) => AuthOAuthSetupPlan | null`
  - input: `{ readonly environment: AuthOAuthSetupPlan["environment"]; readonly provider: AuthOAuthProviderId; readonly targets: AuthOAuthSetupPlan["targets"]; readonly transport: AuthOAuthTransportId; }`
  - returns: `AuthOAuthSetupPlan | null`

## SUPABASE_AUTH_PROFILE_FIELDS

Kind: `value`
Module: `src/types.ts`
Source: `src/types.ts:23:14`

## SUPABASE_OAUTH_PROVIDER_DEFINITIONS

Kind: `value`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:38:14`

## SUPABASE_OAUTH_PROVIDER_IDS

Kind: `value`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:4:14`

## SUPABASE_OAUTH_SETUP_CAPABILITIES

Kind: `value`
Module: `src/oauthSetupRequirements.ts`
Source: `src/oauthSetupRequirements.ts:16:14`

## SupabaseAuthAdapter

Kind: `unknown`
Module: `src/createSupabaseAuthAdapter.ts`
Source: `src/createSupabaseAuthAdapter.ts:30:1`

## SupabaseAuthConfig

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:79:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| anonKey | property | `string` | yes |  |
| fetch | property | `SupabaseAuthFetch \| undefined` | no |  |
| oauthProviders | property | `readonly AuthOAuthProviderId[] \| undefined` | no |  |
| oauthRandomBytes | property | `SupabaseAuthRandomBytes \| undefined` | no |  |
| onOAuthLifecycleEvent | property | `SupabaseOAuthLifecycleObserver \| undefined` | no |  |
| profileVerification | property | `SupabaseAuthProfileVerificationConfig \| undefined` | no |  |
| protectedClientSession | property | `ProtectedClientSessionLifecycleDependencies \| SupabaseDeferredProtectedClientSession \| undefined` | no |  |
| storage | property | `SupabaseAuthStorage \| undefined` | no |  |
| storageKey | property | `string \| undefined` | no |  |
| url | property | `string` | yes |  |

## SupabaseAuthErrorCode

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:104:1`

## SupabaseAuthProfileField

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:30:1`

## SupabaseAuthProfileVerificationConfig

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:32:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| fields | property | `readonly ("email" \| "displayName" \| "avatarUrl" \| "username" \| "phone")[] \| undefined` | no |  |
| maxAttempts | property | `number \| undefined` | no |  |
| retryDelayMs | property | `number \| undefined` | no |  |
| table | property | `string` | yes |  |

## SupabaseAuthRandomBytes

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:15:1`

## SupabaseAuthStorage

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:17:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| getItem | method | `(key: string) => null \| Promise<null \| string> \| string` | yes |  |
| removeItem | method | `(key: string) => Promise<void> \| void` | yes |  |
| setItem | method | `(key: string, value: string) => Promise<void> \| void` | yes |  |

## SupabaseOAuthLifecycleEvent

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:58:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| correlationId | property | `string` | yes |  |
| errorCode | property | `"oauth_unavailable" \| "provider_disabled" \| "provider_misconfigured" \| "invalid_redirect_uri" \| "authorization_failed" \| "authorization_attempt_not_found" \| "invalid_callback" \| "state_mismatch" \| "pkce_mismatch" \| "callback_already_completed" \| "code_exchange_failed" \| "network_error" \| "session_persistence_failed" \| "profile_creation_failed" \| "provider_error" \| undefined` | no |  |
| provider | property | `AuthOAuthProviderId` | yes |  |
| stage | property | `"start" \| "transport" \| "callback" \| "exchange" \| "session" \| "profile"` | yes |  |
| status | property | `SupabaseOAuthLifecycleStatus` | yes |  |

## SupabaseOAuthLifecycleObserver

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:70:1`

## SupabaseOAuthLifecycleStatus

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:55:1`

## SupabaseOAuthProfileVerificationInput

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:43:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| correlationId | property | `string` | yes |  |
| provider | property | `AuthOAuthProviderId` | yes |  |
| session | property | `AuthSession` | yes |  |

## SupabaseOAuthProfileVerificationResult

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:49:1`

## SupabaseOAuthProfileVerifier

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:51:1`

## SupabaseOAuthProviderDefinition

Kind: `type`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:25:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| defaultScopes | property | `readonly string[]` | yes |  |
| id | property | `"google" \| "apple"` | yes |  |
| label | property | `string` | yes |  |
| runtimeEnvironment | property | `SupabaseOAuthRuntimeEnvironmentDefinition` | yes |  |
| secretFields | property | `readonly SupabaseOAuthSecretFieldDefinition[]` | yes |  |

## SupabaseOAuthProviderId

Kind: `unknown`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:5:1`

## SupabaseOAuthRuntimeEnvironmentDefinition

Kind: `type`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:18:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| clientId | property | `string` | yes |  |
| clientSecret | property | `string` | yes |  |
| enabled | property | `string` | yes |  |
| redirectUri | property | `string` | yes |  |

## SupabaseOAuthSecretFieldDefinition

Kind: `type`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:12:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| label | property | `string` | yes |  |
| name | property | `"clientId" \| "clientSecret"` | yes |  |
| secret | property | `boolean` | yes |  |

## SupabaseOAuthSecretPayload

Kind: `unknown`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:7:1`

## SupabaseProviderErrorCause

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:116:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| body | property | `unknown` | no |  |
| status | property | `number \| undefined` | no |  |

## SupabaseServerCallerAuthenticationConfig

Kind: `type`
Module: `src/types.ts`
Source: `src/types.ts:95:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| anonKey | property | `string` | yes |  |
| fetch | property | `SupabaseAuthFetch \| undefined` | no |  |
| url | property | `string` | yes |  |

## SupabaseServerCallerAuthenticationPort

Kind: `unknown`
Module: `src/types.ts`
Source: `src/types.ts:102:1`

## validateSupabaseOAuthSecretPayload

Kind: `function`
Module: `src/oauthProviderDefinitions.ts`
Source: `src/oauthProviderDefinitions.ts:89:1`

### Signatures

- `(provider: AuthOAuthProviderId, payload: Readonly<Record<string, string>>) => SecretStoreResult<SupabaseOAuthSecretPayload>`
  - payload: `Readonly<Record<string, string>>`
  - provider: `AuthOAuthProviderId`
  - returns: `SecretStoreResult<SupabaseOAuthSecretPayload>`

## verifySupabaseOAuthProfile

Kind: `function`
Module: `src/profileVerification.ts`
Source: `src/profileVerification.ts:52:1`

### Signatures

- `(input: { anonKey: string; config: SupabaseAuthProfileVerificationConfig; fetch: SupabaseAuthFetch; session: AuthSession; url: string; }) => Promise<SupabaseOAuthProfileVerificationResult>`
  - input: `{ anonKey: string; config: SupabaseAuthProfileVerificationConfig; fetch: SupabaseAuthFetch; session: AuthSession; url: string; }`
  - returns: `Promise<SupabaseOAuthProfileVerificationResult>`
