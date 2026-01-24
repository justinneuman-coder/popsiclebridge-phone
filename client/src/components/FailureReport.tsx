import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FailureResult, FailureMode, Inventory } from '@/lib/types';
import { AlertTriangle, Lightbulb, Trophy, RotateCcw, Home, Sparkles } from 'lucide-react';

interface FailureReportProps {
  result: FailureResult;
  sticksUsed: number;
  bestScore: number;
  benchmarkScore: number;
  onEditBridge: () => void;
  onNewChallenge: () => void;
}

const failureTitles: Record<FailureMode, string> = {
  tension: 'Tension Failure',
  buckling: 'Buckling Failure',
  instability: 'Structural Instability',
};

function calculateScore(maxLoad: number, sticksUsed: number): number {
  if (sticksUsed === 0) return 0;
  return Math.round((maxLoad * 1000) / sticksUsed);
}

const encouragementMessages = [
  "Every engineer iterates—try again!",
  "Real bridges fail in testing too. That's how we learn!",
  "Failure is just the first step to success!",
  "Great engineers learn the most from their failures!",
  "Each attempt makes you a better builder!",
];

function getEncouragementMessage(): string {
  return encouragementMessages[Math.floor(Math.random() * encouragementMessages.length)];
}

export default function FailureReport({
  result,
  sticksUsed,
  bestScore,
  benchmarkScore,
  onEditBridge,
  onNewChallenge,
}: FailureReportProps) {
  const score = calculateScore(result.maxLoad, sticksUsed);
  const beatBenchmark = benchmarkScore > 0 && score >= benchmarkScore;
  const isNewBest = score > bestScore;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <Card 
        className="w-full max-w-lg p-6 md:p-8 animate-in fade-in zoom-in-95 duration-300"
        data-testid="failure-report"
      >
        {/* TOP: Praise - Acknowledge what worked */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-chart-3/20 mb-4">
            <Sparkles className="w-8 h-8 text-chart-3" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Nice Work!</h2>
          <p className="text-muted-foreground mb-3">
            Your bridge held <span className="font-bold text-foreground">{result.maxLoad.toFixed(0)} kg</span> before failing.
          </p>
          {isNewBest && (
            <Badge variant="default" className="bg-chart-3 text-white">
              New Personal Best!
            </Badge>
          )}
        </div>

        {/* MIDDLE: Teaching - What to learn */}
        <div className="space-y-4 mb-6">
          <div className="bg-accent/30 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-chart-4 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm mb-1">{failureTitles[result.mode]}</h3>
                <p className="text-sm text-muted-foreground">{result.explanation}</p>
              </div>
            </div>
          </div>

          <div className="bg-accent/30 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Lightbulb className="w-5 h-5 text-chart-4 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm mb-1">Try This</h3>
                <p className="text-sm text-muted-foreground">{result.suggestion}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Score section */}
        <div className="border-t border-border pt-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Your Score</span>
            <span className="text-2xl font-mono font-bold">{score}</span>
          </div>

          <div className="text-xs text-muted-foreground mb-2">
            ({result.maxLoad.toFixed(0)} × 1000) ÷ {sticksUsed} sticks
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Personal Best</span>
            <span className="font-mono font-semibold">{Math.max(bestScore, score)}</span>
          </div>

          {benchmarkScore > 0 && (
            <div className="flex items-center justify-between text-sm mt-1">
              <span className="text-muted-foreground">Challenge Benchmark</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold">{benchmarkScore}</span>
                {beatBenchmark && (
                  <Trophy className="w-4 h-4 text-chart-4" />
                )}
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM: Encouragement */}
        <p className="text-center text-sm text-muted-foreground italic mb-4">
          {getEncouragementMessage()}
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            data-testid="button-edit-bridge"
            variant="default"
            className="flex-1 gap-2"
            onClick={onEditBridge}
          >
            <RotateCcw className="w-4 h-4" />
            Edit Bridge
          </Button>
          <Button
            data-testid="button-new-challenge"
            variant="secondary"
            className="flex-1 gap-2"
            onClick={onNewChallenge}
          >
            <Home className="w-4 h-4" />
            New Challenge
          </Button>
        </div>
      </Card>
    </div>
  );
}
