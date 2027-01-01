import type { Product } from '../../types';
import { ApiClient } from '../../api/client';
import React from 'react';
import { useApp, mapBackendProduct } from '../../context/appContextUtils';
import { useTranslation } from '../../i18n';
import { ListingCard } from '../common/ListingCard';
import { Heart, ArrowLeft } from 'lucide-react';

export const FavoritesView: React.FC = () => {
  const { products, favorites, setCustomerTab } = useApp();
  const { t } = useTranslation();

  const [savedProducts, setSavedProducts] = React.useState<Product[]>([]);
  React.useEffect(() => {
    let active = true;
    if (ApiClient.hasToken() && favorites.length) {
      ApiClient.getFavorites().then((items) => {
        if (active) setSavedProducts(items.map((item) => mapBackendProduct(item, null)));
      }).catch(() => { /* keep locally available entries */ });
    }
    return () => { active = false; };
  }, [favorites]);

  const savedListings = favorites.map((id) =>
    products.find((item) => item.id === id) ?? savedProducts.find((item) => item.id === id)
  ).filter((item): item is Product => !!item && item.isAvailable);

  return (
    <div className="space-y-6 pb-24 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setCustomerTab('home')}
            className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-black text-zinc-900 dark:text-white flex items-center gap-2">
              <Heart className="w-6 h-6 fill-red-500 text-red-500" />
              <span>{t('favorites.title')}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('favorites.subtitle', { count: savedListings.length })}
            </p>
          </div>
        </div>
      </div>

      {savedListings.length === 0 ? (
        <div className="p-5 sm:p-8 text-center bg-white dark:bg-[#1B201D] rounded-3xl border border-zinc-200 dark:border-zinc-800 space-y-3 mt-6">
          <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-950/40 flex items-center justify-center mx-auto text-red-500">
            <Heart className="w-7 h-7" />
          </div>
          <h3 className="font-bold text-base text-zinc-900 dark:text-white">
            {t('favorites.empty_title')}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
            {t('favorites.empty_desc')}
          </p>
          <button
            onClick={() => setCustomerTab('home')}
            className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center justify-center"
          >
            {t('cart.browse_btn')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {savedListings.map((product) => (
            <ListingCard key={product.id} product={product} variant="compact-grid" />
          ))}
        </div>
      )}
    </div>
  );
};
