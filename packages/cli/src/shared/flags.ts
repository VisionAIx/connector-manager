export interface ParsedFlags {
  readonly home?: string;
  readonly json: boolean;
  readonly project?: string;
  readonly positional: readonly string[];
  readonly raw: readonly string[];
  readonly booleans: Readonly<Record<string, boolean>>;
  readonly strings: Readonly<Record<string, string>>;
}

export function parseFlags(args: readonly string[]): ParsedFlags {
  const booleans: Record<string, boolean> = {};
  const strings: Record<string, string> = {};
  const positional: string[] = [];
  let rest: string[] = [];
  let capturedRest = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--") {
      rest = args.slice(i + 1) as string[];
      capturedRest = true;
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq >= 0) {
        strings[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const next = args[i + 1];
        if (next && !next.startsWith("-")) {
          strings[a.slice(2)] = next;
          i++;
        } else {
          booleans[a.slice(2)] = true;
        }
      }
    } else if (a.startsWith("-") && a.length > 1) {
      booleans[a.slice(1)] = true;
    } else {
      positional.push(a);
    }
  }

  return {
    ...(strings["home"] ? { home: strings["home"] } : {}),
    json: Boolean(booleans["json"]),
    ...(strings["project"] ? { project: strings["project"] } : {}),
    positional,
    raw: capturedRest ? rest : [],
    booleans,
    strings,
  };
}
