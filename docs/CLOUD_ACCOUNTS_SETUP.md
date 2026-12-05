# GlitchWorks Account & Cloud Sync — Netlify Deployment Guide

AFTERIMAGE includes a complete, production-ready **GlitchWorks Account & Cross-Device Cloud Sync** system designed to share a single account and universal GlitchCoin wallet across AFTERIMAGE and future GlitchWorks titles.

## Recommended Production Setup for Netlify (Free Tier — Supabase)

Zero coding or manual table creation required:

1. **Create a free Supabase project** at [supabase.com](https://supabase.com) (free tier includes PostgreSQL, Auth, Google OAuth, and password reset emails).
2. **Initialize the GlitchWorks database & server-controlled wallet functions**:
   - Open **SQL Editor** in your Supabase project.
   - Copy and run the entire contents of `supabase/migrations/001_glitchworks_accounts.sql`.
3. **Configure Authentication Redirect URLs**:
   - In Supabase **Authentication → URL Configuration**:
     - Set **Site URL** to `https://afterimage-by-glitchworks.netlify.app`
     - Add `https://afterimage-by-glitchworks.netlify.app/**` to **Redirect URLs**.
4. **Enable Google Sign-In (optional, for "Continue with Google")**:
   - In Supabase **Authentication → Providers → Google**, toggle Google on and enter your Google OAuth Client ID and Secret from Google Cloud Console (authorized redirect URI shown inside Supabase).
5. **Connect Netlify**:
   - In Netlify **Site configuration → Environment variables**, add:
     - `VITE_SUPABASE_URL` — your Supabase Project URL
     - `VITE_SUPABASE_ANON_KEY` — your Supabase anon/public key
   - Trigger a redeploy on Netlify.

## Self-Hosted / Local Development Server

During local development and inside Arena live preview, run:

```bash
npm run server   # starts Node 22 + SQLite API on port 8787
npm run dev      # starts Vite on port 5173 and proxies /api -> 127.0.0.1:8787
```

Email/password registration, persistent `HttpOnly` cookie sessions, cross-device save sync, atomic GlitchCoin wallet transactions, guest migration, and global leaderboards work immediately with zero external accounts. Optionally set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (for Google OAuth 2.0 + PKCE) and `RESEND_API_KEY` (for automated password recovery emails).

## Multi-Game Compatibility

Future GlitchWorks titles can connect to the same Supabase project (or self-hosted GlitchWorks API) using their own `game_id` slug (e.g. `comet-dodge`). Players automatically share their profile (`gw_profiles`), login credentials, and universal GlitchCoin wallet (`gw_wallet_ledger`), while each game stores isolated versioned saves (`gw_game_saves`) and rankings (`gw_leaderboard_entries`).
