import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { Database } from '../db/database';
import { authenticateUser } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { StorageService } from '../services/storageService';
import { sanitizeText } from '../utils/sanitize';
import { AppError } from '../utils/errors';
import { getParam } from '../utils/http';
import { logAuditEvent } from '../middleware/audit';

const router = Router();

const safeUrlSchema = z
  .string()
  .max(500)
  .optional()
  .refine(
    (val) => !val || val.trim() === '' || /^https?:\/\//i.test(val.trim()),
    { message: 'Target URL must start with http:// or https://' }
  );

const baseSponsoredAdFields = {
  title: z.string().min(2).max(120),
  sponsorName: z.string().max(120).optional(),
  description: z.string().max(400).optional(),
  imageUrl: z.string().min(5),
  ctaLabel: z.string().max(40).optional(),
  targetUrl: safeUrlSchema,
  phone: z.string().max(25).optional(),
  whatsappPhone: z.string().max(25).optional(),
  city: z.string().max(80).optional(),
  category: z.string().max(60).optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  placement: z.enum(['home_top', 'feed_inline']).default('home_top'),
  startDate: z.string().max(40).optional().nullable(),
  endDate: z.string().max(40).optional().nullable(),
  isActive: z.boolean().optional().default(true),
};

const createSponsoredAdSchema = z.object(baseSponsoredAdFields).refine(
  (data) => {
    if (data.startDate && data.endDate && data.startDate.trim() && data.endDate.trim()) {
      return data.startDate.trim() <= data.endDate.trim();
    }
    return true;
  },
  { message: 'End date must be on or after start date', path: ['endDate'] }
);

const updateSponsoredAdSchema = z.object(baseSponsoredAdFields).partial();

