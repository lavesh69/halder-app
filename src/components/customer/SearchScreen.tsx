import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/appContextUtils';
import { useTranslation } from '../../i18n';
import { ListingCard } from '../common/ListingCard';
import { ListingCardSkeleton } from '../common/ListingCardSkeleton';
import { ApiClient } from '../../api/client';
import { matchesSearchQuery } from '../../utils/formatters';
import {
  ArrowLeft,
  Search,
  X,
  SlidersHorizontal,
  TrendingUp,
  Clock,
  Mic,
  LayoutGrid,
  List,
  Bell,
} from 'lucide-react';

const popularSuggestions = [
  'Tomato',
  'Potato',
  'Onion',
  'Spinach',
  'Organic vegetables',
  'Fresh cow milk',
  'Carrots',
  'Himalayan Honey',
  'Green Peas',
];

export const SearchScreen: React.FC = () => {
  const {
    products,
    searchQuery,
    setSearchQuery,
    setIsSearchScreenOpen,
    setIsFilterModalOpen,
    filterState,
    setFilterState,
    showToast,
    setIsLoginModalOpen,
    customerTab,
    setCustomerTab,
  } = useApp();
  const { t } = useTranslation();

  const [inputVal, setInputVal] = useState(searchQuery);
  const [isSearching, setIsSearching] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [searchViewMode, setSearchViewMode] = useState<"grid" | "list">("grid");
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('halder_recent_searches');
      return saved ? JSON.parse(saved) : ['Tomatoes', 'Basmati Paddy', 'Desi cow milk'];
    } catch {
      return ['Tomatoes', 'Basmati Paddy', 'Desi cow milk'];
    }
  });

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed || trimmed.length < 2) return;
    setRecentSearches((prev) => {
      const updated = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem('halder_recent_searches', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('halder_recent_searches');
    } catch {}
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setInputVal(searchQuery);
    });
    return () => {
      active = false;
    };
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    if (inputVal.trim()) {
      Promise.resolve().then(() => {
        if (active) setIsSearching(true);
      });
      const timer = setTimeout(() => setIsSearching(false), 160);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    Promise.resolve().then(() => {
      if (active) setIsSearching(false);
    });
    return () => {
      active = false;
    };
  }, [inputVal]);

  const handleSearch = (term: string) => {
    setInputVal(term);
    setSearchQuery(term);
    if (term.trim().length > 1) {
      saveRecentSearch(term);
    }
  };

  const handleClear = () => {
    setInputVal('');
    setSearchQuery('');
  };

  const startVoiceSearch = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showToast('Voice search is not supported on this browser or device. Please type to search.', 'error');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'hi-IN';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
        showToast('Mic on: Please speak crop name...');
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          handleSearch(transcript);
          showToast(`Voice Search: "${transcript}"`);
        }
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showToast('Microphone permission denied. Please allow mic access in settings.', 'error');
        } else if (code === 'audio-capture') {
          showToast('No microphone detected on this device.', 'error');
        } else if (code === 'no-speech') {
          showToast('No speech detected. Please try again.', 'info');
        } else if (code && code !== 'aborted') {
          showToast('Voice search could not capture audio. Please type to search.', 'error');
        }
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
      showToast('Could not start microphone. Please allow mic access and try again.', 'error');
    }
  };

  // Filter listings based on search term & filter bottom sheet
  const matchingListings = products.filter((p) => {
    if (inputVal.trim() && !matchesSearchQuery(p, inputVal)) {
      return false;
    }

    if (!p.isAvailable || p.outsideFeed) return false;
    if (filterState.verifiedOnly && !p.sellerVerified) return false;
    if (filterState.urgentOnly && !p.isUrgent) return false;
    if (filterState.featuredOnly && !p.isFeatured) return false;
    if (filterState.negotiableOnly && !p.isNegotiable) return false;
    if (filterState.category !== 'All' && p.category !== filterState.category) return false;
    if (filterState.organicOnly && !p.isOrganic) return false;
    if (filterState.availableTodayOnly && !p.isAvailableToday) return false;
    if (p.distanceKm > filterState.maxDistanceKm) return false;

    return true;
  });

  // Sort (Priority: Featured & Urgent ads at top)
  const sortedListings = [...matchingListings].sort((a, b) => {
    if (a.isFeatured && !b.isFeatured) return -1;
    if (!a.isFeatured && b.isFeatured) return 1;
    if (a.isUrgent && !b.isUrgent) return -1;
    if (!a.isUrgent && b.isUrgent) return 1;

    if ((filterState.sortBy as string) === 'organic') {
      const orgDiff = (b.isOrganic ? 1 : 0) - (a.isOrganic ? 1 : 0);
      if (orgDiff !== 0) return orgDiff;
    }
    return a.distanceKm - b.distanceKm;
  });

  const handleSaveThisSearch = async () => {
    if (!inputVal.trim()) return;
    if (!ApiClient.hasToken()) {
      showToast('Please sign in to set crop alerts', 'info');
      setIsLoginModalOpen(true);
      return;
    }
    try {
      await ApiClient.createSavedSearch({
        query: inputVal.trim(),
        category: filterState.category !== 'All' ? filterState.category : undefined,
        radiusKm: filterState.maxDistanceKm || 25,
      });
      showToast(`🔔 Crop alert saved for "${inputVal.trim()}". You'll receive instant alerts when matching produce is posted!`);
    } catch (err: any) {
      showToast(err.message || 'Failed to save alert', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F7F9F6] dark:bg-[#0F1411] flex flex-col max-w-5xl mx-auto overflow-hidden animate-fade-in pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Search Header Bar */}
      <div className="p-3 sm:p-4 bg-white dark:bg-[#1B201D] border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2 sm:gap-2.5 shadow-xs">
        <button
          onClick={() => {
            setIsSearchScreenOpen(false);
            if (customerTab === 'search') {
              setCustomerTab('home');
            }
          }}
          className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={inputVal}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="What are you looking for?"
            className="w-full min-h-[48px] pl-10 pr-16 py-2.5 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-2xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />

          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {inputVal && (
              <button
                onClick={handleClear}
                className="p-1 text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={startVoiceSearch}
              className={`p-1.5 rounded-full transition-all ${
                isListening
                  ? 'bg-red-500 text-white animate-pulse'
                  : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
              }`}
              title="Voice Search (Speak crop name)"
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          onClick={() => setIsFilterModalOpen(true)}
          className="p-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 transition-colors"
          title="Filter Results"
        >
          <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
        </button>
      </div>

      {/* Body: Suggestions vs Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!inputVal.trim() ? (
          /* Recent Searches & Popular Suggestions */
          <div className="space-y-4 pt-2">
            {recentSearches.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{t('search.recent_title')}</span>
                  </span>
                  <button
                    onClick={clearRecentSearches}
                    className="text-[11px] font-bold text-zinc-400 hover:text-red-500 transition cursor-pointer"
                  >
                    {t('search.clear_all')}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((item) => (
                    <button
                      key={item}
                      onClick={() => handleSearch(item)}
                      className="px-3.5 py-2 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:border-emerald-500 hover:text-emerald-700 transition-all flex items-center gap-1.5 shadow-2xs"
                    >
                      <Clock className="w-3 h-3 text-zinc-400" />
                      <span>{item}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                {t('search.popular_title')}
              </span>
              <div className="flex flex-wrap gap-2">
                {popularSuggestions.map((item) => (
                  <button
                    key={item}
                    onClick={() => handleSearch(item)}
                    className="px-3.5 py-2 rounded-2xl bg-white dark:bg-[#1B201D] text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-800 text-xs font-semibold hover:border-emerald-500 hover:text-emerald-700 transition-all flex items-center gap-1.5 shadow-2xs"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
              <span className="font-bold block">💡 Voice Search Ready:</span>
              <p className="text-zinc-600 dark:text-zinc-400">
                Tap the microphone icon to speak in Hindi or English (e.g. "Tomatoes", "Desi cow milk", "Spinach").
              </p>
            </div>
          </div>
        ) : (
          /* Search Results View */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="font-heading font-black text-base text-zinc-900 dark:text-white">
                  "{inputVal}" near you
                </h3>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {matchingListings.length} direct farm listings
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveThisSearch}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60 transition shadow-2xs"
                  title="Notify me when new matching produce is posted"
                >
                  <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span className="hidden sm:inline">Set Alert</span>
                </button>

                <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-xl border border-zinc-200 dark:border-zinc-700">
                  <button
                    onClick={() => setSearchViewMode('grid')}
                    className={`p-1.5 rounded-lg transition ${
                      searchViewMode === 'grid'
                        ? 'bg-white dark:bg-zinc-900 text-emerald-600 shadow-2xs'
                        : 'text-zinc-400 hover:text-zinc-600'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setSearchViewMode('list')}
                    className={`p-1.5 rounded-lg transition ${
                      searchViewMode === 'list'
                        ? 'bg-white dark:bg-zinc-900 text-emerald-600 shadow-2xs'
                        : 'text-zinc-400 hover:text-zinc-600'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                <select
                  value={filterState.sortBy}
                  onChange={(e) => setFilterState((prev) => ({ ...prev, sortBy: e.target.value as any }))}
                  className="px-2 py-1.5 rounded-xl bg-white dark:bg-[#1B201D] text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 text-xs font-bold focus:outline-none"
                >
                  <option value="nearest">Nearest</option>
                  <option value="organic">Organic First</option>
                </select>
              </div>
            </div>

            {isSearching ? (
              searchViewMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 md:gap-4.5">
                  <ListingCardSkeleton variant="compact-grid" count={6} />
                </div>
              ) : (
                <div className="space-y-3.5">
                  <ListingCardSkeleton variant="vertical-feed" count={4} />
                </div>
              )
            ) : sortedListings.length === 0 ? (
              <div className="p-5 sm:p-8 text-center bg-white dark:bg-[#1B201D] rounded-3xl border border-zinc-200 dark:border-zinc-800 space-y-3 mt-4">
                <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                  <Search className="w-6 h-6" />
                </div>
                <h4 className="font-bold text-sm text-zinc-900 dark:text-white">
                  No listings found
                </h4>
                <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                  Try searching for another vegetable or increase your distance radius.
                </p>
                <button
                  onClick={() => setFilterState((prev) => ({ ...prev, maxDistanceKm: 50 }))}
                  className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center justify-center"
                >
                  Expand Distance Radius
                </button>
              </div>
            ) : searchViewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 md:gap-4.5">
                {sortedListings.map((product) => (
                  <div key={product.id} onClick={() => setIsSearchScreenOpen(false)}>
                    <ListingCard product={product} variant="compact-grid" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3.5">
                {sortedListings.map((product) => (
                  <div key={product.id} onClick={() => setIsSearchScreenOpen(false)}>
                    <ListingCard product={product} variant="vertical-feed" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
