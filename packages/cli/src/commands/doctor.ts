import { access } from "node:fs/promises";
import { constants as fsC } from "node:fs";
import type { Adapter } from "@connector-manager/core";
import { buildContext, readInit } from "../shared/context.js";

export async function cmdDoctor(args: readonly string[]): Promise<number> {
  const ctx = await buildContext(args);
  const report: { name: string; ok: boolean; detail: string }[] = [];

  const init = await readInit(ctx.paths);
  report.push({
    name: "cm init",
    ok: init !== null,
    detail: init ? `config v${init.version}, keySource=${init.vault.keySource}` : "run `cm init`",
  });

  let vaultOk = false;
  let vaultDetail = "(not tested)";
  try {
    if (await ctx.vault.backend.isUnlocked()) {
      const list = await ctx.vault.list();
      vaultOk = true;
      vaultDetail = `unlocked, ${list.length} profile(s)`;
    } else {
      vaultDetail = "locked (key source not available without interaction)";
    }
  } catch (err) {
    vaultDetail = `vault error: ${(err as Error).message}`;
  }
  report.push({ name: "vault", ok: vaultOk, detail: vaultDetail });

  const adapters = ctx.registry.list();
  report.push({
    name: "adapters",
    ok: adapters.length > 0,
    detail: `${adapters.length} registered: ${adapters.map((a: Adapter) => a.id).join(", ")}`,
  });

  for (const p of (vaultOk ? await ctx.vault.list() : [])) {
    const adapter = ctx.registry.list().find((a: Adapter) => a.id === p.connector);
    if (!adapter?.test) continue;
    try {
      const r = await adapter.test(p);
      report.push({ name: `${p.connector}:${p.name}`, ok: r.ok, detail: r.messages.join("; ") });
    } catch (err) {
      report.push({ name: `${p.connector}:${p.name}`, ok: false, detail: (err as Error).message });
    }
  }

  if (ctx.jsonOutput) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    return report.every((r) => r.ok) ? 0 : 1;
  }
  for (const r of report) {
    const icon = r.ok ? "[ok]" : "[!!]";
    process.stdout.write(`${icon} ${r.name.padEnd(24)} ${r.detail}\n`);
  }
  return report.every((r) => r.ok) ? 0 : 1;
}
