# HALDHAR Deployment Guide

## 1. Web Production Deployment (Vercel + Supabase)

1. **Connect Repository:** Import `https://github.com/lavesh69/halder-app` (`main` branch) into Vercel.
2. **Build Settings** (configured in `vercel.json`):
   - Build command: `npm run build`
   - Output directory: `dist`
   - API rewrite: `/api/(.*)` -> `/api/index.js`
3. **Required Vercel Environment Variables:**
   - Copy variable names from `.env.example`.
   - Always set a strong random `JWT_SECRET`, `ADMIN_INITIAL_PASSWORD`, `GOOGLE_CLIENT_ID`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SYNC_SECRET`.
   - Set `STORAGE_PROVIDER=s3` + AWS/R2 vars if using S3 instead of Supabase Storage.
4. **Supabase Setup:**
   - Run `server/src/db/supabase_sponsored_ads.sql` in the Supabase SQL Editor.
   - Keep the KYC document storage bucket **private**.
5. **Post-Deploy Verification:**
   - `GET https://halder-app.vercel.app/api/v1/health` -> `{"status":"healthy"}`
   - `GET https://halder-app.vercel.app/api/v1/ready` -> `{"status":"ready","database":"connected"}`
   - Verify HTTP response header includes `Permissions-Policy: camera=(self), geolocation=(self), microphone=(self)`.

## 2. Database Backup & Recovery

- **Create a Backup Snapshot (Persistent Disk):**
  ```bash
  npx tsx server/scripts/backup.ts
  ```
  - Writes snapshot to `$BACKUP_DIR` or `<dirname(DB_PATH)>/backups/halder_backup_<timestamp>.db`.
  - Forces `PRAGMA wal_checkpoint(TRUNCATE)` and runs `PRAGMA integrity_check` before succeeding.
  - Retention controlled by `BACKUP_RETENTION_COUNT` (default `10`).
- **Restore Procedure (Test in Isolation First):**
  1. Stop the backend service.
  2. Copy the current DB to a safe temp backup.
  3. Copy the verified snapshot `.db` file to `$DB_PATH`.
  4. Verify `PRAGMA integrity_check;` returns `ok`.
  5. Restart the backend and check `/api/v1/ready`.

## 3. Android APK & Signed Release AAB (GitHub Actions)

1. **Required GitHub Actions Secrets** (do **not** commit keystore files or passwords):
   - `ANDROID_KEYSTORE_BASE64`: base64 encoding of the authorized production `halder-release.jks`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
2. **Push Workflow Files** (requires a GitHub token with `workflow` scope):
   ```powershell
   git add .github/workflows/build-apk.yml .github/workflows/deploy-staging.yml
   git commit -m "chore: separate Android debug/release signing and add staging skip summary"
   git push origin main
   ```
3. **Artifacts:**
   - `HALDER-v1.0-debug-APK` builds independently on every workflow run.
   - `HALDER-v1.0-release-AAB` builds only when all 4 signing secrets are configured.

## 4. Optional Staging VM Deployment

Set `STAGING_SSH_HOST`, `STAGING_SSH_USER`, and `STAGING_SSH_KEY` in GitHub Actions Secrets. When unset, the staging workflow intentionally skips deployment and prints a warning summary.
