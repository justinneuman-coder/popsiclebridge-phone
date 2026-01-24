import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Hammer, Target, Lightbulb, Trophy, GraduationCap, Users, Sparkles, Check } from 'lucide-react';
import { usePremiumStore } from '@/lib/premiumStore';
import UpgradePrompt from '@/components/UpgradePrompt';

export default function About() {
  const [, navigate] = useLocation();
  const { isPremium, checkPremiumStatus, restorePurchases, isProcessing, _devSetPremium } = usePremiumStore();
  const [showUpgrade, setShowUpgrade] = useState(false);
  
  useEffect(() => {
    checkPremiumStatus();
  }, [checkPremiumStatus]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-[100] bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button
            data-testid="button-back"
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-semibold">About PopsicleBridge</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="space-y-8">
          {/* Hero Section */}
          <div className="text-center space-y-4">
            <h2 className="text-3xl font-bold text-foreground">
              Build stronger, learn faster.
            </h2>
            <p className="text-lg text-muted-foreground">
              Turn popsicle sticks and glue into classroom legends—without the mess.
            </p>
          </div>

          <Card className="p-6">
            <p className="text-muted-foreground leading-relaxed">
              PopsicleBridge is a physics simulator designed for the classic popsicle-stick bridge 
              competition that millions of students tackle every year in middle schools, high schools, 
              and STEM programs. Prototype, test, and refine your designs digitally before touching 
              a real stick or bottle of glue.
            </p>
          </Card>

          {/* How It Works */}
          <div className="space-y-4">
            <h3 className="text-xl font-semibold flex items-center gap-2">
              <Hammer className="w-5 h-5 text-primary" />
              How It Works
            </h3>
            
            <div className="grid gap-4">
              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Target className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-1">Build</h4>
                    <p className="text-sm text-muted-foreground">
                      Build within real constraints—limited sticks, limited glue, minimum span requirements. 
                      Drag and snap pieces in a clean 2D editor with live stability feedback.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-chart-1/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Lightbulb className="w-4 h-4 text-chart-1" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-1">Test</h4>
                    <p className="text-sm text-muted-foreground">
                      Test to find out how much weight your bridge can hold before failure. Get a detailed 
                      report showing exactly which members gave way and why.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-chart-2/10 flex items-center justify-center shrink-0 mt-0.5">
                    <GraduationCap className="w-4 h-4 text-chart-2" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-1">Learn</h4>
                    <p className="text-sm text-muted-foreground">
                      Learn from plain-language explanations and practical fixes. Then iterate: tweak one 
                      variable, test again, get better.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-chart-3/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Trophy className="w-4 h-4 text-chart-3" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-1">Compete</h4>
                    <p className="text-sm text-muted-foreground">
                      Compete using efficiency scoring (weight held × 1000 ÷ sticks used). Chase classroom 
                      records, state benchmarks, or real-world high scores.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          {/* For Kids */}
          <Card className="p-6 bg-primary/5 border-primary/20">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-semibold mb-2">For Kids of Any Age</h3>
                <p className="text-muted-foreground">
                  Find out exactly how much weight your bridge can take before it gives up. See what broke. 
                  Fix it. Test again. Repeat until your friends can't believe your score—or until you've 
                  used every possible stick configuration. Both are valid.
                </p>
              </div>
            </div>
          </Card>

          {/* For Teachers */}
          <Card className="p-6 bg-chart-2/5 border-chart-2/20">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-chart-2/10 flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6 text-chart-2" />
              </div>
              <div>
                <h3 className="text-lg font-semibold mb-2">For Teachers</h3>
                <p className="text-muted-foreground">
                  Assign specific challenges ("Span 18 inches with ≤100 sticks, hold ≥150 kg"). Students 
                  arrive with stronger, better-thought-out designs. Export summaries for homework or 
                  competition entry forms.
                </p>
              </div>
            </div>
          </Card>

          {/* Premium Section */}
          <Card className="p-6 bg-chart-4/5 border-chart-4/20">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-chart-4/10 flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-chart-4" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold mb-2">PopsicleBridge Pro</h3>
                {isPremium ? (
                  <div className="space-y-2">
                    <p className="text-muted-foreground">
                      Thank you for supporting PopsicleBridge! You have access to all premium features.
                    </p>
                    <div className="flex items-center gap-2 text-chart-3 font-medium">
                      <Check className="w-5 h-5" />
                      <span>Pro Active</span>
                    </div>
                    {import.meta.env.DEV && (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => _devSetPremium(false)}
                        className="mt-2 text-xs"
                        data-testid="button-reset-premium"
                      >
                        [DEV] Reset Premium
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-muted-foreground">
                      Unlock powerful features to supercharge your bridge-building skills:
                    </p>
                    <ul className="space-y-1.5 text-sm text-muted-foreground">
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
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Button 
                        onClick={() => setShowUpgrade(true)}
                        className="gap-1.5"
                        data-testid="button-upgrade-about"
                      >
                        <Sparkles className="w-4 h-4" />
                        Upgrade to Pro - $4.99
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={() => restorePurchases()}
                        disabled={isProcessing}
                        data-testid="button-restore-about"
                      >
                        Restore Purchases
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* CTA */}
          <div className="text-center pt-4">
            <p className="text-lg font-medium text-foreground mb-4">
              Ready to build something that doesn't collapse on the first test?
            </p>
            <Button 
              size="lg" 
              onClick={() => navigate('/challenges')}
              data-testid="button-start-building"
            >
              Start Building
            </Button>
          </div>
        </div>
      </main>
      
      {showUpgrade && (
        <UpgradePrompt
          feature="prefabShapes"
          onClose={() => setShowUpgrade(false)}
        />
      )}
    </div>
  );
}
