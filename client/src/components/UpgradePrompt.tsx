import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Lock, Sparkles, Check, X } from 'lucide-react';
import { usePremiumStore, PREMIUM_FEATURES, PremiumFeature } from '@/lib/premiumStore';

interface UpgradePromptProps {
  feature: PremiumFeature;
  onClose?: () => void;
  inline?: boolean;
}

const UNLOCK_CODE = '12345';
const CLICK_THRESHOLD = 5;
const CLICK_TIMEOUT = 1500; // 1.5 seconds to complete 5 clicks

export default function UpgradePrompt({ feature, onClose, inline = false }: UpgradePromptProps) {
  const { purchasePremium, restorePurchases, isProcessing, unlockWithCode, productPrice, isBillingAvailable, billingError, isInitialized } = usePremiumStore();
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [codeValue, setCodeValue] = useState('');
  const [codeError, setCodeError] = useState(false);
  const clickCountRef = useRef(0);
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleLockClick = () => {
    clickCountRef.current += 1;
    
    // Reset timeout on each click
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
    }
    
    // If we've reached the threshold, show code input
    if (clickCountRef.current >= CLICK_THRESHOLD) {
      clickCountRef.current = 0;
      setShowCodeInput(true);
      return;
    }
    
    // Reset counter after timeout
    clickTimeoutRef.current = setTimeout(() => {
      clickCountRef.current = 0;
    }, CLICK_TIMEOUT);
  };

  const handleCodeSubmit = () => {
    if (codeValue === UNLOCK_CODE) {
      unlockWithCode();
      setShowCodeInput(false);
      setCodeValue('');
      setCodeError(false);
      if (onClose) onClose();
    } else {
      setCodeError(true);
    }
  };

  const featureName = PREMIUM_FEATURES[feature];

  const handlePurchase = async () => {
    const success = await purchasePremium();
    if (success && onClose) {
      onClose();
    }
  };

  const handleRestore = async () => {
    const success = await restorePurchases();
    if (success && onClose) {
      onClose();
    }
  };

  const content = (
    <>
      <div className="text-center mb-4">
        <div 
          className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4 cursor-pointer select-none"
          onClick={handleLockClick}
          data-testid="lock-icon-secret"
        >
          <Lock className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-xl font-semibold mb-2">Unlock {featureName}</h3>
        <p className="text-muted-foreground text-sm">
          Upgrade to Pro for one-time access to all features
        </p>
      </div>

      <div className="bg-accent/30 rounded-lg p-4 mb-4">
        <div className="flex items-center justify-center gap-2 mb-3">
          <Sparkles className="w-5 h-5 text-chart-4" />
          <span className="font-semibold">PopsicleBridge Pro</span>
        </div>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Check className="w-4 h-4 text-chart-3" />
            <span>Prefab Shapes for all builds</span>
          </li>
          <li className="flex items-center gap-2">
            <Check className="w-4 h-4 text-chart-3" />
            <span>Sandbox Mode - unlimited creativity</span>
          </li>
          <li className="flex items-center gap-2">
            <Check className="w-4 h-4 text-chart-3" />
            <span>Long Span Challenge</span>
          </li>
        </ul>
      </div>

      <div className="text-center mb-4">
        <div className="text-3xl font-bold text-primary">{productPrice || '$4.99'}</div>
        <div className="text-xs text-muted-foreground">One-time purchase</div>
      </div>

      {billingError && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 mb-4 text-sm text-destructive">
          {billingError}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Button
          onClick={handlePurchase}
          disabled={isProcessing || (!isBillingAvailable && isInitialized && typeof (window as any).Capacitor !== 'undefined' && (window as any).Capacitor?.getPlatform?.() === 'ios')}
          className="w-full"
          size="lg"
          data-testid="button-purchase-premium"
        >
          {isProcessing ? 'Processing...' : 'Upgrade to Pro'}
        </Button>
        <Button
          variant="ghost"
          onClick={handleRestore}
          disabled={isProcessing}
          className="w-full text-sm"
          data-testid="button-restore-purchases"
        >
          Restore Purchases
        </Button>
      </div>
    </>
  );

  // Code input dialog
  const codeInputDialog = showCodeInput && (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <Card className="max-w-xs w-full p-6 relative">
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-2 right-2"
          onClick={() => {
            setShowCodeInput(false);
            setCodeValue('');
            setCodeError(false);
          }}
          data-testid="button-close-code-input"
        >
          <X className="w-5 h-5" />
        </Button>
        <div className="text-center mb-4">
          <Sparkles className="w-8 h-8 text-chart-4 mx-auto mb-2" />
          <h3 className="text-lg font-semibold">Reviewer Access</h3>
          <p className="text-sm text-muted-foreground mt-1">Enter unlock code</p>
        </div>
        <Input
          type="text"
          value={codeValue}
          onChange={(e) => {
            setCodeValue(e.target.value);
            setCodeError(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleCodeSubmit();
          }}
          placeholder="Enter code"
          className={`text-center text-lg tracking-widest mb-3 ${codeError ? 'border-destructive' : ''}`}
          autoFocus
          data-testid="input-unlock-code"
        />
        {codeError && (
          <p className="text-destructive text-sm text-center mb-3">Invalid code</p>
        )}
        <Button
          onClick={handleCodeSubmit}
          className="w-full"
          data-testid="button-submit-code"
        >
          Unlock
        </Button>
      </Card>
    </div>
  );

  if (inline) {
    return (
      <>
        <div className="p-4">{content}</div>
        {codeInputDialog}
      </>
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <Card className="max-w-sm w-full p-6 relative">
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2"
              onClick={onClose}
              data-testid="button-close-upgrade"
            >
              <X className="w-5 h-5" />
            </Button>
          )}
          {content}
        </Card>
      </div>
      {codeInputDialog}
    </>
  );
}

interface LockedFeatureBadgeProps {
  onClick?: () => void;
}

export function LockedFeatureBadge({ onClick }: LockedFeatureBadgeProps) {
  return (
    <div 
      className="absolute inset-0 bg-black/40 rounded-lg flex items-center justify-center cursor-pointer"
      onClick={onClick}
      data-testid="badge-locked-feature"
    >
      <div className="bg-background/90 rounded-full p-2 shadow-lg">
        <Lock className="w-6 h-6 text-primary" />
      </div>
    </div>
  );
}

export function PremiumBadge() {
  return (
    <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-chart-4/20 rounded-full text-xs font-medium text-chart-4">
      <Sparkles className="w-3 h-3" />
      <span>Pro</span>
    </div>
  );
}
