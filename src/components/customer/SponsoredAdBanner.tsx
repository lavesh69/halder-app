import React, { useEffect, useState } from 'react';
import { ExternalLink, Phone } from 'lucide-react';
import { ApiClient } from '../../api/client';

interface SponsoredAd {
  id: string;
  title: string;
  sponsor_name: string;
  description: string;
  image_url: string;
  cta_label: string;
  target_url: string;
  phone: string;
  placement: 'home_top' | 'feed_inline';
}

interface Props {
  placement: 'home_top' | 'feed_inline';
}

export const SponsoredAdBanner: React.FC<Props> = ({ placement }) => {
  const [ads, setAds] = useState<SponsoredAd[]>([]);

  useEffect(() => {
    let active = true;
    ApiClient.getSponsoredAds(placement)
      .then((res) => {
        if (active && Array.isArray(res)) {
          setAds(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [placement]);

  if (ads.length === 0) return null;

  const ad = ads[0];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-gradient-to-r from-amber-50 to-emerald-50 dark:from-[#1B221D] dark:to-[#18211C] shadow-soft">
      <div className="flex flex-col sm:flex-row items-stretch">
        <div className="sm:w-44 h-36 sm:h-auto shrink-0 relative bg-zinc-200 dark:bg-zinc-800">
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full h-full object-cover"
          />
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-amber-300 text-[9px] font-black uppercase tracking-wider">
            Sponsored
          </span>
        </div>

        <div className="flex-1 p-3.5 sm:p-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="space-y-0.5">
            {ad.sponsor_name && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {ad.sponsor_name}
              </span>
            )}
            <h3 className="font-black text-sm sm:text-base text-zinc-900 dark:text-white leading-snug">
              {ad.title}
            </h3>
            {ad.description && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">
                {ad.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {ad.target_url && (
              <a
                href={ad.target_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#176B45] hover:bg-[#124C36] text-white text-xs font-bold transition"
              >
                <span>{ad.cta_label || 'Learn More'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {ad.phone && (
              <a
                href={`tel:${ad.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-50 transition"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>{ad.target_url ? 'Call' : (ad.cta_label || 'Call Now')}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
