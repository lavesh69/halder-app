import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2, Edit3, ExternalLink, Phone, RefreshCw, Eye, MousePointerClick } from 'lucide-react';
import { ApiClient } from '../../api/client';
import { compressImageFile } from '../../utils/imageCompression';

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
  city?: string;
  category?: string;
  priority?: number;
  impressions?: number;
  clicks?: number;
  placement: 'home_top' | 'feed_inline';
  start_date: string | null;
  end_date: string | null;
  is_active: number;
  created_at: string;
}

interface Props {
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const TARGET_CATEGORIES = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains',
  'Dairy',
  'Farm Equipment',
  'Livestock',
  'Organic',
  'Homemade',
  'Seeds',
  'Other',
];

const EMPTY_FORM = {
  title: '',
  sponsorName: '',
  description: '',
  imageUrl: '',
  ctaLabel: 'Learn More',
  targetUrl: '',
  phone: '',
  whatsappPhone: '',
  city: 'All',
  category: 'All',
  priority: 0,
  placement: 'home_top' as 'home_top' | 'feed_inline',
  startDate: '',
  endDate: '',
  isActive: true,
};

function getAdStatus(ad: SponsoredAd): { label: 'LIVE' | 'PAUSED' | 'SCHEDULED' | 'EXPIRED'; className: string } {
  if (!ad.is_active) {
    return { label: 'PAUSED', className: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' };
  }
  const today = new Date().toISOString().split('T')[0];
  if (ad.start_date && ad.start_date > today) {
    return { label: 'SCHEDULED', className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' };
  }
  if (ad.end_date && ad.end_date < today) {
    return { label: 'EXPIRED', className: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' };
  }
  return { label: 'LIVE', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' };
}

export const AdminSponsoredAdsTab: React.FC<Props> = ({ showToast }) => {
  const [ads, setAds] = useState<SponsoredAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadAds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getAdminSponsoredAds();
      setAds(Array.isArray(res) ? res : []);
    } catch (err: any) {
      showToast(err.message || 'Failed to load sponsored ads', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAds();
    });
    return () => {
      active = false;
    };
  }, [loadAds]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setForm((prev) => ({ ...prev, imageUrl: compressed.dataUrl }));
    } catch (err: any) {
      showToast(err.message || 'Could not process image', 'error');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Ad title is required', 'error');
      return;
    }
    if (!form.imageUrl.trim()) {
      showToast('Banner image URL or upload is required', 'error');
      return;
    }
    if (form.startDate && form.endDate && form.startDate > form.endDate) {
      showToast('End date must be on or after start date', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        sponsorName: form.sponsorName.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        ctaLabel: form.ctaLabel.trim() || 'Learn More',
        targetUrl: form.targetUrl.trim(),
        phone: form.phone.trim(),
        whatsappPhone: form.whatsappPhone.trim(),
        city: form.city.trim() || 'All',
        category: form.category.trim() || 'All',
        priority: Number(form.priority) || 0,
        placement: form.placement,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        isActive: form.isActive,
      };
      if (editingId) {
        await ApiClient.updateSponsoredAd(editingId, payload);
        showToast('Sponsored ad updated!', 'success');
      } else {
        await ApiClient.createSponsoredAd(payload);
        showToast('Sponsored ad published live!', 'success');
      }
      resetForm();
      await loadAds();
    } catch (err: any) {
      showToast(err.message || 'Failed to save sponsored ad', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (ad: SponsoredAd) => {
    try {
      await ApiClient.updateSponsoredAd(ad.id, { isActive: !ad.is_active });
      showToast(ad.is_active ? 'Ad paused' : 'Ad activated live', 'info');
      await loadAds();
    } catch (err: any) {
      showToast(err.message || 'Failed to toggle ad status', 'error');
    }
  };

  const handleEdit = (ad: SponsoredAd) => {
    setEditingId(ad.id);
    setForm({
      title: ad.title,
      sponsorName: ad.sponsor_name || '',
      description: ad.description || '',
      imageUrl: ad.image_url,
      ctaLabel: ad.cta_label || 'Learn More',
      targetUrl: ad.target_url || '',
      phone: ad.phone || '',
      whatsappPhone: ad.whatsapp_phone || '',
      city: ad.city || 'All',
      category: ad.category || 'All',
      priority: ad.priority || 0,
      placement: ad.placement,
      startDate: ad.start_date || '',
      endDate: ad.end_date || '',
      isActive: Boolean(ad.is_active),
    });
  };

  const handleDelete = async (id: string) => {
    try {
      await ApiClient.deleteSponsoredAd(id);
      showToast('Sponsored ad deleted', 'info');
      if (editingId === id) resetForm();
      await loadAds();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete sponsored ad', 'error');
    }
  };

  const totalImpressions = ads.reduce((sum, a) => sum + Number(a.impressions || 0), 0);
  const totalClicks = ads.reduce((sum, a) => sum + Number(a.clicks || 0), 0);
  const overallCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Analytics KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-4 bg-white dark:bg-[#181F1A] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-soft">
          <span className="text-[10px] font-bold uppercase text-zinc-500 block">Total Views</span>
          <span className="text-lg font-black text-zinc-900 dark:text-white">{totalImpressions.toLocaleString()}</span>
        </div>
        <div className="p-4 bg-white dark:bg-[#181F1A] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-soft">
          <span className="text-[10px] font-bold uppercase text-zinc-500 block">Total Clicks</span>
          <span className="text-lg font-black text-emerald-700 dark:text-emerald-400">{totalClicks.toLocaleString()}</span>
        </div>
        <div className="p-4 bg-white dark:bg-[#181F1A] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-soft">
          <span className="text-[10px] font-bold uppercase text-zinc-500 block">Avg CTR</span>
          <span className="text-lg font-black text-amber-600 dark:text-amber-400">{overallCtr}%</span>
        </div>
      </div>

      {/* Create / Edit Form */}
      <div className="p-5 bg-white dark:bg-[#181F1A] rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-soft space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-base text-zinc-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-emerald-600" />
              <span>{editingId ? 'Edit Sponsored Banner Ad' : 'Create Sponsored Banner Ad'}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              OLX-style custom sponsor ads with rotation, city/category targeting, scheduling, WhatsApp CTA, and CTR tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAds()}
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Ad Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Fresh Organic Seeds Sale - 20% Off"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Sponsor / Shop Name</label>
            <input
              type="text"
              value={form.sponsorName}
              onChange={(e) => setForm((p) => ({ ...p, sponsorName: e.target.value }))}
              placeholder="e.g. Kisan Agro Seeds Store"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Short Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Brief offer or tagline shown on the banner"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Banner Image URL *</label>
            <input
              type="text"
              required
              value={form.imageUrl}
              onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
              placeholder="https://... or upload below"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
            <label className="inline-block mt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer hover:underline">
              Upload image file
              <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            </label>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Placement</label>
            <select
              value={form.placement}
              onChange={(e) => setForm((p) => ({ ...p, placement: e.target.value as 'home_top' | 'feed_inline' }))}
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            >
              <option value="home_top">Home Top Carousel (above categories)</option>
              <option value="feed_inline">In-Feed Banner (every 6 product cards)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Target City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              placeholder="All (or Dehradun, Haridwar, etc.)"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">Target Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              >
                {TARGET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">Priority (0–1000)</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: Number(e.target.value) || 0 }))}
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Target Link (http/https)</label>
            <input
              type="url"
              value={form.targetUrl}
              onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))}
              placeholder="https://example.com/offer"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">Call Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">WhatsApp Number</label>
              <input
                type="tel"
                value={form.whatsappPhone}
                onChange={(e) => setForm((p) => ({ ...p, whatsappPhone: e.target.value }))}
                placeholder="Defaults to Call Phone"
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Button Text</label>
            <input
              type="text"
              value={form.ctaLabel}
              onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
              placeholder="Learn More / Shop Now"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-zinc-600 dark:text-zinc-300">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="rounded text-emerald-600"
              />
              <span>Run Live Immediately</span>
            </label>

            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 font-bold text-zinc-600 dark:text-zinc-300"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{saving ? 'Saving...' : editingId ? 'Update Ad' : 'Publish Ad'}</span>
              </button>
            </div>
          </div>
        </form>

        {(form.title.trim() || form.imageUrl.trim()) && (
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
              Live Banner Preview ({form.placement === 'home_top' ? 'Home Top Carousel' : 'In-Feed'})
            </span>
            <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-gradient-to-r from-amber-50 to-emerald-50 dark:from-[#1B221D] dark:to-[#18211C] shadow-soft">
              <div className="flex flex-col sm:flex-row items-stretch">
                <div className="sm:w-44 h-32 sm:h-auto shrink-0 relative bg-zinc-200 dark:bg-zinc-800">
                  {form.imageUrl.trim() && (
                    <img src={form.imageUrl} alt="Banner preview" className="w-full h-full object-cover" />
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-amber-300 text-[9px] font-black uppercase tracking-wider">
                    Sponsored
                  </span>
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between gap-2 min-w-0">
                  <div className="space-y-0.5">
                    {form.sponsorName && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {form.sponsorName}
                      </span>
                    )}
                    <h4 className="font-black text-sm text-zinc-900 dark:text-white leading-snug">
                      {form.title || 'Ad Title Preview'}
                    </h4>
                    {form.description && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">{form.description}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {form.targetUrl && (
                      <span className="px-3 py-1 rounded-xl bg-[#176B45] text-white">{form.ctaLabel || 'Learn More'}</span>
                    )}
                    {(form.whatsappPhone || form.phone) && (
                      <span className="px-3 py-1 rounded-xl bg-[#25D366] text-white">WhatsApp</span>
                    )}
                    {form.phone && (
                      <span className="px-3 py-1 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200">
                        Call
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Ads List */}
      <div className="p-5 bg-white dark:bg-[#181F1A] rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-soft space-y-3">
        <h3 className="font-black text-sm text-zinc-900 dark:text-white">
          All Sponsored Ads ({ads.length})
        </h3>

        {loading ? (
          <p className="text-xs text-zinc-500">Loading sponsored ads...</p>
        ) : ads.length === 0 ? (
          <p className="text-xs text-zinc-500">No sponsored ads created yet.</p>
        ) : (
          <div className="space-y-3">
            {ads.map((ad) => {
              const status = getAdStatus(ad);
              const views = Number(ad.impressions || 0);
              const clicks = Number(ad.clicks || 0);
              const ctr = views > 0 ? ((clicks / views) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={ad.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ad.image_url}
                      alt={ad.title}
                      className="w-20 h-14 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-zinc-700"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs text-zinc-900 dark:text-white truncate">
                          {ad.title}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.className}`}>
                          {status.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                          {ad.placement === 'home_top' ? 'Home Top' : 'In-Feed'}
                        </span>
                        {(ad.priority || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300">
                            P{ad.priority}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {ad.sponsor_name || 'Sponsor'} • {ad.city || 'All'} • {ad.category || 'All'}
                        {ad.start_date || ad.end_date ? ` • ${ad.start_date || 'Now'} → ${ad.end_date || 'No end'}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-bold text-zinc-600 dark:text-zinc-300">
                          <Eye className="w-3 h-3" /> {views} views
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                          <MousePointerClick className="w-3 h-3" /> {clicks} clicks ({ctr}% CTR)
                        </span>
                        {ad.target_url && (
                          <a href={ad.target_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 hover:underline">
                            <ExternalLink className="w-3 h-3" /> Link
                          </a>
                        )}
                        {ad.phone && (
                          <a href={`tel:${ad.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 hover:underline">
                            <Phone className="w-3 h-3" /> {ad.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggle(ad)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        ad.is_active
                          ? 'border-amber-300 text-amber-700 hover:bg-amber-50'
                          : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {ad.is_active ? 'Pause' : 'Go Live'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(ad)}
                      className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ad.id)}
                      className="p-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
