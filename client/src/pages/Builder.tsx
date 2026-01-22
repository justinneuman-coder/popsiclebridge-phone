import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useLocation } from 'wouter';
import { useBridgeStore } from '@/lib/bridgeStore';
import { getChallenge, getProject } from '@/lib/storage';
import { StickLength, PHYSICS_CONSTANTS, Inventory, STICK_LENGTHS } from '@/lib/types';
import { solveStructure, validateBridgeConnectivity, getFailureExplanation } from '@/lib/physics';
import BridgeCanvas from '@/components/BridgeCanvas';
import StickBin from '@/components/StickBin';
import ActionBar from '@/components/ActionBar';
import TopBar from '@/components/TopBar';
import FailureReport from '@/components/FailureReport';
import TestInterstitial from '@/components/TestInterstitial';
import StressLegend from '@/components/StressLegend';
import HelpDialog from '@/components/HelpDialog';
import { Button } from '@/components/ui/button';
import { HelpCircle, ChevronLeft, ChevronRight, RotateCcw, RotateCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useDebounce } from '@/hooks/use-debounce';

export default function Builder() {
  const { projectId } = useParams<{ projectId: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const {
    project,
    loadProject,
    history,
    historyIndex,
    testState,
    selectedMemberId,
    selectedNodeId,
    setSelectedMember,
    setSelectedNode,
    glueNode,
    unglueNode,
    rotateMember,
    undo,
    redo,
    clearBridge,
    startTest,
    stopTest,
    updateTestState,
    setFailureResult,
    updateBestScore,
    save,
    addNode,
    removeMember,
  } = useBridgeStore();

  const [canvasSize, setCanvasSize] = useState({ width: 1600, height: 400 });
  const [dragStickLength, setDragStickLength] = useState<StickLength | null>(null);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedStickLength, setSelectedStickLength] = useState<StickLength | null>(null);
  const [showInterstitial, setShowInterstitial] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<number | null>(null);
  
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  
  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  const challenge = project ? getChallenge(project.challengeId) : null;

  const debouncedSave = useDebounce(() => {
    save();
  }, 500);

  useEffect(() => {
    if (projectId) {
      loadProject(projectId);
    }
  }, [projectId, loadProject]);

  useEffect(() => {
    if (project && project.nodes.length === 0 && challenge) {
      const canvasWidth = canvasSize.width;
      const spanPx = challenge.spanDistance * PHYSICS_CONSTANTS.GRID_UNIT;
      const startX = (canvasWidth - spanPx) / 2;
      const supportY = canvasSize.height - 80;

      addNode(startX, supportY, true, 'pin');
      addNode(startX + spanPx, supportY, true, 'roller');
      save();
    }
  }, [project, challenge, canvasSize, addNode, save]);

  useEffect(() => {
    const updateSize = () => {
      if (scrollContainerRef.current) {
        const rect = scrollContainerRef.current.getBoundingClientRect();
        // Make canvas wider than viewport for scrolling
        // Use a fixed wider canvas so users can always pan
        setCanvasSize({
          width: 1600,
          height: Math.floor(rect.height),
        });
        
        // Center the scroll position initially
        setTimeout(() => {
          if (scrollContainerRef.current) {
            const scrollableWidth = 1600 - rect.width;
            scrollContainerRef.current.scrollLeft = scrollableWidth / 2;
          }
        }, 100);
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (testState.isTestMode) return;
      
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
      
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedMemberId) {
          e.preventDefault();
          removeMember(selectedMemberId);
        }
      }
      
      if (e.key === 'Escape') {
        setSelectedMember(null);
        setSelectedNode(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [testState.isTestMode, undo, redo, selectedMemberId, removeMember, setSelectedMember, setSelectedNode]);

  useEffect(() => {
    if (project && project.members.length > 0) {
      debouncedSave();
    }
  }, [project?.members.length, project?.nodes.length, debouncedSave]);

  useEffect(() => {
    return () => {
      if (simulationRef.current) {
        cancelAnimationFrame(simulationRef.current);
      }
    };
  }, []);

  const handleDragStart = useCallback((length: StickLength, position: { x: number; y: number }) => {
    setDragStickLength(length);
    setDragPosition(position);
  }, []);

  const handleDragMove = useCallback((position: { x: number; y: number }) => {
    setDragPosition(position);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDragStickLength(null);
    setDragPosition(null);
  }, []);

  const handleStickSelect = useCallback((length: StickLength | null) => {
    setSelectedStickLength(length);
  }, []);

  const runSimulation = useCallback(() => {
    if (!project) return;

    let currentLoad = 0;
    const maxLoad = 500;
    const loadStep = PHYSICS_CONSTANTS.LOAD_INCREMENT;

    const simulate = () => {
      if (!project || testState.failureResult) {
        setIsSimulating(false);
        return;
      }

      currentLoad += loadStep;

      const result = solveStructure(project.nodes, project.members, currentLoad);

      if (result.isUnstable) {
        const { explanation, suggestion } = getFailureExplanation('instability');
        setFailureResult({
          mode: 'instability',
          maxLoad: currentLoad,
          explanation,
          suggestion,
        });
        setIsSimulating(false);
        return;
      }

      updateTestState(currentLoad, result.memberStresses, result.displacements);

      if (result.failedMember) {
        const { explanation, suggestion } = getFailureExplanation(result.failedMember.mode);
        setFailureResult({
          mode: result.failedMember.mode,
          failedMemberId: result.failedMember.id,
          maxLoad: currentLoad,
          explanation,
          suggestion,
        });

        const sticksUsed = project.members.length;
        const score = sticksUsed > 0 ? Math.round((currentLoad * 1000) / sticksUsed) : 0;
        updateBestScore(score, currentLoad);
        setIsSimulating(false);
        return;
      }

      if (currentLoad >= maxLoad) {
        const sticksUsed = project.members.length;
        const score = sticksUsed > 0 ? Math.round((currentLoad * 1000) / sticksUsed) : 0;
        setFailureResult({
          mode: 'tension',
          maxLoad: currentLoad,
          explanation: "Your bridge held the maximum test load! Excellent engineering.",
          suggestion: "Try using fewer sticks to improve your efficiency score.",
        });
        updateBestScore(score, currentLoad);
        setIsSimulating(false);
        return;
      }

      simulationRef.current = requestAnimationFrame(simulate);
    };

    setIsSimulating(true);
    simulate();
  }, [project, testState.failureResult, updateTestState, setFailureResult, updateBestScore]);

  const handleTest = useCallback(() => {
    if (!project) return;

    if (project.members.length === 0) {
      toast({
        title: "No sticks placed",
        description: "Place at least one stick to test your bridge.",
        variant: "destructive",
      });
      return;
    }

    if (!validateBridgeConnectivity(project.nodes, project.members)) {
      toast({
        title: "Bridge not connected",
        description: "Your bridge must connect both supports.",
        variant: "destructive",
      });
      return;
    }

    save();
    startTest();
    setShowInterstitial(true);
  }, [project, save, startTest, toast]);

  const handleInterstitialComplete = useCallback(() => {
    setShowInterstitial(false);
    runSimulation();
  }, [runSimulation]);

  const handleEditBridge = useCallback(() => {
    stopTest();
    setIsSimulating(false);
  }, [stopTest]);

  const handleNewChallenge = useCallback(() => {
    stopTest();
    navigate('/challenges');
  }, [stopTest, navigate]);

  const getSticksUsed = (): number => {
    if (!project || !challenge) return 0;
    const initial = challenge.inventory;
    const current = project.inventory;
    return (
      (initial.full - current.full) +
      (initial.threeQuarter - current.threeQuarter) +
      (initial.half - current.half) +
      (initial.quarter - current.quarter)
    );
  };

  if (!project || !challenge) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;
  const canTest = project.members.length > 0;

  // Check if selected node can be glued or unglued
  const selectedNode = selectedNodeId ? project.nodes.find(n => n.id === selectedNodeId) : null;
  const canGlue = selectedNode && !selectedNode.isSupport && !selectedNode.isGlued;
  const canUnglue = selectedNode && !selectedNode.isSupport && selectedNode.isGlued;

  const handleGlue = () => {
    if (selectedNodeId) {
      glueNode(selectedNodeId);
    }
  };

  const handleUnglue = () => {
    if (selectedNodeId) {
      unglueNode(selectedNodeId);
    }
  };

  const handlePan = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = 100;
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  const handleRotate = (direction: 'ccw' | 'cw') => {
    if (selectedMemberId && !testState.isTestMode) {
      const rotationStep = Math.PI / 12; // 15 degrees
      rotateMember(selectedMemberId, direction === 'ccw' ? -rotationStep : rotationStep);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar
        challengeName={challenge.name}
        inventory={project.inventory}
        initialInventory={challenge.inventory}
      />

      <div 
        className="flex-1 relative min-h-[300px] md:min-h-[400px]"
        data-testid="canvas-container"
      >
        <div
          ref={scrollContainerRef}
          className="absolute inset-0 overflow-x-auto overflow-y-hidden"
          data-testid="scroll-container"
        >
          <div 
            ref={canvasContainerRef}
            className="h-full"
            style={{ width: canvasSize.width }}
          >
            <BridgeCanvas
              width={canvasSize.width}
              height={canvasSize.height}
              dragStickLength={dragStickLength}
              dragPosition={dragPosition}
              selectedStickLength={selectedStickLength}
              onStickPlaced={() => setSelectedStickLength(null)}
            />
          </div>
        </div>
        
        <Button
          variant="secondary"
          size="icon"
          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 opacity-80 hover:opacity-100"
          onClick={() => handlePan('left')}
          data-testid="button-pan-left"
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        
        <Button
          variant="secondary"
          size="icon"
          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 opacity-80 hover:opacity-100"
          onClick={() => handlePan('right')}
          data-testid="button-pan-right"
        >
          <ChevronRight className="w-5 h-5" />
        </Button>
        
        {isTouchDevice && selectedMemberId && !testState.isTestMode && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              className="gap-2"
              onClick={() => handleRotate('ccw')}
              data-testid="button-rotate-ccw"
            >
              <RotateCcw className="w-5 h-5" />
              Rotate
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="gap-2"
              onClick={() => handleRotate('cw')}
              data-testid="button-rotate-cw"
            >
              Rotate
              <RotateCw className="w-5 h-5" />
            </Button>
          </div>
        )}

        {testState.isTestMode && !testState.failureResult && (
          <>
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-card/90 backdrop-blur-sm rounded-lg px-6 py-3 shadow-lg border border-border">
              <div className="text-center">
                <div className="text-3xl font-mono font-bold text-foreground">
                  {testState.currentLoad.toFixed(0)}
                </div>
                <div className="text-xs text-muted-foreground">kg</div>
              </div>
            </div>
            <StressLegend />
          </>
        )}

      </div>

      <StickBin
        inventory={project.inventory}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onSelect={handleStickSelect}
        selectedLength={selectedStickLength}
        disabled={testState.isTestMode}
      />

      <ActionBar
        canUndo={canUndo}
        canRedo={canRedo}
        canTest={canTest}
        canGlue={!!canGlue}
        canUnglue={!!canUnglue}
        onUndo={undo}
        onRedo={redo}
        onClear={clearBridge}
        onTest={handleTest}
        onGlue={handleGlue}
        onUnglue={handleUnglue}
        disabled={testState.isTestMode}
      />

      {showInterstitial && (
        <TestInterstitial onComplete={handleInterstitialComplete} />
      )}

      {testState.failureResult && (
        <FailureReport
          result={testState.failureResult}
          sticksUsed={getSticksUsed()}
          bestScore={project.bestScore}
          benchmarkScore={challenge.benchmarkScore}
          onEditBridge={handleEditBridge}
          onNewChallenge={handleNewChallenge}
        />
      )}

      <Button
        variant="outline"
        size="icon"
        className="fixed bottom-4 right-4 z-30"
        onClick={() => setShowHelp(true)}
        data-testid="button-help"
      >
        <HelpCircle className="w-5 h-5" />
      </Button>

      <HelpDialog isOpen={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
}
