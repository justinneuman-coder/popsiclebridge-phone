import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useLocation } from 'wouter';
import { useBridgeStore } from '@/lib/bridgeStore';
import { getChallenge, getProject } from '@/lib/storage';
import { StickLength, PHYSICS_CONSTANTS, Inventory, STICK_LENGTHS, PrefabShapeId } from '@/lib/types';
import { solveStructure, validateBridgeConnectivity, getFailureExplanation, computeFailureLoad, FailureLoadResult } from '@/lib/physics';
import { usePremiumStore } from '@/lib/premiumStore';
import BridgeCanvas from '@/components/BridgeCanvas';
import StickBin from '@/components/StickBin';
import PrefabPanel from '@/components/PrefabPanel';
import ActionBar from '@/components/ActionBar';
import TopBar from '@/components/TopBar';
import FailureReport from '@/components/FailureReport';
import TestAnimation from '@/components/TestAnimation';
import StressLegend from '@/components/StressLegend';
import HelpDialog from '@/components/HelpDialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { HelpCircle, RotateCcw, RotateCw, ZoomOut, ZoomIn, Sparkles, Lock } from 'lucide-react';
import UpgradePrompt from '@/components/UpgradePrompt';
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
    resetAllNodes,
    startTest,
    stopTest,
    updateTestState,
    setFailureResult,
    updateBestScore,
    save,
    addNode,
    removeMember,
  } = useBridgeStore();

  const [canvasSize, setCanvasSize] = useState({ width: 1600, height: 900 });
  const [dragStickLength, setDragStickLength] = useState<StickLength | null>(null);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedStickLength, setSelectedStickLength] = useState<StickLength | null>(null);
  const [showTestAnimation, setShowTestAnimation] = useState(false);
  const [failureData, setFailureData] = useState<FailureLoadResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showMidStickWarning, setShowMidStickWarning] = useState(false);
  
  // Prefab panel state
  const [prefabEnabled, setPrefabEnabled] = useState(false);
  const [dragPrefabId, setDragPrefabId] = useState<PrefabShapeId | null>(null);
  const [dragPrefabPosition, setDragPrefabPosition] = useState<{ x: number; y: number } | null>(null);
  
  // Sandbox mode custom dimensions
  const [sandboxSpan, setSandboxSpan] = useState(48); // Default span in inches
  const [sandboxPierHeight, setSandboxPierHeight] = useState(8); // Default height in inches (pier height from bottom)
  
  // Zoom controls - re-enabled after coordinate system fix
  const [zoomLevel, setZoomLevel] = useState(1);
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 2;

  // Scroll position for pan sliders
  const [scrollX, setScrollX] = useState(50); // 0-100%
  const [scrollY, setScrollY] = useState(60); // 0-100%
  
  // Show upgrade prompt for free users
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<number | null>(null);
  
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  
  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  // Sync sliders with scroll position
  useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;
    
    const handleScroll = () => {
      const maxScrollX = scrollContainer.scrollWidth - scrollContainer.clientWidth;
      const maxScrollY = scrollContainer.scrollHeight - scrollContainer.clientHeight;
      
      if (maxScrollX > 0) {
        setScrollX((scrollContainer.scrollLeft / maxScrollX) * 100);
      }
      if (maxScrollY > 0) {
        setScrollY((scrollContainer.scrollTop / maxScrollY) * 100);
      }
    };
    
    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, []);

  const challenge = project ? getChallenge(project.challengeId) : null;
  
  // Premium status for prefab access
  const { isPremium, checkPremiumStatus } = usePremiumStore();
  
  useEffect(() => {
    checkPremiumStatus();
  }, [checkPremiumStatus]);

  const debouncedSave = useDebounce(() => {
    save();
  }, 500);

  useEffect(() => {
    if (projectId) {
      loadProject(projectId);
      setInitialViewSet(false); // Reset to trigger auto-zoom for new project
    }
  }, [projectId, loadProject]);

  const isSandbox = challenge?.difficulty === 'sandbox';
  const isAdvancedMode = challenge?.difficulty === 'advanced'; // No prefabs in advanced mode
  
  // Prefabs are available only for premium users and not in advanced mode
  const canUsePrefabs = isPremium && !isAdvancedMode;
  
  // Calculate actual span and height to use (sandbox uses custom values)
  const actualSpan = isSandbox ? sandboxSpan : (challenge?.spanDistance || 48);
  const actualPierHeight = isSandbox ? sandboxPierHeight : 4; // Default 4 inches from bottom in normal mode

  useEffect(() => {
    if (project && project.nodes.length === 0 && challenge) {
      const canvasWidth = canvasSize.width;
      const spanPx = actualSpan * PHYSICS_CONSTANTS.GRID_UNIT;
      const pierHeightPx = actualPierHeight * PHYSICS_CONSTANTS.GRID_UNIT;
      const startX = (canvasWidth - spanPx) / 2;
      const supportY = canvasSize.height - 40 - pierHeightPx; // 40px base margin + pier height
      const contactSpacing = 20; // Spacing between contact points on pier

      // Left pier (pin) - 3 contact points, all with pin support type
      addNode(startX - contactSpacing, supportY, true, 'pin'); // Left contact
      addNode(startX, supportY, true, 'pin'); // Center contact
      addNode(startX + contactSpacing, supportY, true, 'pin'); // Right contact
      
      // Right pier (roller) - 3 contact points, all with roller support type
      addNode(startX + spanPx - contactSpacing, supportY, true, 'roller'); // Left contact
      addNode(startX + spanPx, supportY, true, 'roller'); // Center contact
      addNode(startX + spanPx + contactSpacing, supportY, true, 'roller'); // Right contact
      
      save();
    }
  }, [project, challenge, canvasSize, addNode, save, actualSpan, actualPierHeight]);
  
  // Function to regenerate supports when sandbox sliders change
  const regenerateSupports = useCallback(() => {
    if (!project || !isSandbox) return;
    
    // Clear ALL nodes including supports - they will be recreated by the effect
    resetAllNodes();
  }, [project, isSandbox, resetAllNodes]);

  // Prefab drag handlers
  const handlePrefabDragStart = useCallback((prefabId: PrefabShapeId, position: { x: number; y: number }) => {
    setDragPrefabId(prefabId);
    setDragPrefabPosition(position);
    setSelectedStickLength(null);
    setDragStickLength(null);
  }, []);

  const handlePrefabDragMove = useCallback((position: { x: number; y: number }) => {
    setDragPrefabPosition(position);
  }, []);

  // Store final drop position in a ref so BridgeCanvas can access it
  const finalDropPositionRef = useRef<{ x: number; y: number } | null>(null);
  
  const handlePrefabDragEnd = useCallback((position: { x: number; y: number }) => {
    // Store the final position in a ref for the canvas to use
    finalDropPositionRef.current = position;
    setDragPrefabPosition(position);
    // Clear drag ID first (position stays for the effect to use), then clear position
    setDragPrefabId(null);
  }, []);

  // Check for portrait mode on mobile
  const [isPortrait, setIsPortrait] = useState(false);
  const [showLandscapeHint, setShowLandscapeHint] = useState(true);
  
  useEffect(() => {
    const checkOrientation = () => {
      const isPortraitMode = window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsPortrait(isPortraitMode);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);
  
  // Track if initial view has been set for this project
  const [initialViewSet, setInitialViewSet] = useState(false);
  
  useEffect(() => {
    const updateSize = () => {
      if (scrollContainerRef.current) {
        const rect = scrollContainerRef.current.getBoundingClientRect();
        // Make canvas larger than viewport for scrolling in both directions
        // Canvas height should be at least the viewport height to fill the space
        const canvasHeight = Math.max(900, Math.floor(rect.height));
        setCanvasSize({
          width: 1600,
          height: canvasHeight,
        });
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);
  
  // Set initial zoom and scroll to show both piers when project loads
  useEffect(() => {
    if (!project || !challenge || initialViewSet) return;
    if (!scrollContainerRef.current) return;
    
    const rect = scrollContainerRef.current.getBoundingClientRect();
    const viewportWidth = rect.width;
    const viewportHeight = rect.height;
    
    // Calculate bridge span in pixels
    const spanPx = actualSpan * PHYSICS_CONSTANTS.GRID_UNIT;
    
    // Add padding around piers (60px each side for pier width + margin)
    const bridgeWidthWithPadding = spanPx + 120;
    
    // Calculate zoom needed to fit bridge in viewport
    // We want both piers visible, so zoom out if needed
    let requiredZoom = viewportWidth / bridgeWidthWithPadding;
    
    // Clamp to valid zoom range
    requiredZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, requiredZoom));
    
    // Only auto-zoom out if bridge doesn't fit at 100%
    const newZoom = requiredZoom < 1 ? requiredZoom : 1;
    setZoomLevel(newZoom);
    
    // Center scroll on bridge after a short delay for state to update
    setTimeout(() => {
      if (scrollContainerRef.current) {
        const scaledCanvasWidth = 1600 * newZoom;
        const scaledCanvasHeight = canvasSize.height * newZoom;
        
        // Bridge center is at canvas center (canvasWidth / 2), scaled by zoom
        const bridgeCenterX = (1600 / 2) * newZoom;
        
        // Scroll to center the bridge horizontally
        const scrollLeft = Math.max(0, bridgeCenterX - viewportWidth / 2);
        scrollContainerRef.current.scrollLeft = scrollLeft;
        
        // Scroll to show the piers at bottom of canvas
        const scrollableHeight = scaledCanvasHeight - viewportHeight;
        if (scrollableHeight > 0) {
          scrollContainerRef.current.scrollTop = scrollableHeight;
        }
      }
    }, 150);
    
    setInitialViewSet(true);
  }, [project, challenge, actualSpan, initialViewSet, canvasSize.height]);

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
        setSelectedStickLength(null);
        setDragPrefabId(null);
        setDragPrefabPosition(null);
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

  const handleMidStickJointCreated = useCallback(() => {
    // Check if warning has been shown before
    const warningShown = localStorage.getItem('popsiclebridge_midstick_warning_shown');
    if (!warningShown) {
      setShowMidStickWarning(true);
      localStorage.setItem('popsiclebridge_midstick_warning_shown', 'true');
    }
  }, []);

  const handleStickSelect = useCallback((length: StickLength | null) => {
    setSelectedStickLength(length);
    setDragPrefabId(null);
    setDragPrefabPosition(null);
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
    
    const failureResult = computeFailureLoad(project.nodes, project.members);
    setFailureData(failureResult);
    
    startTest();
    setShowTestAnimation(true);
  }, [project, save, startTest, toast]);

  const handleStageUpdate = useCallback((
    load: number, 
    stresses: Map<string, number>, 
    displacements: Map<string, { dx: number; dy: number }>
  ) => {
    updateTestState(load, stresses, displacements);
  }, [updateTestState]);

  const handleTestAnimationComplete = useCallback(() => {
    if (!project || !failureData) return;
    
    setShowTestAnimation(false);
    
    const { explanation, suggestion } = getFailureExplanation(failureData.failureMode);
    setFailureResult({
      mode: failureData.failureMode,
      failedMemberId: failureData.failedMemberId,
      maxLoad: failureData.failureLoad,
      explanation,
      suggestion,
    });

    const sticksUsed = project.members.length;
    const score = sticksUsed > 0 ? Math.round((failureData.failureLoad * 1000) / sticksUsed) : 0;
    updateBestScore(score, failureData.failureLoad);
  }, [project, failureData, setFailureResult, updateBestScore]);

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

  const handleScrollX = (value: number[]) => {
    setScrollX(value[0]);
    if (scrollContainerRef.current) {
      const maxScrollX = scrollContainerRef.current.scrollWidth - scrollContainerRef.current.clientWidth;
      scrollContainerRef.current.scrollLeft = (value[0] / 100) * maxScrollX;
    }
  };
  
  const handleScrollY = (value: number[]) => {
    setScrollY(value[0]);
    if (scrollContainerRef.current) {
      const maxScrollY = scrollContainerRef.current.scrollHeight - scrollContainerRef.current.clientHeight;
      scrollContainerRef.current.scrollTop = (value[0] / 100) * maxScrollY;
    }
  };
  
  const handleZoom = (delta: number) => {
    setZoomLevel(prev => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta)));
  };

  const handleRotate = (direction: 'ccw' | 'cw') => {
    if (selectedMemberId && !testState.isTestMode) {
      const rotationStep = Math.PI / 12; // 15 degrees
      rotateMember(selectedMemberId, direction === 'ccw' ? -rotationStep : rotationStep);
    }
  };

  // Detect landscape mode
  const isLandscape = !isPortrait && typeof window !== 'undefined' && window.innerWidth > window.innerHeight;

  return (
    <div className="h-[100dvh] bg-background flex flex-col overflow-hidden">
      <TopBar
        challengeName={challenge.name}
        inventory={project.inventory}
        initialInventory={challenge.inventory}
        onSave={save}
      />

      {/* Sandbox mode dimension controls */}
      {isSandbox && (
        <div className="bg-card border-b border-border px-4 py-3">
          <div className="max-w-4xl mx-auto flex flex-col md:flex-row gap-4 md:gap-8 items-center">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <span className="text-foreground font-semibold">Dimensions:</span>
              <span className="bg-primary/10 px-2 py-1 rounded text-primary font-mono">
                {actualSpan}" span × {actualPierHeight}" tall
              </span>
            </div>
            
            <div className="flex-1 flex flex-col md:flex-row gap-4 w-full md:w-auto">
              <div className="flex items-center gap-3 flex-1">
                <label className="text-sm text-muted-foreground whitespace-nowrap min-w-[60px]">
                  Span: {sandboxSpan}"
                </label>
                <Slider
                  value={[sandboxSpan]}
                  onValueChange={([val]) => setSandboxSpan(val)}
                  onValueCommit={() => regenerateSupports()}
                  min={12}
                  max={72}
                  step={6}
                  className="flex-1"
                  data-testid="slider-span"
                />
              </div>
              
              <div className="flex items-center gap-3 flex-1">
                <label className="text-sm text-muted-foreground whitespace-nowrap min-w-[60px]">
                  Height: {sandboxPierHeight}"
                </label>
                <Slider
                  value={[sandboxPierHeight]}
                  onValueChange={([val]) => setSandboxPierHeight(val)}
                  onValueCommit={() => regenerateSupports()}
                  min={2}
                  max={14}
                  step={1}
                  className="flex-1"
                  data-testid="slider-height"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div 
        className={`relative overflow-hidden ${isLandscape ? 'flex-1 flex flex-row' : 'flex-1'}`}
        data-testid="canvas-container"
      >
        {/* Landscape stick bin - sidebar on left */}
        {isLandscape && (
          <div className="w-24 md:w-28 bg-card border-r border-border flex flex-col justify-center shrink-0 overflow-y-auto">
            <div className="flex flex-col gap-2 p-2">
              {(['full', 'threeQuarter', 'half', 'quarter', 'eighth'] as const).map((length) => {
                const count = project.inventory[length];
                const isEmpty = count <= 0;
                const widthPercent = length === 'full' ? 100 : length === 'threeQuarter' ? 75 : length === 'half' ? 50 : length === 'quarter' ? 25 : 12.5;
                const names: Record<string, string> = { full: '6"', threeQuarter: '4.5"', half: '3"', quarter: '1.5"', eighth: '¾"' };
                
                return (
                  <div
                    key={length}
                    data-testid={`stick-bin-landscape-${length}`}
                    className={`
                      flex flex-col items-center p-2 rounded-lg transition-all
                      ${isEmpty ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover-elevate'}
                      ${testState.isTestMode ? 'opacity-50 cursor-not-allowed' : ''}
                      ${selectedStickLength === length ? 'ring-2 ring-primary bg-primary/10' : 'bg-accent/50'}
                      border border-border
                    `}
                    onPointerDown={(e) => {
                      if (!isEmpty && !testState.isTestMode) {
                        handleDragStart(length, { x: e.clientX, y: e.clientY });
                      }
                    }}
                    onClick={() => {
                      if (!isEmpty && !testState.isTestMode) {
                        handleStickSelect(selectedStickLength === length ? null : length);
                      }
                    }}
                  >
                    <div className="relative mb-1 h-8 flex items-center justify-center w-full">
                      <div
                        className="h-3 rounded-full shadow-sm"
                        style={{
                          width: `${Math.max(widthPercent * 0.85, 30)}%`,
                          minWidth: '20px',
                          background: isEmpty
                            ? 'linear-gradient(180deg, #B8B0A8 0%, #9A928A 100%)'
                            : 'linear-gradient(180deg, #E8C9A0 0%, #D4A574 50%, #B88B5A 100%)',
                        }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-foreground">{names[length]}</span>
                    <span className={`text-sm font-bold font-mono ${isEmpty ? 'text-muted-foreground' : 'text-foreground'}`}>
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        
        <div
          ref={scrollContainerRef}
          className={`overflow-auto ios-scroll safe-left safe-right ${isLandscape ? 'flex-1' : 'absolute inset-0'}`}
          style={{ WebkitOverflowScrolling: 'touch' }}
          data-testid="scroll-container"
        >
          <div 
            ref={canvasContainerRef}
            style={{ 
              width: canvasSize.width * zoomLevel,
              height: canvasSize.height * zoomLevel,
            }}
          >
            <BridgeCanvas
              width={canvasSize.width}
              height={canvasSize.height}
              zoomLevel={zoomLevel}
              onZoomChange={setZoomLevel}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              dragStickLength={dragStickLength}
              dragPosition={dragPosition}
              selectedStickLength={selectedStickLength}
              dragPrefabId={dragPrefabId}
              dragPrefabPosition={dragPrefabPosition}
              finalDropPositionRef={finalDropPositionRef}
              onStickPlaced={() => setSelectedStickLength(null)}
              onPrefabPlaced={() => {}}
              onMidStickJointCreated={handleMidStickJointCreated}
            />
          </div>
        </div>
        
        {/* Horizontal pan slider at bottom */}
        <div className="absolute bottom-2 left-12 right-12 z-20">
          <Slider
            value={[scrollX]}
            onValueChange={handleScrollX}
            min={0}
            max={100}
            step={1}
            className="opacity-60 hover:opacity-100"
            data-testid="slider-pan-x"
          />
        </div>
        
        {/* Vertical pan slider on right side */}
        <div className="absolute top-12 bottom-12 right-2 z-20 flex items-center">
          <Slider
            value={[scrollY]}
            onValueChange={handleScrollY}
            min={0}
            max={100}
            step={1}
            orientation="vertical"
            className="h-full opacity-60 hover:opacity-100"
            data-testid="slider-pan-y"
          />
        </div>
        
        {/* Zoom controls - zoom in/out for detail work and overview */}
        <div className="absolute top-2 right-2 z-20 flex flex-col gap-1">
          <Button
            variant="secondary"
            size="icon"
            className="opacity-80 hover:opacity-100"
            onClick={() => handleZoom(-0.25)}
            disabled={zoomLevel <= MIN_ZOOM}
            data-testid="button-zoom-out"
          >
            <ZoomOut className="w-5 h-5" />
          </Button>
          <div className="text-center text-xs font-mono bg-secondary/80 rounded px-1 py-0.5">
            {Math.round(zoomLevel * 100)}%
          </div>
          <Button
            variant="secondary"
            size="icon"
            className="opacity-80 hover:opacity-100"
            onClick={() => handleZoom(0.25)}
            disabled={zoomLevel >= MAX_ZOOM}
            data-testid="button-zoom-in"
          >
            <ZoomIn className="w-5 h-5" />
          </Button>
          {zoomLevel !== 1 && (
            <Button
              variant="secondary"
              size="icon"
              className="opacity-80 hover:opacity-100"
              onClick={() => setZoomLevel(1)}
              data-testid="button-zoom-reset"
            >
              <span className="text-xs font-bold">100</span>
            </Button>
          )}
        </div>
        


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

        {/* Landscape mode hint for portrait users */}
        {isPortrait && showLandscapeHint && (
          <div 
            className="absolute top-2 left-1/2 -translate-x-1/2 bg-primary/90 text-primary-foreground px-4 py-2 rounded-full text-sm font-medium shadow-lg flex items-center gap-2 z-30"
            onClick={() => setShowLandscapeHint(false)}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Rotate device for best experience</span>
            <button className="ml-2 text-primary-foreground/70 hover:text-primary-foreground">×</button>
          </div>
        )}

      </div>

      {/* Touch device rotate buttons - positioned outside canvas container to avoid dead space */}
      {isTouchDevice && selectedMemberId && !testState.isTestMode && !isLandscape && (
        <div className="flex justify-center gap-2 py-2 bg-background shrink-0">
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

      {/* Prefab panel - shown for premium users, or as locked promo for free users */}
      {canUsePrefabs ? (
        <PrefabPanel
          enabled={prefabEnabled}
          onToggle={setPrefabEnabled}
          onDragStart={handlePrefabDragStart}
          onDragMove={handlePrefabDragMove}
          onDragEnd={handlePrefabDragEnd}
          disabled={testState.isTestMode}
        />
      ) : !isAdvancedMode && (
        <div 
          className="fixed left-0 top-1/2 -translate-y-1/2 z-30 bg-card/95 backdrop-blur-sm border border-border rounded-r-lg shadow-lg p-3 cursor-pointer hover-elevate"
          onClick={() => setShowUpgradePrompt(true)}
          data-testid="prefab-promo"
        >
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="w-10 h-10 rounded-full bg-chart-4/20 flex items-center justify-center">
              <Lock className="w-5 h-5 text-chart-4" />
            </div>
            <div className="text-xs font-medium text-muted-foreground max-w-[80px]">
              Unlock Prefab Shapes
            </div>
            <Button size="sm" variant="outline" className="text-xs gap-1">
              <Sparkles className="w-3 h-3" />
              Upgrade
            </Button>
          </div>
        </div>
      )}

      {/* Stick bin - in landscape mode, show inside the canvas container */}
      {!isLandscape && (
        <StickBin
          inventory={project.inventory}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onSelect={handleStickSelect}
          selectedLength={selectedStickLength}
          disabled={testState.isTestMode}
        />
      )}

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

      {showTestAnimation && failureData && project && (
        <TestAnimation
          nodes={project.nodes}
          members={project.members}
          failureData={failureData}
          onStageUpdate={handleStageUpdate}
          onComplete={handleTestAnimationComplete}
        />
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

      {showUpgradePrompt && (
        <UpgradePrompt
          feature="prefabShapes"
          onClose={() => setShowUpgradePrompt(false)}
        />
      )}

      {showMidStickWarning && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowMidStickWarning(false)}
          data-testid="mid-stick-warning-overlay"
        >
          <div 
            className="bg-card rounded-lg p-6 max-w-md shadow-lg"
            onClick={(e) => e.stopPropagation()}
            data-testid="mid-stick-warning-dialog"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0">
                <span className="text-lg font-bold text-amber-500">½</span>
              </div>
              <h2 className="text-lg font-semibold">50% Strength Joint Created</h2>
            </div>
            <p className="text-muted-foreground mb-4">
              You've attached a stick to the middle of another stick. These "mid-stick joints" 
              are shown in <span className="text-amber-500 font-semibold">orange</span> and have only 
              <strong>75% of the normal strength</strong> because they have only one glue contact point 
              instead of two.
            </p>
            <p className="text-muted-foreground text-sm mb-4">
              This can be useful for creating varied bridge designs, but be aware these joints 
              may fail under lower loads.
            </p>
            <Button 
              className="w-full"
              onClick={() => setShowMidStickWarning(false)}
              data-testid="button-close-mid-stick-warning"
            >
              Got it!
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
