import { create } from 'zustand';

const STORAGE_KEY = 'popsiclebridge_premium';
const PRODUCT_ID = 'com.popsiclebridge.app.premium'; // Apple IAP Product ID (placeholder)

interface PremiumStore {
  isPremium: boolean;
  isProcessing: boolean;
  
  checkPremiumStatus: () => void;
  purchasePremium: () => Promise<boolean>;
  restorePurchases: () => Promise<boolean>;
  unlockWithCode: () => void;
  
  // For development/testing only
  _devSetPremium: (value: boolean) => void;
}

// Check if running in Capacitor/native environment
const isNativeApp = (): boolean => {
  return typeof (window as any).Capacitor !== 'undefined';
};

export const usePremiumStore = create<PremiumStore>((set, get) => ({
  isPremium: false,
  isProcessing: false,

  checkPremiumStatus: () => {
    // Check localStorage for premium status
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
        // PLACEHOLDER: Apple IAP integration
        // When you have the IAP set up in App Store Connect, implement:
        // 1. Request product info for PRODUCT_ID
        // 2. Present the purchase dialog
        // 3. Wait for transaction completion
        // 4. Verify receipt with Apple
        // 5. Grant premium access
        
        // For now, simulate a successful purchase after confirmation
        const confirmed = window.confirm(
          'This will purchase PopsicleBridge Premium for $4.99.\n\n' +
          '(This is a placeholder - actual Apple IAP will be used in the final app)\n\n' +
          'Premium unlocks:\n' +
          '• Prefab Shapes for all modes\n' +
          '• Sandbox Mode\n' +
          '• Long Span Challenge\n\n' +
          'Continue with purchase?'
        );

        if (confirmed) {
          // Simulate purchase success
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
            isPremium: true,
            purchaseDate: new Date().toISOString(),
            productId: PRODUCT_ID,
          }));
          set({ isPremium: true, isProcessing: false });
          return true;
        }
      } else {
        // Web environment - show placeholder
        const confirmed = window.confirm(
          'PopsicleBridge Premium - $4.99 (one-time)\n\n' +
          'Premium unlocks:\n' +
          '• Prefab Shapes for all builds\n' +
          '• Sandbox Mode\n' +
          '• Long Span Challenge\n\n' +
          '(In the iOS app, this will use Apple In-App Purchase)\n\n' +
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
        // PLACEHOLDER: Apple IAP restore
        // When implemented:
        // 1. Call StoreKit's restoreCompletedTransactions
        // 2. Check if PRODUCT_ID was previously purchased
        // 3. Grant premium access if found
        
        // For now, check localStorage (simulated restore)
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const data = JSON.parse(stored);
          if (data.isPremium) {
            set({ isPremium: true, isProcessing: false });
            alert('Purchases restored successfully!');
            return true;
          }
        }
        alert('No previous purchases found.');
      } else {
        // Web environment
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const data = JSON.parse(stored);
          if (data.isPremium) {
            set({ isPremium: true, isProcessing: false });
            alert('Purchases restored successfully!');
            return true;
          }
        }
        alert('No previous purchases found.\n(In the iOS app, this will check your Apple ID purchases)');
      }

      set({ isProcessing: false });
      return false;
    } catch (error) {
      console.error('Restore error:', error);
      set({ isProcessing: false });
      return false;
    }
  },

  // Unlock with reviewer code
  unlockWithCode: () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
      isPremium: true,
      purchaseDate: new Date().toISOString(),
      productId: PRODUCT_ID,
      isReviewerUnlock: true,
    }));
    set({ isPremium: true });
  },

  // Development helper - remove in production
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

// Premium feature checks
export const PREMIUM_FEATURES = {
  prefabShapes: 'Prefab Shapes',
  sandboxMode: 'Sandbox Mode',
  longSpanMode: 'Long Span Challenge',
} as const;

export type PremiumFeature = keyof typeof PREMIUM_FEATURES;

// Helper to check if a challenge requires premium
export const challengeRequiresPremium = (challengeId: string): boolean => {
  return challengeId === 'sandbox' || challengeId === 'long-span';
};
