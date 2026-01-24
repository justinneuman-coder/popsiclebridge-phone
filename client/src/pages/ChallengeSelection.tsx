import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Ruler, Package, Trophy, Lock } from 'lucide-react';
import { CHALLENGES, type Challenge, type Difficulty } from '@/lib/types';
import { createProject, saveProject } from '@/lib/storage';
import { usePremiumStore, challengeRequiresPremium } from '@/lib/premiumStore';
import UpgradePrompt from '@/components/UpgradePrompt';

const difficultyColors: Record<Difficulty, string> = {
  beginner: 'bg-chart-3 text-white',
  intermediate: 'bg-chart-4 text-black',
  advanced: 'bg-destructive text-white',
  sandbox: 'bg-chart-2 text-white',
};

const difficultyLabels: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  sandbox: 'Sandbox',
};

function getTotalSticks(challenge: Challenge): number {
  return (
    challenge.inventory.full +
    challenge.inventory.threeQuarter +
    challenge.inventory.half +
    challenge.inventory.quarter
  );
}

export default function ChallengeSelection() {
  const [, navigate] = useLocation();
  const { isPremium, checkPremiumStatus } = usePremiumStore();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upgradeFeature, setUpgradeFeature] = useState<'sandboxMode' | 'longSpanMode'>('sandboxMode');

  useEffect(() => {
    checkPremiumStatus();
  }, [checkPremiumStatus]);

  const handleSelectChallenge = (challenge: Challenge) => {
    // Check if this challenge requires premium
    if (challengeRequiresPremium(challenge.id) && !isPremium) {
      setUpgradeFeature(challenge.id === 'sandbox' ? 'sandboxMode' : 'longSpanMode');
      setShowUpgrade(true);
      return;
    }
    
    const project = createProject(challenge);
    saveProject(project);
    navigate(`/build/${project.id}`);
  };

  const isLocked = (challenge: Challenge) => 
    challengeRequiresPremium(challenge.id) && !isPremium;

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-hidden">
      <header 
        className="sticky top-0 z-[100] bg-background/95 backdrop-blur-sm border-b border-border"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="container mx-auto px-4 py-3 flex items-center gap-4">
          <Button
            data-testid="button-back-home"
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-semibold">Choose a Challenge</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 pb-24 overflow-y-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {CHALLENGES.map((challenge) => {
            const locked = isLocked(challenge);
            return (
              <Card
                key={challenge.id}
                data-testid={`card-challenge-${challenge.id}`}
                className={`relative overflow-visible hover-elevate active-elevate-2 transition-transform duration-200 cursor-pointer group ${locked ? 'opacity-90' : ''}`}
                onClick={() => handleSelectChallenge(challenge)}
              >
                <Badge
                  className={`absolute -top-2 -right-2 ${difficultyColors[challenge.difficulty]} px-3 py-1 text-xs font-semibold shadow-md`}
                >
                  {difficultyLabels[challenge.difficulty]}
                </Badge>

                {locked && (
                  <div className="absolute top-2 left-2 z-10">
                    <div className="flex items-center gap-1.5 bg-primary/90 text-primary-foreground px-2 py-1 rounded-full text-xs font-medium shadow-md">
                      <Lock className="w-3 h-3" />
                      <span>Pro</span>
                    </div>
                  </div>
                )}

                <div className="p-6">
                  <h2 className="text-xl font-semibold mb-2">{challenge.name}</h2>
                  <p className="text-muted-foreground text-sm mb-4 line-clamp-2">
                    {challenge.description}
                  </p>

                  <div className="flex flex-wrap gap-4 mb-6 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Ruler className="w-4 h-4" />
                      <span>{Math.round(challenge.spanDistance / 3)}" span</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Package className="w-4 h-4" />
                      <span>{getTotalSticks(challenge)} sticks</span>
                    </div>
                    {challenge.benchmarkScore > 0 && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Trophy className="w-4 h-4" />
                        <span>Target: {challenge.benchmarkScore}</span>
                      </div>
                    )}
                  </div>

                  <Button
                    data-testid={`button-build-${challenge.id}`}
                    className="w-full"
                    size="lg"
                  >
                    {locked ? (
                      <span className="flex items-center gap-2">
                        <Lock className="w-4 h-4" />
                        Unlock to Play
                      </span>
                    ) : (
                      'Build'
                    )}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </main>

      {showUpgrade && (
        <UpgradePrompt
          feature={upgradeFeature}
          onClose={() => setShowUpgrade(false)}
        />
      )}
    </div>
  );
}
