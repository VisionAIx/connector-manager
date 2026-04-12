# Contributing

Thanks for considering a contribution.

## Quick loop

```bash
git clone https://github.com/connector-manager/connector-manager
cd connector-manager
npm install
npm run build
npm test
```

The test suite uses `node:test` (built into Node 20+). No jest/vitest
required.

## Adding an adapter

Read `docs/ADAPTERS.md`. A reference PR to copy:
`packages/adapters/replicate` — it's the smallest real adapter.

Minimum bar for a PR:

1. Adapter implements `login`, `activate`, and `test`.
2. Probe endpoint is an identity/account endpoint, not a data endpoint.
3. At least two unit tests: happy-path `activate` and wrong-token `test`.
4. No `console.log` of secret values.
5. A README in the adapter's folder that documents where to get a token
   and the minimum scopes required.

## Code style

- TypeScript strict mode, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`.
- Node 20.11+ target, ESM only.
- No runtime dependencies beyond what's already in the monorepo unless
  you open an issue first.
- Keep adapter packages zero-dep (only `@connector-manager/core`). Fetch
  via the global `fetch` built into Node.

## Commit messages

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`). Scope is the
package, e.g. `feat(adapter-github-cli): probe on login`.
