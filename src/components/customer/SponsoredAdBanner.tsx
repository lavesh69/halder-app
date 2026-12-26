import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Phone, X } from 'lucide-react';
import { ApiClient } from '../../api/client';
import { getWhatsAppUrl } from '../../utils/formatters';

interface SponsoredAd {
  id: string;
  title: string;
  sponsor_name: string;
  description: string;
  image_url: string;
  cta_label: string;
  target_url: string;
  phone: string;
  whatsapp_phone?: string;
  placement: 'home_top' | 'feed_inline';
}

interface Props {
  placement: 'home_top' | 'feed_inline';
  city?: string;
  category?: string;
  slotIndex?: number;
}

export const SponsoredAdBanner: React.FC<Props> = ({ placement, city, category, slotIndex = 0 }) => {
  const [ads, setAds] = useState<SponsoredAd[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const trackedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    ApiClient.getSponsoredAds({ placement, city, category })
      .then((res) => {
        if (active && Array.isArray(res)) {
          setAds(res);
          setActiveIndex(res.length > 0 ? slotIndex % res.length : 0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [placement, city, category, slotIndex]);

  useEffect(() => {
    if (placement !== 'home_top' || ads.length <= 1 || dismissed) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ads.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [placement, ads.length, dismissed]);

  const currentAd = ads[activeIndex] || ads[0];

  useEffect(() => {
    if (!currentAd?.id || dismissed) return;
    if (trackedIdsRef.current.has(currentAd.id)) return;
    trackedIdsRef.current.add(currentAd.id);
    void ApiClient.trackSponsoredAdImpression(currentAd.id);
  }, [currentAd?.id, dismissed]);

  if (dismissed || !currentAd) return null;

  const waNumber = currentAd.whatsapp_phone || currentAd.phone || '';
  const handleTrackClick = () => {
    void ApiClient.trackSponsoredAdClick(currentAd.id);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-gradient-to-r from-amber-50 to-emerald-50 dark:from-[#1B221D] dark:to-[#18211C] shadow-soft">
      {/* Dismiss button */}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Hide sponsored ad"
        className="absolute top-2 right-2 z-10 p-1 rounded-full bg-black/50 hover:bg-black/70 text-white transition"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="flex flex-col sm:flex-row items-stretch">
        <div className="sm:w-44 h-36 sm:h-auto shrink-0 relative bg-zinc-200 dark:bg-zinc-800">
          <img
            src={currentAd.image_url}
            alt={currentAd.title}
            className="w-full h-full object-cover"
          />
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-amber-300 text-[9px] font-black uppercase tracking-wider">
            Sponsored
          </span>
        </div>

        <div className="flex-1 p-3.5 sm:p-4 pr-9 flex flex-col justify-between gap-2 min-w-0">
          <div className="space-y-0.5">
            {currentAd.sponsor_name && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {currentAd.sponsor_name}
              </span>
            )}
            <h3 className="font-black text-sm sm:text-base text-zinc-900 dark:text-white leading-snug">
              {currentAd.title}
            </h3>
            {currentAd.description && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">
                {currentAd.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {currentAd.target_url && (
                <a
                  href={currentAd.target_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleTrackClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#176B45] hover:bg-[#124C36] text-white text-xs font-bold transition"
                >
                  <span>{currentAd.cta_label || 'Learn More'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {waNumber && (
                <a
                  href={getWhatsAppUrl(waNumber, `Namaste! I saw your sponsored ad "${currentAd.title}" on HALDHAR.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleTrackClick}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-white text-xs font-bold transition"
                >
                  <span>WhatsApp</span>
                </a>
              )}
              {currentAd.phone && (
                <a
                  href={`tel:${currentAd.phone.replace(/\s+/g, '')}`}
                  onClick={handleTrackClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-50 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{currentAd.target_url ? 'Call' : (currentAd.cta_label || 'Call Now')}</span>
                </a>
              )}
            </div>

            {ads.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev - 1 + ads.length) % ads.length)}
                  aria-label="Previous ad"
                  className="p-1 rounded-full bg-white/80 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center gap-1">
                  {ads.map((ad, idx) => (
                    <button
                      key={ad.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Show ad ${idx + 1}`}
                      className={`w-1.5 h-1.5 rounded-full transition ${
                        idx === activeIndex ? 'bg-[#176B45] w-3' : 'bg-zinc-400/60'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % ads.length)}
                  aria-label="Next ad"
                  className="p-1 rounded-full bg-white/80 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
