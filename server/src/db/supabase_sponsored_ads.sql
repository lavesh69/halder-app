-- Run once in Supabase SQL Editor to persist Sponsored Banner Ads in production (Vercel)
CREATE TABLE IF NOT EXISTS public.sponsored_ads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  sponsor_name TEXT DEFAULT '',
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  cta_label TEXT DEFAULT 'Learn More',
  target_url TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  whatsapp_phone TEXT DEFAULT '',
  city TEXT DEFAULT 'All',
  category TEXT DEFAULT 'All',
  priority INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  placement TEXT NOT NULL DEFAULT 'home_top' CHECK (placement IN ('home_top', 'feed_inline')),
  start_date TEXT DEFAULT NULL,
  end_date TEXT DEFAULT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT DEFAULT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sponsored_ads_active
  ON public.sponsored_ads (is_active, placement, priority DESC);
