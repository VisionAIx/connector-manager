# Sync (optional, opt-in)

Sync lets you share an encrypted vault across your own machines. It is
**off by default**, always.

## Zero-knowledge design

- The vault is **already** AES-256-GCM encrypted on disk. Sync takes
  that ciphertext, wraps it once more with a **sync key** (a separate
  32-byte key derived from a *sync passphrase* you pick), and uploads
  the double-wrapped blob.
- The server sees:
  - A row owner (Supabase `auth.uid()`)
  - An opaque ciphertext blob
  - A monotonic `updated_at`
- The server **never** sees the master vault key or the sync
  passphrase.

## Supabase schema

```sql
create table if not exists vault_blobs (
  owner uuid primary key references auth.users(id) on delete cascade,
  ciphertext bytea not null,
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);

alter table vault_blobs enable row level security;

create policy "owner can read own blob"
  on vault_blobs for select
  using (owner = auth.uid());

create policy "owner can upsert own blob"
  on vault_blobs for insert with check (owner = auth.uid());

create policy "owner can update own blob"
  on vault_blobs for update
  using (owner = auth.uid())
  with check (owner = auth.uid());
```

## Conflict resolution

v1 uses **last-writer-wins on `client_ts`**. The server rejects an
upload whose `client_ts` predates the stored row by more than a small
clock-skew margin.

If a conflict occurs, `cm sync pull --force` downloads the remote copy
and writes the local to `vault.enc.conflict-<ts>`. You then decide
which to keep.

## Implementation status

The sync package (`@connector-manager/sync`) is **not yet included**
in 0.1.0. This file reserves the schema and the UX so we don't paint
ourselves into a corner. Watch `packages/sync/` in the monorepo.
