import { useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { useApp } from '../context/appContextUtils';

export function useAndroidHardware() {
  const {
    isSearchScreenOpen,
    setIsSearchScreenOpen,
    isFilterModalOpen,
    setIsFilterModalOpen,
    selectedProduct,
    setSelectedProduct,
    selectedFarmer,
    setSelectedFarmer,
    trackingOrder,
    setTrackingOrder,
    isChatModalOpen,
    setIsChatModalOpen,
    isFastSellOpen,
    setIsFastSellOpen,
    isNotificationModalOpen,
    setIsNotificationModalOpen,
    buyNowProduct,
    setBuyNowProduct,
    isLocationModalOpen,
    setIsLocationModalOpen,
    isSavedSearchesOpen,
    setIsSavedSearchesOpen,
    stockControlProduct,
    setStockControlProduct,
    customerTab,
    setCustomerTab,
    farmerTab,
    setFarmerTab,
    role,
    products,
    farmers,
    orders,
    showToast,
  } = useApp();

  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const backPressedOnceRef = useRef(false);
  const backResetTimerRef = useRef<number | null>(null);

  // 1. Network Connectivity Monitoring
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      showToast('Internet connection restored! 🌱', 'success');
    };
    const handleOffline = () => {
      setIsOffline(true);
      showToast("You're offline. Using offline farm cache.", 'info');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  // 2. Hardware Back Button & Web Browser History Navigation
  useEffect(() => {
    let listenerHandle: any = null;
    let isDisposed = false;

    const closeTopModalOrStepBack = (): boolean => {
      // Priority 1: Close active modals
      if (isLocationModalOpen) {
        setIsLocationModalOpen(false);
        return true;
      }
      if (isSavedSearchesOpen) {
        setIsSavedSearchesOpen(false);
        return true;
      }
      if (stockControlProduct) {
        setStockControlProduct(null);
        return true;
      }
      if (isFastSellOpen) {
        setIsFastSellOpen(false);
        return true;
      }
      if (isChatModalOpen) {
        setIsChatModalOpen(false);
        return true;
      }
      if (trackingOrder) {
        setTrackingOrder(null);
        return true;
      }
      if (selectedFarmer) {
        setSelectedFarmer(null);
        return true;
      }
      if (selectedProduct) {
        setSelectedProduct(null);
        return true;
      }
      if (isFilterModalOpen) {
        setIsFilterModalOpen(false);
        return true;
      }
      if (isNotificationModalOpen) {
        setIsNotificationModalOpen(false);
        return true;
      }
      if (isSearchScreenOpen) {
        setIsSearchScreenOpen(false);
        return true;
      }
      if (buyNowProduct) {
        setBuyNowProduct(null);
        return true;
      }

      // Priority 2: Return to main marketplace tab if on sub-tab
      if (role === 'customer' && customerTab !== 'home') {
        setCustomerTab('home');
        return true;
      }
      if (role === 'farmer' && farmerTab !== 'dashboard') {
        setFarmerTab('dashboard');
        return true;
      }
      return false;
    };

    const setupBackButton = async () => {
      try {
        const handle = await CapApp.addListener('backButton', () => {
          const handled = closeTopModalOrStepBack();
          if (!handled) {
            // Priority 3: Double-tap back to exit on root screen
            if (!backPressedOnceRef.current) {
              backPressedOnceRef.current = true;
              showToast('Press back again to exit HALDHAR', 'info');
              if (backResetTimerRef.current) {
                window.clearTimeout(backResetTimerRef.current);
              }
              backResetTimerRef.current = window.setTimeout(() => {
                backPressedOnceRef.current = false;
                backResetTimerRef.current = null;
              }, 2500);
            } else {
              CapApp.exitApp();
            }
          }
        });
        if (isDisposed) {
          handle.remove();
        } else {
          listenerHandle = handle;
        }
      } catch {
        // Fallback for non-Capacitor browser environments
      }
    };

    // Web Browser History PopState (Desktop & Mobile Browser Back Arrow)
    const handleWebPopState = (_e: PopStateEvent) => {
      closeTopModalOrStepBack();
    };

    window.addEventListener('popstate', handleWebPopState);
    setupBackButton();

    return () => {
      isDisposed = true;
      if (listenerHandle) {
        listenerHandle.remove();
      }
      if (backResetTimerRef.current) {
        window.clearTimeout(backResetTimerRef.current);
        backResetTimerRef.current = null;
      }
      window.removeEventListener('popstate', handleWebPopState);
    };
  }, [
    isFastSellOpen,
    isChatModalOpen,
    trackingOrder,
    selectedFarmer,
    selectedProduct,
    isFilterModalOpen,
    isNotificationModalOpen,
    isSearchScreenOpen,
    buyNowProduct,
    isLocationModalOpen,
    isSavedSearchesOpen,
    stockControlProduct,
    customerTab,
    farmerTab,
    role,
    showToast,
    setBuyNowProduct,
    setCustomerTab,
    setFarmerTab,
    setIsChatModalOpen,
    setIsFilterModalOpen,
    setIsFastSellOpen,
    setIsLocationModalOpen,
    setIsNotificationModalOpen,
    setIsSavedSearchesOpen,
    setIsSearchScreenOpen,
    setSelectedFarmer,
    setSelectedProduct,
    setStockControlProduct,
    setTrackingOrder,
  ]);

  // Push history state whenever any modal opens so Browser Back closes the modal
  useEffect(() => {
    const hasOpenModal =
      isFastSellOpen ||
      isChatModalOpen ||
      !!selectedProduct ||
      !!selectedFarmer ||
      !!trackingOrder ||
      isFilterModalOpen ||
      isNotificationModalOpen ||
      isSearchScreenOpen ||
      isLocationModalOpen ||
      isSavedSearchesOpen ||
      !!stockControlProduct ||
      !!buyNowProduct;

    if (hasOpenModal && typeof window !== 'undefined') {
      window.history.pushState({ modalOpen: true }, '');
    }
  }, [
    isFastSellOpen,
    isChatModalOpen,
    selectedProduct,
    selectedFarmer,
    trackingOrder,
    isFilterModalOpen,
    isNotificationModalOpen,
    isSearchScreenOpen,
    isLocationModalOpen,
    isSavedSearchesOpen,
    stockControlProduct,
    buyNowProduct,
  ]);

  // 3. Deep Linking Intent Listener
  useEffect(() => {
    let deepLinkHandle: any = null;

    const setupDeepLinks = async () => {
      try {
        deepLinkHandle = await CapApp.addListener('appUrlOpen', (event) => {
          const url = event.url;
          // Example: halder://product/prod-1 or https://halder.in/product/prod-1
          if (url.includes('/product/') || url.includes('product/')) {
            const parts = url.split('product/');
            const productId = parts[1]?.split(/[?#]/)[0];
            const targetProd = products.find((p) => p.id === productId);
            if (targetProd) {
              setSelectedProduct(targetProd);
              showToast(`Opened ${targetProd.name}`);
            }
          } else if (url.includes('/farmer/') || url.includes('farmer/')) {
            const parts = url.split('farmer/');
            const farmerId = parts[1]?.split(/[?#]/)[0];
            const targetFarmer = farmers.find((f) => f.id === farmerId);
            if (targetFarmer) {
              setSelectedFarmer(targetFarmer);
              showToast(`Opened ${targetFarmer.farmName}`);
            }
          } else if (url.includes('/order/') || url.includes('order/')) {
            const parts = url.split('order/');
            const orderId = parts[1]?.split(/[?#]/)[0];
            const targetOrder = orders.find((o) => o.id === orderId);
            if (targetOrder) {
              setTrackingOrder(targetOrder);
            }
          }
        });
      } catch {}
    };

    setupDeepLinks();

    return () => {
      if (deepLinkHandle) {
        deepLinkHandle.remove();
      }
    };
  }, [products, farmers, orders, setSelectedProduct, setSelectedFarmer, setTrackingOrder, showToast]);

  return { isOffline };
}
