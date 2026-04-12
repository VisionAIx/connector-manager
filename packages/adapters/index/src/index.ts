import type { AdapterRegistry } from "@connector-manager/core";
import githubCli from "@connector-manager/adapter-github-cli";
import vercelCli from "@connector-manager/adapter-vercel-cli";
import supabase from "@connector-manager/adapter-supabase";
import replicate from "@connector-manager/adapter-replicate";
import stripe from "@connector-manager/adapter-stripe";
import cloudflare from "@connector-manager/adapter-cloudflare";

export const BUILTIN_ADAPTERS = [
  githubCli,
  vercelCli,
  supabase,
  replicate,
  stripe,
  cloudflare,
] as const;

export function registerBuiltins(registry: AdapterRegistry): void {
  for (const a of BUILTIN_ADAPTERS) registry.register(a);
}

export {
  githubCli,
  vercelCli,
  supabase,
  replicate,
  stripe,
  cloudflare,
};
