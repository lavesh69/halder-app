import { isAllowedOrigin } from './config/origins';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { env } from './config/env';
import apiRouter from './routes';
import { errorHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimiter';
import { sanitizeRequestInputs } from './middleware/sanitizeMiddleware';
import { deviceBanMiddleware } from './middleware/deviceBanMiddleware';
import { getDatabase } from './db/database';
import { createTursoMiddleware } from './db/turso';
import { createSupabaseMiddleware, isSupabaseEnabled } from './db/supabaseSync';

export const app = express();
app.disable('x-powered-by'); // Prevent server technology fingerprinting
app.set('trust proxy', 1);

// Security Headers & Content Security Policy (OWASP Banking & AgriTech Standard)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://accounts.google.com',
          'https://*.trycloudflare.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://images.unsplash.com',
          'https://*.trycloudflare.com',
        ],
        connectSrc: [
          "'self'",
          'https://accounts.google.com',
          'https://*.trycloudflare.com',
          'https://halder-app.vercel.app',
          'ws:',
          'wss:',
        ],
        frameSrc: ["'self'", 'https://accounts.google.com'],
        frameAncestors: ["'none'"], // Strict Clickjacking prevention
        objectSrc: ["'none'"],
        upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
      },
    },
    frameguard: { action: 'deny' },
    xContentTypeOptions: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    dnsPrefetchControl: { allow: false },
    originAgentCluster: true,
  })
);

// CORS Policy (supports Vercel production/previews, Capacitor Android/iOS, and local dev)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || isAllowedOrigin(origin) || env.NODE_ENV === 'development') {
        callback(null, true);
      } else {
        callback(new Error('CORS request blocked from origin: ' + origin));
      }
    },
    credentials: true,
  })
);

// Body & Cookie Parsers (10MB limit for secure image uploads)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Global Input Sanitization (Anti-XSS & Script Injection defense)
app.use(sanitizeRequestInputs);

// Rate Limiting on API
app.use('/api', apiLimiter);

// Global Permanent Hardware Device Ban Enforcement
app.use('/api', deviceBanMiddleware);

// Deny legacy document URLs until existing documents are migrated privately.
app.use('/uploads/kyc', (_req, res) => { res.sendStatus(404); });

// Serve static uploads with nosniff and isolated CSP
const activeUploadDir = process.env.VERCEL ? path.join('/tmp', 'uploads') : env.UPLOAD_DIR;
app.use(
  '/uploads',
  express.static(activeUploadDir, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
    },
  })
);
if (process.env.VERCEL) {
  app.use(
    '/uploads',
    express.static(env.UPLOAD_DIR, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
      },
    })
  );
}

// Root Health
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', app: 'HALDER Backend API' });
});

// Sync & Write-Through Middleware for Cloud DBs (Supabase Postgres / Turso SQLite; no-op on local SQLite)
app.use('/api/v1', createSupabaseMiddleware(getDatabase));
if (!isSupabaseEnabled()) {
  app.use('/api/v1', createTursoMiddleware(getDatabase));
}

// Mount Versioned API
app.use('/api/v1', apiRouter);

// Centralized Error Handler
app.use(errorHandler);
