# GlitchWorks Account & Cloud Sync — Supabase + Netlify Setup Guide

AFTERIMAGE includes a production-ready **GlitchWorks Account & Cross-Device Cloud Sync** system designed to share one universal account and GlitchCoin wallet across AFTERIMAGE and future GlitchWorks titles.

## Production Setup (Supabase + Netlify Free Tier)

1. **Create a Supabase project** for GlitchWorks with Data API enabled, automatic API access for new tables disabled (least-privilege), and automatic Row Level Security enabled.
2. **Run `supabase/setup.sql`**:
   - Open **SQL Editor → New query** in Supabase.
   - Paste the entire contents of `supabase/setup.sql` and click **Run**.
   - The script is idempotent (safe to re-run) and creates all 8 `gw_*` tables, 33 cosmetic prices, 32 achievement rewards, auth triggers + backfill, server-side monotonic merge & atomic wallet RPCs, strict Row Level Security policies, explicit `GRANT`/`REVOKE` Data API access rules, and reloads the PostgREST schema cache.
3. **Configure Authentication Redirect URLs** (**Authentication → URL Configuration**):
   - **Site URL**: `https://afterimage-by-glitchworks.netlify.app`
   - **Additional Redirect URLs**:
     - `https://afterimage-by-glitchworks.netlify.app`
     - `https://afterimage-by-glitchworks.netlify.app/`
     - `https://afterimage-by-glitchworks.netlify.app/**`
     - `https://afterimage-by-glitchworks.netlify.app/?gw_recovery=1`
     - `http://localhost:5173` (optional, for local testing)
     - `http://localhost:5173/**` (optional, for local testing)
4. **Enable Providers** (**Authentication → Sign In / Providers**):
   - **Email**: Enabled by default (supports sign-up, sign-in, and password recovery emails).
   - **Google**: Toggle on and enter your Google OAuth 2.0 Web Client ID & Secret from Google Cloud Console. Add `https://<your-project-ref>.supabase.co/auth/v1/callback` as an Authorized redirect URI in Google Cloud Console.
5. **Configure Netlify Environment Variables** (**Site configuration → Environment variables**):
   - `VITE_SUPABASE_URL` — your Supabase Project URL (`https://<project-ref>.supabase.co`)
   - `VITE_SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable key (`sb_publishable_...`)
   - *(Legacy `VITE_SUPABASE_ANON_KEY` is also accepted as a fallback if `VITE_SUPABASE_PUBLISHABLE_KEY` is unset. Never expose a `secret` / `service_role` key in `VITE_*` variables.)*
   - Trigger a Netlify deploy after saving variables.

## Local / Sandbox Development Server

When Supabase environment variables are not set, AFTERIMAGE automatically targets `/api` (proxied to `server/index.mjs` on port `8787`):

```bash
npm run server   # Node 22 + SQLite API on 0.0.0.0:8787
npm run dev      # Vite dev server on 0.0.0.0:5173
```

## Multi-Game Compatibility

Future GlitchWorks titles can connect to the same Supabase project with their own `game_id` slug (e.g., `comet-dodge`). Players automatically share `gw_profiles`, authentication credentials, and `gw_wallet_ledger`, while `gw_game_saves`, `gw_guest_migrations`, and `gw_leaderboard_entries` stay isolated per `game_id`.
