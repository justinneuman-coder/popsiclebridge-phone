import { create } from 'zustand';

const STORAGE_KEY = 'popsiclebridge_premium';
const PRODUCT_ID = 'PopsicleBridgePro_Lifetime';

interface PremiumStore {
  isPremium: boolean;
  isProcessing: boolean;
  isInitialized: boolean;
  
  initializeStore: () => Promise<void>;
  checkPremiumStatus: () => void;
  purchasePremium: () => Promise<boolean>;
  restorePurchases: () => Promise<boolean>;
  unlockWithCode: () => void;
  
  _devSetPremium: (value: boolean) => void;
}

const isNativeApp = (): boolean => {
  return typeof (window as any).Capacitor !== 'undefined';
};

let NativePurchases: any = null;

const loadNativePurchases = async () => {
  if (NativePurchases) return NativePurchases;
  
  try {
    const module = await import('@capgo/native-purchases');
    NativePurchases = module.NativePurchases;
    return NativePurchases;
  } catch (error) {
    console.warn('Native purchases module not available:', error);
    return null;
  }
};

export const usePremiumStore = create<PremiumStore>((set, get) => ({
  isPremium: false,
  isProcessing: false,
  isInitialized: false,

  initializeStore: async () => {
    const { isInitialized } = get();
    if (isInitialized) return;

    get().checkPremiumStatus();

    if (isNativeApp()) {
      try {
        const purchases = await loadNativePurchases();
        if (purchases) {
          console.log('Native purchases module loaded successfully');
        }
      } catch (error) {
        console.warn('Failed to initialize native purchases:', error);
      }
    }

    set({ isInitialized: true });
  },

  checkPremiumStatus: () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        set({ isPremium: data.isPremium === true });
      } catch {
        set({ isPremium: false });
      }
    }
  },

  purchasePremium: async () => {
    const { isProcessing } = get();
    if (isProcessing) return false;

    set({ isProcessing: true });

    try {
      if (isNativeApp()) {
        const purchases = await loadNativePurchases();
        
        if (!purchases) {
          console.error('Native purchases not available');
          set({ isProcessing: false });
          alert('In-App Purchases are not available on this device.');
          return false;
        }

        try {
          console.log('Fetching product:', PRODUCT_ID);
          const { products } = await purchases.getProducts({
            productIds: [PRODUCT_ID],
          });

          console.log('Products returned:', products);

          if (!products || products.length === 0) {
            console.error('Product not found:', PRODUCT_ID);
            set({ isProcessing: false });
            alert('Unable to load product information. Please try again later.');
            return false;
          }

          const product = products[0];
          console.log('Initiating purchase for:', product.productId);

          const purchaseResult = await purchases.purchaseProduct({
            productId: PRODUCT_ID,
          });

          console.log('Purchase result:', purchaseResult);

          if (purchaseResult && purchaseResult.transactionId) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
              isPremium: true,
              purchaseDate: new Date().toISOString(),
              productId: PRODUCT_ID,
              transactionId: purchaseResult.transactionId,
            }));
            set({ isPremium: true, isProcessing: false });
            return true;
          }

          set({ isProcessing: false });
          return false;
        } catch (purchaseError: any) {
          console.error('Purchase error:', purchaseError);
          
          if (purchaseError?.code === 'USER_CANCELLED' || 
              purchaseError?.message?.includes('cancel')) {
            console.log('User cancelled purchase');
          } else {
            alert('Purchase failed. Please try again.');
          }
          
          set({ isProcessing: false });
          return false;
        }
      } else {
        const confirmed = window.confirm(
          'PopsicleBridge Premium - $4.99 (one-time)\n\n' +
          'Premium unlocks:\n' +
          '• Prefab Shapes for all builds\n' +
          '• Sandbox Mode\n' +
          '• Long Span Challenge\n\n' +
          '(In the iOS app, this uses Apple In-App Purchase)\n\n' +
          'Simulate purchase for testing?'
        );

        if (confirmed) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
            isPremium: true,
            purchaseDate: new Date().toISOString(),
            productId: PRODUCT_ID,
          }));
          set({ isPremium: true, isProcessing: false });
          return true;
        }
      }

      set({ isProcessing: false });
      return false;
    } catch (error) {
      console.error('Purchase error:', error);
      set({ isProcessing: false });
      return false;
    }
  },

  restorePurchases: async () => {
    const { isProcessing } = get();
    if (isProcessing) return false;

    set({ isProcessing: true });

    try {
      if (isNativeApp()) {
        const purchases = await loadNativePurchases();
        
        if (!purchases) {
          set({ isProcessing: false });
          alert('In-App Purchases are not available on this device.');
          return false;
        }

        try {
          console.log('Restoring purchases...');
          const { transactions } = await purchases.restorePurchases();
          
          console.log('Restored transactions:', transactions);

          const hasPremium = transactions?.some(
            (t: any) => t.productId === PRODUCT_ID
          );

          if (hasPremium) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
              isPremium: true,
              purchaseDate: new Date().toISOString(),
              productId: PRODUCT_ID,
              restored: true,
            }));
            set({ isPremium: true, isProcessing: false });
            alert('Purchases restored successfully!');
            return true;
          }

          set({ isProcessing: false });
          alert('No previous purchases found for this Apple ID.');
          return false;
        } catch (restoreError) {
          console.error('Restore error:', restoreError);
          set({ isProcessing: false });
          alert('Unable to restore purchases. Please try again.');
          return false;
        }
      } else {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const data = JSON.parse(stored);
          if (data.isPremium) {
            set({ isPremium: true, isProcessing: false });
            alert('Purchases restored successfully!');
            return true;
          }
        }
        alert('No previous purchases found.\n(In the iOS app, this checks your Apple ID purchases)');
      }

      set({ isProcessing: false });
      return false;
    } catch (error) {
      console.error('Restore error:', error);
      set({ isProcessing: false });
      return false;
    }
  },

  unlockWithCode: () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
      isPremium: true,
      purchaseDate: new Date().toISOString(),
      productId: PRODUCT_ID,
      isReviewerUnlock: true,
    }));
    set({ isPremium: true });
  },

  _devSetPremium: (value: boolean) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
      isPremium: value,
      purchaseDate: value ? new Date().toISOString() : null,
      productId: value ? PRODUCT_ID : null,
      isDev: true,
    }));
    set({ isPremium: value });
  },
}));

export const PREMIUM_FEATURES = {
  prefabShapes: 'Prefab Shapes',
  sandboxMode: 'Sandbox Mode',
  longSpanMode: 'Long Span Challenge',
} as const;

export type PremiumFeature = keyof typeof PREMIUM_FEATURES;

export const challengeRequiresPremium = (challengeId: string): boolean => {
  return challengeId === 'sandbox' || challengeId === 'long-span';
};
