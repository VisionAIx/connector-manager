export interface Profile {
  readonly connector: string;
  readonly name: string;
  readonly kind: string;
  readonly label?: string;
  readonly createdAt: string;
  readonly lastUsedAt?: string;
  readonly data: Record<string, unknown>;
}

export type ProfileId = `${string}:${string}`;

export const profileId = (p: Pick<Profile, "connector" | "name">): ProfileId =>
  `${p.connector}:${p.name}` as ProfileId;

export interface RoleSpec {
  readonly id: string;
  readonly connector: string;
  readonly description?: string;
  readonly scopes?: readonly string[];
  readonly env?: string;
  readonly required?: boolean;
}

export interface ConnectorsFile {
  readonly version: 1;
  readonly project?: string;
  readonly roles: readonly RoleSpec[];
}

export type Binding = Record<string, ProfileId>;

export interface BindingsStore {
  readonly version: 1;
  readonly bindings: Record<string, Binding>;
}

export interface EnvDelta {
  readonly set: Record<string, string>;
  readonly unset: readonly string[];
}

export interface ActivationResult {
  readonly role: string;
  readonly profile: ProfileId;
  readonly ready: boolean;
  readonly envDelta: EnvDelta;
  readonly files: readonly { readonly path: string; readonly purpose: string }[];
  readonly notes?: readonly string[];
}

export interface SessionManifest {
  readonly sessionId: string;
  readonly project: string;
  readonly createdAt: string;
  readonly activations: readonly ActivationResult[];
  readonly warnings: readonly string[];
}
