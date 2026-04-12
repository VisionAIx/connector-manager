import { cmdInit } from "./commands/init.js";
import { cmdLogin } from "./commands/login.js";
import { cmdList } from "./commands/list.js";
import { cmdBind } from "./commands/bind.js";
import { cmdActivate } from "./commands/activate.js";
import { cmdExec } from "./commands/exec.js";
import { cmdDoctor } from "./commands/doctor.js";
import { cmdStatus } from "./commands/status.js";
import { cmdAdopt } from "./commands/adopt.js";
import { cmdUnlock } from "./commands/unlock.js";
import { cmdSync } from "./commands/sync.js";

const USAGE = `cm — connector-manager CLI

Usage:
  cm init                        Initialize ~/.connector-manager (vault, key source, etc.)
  cm login <connector> [name]    Add a new profile for a connector
  cm list [--adapters]           List profiles or available adapters
  cm bind <role> <profile>       Bind a role to a profile in the current project
  cm activate [--project=DIR]    Resolve project's roles and materialize session env
  cm exec [-- CMD ARGS]          Run a command with the active session env injected
  cm status [--project=DIR]      Show current bindings + resolution status
  cm doctor                      Diagnose vault, bindings, and adapter health
  cm adopt <name> [-- CMD ARGS]  Rewrite an MCP server entry to go through cm exec
  cm unlock                      Unlock vault interactively
  cm sync [enable|push|pull|status]   Optional cross-device sync

Flags (global):
  --home=DIR                     Override \$HOME for cm's state
  --json                         Structured JSON output where supported
  --help, -h                     Show this help
  --version, -v                  Show version
`;

export async function main(argv: readonly string[]): Promise<number> {
  if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
    process.stdout.write(USAGE);
    return 0;
  }
  if (argv[0] === "--version" || argv[0] === "-v") {
    process.stdout.write("cm 0.1.0\n");
    return 0;
  }
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case "init":     return cmdInit(rest);
    case "login":    return cmdLogin(rest);
    case "list":     return cmdList(rest);
    case "bind":     return cmdBind(rest);
    case "activate": return cmdActivate(rest);
    case "exec":     return cmdExec(rest);
    case "status":   return cmdStatus(rest);
    case "doctor":   return cmdDoctor(rest);
    case "adopt":    return cmdAdopt(rest);
    case "unlock":   return cmdUnlock(rest);
    case "sync":     return cmdSync(rest);
    default:
      process.stderr.write(`unknown command: ${cmd}\n\n${USAGE}`);
      return 2;
  }
}
