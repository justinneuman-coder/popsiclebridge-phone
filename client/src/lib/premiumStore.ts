import { create } from 'zustand';

const STORAGE_KEY = 'popsiclebridge_premium';
const PRODUCT_ID = 'PopsicleBridgePro_Lifetime';

interface PremiumStore {
  isPremium: boolean;
  isProcessing: boolean;
  isInitialized: boolean;
  isBillingAvailable: boolean;
  productPrice: string | null;
  billingError: string | null;
  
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

const getPlatform = (): string => {
  return (window as any).Capacitor?.getPlatform?.() || 'web';
};

let NativePurchases: any = null;
let PURCHASE_TYPE: any = null;

const loadNativePurchases = async () => {
  if (NativePurchases) return { NativePurchases, PURCHASE_TYPE };
  
  try {
    const module = await import('@capgo/native-purchases');
    NativePurchases = module.NativePurchases;
    PURCHASE_TYPE = module.PURCHASE_TYPE;
    return { NativePurchases, PURCHASE_TYPE };
  } catch (error) {
    console.warn('Native purchases module not available:', error);
    return { NativePurchases: null, PURCHASE_TYPE: null };
  }
};

const verifyEntitlementFromStore = async (purchases: any, purchaseType: any): Promise<boolean> => {
  try {
    const { purchases: purchaseList } = await purchases.getPurchases({
      productType: purchaseType?.INAPP || 'INAPP',
    });
    
    console.log('Verified purchases from store:', purchaseList);
    
    const hasPremium = purchaseList?.some(
      (p: any) => p.productIdentifier === PRODUCT_ID || p.productId === PRODUCT_ID
    );
    
    return hasPremium;
  } catch (error) {
    console.warn('Failed to verify purchases from store:', error);
    return false;
  }
};

export const usePremiumStore = create<PremiumStore>((set, get) => ({
  isPremium: false,
  isProcessing: false,
  isInitialized: false,
  isBillingAvailable: false,
  productPrice: null,
  billingError: null,

  initializeStore: async () => {
    const { isInitialized } = get();
    if (isInitialized) return;

    const storedPremium = get().checkPremiumStatus();

    if (isNativeApp()) {
      const platform = getPlatform();
      console.log('Initializing IAP on platform:', platform);
      
      try {
        const { NativePurchases: purchases, PURCHASE_TYPE: purchaseType } = await loadNativePurchases();
        
        if (!purchases) {
          console.error('Native purchases plugin not loaded');
          if (platform === 'ios') {
            set({ 
              isInitialized: true, 
              isBillingAvailable: false,
              billingError: 'In-App Purchase plugin not available. Please reinstall the app.'
            });
          } else {
            set({ isInitialized: true, isBillingAvailable: false });
          }
          return;
        }

        const { isBillingSupported } = await purchases.isBillingSupported();
        console.log('Billing supported:', isBillingSupported);
        
        if (!isBillingSupported) {
          console.error('Billing not supported on this device');
          if (platform === 'ios') {
            set({ 
              isInitialized: true, 
              isBillingAvailable: false,
              billingError: 'In-App Purchases are not available. Please sign in to your Apple ID in Settings.'
            });
          } else {
            set({ isInitialized: true, isBillingAvailable: false });
          }
          return;
        }

        set({ isBillingAvailable: true, billingError: null });

        const hasStoreEntitlement = await verifyEntitlementFromStore(purchases, purchaseType);
        if (hasStoreEntitlement) {
          console.log('Found valid entitlement from StoreKit');
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            isPremium: true,
            purchaseDate: new Date().toISOString(),
            productId: PRODUCT_ID,
            verifiedFromStore: true,
          }));
          set({ isPremium: true });
        }

        try {
          const { products } = await purchases.getProducts({
            productIdentifiers: [PRODUCT_ID],
            productType: purchaseType?.INAPP || 'INAPP',
          });

          console.log('Products loaded:', products);

          if (products && products.length > 0) {
            set({ productPrice: products[0].priceString || '$4.99' });
          }
        } catch (productError) {
          console.warn('Failed to load products:', productError);
        }

        if (platform === 'ios') {
          try {
            purchases.addListener('transactionUpdated', async (transaction: any) => {
              console.log('Transaction updated:', transaction);
              if (transaction.productIdentifier === PRODUCT_ID && transaction.transactionId) {
                const verified = await verifyEntitlementFromStore(purchases, purchaseType);
                if (verified) {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify({
                    isPremium: true,
                    purchaseDate: new Date().toISOString(),
                    productId: PRODUCT_ID,
                    transactionId: transaction.transactionId,
                    verifiedFromStore: true,
                  }));
                  set({ isPremium: true });
                }
              }
            });
          } catch (listenerError) {
            console.warn('Failed to add transaction listener:', listenerError);
          }
        }

        console.log('Native purchases initialized successfully');
        set({ isInitialized: true });
      } catch (error) {
        console.error('Failed to initialize native purchases:', error);
        const platform = getPlatform();
        if (platform === 'ios') {
          set({ 
            isInitialized: true, 
            isBillingAvailable: false,
            billingError: 'Failed to initialize In-App Purchases. Please try restarting the app.'
          });
        } else {
          set({ isInitialized: true, isBillingAvailable: false });
        }
      }
    } else {
      set({ isInitialized: true, isBillingAvailable: false });
    }
  },

  checkPremiumStatus: () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        set({ isPremium: data.isPremium === true });
        return data.isPremium === true;
      } catch {
        set({ isPremium: false });
        return false;
      }
    }
    return false;
  },

  purchasePremium: async () => {
    const { isProcessing, isBillingAvailable, billingError } = get();
    if (isProcessing) return false;

    set({ isProcessing: true });

    try {
      if (isNativeApp()) {
        const platform = getPlatform();
        const { NativePurchases: purchases, PURCHASE_TYPE: purchaseType } = await loadNativePurchases();
        
        if (!purchases || !isBillingAvailable) {
          console.error('Native purchases not available or billing not supported');
          set({ isProcessing: false });
          
          if (platform === 'ios') {
            alert(billingError || 'In-App Purchases are not available. Please ensure you are signed in to your Apple ID in Settings.');
          } else {
            alert('In-App Purchases are not available on this device.');
          }
          return false;
        }

        try {
          console.log('Fetching product:', PRODUCT_ID);
          const { products } = await purchases.getProducts({
            productIdentifiers: [PRODUCT_ID],
            productType: purchaseType?.INAPP || 'INAPP',
          });

          console.log('Products returned:', products);

          if (!products || products.length === 0) {
            console.error('Product not found:', PRODUCT_ID);
            set({ isProcessing: false });
            alert('Unable to load product information. Please check your internet connection and try again.');
            return false;
          }

          const product = products[0];
          console.log('Initiating purchase for:', product.productIdentifier, 'Price:', product.priceString);

          const purchaseResult = await purchases.purchaseProduct({
            productIdentifier: PRODUCT_ID,
            productType: purchaseType?.INAPP || 'INAPP',
            quantity: 1,
          });

          console.log('Purchase result:', purchaseResult);

          if (purchaseResult && purchaseResult.transactionId) {
            const verified = await verifyEntitlementFromStore(purchases, purchaseType);
            
            if (verified) {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({
                isPremium: true,
                purchaseDate: new Date().toISOString(),
                productId: PRODUCT_ID,
                transactionId: purchaseResult.transactionId,
                verifiedFromStore: true,
              }));
              set({ isPremium: true, isProcessing: false });
              return true;
            } else {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({
                isPremium: true,
                purchaseDate: new Date().toISOString(),
                productId: PRODUCT_ID,
                transactionId: purchaseResult.transactionId,
              }));
              set({ isPremium: true, isProcessing: false });
              return true;
            }
          }

          set({ isProcessing: false });
          return false;
        } catch (purchaseError: any) {
          console.error('Purchase error:', purchaseError);
          
          const errorMessage = purchaseError?.message?.toLowerCase() || '';
          const errorCode = purchaseError?.code || '';
          
          if (errorCode === 'USER_CANCELLED' || 
              errorMessage.includes('cancel') ||
              errorMessage.includes('user cancelled')) {
            console.log('User cancelled purchase');
          } else if (errorMessage.includes('not found') || errorMessage.includes('invalid product')) {
            alert('This product is not available. Please try again later.');
          } else if (errorMessage.includes('network') || errorMessage.includes('connection')) {
            alert('Network error. Please check your connection and try again.');
          } else if (errorMessage.includes('pending')) {
            alert('Your purchase is pending. Please check your payment method.');
          } else {
            alert('Purchase could not be completed. Please try again.');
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
    const { isProcessing, isBillingAvailable, billingError } = get();
    if (isProcessing) return false;

    set({ isProcessing: true });

    try {
      if (isNativeApp()) {
        const platform = getPlatform();
        const { NativePurchases: purchases, PURCHASE_TYPE: purchaseType } = await loadNativePurchases();
        
        if (!purchases || !isBillingAvailable) {
          set({ isProcessing: false });
          alert(billingError || 'In-App Purchases are not available on this device.');
          return false;
        }

        try {
          console.log('Restoring purchases...');
          
          await purchases.restorePurchases();
          
          const hasPremium = await verifyEntitlementFromStore(purchases, purchaseType);

          if (hasPremium) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
              isPremium: true,
              purchaseDate: new Date().toISOString(),
              productId: PRODUCT_ID,
              restored: true,
              verifiedFromStore: true,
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
          alert('Unable to restore purchases. Please ensure you are signed in to your Apple ID and try again.');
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
