import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FailureResult, FailureMode, Inventory } from '@/lib/types';
import { AlertTriangle, Lightbulb, Trophy, RotateCcw, Home } from 'lucide-react';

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
  joint: 'Joint Failure',
  instability: 'Structural Instability',
};

function calculateScore(maxLoad: number, sticksUsed: number): number {
  if (sticksUsed === 0) return 0;
  return Math.round((maxLoad * 1000) / sticksUsed);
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
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 mb-4">
            <AlertTriangle className="w-8 h-8 text-destructive" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Bridge Collapsed</h2>
          <p className="text-3xl font-mono font-bold text-foreground">
            {result.maxLoad.toFixed(0)} <span className="text-lg text-muted-foreground">kg held</span>
          </p>
        </div>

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

        <div className="border-t border-border pt-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Your Score</span>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-mono font-bold">{score}</span>
              {isNewBest && (
                <Badge variant="default" className="bg-chart-3 text-white">
                  New Best!
                </Badge>
              )}
            </div>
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
