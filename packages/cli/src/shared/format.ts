import type { Profile } from "@connector-manager/core";

export function fmtProfile(p: Profile): string {
  const label = p.label ? ` (${p.label})` : "";
  const last = p.lastUsedAt ? ` · used ${fmtRel(p.lastUsedAt)}` : "";
  return `  ${p.connector}:${p.name}${label}${last}`;
}

export function fmtRel(iso: string): string {
  const delta = Date.now() - Date.parse(iso);
  if (Number.isNaN(delta)) return iso;
  const s = Math.floor(delta / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export function redact(token: string): string {
  if (!token) return "";
  if (token.length <= 8) return "****";
  return `${token.slice(0, 4)}…${token.slice(-4)}`;
}
