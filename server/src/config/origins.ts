import { env } from './env';
const allowedOrigins = new Set(
  [
    ...env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean),
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
  ].filter(Boolean)
);

export function isAllowedOrigin(origin: string): boolean {
  if (allowedOrigins.has(origin)) return true;
  if (env.NODE_ENV === 'production') return false;
  // Allow Vercel preview deployments for this HALDER project
  if (/^https:\/\/halder-[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  // Allow localhost/127.0.0.1 on any port during development
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}
