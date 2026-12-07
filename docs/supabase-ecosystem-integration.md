# GlitchWorks ecosystem integration — blocked pending schema discovery

The Supabase browser-client foundation is **not connected to gameplay or the
account provider**. Existing Netlify Identity, Netlify Database, local API,
wallets, saves, and guest gameplay remain unchanged. Setting the two Vite
variables alone does not switch providers, migrate data, or establish shared
wallet synchronization. No Supabase project or database objects were created.

## Required discovery before implementation

An authorized project owner must provide read-only schema and integration
information for the existing `glitchworks-ecosystem` project (with no secrets):

- Canonical profile, wallet/ledger, game-save, achievements, inventory,
  leaderboard and game registry tables/views, columns, keys, constraints,
  indexes, RLS policies, grants, triggers, realtime publication and functions.
- Exact reward, purchase, score and save RPC/Edge Function signatures, their
  authorization, validation, idempotency, rate limits, and error contracts;
  existing progression formulas, identifiers and registered game IDs.
- Existing Base44 client/server integration or non-secret documentation,
  account linkage model, supported login providers and redirect configuration.
- Actual production AFTERIMAGE URL and registered ecosystem game links; the
  repository does not establish which deployment hostname is authoritative.
- An approved ownership-verification, reconciliation, rollback and staging
  plan for linking Netlify Identity accounts and moving legacy data. Email
  matching alone must not be treated as proof of ownership.

Do not send database passwords, service-role keys, access tokens, or player
data in chat. Provide a sanitized schema-only export and existing integration
contract, or arrange authorized read-only access through an approved channel.

## Browser configuration

The future frontend uses `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` at build time. Both are public in browser
bundles; never use secret or service-role credentials there. The client is
lazy, configured for supported persistent sessions, token refresh and URL
session detection; its authentication behavior is not integrated or verified.
Supabase sessions on one origin do not automatically transfer to another.

## Redirects (not yet configured)

Exact production redirect URLs cannot be determined without the real deployed
origin and the final callback/recovery routes. Do not register guessed URLs.
Once routes are implemented and the hostname confirmed, add those exact HTTPS
URLs to the existing Supabase Auth URL allowlist, and register the existing
project's Supabase OAuth callback (`<project URL>/auth/v1/callback`) with Google.
Confirmation and recovery email templates must also match the chosen flow.
Preview and local origins require separate, explicitly allowed redirects.

## Cutover gates

Inspect existing schema and policies first; map to canonical APIs without
creating conflicting objects. Test against an approved staging environment,
including cross-game wallet transactions, RLS denial, duplicate claims, save
conflicts, unverified scores and verified migration with rollback. Keep the
production Netlify backend and data intact until migration is verified and
explicitly approved. AFTERIMAGE currently uses `afterimage` as its legacy game
ID; confirm that it is available and approved in the shared registry before
reserving or using it there.
