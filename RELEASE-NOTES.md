# Haldhar pre-deployment notes

Base commit 59a61c0. This is a local source snapshot. No remote, account, or production data was changed.

## Local verification
- npm ci, npm run lint, npm run typecheck:server and npm run build passed on Node 24.
- Marketplace, backend, launch gates, security matrix, UI rendering, profile, chat/i18n, KYC/push, comprehensive modules and order journey passed on isolated test databases.
- node --import tsx server/tests/local_release.test.ts passed locally in production mode. It checks first-run admin credentials, fixture blocking, origin allowlisting, missing Google configuration, signup, missing phone numbers, review display values and private KYC access.
- Production phases passed 11 of 12 checks. The client Android signing keystore was unavailable. Do not substitute a new key for an existing app.

## Deployment order
1. Back up existing data and files. Test restoring to a separate environment. Review any old public KYC objects and revoke public access at their original storage provider. Legacy submissions need private migration or resubmission. No previous user records were rewritten.
2. Use the persistent Render service for the API, uploads and WebSockets. Set NODE_ENV=production, a random JWT_SECRET of at least 32 characters and a unique ADMIN_INITIAL_PASSWORD of at least 16 characters for first startup. Rotate existing default admin credentials through an authorized reset before switching over. The bootstrap variable does not reset existing accounts.
3. Set CORS_ORIGIN to the exact web origins, PUBLIC_SERVER_URL to the HTTPS backend origin if Render's external URL is unsuitable, and GOOGLE_CLIENT_ID to the OAuth audience. Check the disk mount in render.yaml for existing services. Copy old uploads before changing paths. Back up the database, uploads, chat_private and kyc_private together. Test persistence across redeploy.
4. Set VITE_API_URL to the HTTPS backend URL ending in /api/v1, VITE_WS_URL to its wss endpoint ending in /ws and VITE_GOOGLE_CLIENT_ID to the matching Google client ID. Rebuild web and Android. Keep Vercel frontend-only. The Vercel serverless fallback does not support private KYC storage.
5. Test real login, listing photos, drafts, location, chat, reports, KYC review, account removal, notifications and recovery on staging and a physical Android device. Verify the production domain, monitoring, backups and rollback. Check privacy notices and store forms against actual data handling before release.

SMS OTP remains disabled. This pass did not redesign every screen, validate every analytics or payment flow, configure third-party providers, sign Android artifacts or publish anything. Existing reports under docs describe earlier builds.
