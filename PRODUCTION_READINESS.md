# HALDHAR Production Readiness Report

**Repository:** `https://github.com/lavesh69/halder-app`  
**Base Commit on `main`:** `59a61c0`  
**Live Web App:** `https://halder-app.vercel.app/`

## 1. Current Launch Verdict

- **Web Application (Vercel + Supabase):** **GO (after manual env/SQL checks below)**
- **Android Play Store Release (APK/AAB):** **NO-GO (blocked on external GitHub Actions `workflow` scope & signing secrets)**

## 2. Verified Fixes Completed on `main`

- **CI/CD & Testing:**
  - `HALDER SaaS CI/CD Pipeline` passed on `1f2b7e1` (`53151723888`), `c349f6d` (`53152399294`), and `59a61c0` (`53152705344`).
  - Seeded `mandi_prices` for fresh CI databases (`bc5bdd4`).
  - Fixed standalone `server/tests/production_phases.test.ts` migrations and CI keystore guard (`1f2b7e1`).
- **Authentication & Privacy:**
  - Fixed direct login bounce after signup (`ee1a305`).
  - Password-gated account deletion with full PII scrubbing across `users`, `farmer_profiles` (bank, UPI, KYC), `products`, `saved_searches`, `auth_identities`, `notifications`, `favorites`, `addresses`, and `carts` (`59a61c0`).
  - Removed simulated KYC document presets and stopped caching sensitive KYC data in `localStorage` (`c349f6d`).
  - Enforced seller `show_phone_number` privacy in public `GET /farmers` (`c349f6d`).
- **Data Persistence, Storage & Backups:**
  - Added retry + HTTP `503` failure reporting to `supabaseSync.ts` write flush (`59a61c0`).
  - Enforced MIME/size checks and removed silent `/tmp` upload fallback on Vercel (`59a61c0`).
  - Moved `server/scripts/backup.ts` snapshots onto the persistent disk directory alongside `DB_PATH` with `PRAGMA integrity_check` verification (`59a61c0`).
- **Admin, Stock, Reviews & Alerts:**
  - Connected Admin user management (`create`, `role`, `toggle-status`, `delete`) and farmer verification to persistent backend APIs with RBAC (`c349f6d`).
  - Removed false offline success messages in `StockControlModal.tsx` and `SavedSearchesModal.tsx` (`c349f6d`).
  - Fixed direct farmer review HTTP 500 by migrating `reviews.order_id` to nullable `UNIQUE` and blocking self-reviews and duplicate direct reviews (`c349f6d`).
- **Frontend, Offline & Permissions:**
  - Live `Permissions-Policy: camera=(self), geolocation=(self), microphone=(self)` confirmed (`1f2b7e1`).
  - Fixed exact-location offline caching in `public/sw.js` (`v25`) and removed fake `setTimeout` voice search fallbacks (`0a68387`).
  - Added `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, and `halder-app.vercel.app` App Links host to `AndroidManifest.xml` (`0a68387`).
  - Eliminated duplicate user/metadata API calls on location switch (`0a68387`).
  - Fixed Android hardware back button listener leak (`0a68387`).
  - Removed fabricated farmer profile defaults (`NPOP Certified Organic`, `8.5 Acres`, `Natural Rainwater & Deep Aquifer`, `10+ Years`) (`59a61c0`).

## 3. Automated Checks Status

- `npm run lint` (`oxlint src server --deny-warnings`): **0 warnings, 0 errors** (238 files)
- `npm run typecheck:server`: **0 errors**
- `npm run build` (`tsc -b`, `vite build`, `esbuild api/index.js`): **passed**
- `npm run test:ui`: **10/10 passed**
- `HALDER SaaS CI/CD Pipeline` on GitHub Actions (`53152705344`): **passed**
- Isolated regression tests (account deletion, storage, backup, reviews, admin CRUD, phone privacy): **passed**
- Live `/api/v1/health`: **`healthy`**; `/api/v1/ready`: **`ready`** (`supabase-postgres`)

## 4. Remaining External Dependencies

1. **GitHub `workflow` scope:** Push local `.github/workflows/build-apk.yml` and `.github/workflows/deploy-staging.yml` with a token that has `workflow` scope.
2. **GitHub Actions Secrets (Android Release Signing):**
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. **GitHub Actions Secrets (Optional Staging VM):**
   - `STAGING_SSH_HOST`
   - `STAGING_SSH_USER`
   - `STAGING_SSH_KEY`
4. **Production Environment Configuration (Vercel + Supabase):**
   - Set strong `JWT_SECRET`, `ADMIN_INITIAL_PASSWORD`, `GOOGLE_CLIENT_ID`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SYNC_SECRET`.
   - Execute `server/src/db/supabase_sponsored_ads.sql` in Supabase SQL Editor if not yet applied.
   - Verify Supabase KYC storage bucket is configured as **private**.
5. **Real Android Device QA:** Verify APK/AAB on a physical Android device or emulator before Play Store upload.
