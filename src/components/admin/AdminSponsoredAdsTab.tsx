import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2, Edit3, ExternalLink, Phone, RefreshCw } from 'lucide-react';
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
  placement: 'home_top' | 'feed_inline';
  start_date: string | null;
  end_date: string | null;
  is_active: number;
  created_at: string;
}

interface Props {
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const EMPTY_FORM = {
  title: '',
  sponsorName: '',
  description: '',
  imageUrl: '',
  ctaLabel: 'Learn More',
  targetUrl: '',
  phone: '',
  placement: 'home_top' as 'home_top' | 'feed_inline',
  startDate: '',
  endDate: '',
  isActive: true,
};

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

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="p-5 bg-white dark:bg-[#181F1A] rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-soft space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-base text-zinc-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-emerald-600" />
              <span>{editingId ? 'Edit Sponsored Banner Ad' : 'Create Sponsored Banner Ad'}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Run custom sponsor/brand/farmer banner ads on the live Marketplace Home feed.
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
              <option value="home_top">Home Top Banner (above categories)</option>
              <option value="feed_inline">In-Feed Banner (above Fresh Recommendations)</option>
            </select>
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

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Call / WhatsApp Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-600 dark:text-zinc-300">Button Text</label>
            <input
              type="text"
              value={form.ctaLabel}
              onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
              placeholder="Learn More / Call Now"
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
            {ads.map((ad) => (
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
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ad.is_active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}>
                        {ad.is_active ? 'LIVE' : 'PAUSED'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        {ad.placement === 'home_top' ? 'Home Top' : 'In-Feed'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {ad.sponsor_name || 'Sponsor'}
                      {ad.start_date || ad.end_date ? ` • ${ad.start_date || 'Now'} → ${ad.end_date || 'No end'}` : ''}
                    </p>
                    <div className="flex items-center gap-3 text-[10px] text-emerald-700 dark:text-emerald-400">
                      {ad.target_url && (
                        <a href={ad.target_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:underline">
                          <ExternalLink className="w-3 h-3" /> Link
                        </a>
                      )}
                      {ad.phone && (
                        <a href={`tel:${ad.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-0.5 hover:underline">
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
