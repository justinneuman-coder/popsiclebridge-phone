import { useEffect, useState, useCallback } from 'react';
import { Node, Member } from '@/lib/types';
import { solveStructure, FailureLoadResult } from '@/lib/physics';
import { Check, X } from 'lucide-react';

interface TestStage {
  percentage: number;
  load: number;
  label: string;
  passed: boolean | null;
}

interface TestAnimationProps {
  nodes: Node[];
  members: Member[];
  failureData: FailureLoadResult;
  onStageUpdate: (load: number, stresses: Map<string, number>, displacements: Map<string, { dx: number; dy: number }>) => void;
  onComplete: () => void;
}

export default function TestAnimation({
  nodes,
  members,
  failureData,
  onStageUpdate,
  onComplete,
}: TestAnimationProps) {
  const [currentStageIndex, setCurrentStageIndex] = useState(-1);
  const [stages, setStages] = useState<TestStage[]>([]);
  const [weightPosition, setWeightPosition] = useState(0);
  const [showResult, setShowResult] = useState(false);

  useEffect(() => {
    const failureLoad = failureData.failureLoad;
    
    const testStages: TestStage[] = [
      { percentage: 50, load: failureLoad * 0.5, label: '50%', passed: null },
      { percentage: 90, load: failureLoad * 0.9, label: '90%', passed: null },
      { percentage: 97, load: failureLoad * 0.97, label: 'Near Limit', passed: null },
      { percentage: 100, load: failureLoad, label: 'Maximum', passed: null },
    ];
    
    setStages(testStages);
  }, [failureData.failureLoad]);

  const runStage = useCallback((stageIndex: number) => {
    if (stageIndex >= stages.length) {
      setTimeout(onComplete, 1000);
      return;
    }

    const stage = stages[stageIndex];
    setCurrentStageIndex(stageIndex);
    setWeightPosition(0);

    const dropDuration = 800;
    const startTime = Date.now();
    
    const animateWeight = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / dropDuration, 1);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      setWeightPosition(easeOut * 100);
      
      if (progress < 1) {
        requestAnimationFrame(animateWeight);
      } else {
        const result = solveStructure(nodes, members, stage.load);
        onStageUpdate(stage.load, result.memberStresses, result.displacements);
        
        const isFailed = result.failedMember !== null || result.isUnstable;
        
        setStages(prev => prev.map((s, i) => 
          i === stageIndex ? { ...s, passed: !isFailed } : s
        ));
        
        setShowResult(true);
        
        setTimeout(() => {
          setShowResult(false);
          if (isFailed) {
            setTimeout(onComplete, 500);
          } else {
            setTimeout(() => runStage(stageIndex + 1), 300);
          }
        }, 1200);
      }
    };
    
    requestAnimationFrame(animateWeight);
  }, [stages, nodes, members, onStageUpdate, onComplete]);

  useEffect(() => {
    if (stages.length > 0 && currentStageIndex === -1) {
      setTimeout(() => runStage(0), 500);
    }
  }, [stages, currentStageIndex, runStage]);

  const currentStage = currentStageIndex >= 0 ? stages[currentStageIndex] : null;
  const weightKg = currentStage ? Math.round(currentStage.load / 10) : 0;
  
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="text-center p-8 max-w-md">
        <h2 className="text-2xl font-bold text-white mb-6">
          Testing Bridge Strength
        </h2>
        
        <div className="relative h-48 w-48 mx-auto mb-8">
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-32 h-8 bg-amber-800 rounded" />
          
          <div 
            className="absolute left-1/2 -translate-x-1/2 w-2 bg-gray-400 transition-all duration-100"
            style={{ 
              top: 0, 
              height: `${weightPosition}%`,
              maxHeight: '70%'
            }}
          />
          
          <div 
            className="absolute left-1/2 -translate-x-1/2 transition-all duration-100"
            style={{ 
              top: `${Math.min(weightPosition * 0.7, 55)}%`,
            }}
          >
            <div className="relative">
              <div className="w-16 h-12 bg-gray-700 rounded-lg border-2 border-gray-600 flex items-center justify-center shadow-lg">
                <span className="text-white font-bold text-sm">{weightKg}kg</span>
              </div>
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-3 bg-gray-600 rounded-t" />
            </div>
          </div>
        </div>
        
        <div className="flex justify-center gap-3 mb-6">
          {stages.map((stage, index) => (
            <div 
              key={index}
              className={`w-16 h-16 rounded-lg border-2 flex flex-col items-center justify-center transition-all ${
                index === currentStageIndex
                  ? 'border-primary bg-primary/20 scale-110'
                  : stage.passed === true
                  ? 'border-green-500 bg-green-500/20'
                  : stage.passed === false
                  ? 'border-red-500 bg-red-500/20'
                  : 'border-gray-600 bg-gray-800'
              }`}
            >
              {stage.passed === true && (
                <Check className="w-6 h-6 text-green-500" />
              )}
              {stage.passed === false && (
                <X className="w-6 h-6 text-red-500" />
              )}
              {stage.passed === null && (
                <span className="text-gray-400 text-sm">{stage.label}</span>
              )}
            </div>
          ))}
        </div>
        
        {showResult && currentStage && (
          <div className={`text-2xl font-bold animate-in zoom-in duration-200 ${
            currentStage.passed ? 'text-green-500' : 'text-red-500'
          }`}>
            {currentStage.passed ? (
              <span className="flex items-center justify-center gap-2">
                <Check className="w-8 h-8" />
                PASS - {weightKg}kg held!
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <X className="w-8 h-8" />
                FAIL at {weightKg}kg
              </span>
            )}
          </div>
        )}
        
        {!showResult && currentStage && (
          <p className="text-lg text-gray-300">
            Testing at {currentStage.label} capacity...
          </p>
        )}
      </div>
    </div>
  );
}
