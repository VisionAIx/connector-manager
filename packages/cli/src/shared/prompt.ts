import readline from "node:readline";
import { Writable } from "node:stream";

export async function promptText(label: string, opts: { secret?: boolean } = {}): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(`cannot prompt for '${label}' (stdin is not a TTY). Pipe the value via an env var, e.g. CM_VAULT_PASSPHRASE.`);
  }
  const mutedOut = new Writable({
    write(chunk, _enc, cb) {
      if (opts.secret) {
        process.stdout.write("*");
      } else {
        process.stdout.write(chunk);
      }
      cb();
    },
  });
  const rl = readline.createInterface({
    input: process.stdin,
    output: opts.secret ? mutedOut : process.stdout,
    terminal: true,
  });
  try {
    process.stdout.write(`${label}: `);
    return await new Promise<string>((resolve) => {
      rl.question("", (answer) => resolve(answer));
    });
  } finally {
    rl.close();
    if (opts.secret) process.stdout.write("\n");
  }
}

export async function confirm(label: string, def = false): Promise<boolean> {
  const suffix = def ? "[Y/n]" : "[y/N]";
  const reply = (await promptText(`${label} ${suffix}`)).trim().toLowerCase();
  if (!reply) return def;
  return reply === "y" || reply === "yes";
}
