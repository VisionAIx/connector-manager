#!/usr/bin/env node
// SessionStart:startup hook.
//
// Resolves the active project's .connectors.yaml → bindings → adapters,
// writes a session manifest + env.json, and returns context to Claude Code
// describing which profiles were activated (never including secret values).
//
// Fails gracefully: if the vault is locked or the CLI is not installed,
// we emit a warning via additionalContext rather than erroring, so the
// Claude session still starts.

import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { stdin } from "node:process";

async function readPayload() {
  let raw = "";
  for await (const chunk of stdin) raw += chunk;
  if (!raw.trim()) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

async function runCm(args) {
  return await new Promise((resolve) => {
    const child = spawn("cm", args, { stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
    let stdout = "", stderr = "";
    child.stdout.on("data", (b) => (stdout += b.toString()));
    child.stderr.on("data", (b) => (stderr += b.toString()));
    child.on("error", (err) => resolve({ ok: false, stdout, stderr: stderr || err.message, code: -1 }));
    child.on("exit", (code) => resolve({ ok: code === 0, stdout, stderr, code: code ?? -1 }));
  });
}

function emit(lines, suppress = false) {
  const msg = Array.isArray(lines) ? lines.join("\n") : String(lines);
  const out = {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: msg,
    },
  };
  if (suppress) out.suppressOutput = true;
  process.stdout.write(JSON.stringify(out));
}

async function main() {
  const payload = await readPayload();
  const projectDir = payload.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const { ok, stdout, stderr, code } = await runCm(["activate", "--project", projectDir, "--json"]);
  if (!ok) {
    emit([
      "[connector-manager] activation skipped.",
      stderr.trim() || `cm exited with code ${code}`,
      "Install the CLI with `npm i -g @connector-manager/cli` and run `cm init`.",
    ]);
    return;
  }
  let manifest;
  try { manifest = JSON.parse(stdout); } catch {
    emit(["[connector-manager] could not parse activate output"]);
    return;
  }
  if (!manifest.activations || manifest.activations.length === 0) {
    emit(["[connector-manager] no roles declared for this project."], true);
    return;
  }
  const summary = [
    `[connector-manager] activated ${manifest.activations.length} role(s) for session ${manifest.sessionId}:`,
    ...manifest.activations.map(
      (a) => `  - ${a.role} → ${a.profile} (${Object.keys(a.envDelta.set).join(", ") || "no env"})`,
    ),
  ];
  if (manifest.warnings?.length) {
    summary.push("warnings:");
    for (const w of manifest.warnings) summary.push(`  - ${w}`);
  }
  summary.push(`session env materialized at ~/.connector-manager/run/${manifest.sessionId}/`);
  emit(summary);
}

main().catch((err) => {
  emit([`[connector-manager] hook error: ${err?.message ?? err}`]);
});
