<!--
Thanks for contributing!

For adapter PRs, please also confirm:
- Probe endpoint is a read-only identity endpoint (/user, /account, /whoami)
- No token values are logged or printed
- Tests include happy-path activate + wrong-token test
- README in the adapter folder documents where to get a token and required scopes

See docs/ADAPTERS.md for the full contributor bar.
-->

## Summary

<!-- What does this PR change, and why? -->

## Type

- [ ] Bug fix
- [ ] New feature
- [ ] New adapter
- [ ] Documentation
- [ ] CI / tooling
- [ ] Security fix

## Test plan

- [ ] `npm test` passes locally
- [ ] `node scripts/fuzz-vault.mjs` passes (if touching `packages/core/src/vault/`)
- [ ] Added regression test(s) for the reported issue or new behavior

## Security checklist (for PRs touching vault, adapters, or workflows)

- [ ] No secret values added to logs, stdout/stderr, test fixtures, or commit messages
- [ ] GitHub Actions are pinned by SHA with a `# vX.Y.Z` trailing comment
- [ ] GITHUB_TOKEN permissions follow least-privilege
- [ ] No new network calls added to `packages/core` (network belongs to adapters)
