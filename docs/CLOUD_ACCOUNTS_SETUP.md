# GlitchWorks Account & Cloud Sync — Netlify Native Setup Guide

AFTERIMAGE powers player accounts, cross-device cloud saves, universal GlitchCoins, cosmetic purchases, guest progress migration, and global leaderboards entirely on **Netlify's native platform stack** — with **zero external third-party backends**, **zero manual SQL scripts**, and **zero exposed database credentials**.

## Architecture

| Layer | Official Package | Purpose |
| :--- | :--- | :--- |
| **Authentication** | `@netlify/identity` | Email/password registration, sign-in, sign-out, persistent `nf_jwt` session cookies, password recovery, email confirmation, invite links, and optional 1-click Google OAuth |
| **Managed Database** | `@netlify/database` | Automatically provisioned PostgreSQL database with isolated per-branch Deploy Preview databases |
| **Automatic Migrations** | `netlify/database/migrations/` | Executed automatically during every Netlify deploy before publishing (no manual table creation) |
| **Server API** | `@netlify/functions` (`netlify/functions/api.mts`) | Functions v2 routes at `/api/*` enforcing server-side JWT verification, CSRF origin checks, atomic `FOR UPDATE` GlitchCoin wallet transactions, duplicate reward locks, cosmetic ownership checks, and conflict-aware save merging |

> **Security**: `NETLIFY_DB_URL` is injected strictly on the server inside Netlify Functions and is never imported by or exposed to browser code.

---

## Netlify Plan Requirements

- **Netlify Database** (`@netlify/database`) and **Netlify Identity** (`@netlify/identity`) are available on **Netlify Credit-based plans** (Identity includes unlimited active users at no additional cost).
- If the site is on a legacy plan without Netlify Database or before Identity is enabled, AFTERIMAGE automatically detects the status, displays an honest notice in the **SIGN IN** dialog, and keeps **100% of local guest gameplay and saves working offline/locally**.

---

## Production Setup (Netlify Dashboard — ~1 Minute)

1. **Deploy the branch/PR to Netlify**
   - Because `@netlify/database` is installed in `package.json`, Netlify automatically provisions the managed PostgreSQL database on deploy.
   - Netlify automatically executes `netlify/database/migrations/20261204120000_init_glitchworks_accounts/migration.sql` before publish, creating all 8 `gw_*` tables, indexes, integrity checks, 33 cosmetics, and 32 achievements idempotently.
   - No `VITE_*` environment variables need to be set.

2. **Enable Netlify Identity** *(required once per site)*
   - Open your site in the **Netlify Dashboard → Identity → Enable Identity**.
   - Under **Registration preferences**, keep **Open** enabled so players can register with email & password.
   - *(Optional)* Under **Emails**, customize sender/templates or enable auto-confirmation if you prefer instant sign-in without clicking a verification email.

3. **Enable Google Sign-In** *(optional — 1-click, no external Google Cloud setup needed)*
   - Open **Identity → Registration → External providers → Add provider → Google**.
   - Select **Use default configuration** to use Netlify's built-in OAuth app (no Google Cloud Console client ID/secret required).
   - The **Continue with Google** button activates automatically inside AFTERIMAGE's Sign-In modal — no rebuild or redeploy required.

---

## Local Development

### Option A — Netlify CLI (mirrors production)
```bash
npm install
npx netlify dev
```
Apply pending SQL migrations to your local Netlify Database instance:
```bash
npx netlify database migrations apply
```

### Option B — Standalone Local SQLite API Server (offline / sandbox)
```bash
npm run server   # http://localhost:8787 (data/glitchworks.db)
npm run dev      # http://localhost:5173 (Vite proxies /api -> 127.0.0.1:8787)
```
The frontend automatically detects `{ provider: "api" }` when running against `server/index.mjs` locally and switches seamlessly to native Netlify Identity + Netlify Database on Netlify deployments.

---

## API Routes (`netlify/functions/api.mts`)

- `GET /api/health` — Database, migration, and Identity readiness probe
- `GET /api/auth/config` — Public capability discovery (Identity, Google OAuth, Database readiness)
- `GET /api/account/session` — Authenticated profile + versioned cloud save bootstrap
- `PATCH /api/account/profile` — Update display name, avatar color, and validated `http(s)` avatar URL
- `GET /api/wallet/ledger` — Authoritative GlitchCoin transaction history
- `POST /api/wallet/reward` — Idempotent server-calculated rewards (`level_clear`, `achievement`, `terminal`, `infinite_tier`)
- `POST /api/wallet/purchase` — Atomic `FOR UPDATE` cosmetic purchase & auto-equip
- `GET /api/sync/save` / `PUT /api/sync/save` — Monotonic conflict-aware save synchronization
- `POST /api/sync/migrate-guest` — One-time capped, anti-duplicate local guest progress migration
- `POST /api/leaderboards/submit` / `GET /api/leaderboards/global` — Online global & personal leaderboards (zero emails exposed)

## Multi-Game Compatibility (Universal GlitchWorks Account)

Future GlitchWorks titles can target the same database using their own `game_id` slug (e.g., `comet-dodge`). Players automatically share `gw_profiles`, authentication identity, and `gw_wallet_ledger`, while `gw_game_saves`, `gw_guest_migrations`, and `gw_leaderboard_entries` remain isolated per `game_id`.