// Public: list currently active sponsored ads within schedule + city/category targeting
router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const placement = typeof req.query.placement === 'string' ? req.query.placement : undefined;
    const rawCity = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const rawCategory = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const today = new Date().toISOString().split('T')[0];

    let sql = `
      SELECT id, title, sponsor_name, description, image_url, cta_label, target_url, phone,
             whatsapp_phone, city, category, priority, impressions, clicks,
             placement, start_date, end_date, is_active, created_at, updated_at
      FROM sponsored_ads
      WHERE is_active = 1
        AND (start_date IS NULL OR start_date = '' OR start_date <= ?)
        AND (end_date IS NULL OR end_date = '' OR end_date >= ?)
    `;
    const params: (string | number)[] = [today, today];

    if (placement === 'home_top' || placement === 'feed_inline') {
      sql += ' AND placement = ?';
      params.push(placement);
    }

    if (rawCity && rawCity.toLowerCase() !== 'all' && rawCity.toLowerCase() !== 'all india') {
      sql += " AND (city IS NULL OR city = '' OR LOWER(city) = 'all' OR LOWER(city) = 'all india' OR LOWER(city) = LOWER(?))";
      params.push(rawCity);
    }

    if (rawCategory && rawCategory.toLowerCase() !== 'all') {
      sql += " AND (category IS NULL OR category = '' OR LOWER(category) = 'all' OR LOWER(category) = LOWER(?))";
      params.push(rawCategory);
    }

    sql += ' ORDER BY priority DESC, created_at DESC LIMIT 20';
    const rows = Database.query<any>(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// Lightweight per-IP cooldown to avoid repeat refresh / bot inflation of impressions & clicks
const ANALYTICS_COOLDOWN_MS = 60 * 1000;
const analyticsSeen = new Map<string, number>();

function allowAnalyticsEvent(req: Request, adId: string, event: 'impression' | 'click'): boolean {
  const now = Date.now();
  if (analyticsSeen.size > 5000) {
    for (const [key, ts] of analyticsSeen) {
      if (now - ts > ANALYTICS_COOLDOWN_MS) analyticsSeen.delete(key);
    }
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${ip}:${adId}:${event}`;
  const last = analyticsSeen.get(key);
  if (last && now - last < ANALYTICS_COOLDOWN_MS) {
    return false;
  }
  analyticsSeen.set(key, now);
  return true;
}

// Public analytics tracking: impression & click counters (deduplicated per IP/60s)
router.post('/:id/impression', (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = getParam(req, 'id');
    const exists = Database.get<any>('SELECT id FROM sponsored_ads WHERE id = ? AND is_active = 1', [id]);
    if (!exists) {
      throw AppError.notFound('Sponsored ad not found.');
    }
    if (!allowAnalyticsEvent(req, id, 'impression')) {
      res.json({ success: true, deduplicated: true });
      return;
    }
    Database.run(
      'UPDATE sponsored_ads SET impressions = impressions + 1 WHERE id = ? AND is_active = 1',
      [id]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/click', (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = getParam(req, 'id');
    const exists = Database.get<any>('SELECT id FROM sponsored_ads WHERE id = ? AND is_active = 1', [id]);
    if (!exists) {
      throw AppError.notFound('Sponsored ad not found.');
    }
    if (!allowAnalyticsEvent(req, id, 'click')) {
      res.json({ success: true, deduplicated: true });
      return;
    }
    Database.run(
      'UPDATE sponsored_ads SET clicks = clicks + 1 WHERE id = ? AND is_active = 1',
      [id]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Admin: list all sponsored ads (active, paused, scheduled, expired) with analytics
router.get('/admin', authenticateUser, requireRole('admin'), (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = Database.query<any>(
      'SELECT * FROM sponsored_ads ORDER BY priority DESC, created_at DESC LIMIT 100'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// Admin: create a new custom sponsored banner ad
router.post(
  '/',
  authenticateUser,
  requireRole('admin'),
  validateBody(createSponsoredAdSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as z.infer<typeof createSponsoredAdSchema>;
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const processedImage = await StorageService.processImagePayload(body.imageUrl, 'produce', baseUrl);

      const id = `sad-${uuidv4()}`;
      const now = new Date().toISOString();

      Database.run(
        `INSERT INTO sponsored_ads (
          id, title, sponsor_name, description, image_url, cta_label, target_url, phone,
          whatsapp_phone, city, category, priority, impressions, clicks,
          placement, start_date, end_date, is_active, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          sanitizeText(body.title.trim()),
          sanitizeText((body.sponsorName || '').trim()),
          sanitizeText((body.description || '').trim()),
          processedImage,
          sanitizeText((body.ctaLabel || 'Learn More').trim()) || 'Learn More',
          (body.targetUrl || '').trim(),
          (body.phone || '').trim(),
          (body.whatsappPhone || '').trim(),
          sanitizeText((body.city || 'All').trim()) || 'All',
          sanitizeText((body.category || 'All').trim()) || 'All',
          Number(body.priority) || 0,
          body.placement,
          body.startDate ? body.startDate.trim() : null,
          body.endDate ? body.endDate.trim() : null,
          body.isActive === false ? 0 : 1,
          req.user!.id,
          now,
          now,
        ]
      );

      const created = Database.get<any>('SELECT * FROM sponsored_ads WHERE id = ?', [id]);
      logAuditEvent(req.user!.id, 'admin', 'SPONSORED_AD_CREATED', 'sponsored_ads', id, {
        title: created.title,
        placement: created.placement,
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: update / toggle active state of a sponsored ad
router.patch(
  '/:id',
  authenticateUser,
  requireRole('admin'),
  validateBody(updateSponsoredAdSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getParam(req, 'id');
      const existing = Database.get<any>('SELECT * FROM sponsored_ads WHERE id = ?', [id]);
      if (!existing) {
        throw AppError.notFound('Sponsored ad not found.');
      }

      const body = req.body as z.infer<typeof updateSponsoredAdSchema>;
      const nextStart = body.startDate !== undefined ? (body.startDate ? body.startDate.trim() : null) : existing.start_date;
      const nextEnd = body.endDate !== undefined ? (body.endDate ? body.endDate.trim() : null) : existing.end_date;
      if (nextStart && nextEnd && nextStart > nextEnd) {
        throw AppError.badRequest('End date must be on or after start date.', 'INVALID_DATE_RANGE');
      }

      let nextImage = existing.image_url;
      if (body.imageUrl !== undefined) {
        const baseUrl = `${req.protocol}://${req.get('host')}`;
        nextImage = await StorageService.processImagePayload(body.imageUrl, 'produce', baseUrl);
      }

      const now = new Date().toISOString();
      Database.run(
        `UPDATE sponsored_ads
         SET title = ?, sponsor_name = ?, description = ?, image_url = ?, cta_label = ?,
             target_url = ?, phone = ?, whatsapp_phone = ?, city = ?, category = ?, priority = ?,
             placement = ?, start_date = ?, end_date = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          body.title !== undefined ? sanitizeText(body.title.trim()) : existing.title,
          body.sponsorName !== undefined ? sanitizeText(body.sponsorName.trim()) : existing.sponsor_name,
          body.description !== undefined ? sanitizeText(body.description.trim()) : existing.description,
          nextImage,
          body.ctaLabel !== undefined ? (sanitizeText(body.ctaLabel.trim()) || 'Learn More') : existing.cta_label,
          body.targetUrl !== undefined ? body.targetUrl.trim() : existing.target_url,
          body.phone !== undefined ? body.phone.trim() : existing.phone,
          body.whatsappPhone !== undefined ? body.whatsappPhone.trim() : (existing.whatsapp_phone || ''),
          body.city !== undefined ? (sanitizeText(body.city.trim()) || 'All') : (existing.city || 'All'),
          body.category !== undefined ? (sanitizeText(body.category.trim()) || 'All') : (existing.category || 'All'),
          body.priority !== undefined ? Number(body.priority) : (existing.priority || 0),
          body.placement !== undefined ? body.placement : existing.placement,
          nextStart,
          nextEnd,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
          now,
          id,
        ]
      );

      const updated = Database.get<any>('SELECT * FROM sponsored_ads WHERE id = ?', [id]);
      logAuditEvent(req.user!.id, 'admin', 'SPONSORED_AD_UPDATED', 'sponsored_ads', id, {
        is_active: updated.is_active,
        placement: updated.placement,
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: delete a sponsored ad
router.delete('/:id', authenticateUser, requireRole('admin'), (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = getParam(req, 'id');
    const existing = Database.get<any>('SELECT id, title FROM sponsored_ads WHERE id = ?', [id]);
    if (!existing) {
      throw AppError.notFound('Sponsored ad not found.');
    }
    Database.run('DELETE FROM sponsored_ads WHERE id = ?', [id]);
    logAuditEvent(req.user!.id, 'admin', 'SPONSORED_AD_DELETED', 'sponsored_ads', id, {
      title: existing.title,
    });
    res.json({ success: true, message: 'Sponsored ad deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
