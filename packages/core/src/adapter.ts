import type { Profile, ActivationResult, EnvDelta } from "./types.js";

export interface LoginContext {
  readonly promptText: (label: string, opts?: { secret?: boolean }) => Promise<string>;
  readonly openBrowser: (url: string) => Promise<void>;
  readonly scopeDir: string;
  readonly env: NodeJS.ProcessEnv;
}

export interface ActivateContext {
  readonly scopeDir: string;
  readonly projectPath: string;
  readonly sessionId: string;
  readonly role: string;
}

export interface DoctorReport {
  readonly ok: boolean;
  readonly messages: readonly string[];
}

export interface Adapter {
  readonly id: string;
  readonly displayName: string;
  readonly kinds: readonly string[];
  readonly authFlavor: "env-var" | "cli" | "oauth";
  readonly supportsHotSwap?: boolean;

  login(ctx: LoginContext, opts: { name: string }): Promise<Profile>;
  logout?(profile: Profile): Promise<void>;
  activate(profile: Profile, ctx: ActivateContext): Promise<ActivationResult>;
  deactivate?(profile: Profile, ctx: ActivateContext): Promise<void>;
  test?(profile: Profile): Promise<DoctorReport>;

  envDeltaForProfile?(profile: Profile): EnvDelta;
}
