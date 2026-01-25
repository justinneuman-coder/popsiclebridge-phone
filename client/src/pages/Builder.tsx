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
import { HelpCircle, RotateCcw, RotateCw, Sparkles, Lock, Plus, Minus } from 'lucide-react';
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

  
  // Show upgrade prompt for free users
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<number | null>(null);
  
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  
  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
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
  
  // Track if initial view has been set for this project
  const [initialViewSet, setInitialViewSet] = useState(false);
  
  useEffect(() => {
    const checkOrientation = () => {
      const isPortraitMode = window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsPortrait(isPortraitMode);
      // Reset view when orientation changes so scroll re-centers on bridge
      setInitialViewSet(false);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);
  
  useEffect(() => {
    const updateSize = () => {
      if (scrollContainerRef.current) {
        const rect = scrollContainerRef.current.getBoundingClientRect();
        // Make canvas just large enough for the bridge content
        // Height based on pier height + some space for building above
        const pierHeightPx = actualPierHeight * PHYSICS_CONSTANTS.GRID_UNIT;
        // Give 4x pier height above for building structure, minimum 400px
        const contentHeight = Math.max(400, pierHeightPx * 5);
        // But also fill viewport if larger
        const canvasHeight = Math.max(contentHeight, Math.floor(rect.height));
        setCanvasSize({
          width: 1600,
          height: canvasHeight,
        });
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [actualPierHeight]);
  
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
        // Bridge center is at canvas center (canvasWidth / 2), scaled by zoom
        const bridgeCenterX = (1600 / 2) * newZoom;
        
        // Scroll to center the bridge horizontally
        const scrollLeft = Math.max(0, bridgeCenterX - viewportWidth / 2);
        scrollContainerRef.current.scrollLeft = scrollLeft;
        
        // With flex-end layout, the canvas is anchored at the bottom of the container
        // Scroll to the bottom to show the piers (they're at the bottom of the canvas)
        // This positions the build area as low as possible on screen
        const containerHeight = scrollContainerRef.current.scrollHeight;
        const maxScrollTop = containerHeight - viewportHeight;
        scrollContainerRef.current.scrollTop = maxScrollTop;
      }
    }, 150);
    
    setInitialViewSet(true);
  }, [project, challenge, actualSpan, actualPierHeight, initialViewSet, canvasSize.height]);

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

  // Two-finger pan handler for canvas navigation
  const handlePan = useCallback((deltaX: number, deltaY: number) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy(deltaX, deltaY);
    }
  }, []);

  // Zoom handler that keeps piers anchored at bottom of viewport
  const handleZoom = useCallback((newZoom: number) => {
    if (!scrollContainerRef.current) {
      setZoomLevel(newZoom);
      return;
    }
    
    const container = scrollContainerRef.current;
    const viewportHeight = container.clientHeight;
    
    // With flex-end layout, the piers are at the bottom of the visible area
    // We want to keep them anchored at the bottom when zooming
    // Calculate how far from the bottom the user has scrolled
    const distanceFromBottom = container.scrollHeight - container.scrollTop - viewportHeight;
    
    // Apply zoom
    setZoomLevel(newZoom);
    
    // After zoom, maintain the same distance from bottom (keeps piers in place)
    requestAnimationFrame(() => {
      const newScrollHeight = container.scrollHeight;
      const newScrollTop = newScrollHeight - viewportHeight - distanceFromBottom;
      container.scrollTop = Math.max(0, newScrollTop);
    });
  }, [zoomLevel]);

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

      {/* LANDSCAPE MODE: 3-column layout (25% left, 50% center, 25% right) */}
      {isLandscape ? (
        <div 
          className="flex-1 flex flex-row overflow-hidden" 
          data-testid="landscape-container"
          onPointerMove={(e) => {
            if (dragStickLength) {
              handleDragMove({ x: e.clientX, y: e.clientY });
            }
            if (dragPrefabId) {
              handlePrefabDragMove({ x: e.clientX, y: e.clientY });
            }
          }}
          onPointerUp={(e) => {
            if (dragStickLength) handleDragEnd();
            if (dragPrefabId) handlePrefabDragEnd({ x: e.clientX, y: e.clientY });
          }}
          onPointerLeave={(e) => {
            if (dragStickLength) handleDragEnd();
            if (dragPrefabId) handlePrefabDragEnd({ x: e.clientX, y: e.clientY });
          }}
        >
          {/* LEFT PANEL (25%): Sticks + Actions */}
          <div className="w-1/4 bg-card border-r border-border flex flex-col shrink-0 overflow-hidden">
            {/* Stick inventory */}
            <div className="flex-1 overflow-y-auto p-2">
              <div className="text-xs font-semibold text-muted-foreground mb-2 text-center">STICKS</div>
              <div className="grid grid-cols-2 gap-1.5">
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
                        flex flex-col items-center p-1.5 rounded-lg transition-all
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
                      <div className="relative mb-1 h-6 flex items-center justify-center w-full">
                        <div
                          className="h-2.5 rounded-full shadow-sm"
                          style={{
                            width: `${Math.max(widthPercent * 0.8, 35)}%`,
                            minWidth: '16px',
                            background: isEmpty
                              ? 'linear-gradient(180deg, #B8B0A8 0%, #9A928A 100%)'
                              : 'linear-gradient(180deg, #E8C9A0 0%, #D4A574 50%, #B88B5A 100%)',
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-foreground">{names[length]}</span>
                      <span className={`text-xs font-bold font-mono ${isEmpty ? 'text-muted-foreground' : 'text-foreground'}`}>
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            
            {/* Action buttons in left panel */}
            <div className="border-t border-border p-2 space-y-1.5">
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs gap-1"
                  onClick={canGlue ? handleGlue : undefined}
                  disabled={!canGlue || testState.isTestMode}
                  data-testid="button-glue-landscape"
                >
                  Glue
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs gap-1"
                  onClick={canUnglue ? handleUnglue : undefined}
                  disabled={!canUnglue || testState.isTestMode}
                  data-testid="button-unglue-landscape"
                >
                  Unglue
                </Button>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={undo}
                  disabled={!canUndo || testState.isTestMode}
                  data-testid="button-undo-landscape"
                >
                  Undo
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={redo}
                  disabled={!canRedo || testState.isTestMode}
                  data-testid="button-redo-landscape"
                >
                  Redo
                </Button>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={clearBridge}
                disabled={testState.isTestMode}
                data-testid="button-clear-landscape"
              >
                Clear
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-xs gap-1 mt-1"
                onClick={() => setShowHelp(true)}
                data-testid="button-help-landscape"
              >
                <HelpCircle className="w-3 h-3" />
                Help
              </Button>
            </div>
          </div>
          
          {/* CENTER PANEL (50%): Full-height build area */}
          <div className="w-1/2 relative overflow-hidden" data-testid="canvas-container">
            <div
              ref={scrollContainerRef}
              className="absolute inset-0 overflow-auto ios-scroll scrollbar-hide"
              style={{ WebkitOverflowScrolling: 'touch' }}
              data-testid="scroll-container"
            >
              {/* Wrapper that provides scrollable area with canvas anchored at bottom */}
              <div 
                style={{ 
                  width: canvasSize.width * zoomLevel,
                  minHeight: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                }}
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
                  onPan={handlePan}
                />
              </div>
              </div>
            </div>
            
            {/* Toolbar: Zoom and Rotate controls */}
            <div className="absolute top-2 right-2 z-20 flex items-center gap-2">
              {/* Rotate buttons - only when a stick is selected */}
              {isTouchDevice && selectedMemberId && !testState.isTestMode && (
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="secondary"
                    className="w-8 h-8"
                    onClick={() => handleRotate('ccw')}
                    data-testid="button-rotate-ccw"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="w-8 h-8"
                    onClick={() => handleRotate('cw')}
                    data-testid="button-rotate-cw"
                  >
                    <RotateCw className="w-4 h-4" />
                  </Button>
                </div>
              )}
              
              {/* Zoom controls */}
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="secondary"
                  className="w-8 h-8"
                  onClick={() => handleZoom(Math.max(0.25, zoomLevel - 0.25))}
                  disabled={zoomLevel <= 0.25}
                  data-testid="button-zoom-out"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <div 
                  className="text-xs font-mono bg-secondary/70 rounded px-2 py-1 min-w-[3rem] text-center cursor-pointer"
                  onClick={() => handleZoom(1)}
                  data-testid="zoom-indicator"
                >
                  {Math.round(zoomLevel * 100)}%
                </div>
                <Button
                  size="icon"
                  variant="secondary"
                  className="w-8 h-8"
                  onClick={() => handleZoom(Math.min(2, zoomLevel + 0.25))}
                  disabled={zoomLevel >= 2}
                  data-testid="button-zoom-in"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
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
          </div>
          
          {/* RIGHT PANEL (25%): Prefabs + Test */}
          <div className="w-1/4 bg-card border-l border-border flex flex-col shrink-0 overflow-hidden">
            {/* Prefabs section for premium users */}
            {canUsePrefabs ? (
              <div className="flex-1 overflow-y-auto p-2">
                <div className="flex items-center gap-2 mb-2">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefabEnabled}
                      onChange={(e) => setPrefabEnabled(e.target.checked)}
                      className="sr-only peer"
                      disabled={testState.isTestMode}
                    />
                    <div className="w-9 h-5 bg-muted rounded-full peer peer-checked:bg-primary transition-colors">
                      <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform mt-0.5 ${prefabEnabled ? 'translate-x-4 ml-0.5' : 'translate-x-0.5'}`} />
                    </div>
                  </label>
                  <span className="text-xs font-semibold text-muted-foreground">PREFABS</span>
                </div>
                {prefabEnabled && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'triangle' as PrefabShapeId, name: 'Triangle', sticks: 3 },
                      { id: 'squareX' as PrefabShapeId, name: 'Square+X', sticks: 6 },
                      { id: 'warren' as PrefabShapeId, name: 'Warren', sticks: 7 },
                      { id: 'pratt' as PrefabShapeId, name: 'Pratt', sticks: 9 },
                      { id: 'iBeam' as PrefabShapeId, name: 'I-Beam', sticks: 6 },
                    ].map((prefab) => (
                      <div
                        key={prefab.id}
                        data-testid={`prefab-landscape-${prefab.id}`}
                        className="flex flex-col items-center p-2 rounded-lg bg-accent/50 border border-border cursor-pointer hover-elevate"
                        onPointerDown={(e) => {
                          if (!testState.isTestMode) {
                            handlePrefabDragStart(prefab.id, { x: e.clientX, y: e.clientY });
                          }
                        }}
                      >
                        <span className="text-[10px] font-medium text-foreground">{prefab.name}</span>
                        <span className="text-[9px] text-muted-foreground">{prefab.sticks} sticks</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : !isAdvancedMode && (
              /* Prefab unlock promo for free users */
              <div className="flex-1 flex flex-col items-center justify-center p-3">
                <div className="text-center">
                  <Lock className="w-8 h-8 text-primary mx-auto mb-2" />
                  <h3 className="text-sm font-semibold mb-1">Prefab Shapes</h3>
                  <p className="text-[10px] text-muted-foreground mb-3">
                    Build faster with pre-made triangle, truss, and beam patterns
                  </p>
                  <Button
                    size="sm"
                    className="w-full text-xs gap-1"
                    onClick={() => setShowUpgradePrompt(true)}
                    data-testid="button-unlock-prefabs-landscape"
                  >
                    <Sparkles className="w-3 h-3" />
                    Unlock Prefabs
                  </Button>
                </div>
              </div>
            )}
            
            {/* Rotate buttons when member selected */}
            {selectedMemberId && !testState.isTestMode && (
              <div className="border-t border-border p-2 flex gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 gap-1 text-xs"
                  onClick={() => handleRotate('ccw')}
                  data-testid="button-rotate-ccw-landscape"
                >
                  <RotateCcw className="w-3 h-3" />
                  Rotate
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 gap-1 text-xs"
                  onClick={() => handleRotate('cw')}
                  data-testid="button-rotate-cw-landscape"
                >
                  Rotate
                  <RotateCw className="w-3 h-3" />
                </Button>
              </div>
            )}
            
            {/* Test button at bottom */}
            <div className="border-t border-border p-2 mt-auto">
              <Button
                className="w-full"
                onClick={handleTest}
                disabled={!canTest || testState.isTestMode}
                data-testid="button-test-landscape"
              >
                <span className="mr-2">▷</span>
                Test Bridge
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* PORTRAIT MODE: Original layout */
        <div 
          className="relative overflow-hidden flex-1"
          data-testid="canvas-container"
        >
          <div
            ref={scrollContainerRef}
            className="absolute inset-0 overflow-auto ios-scroll safe-left safe-right scrollbar-hide"
            style={{ WebkitOverflowScrolling: 'touch' }}
            data-testid="scroll-container"
          >
          {/* Wrapper that provides scrollable area with canvas anchored at bottom */}
          <div 
            style={{ 
              width: canvasSize.width * zoomLevel,
              minHeight: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
            }}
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
              onPan={handlePan}
            />
          </div>
          </div>
        </div>
        
        {/* Toolbar: Zoom and Rotate controls */}
        <div className="absolute top-2 right-2 z-20 flex items-center gap-2">
          {/* Rotate buttons - only when a stick is selected */}
          {isTouchDevice && selectedMemberId && !testState.isTestMode && (
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="secondary"
                className="w-8 h-8"
                onClick={() => handleRotate('ccw')}
                data-testid="button-rotate-ccw"
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                className="w-8 h-8"
                onClick={() => handleRotate('cw')}
                data-testid="button-rotate-cw"
              >
                <RotateCw className="w-4 h-4" />
              </Button>
            </div>
          )}
          
          {/* Zoom controls */}
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="secondary"
              className="w-8 h-8"
              onClick={() => handleZoom(Math.max(0.25, zoomLevel - 0.25))}
              disabled={zoomLevel <= 0.25}
              data-testid="button-zoom-out"
            >
              <Minus className="w-4 h-4" />
            </Button>
            <div 
              className="text-xs font-mono bg-secondary/70 rounded px-2 py-1 min-w-[3rem] text-center cursor-pointer"
              onClick={() => handleZoom(1)}
              data-testid="zoom-indicator"
            >
              {Math.round(zoomLevel * 100)}%
            </div>
            <Button
              size="icon"
              variant="secondary"
              className="w-8 h-8"
              onClick={() => handleZoom(Math.min(2, zoomLevel + 0.25))}
              disabled={zoomLevel >= 2}
              data-testid="button-zoom-in"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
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
      )}

      {/* Prefab panel - only shown in portrait mode */}
      {!isLandscape && canUsePrefabs ? (
        <PrefabPanel
          enabled={prefabEnabled}
          onToggle={setPrefabEnabled}
          onDragStart={handlePrefabDragStart}
          onDragMove={handlePrefabDragMove}
          onDragEnd={handlePrefabDragEnd}
          disabled={testState.isTestMode}
        />
      ) : !isLandscape && !isAdvancedMode && (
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
              Get Prefabs
            </div>
            <Button size="sm" variant="outline" className="text-xs gap-1">
              <Sparkles className="w-3 h-3" />
              Upgrade to Pro
            </Button>
          </div>
        </div>
      )}

      {/* Stick bin - only in portrait mode */}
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

      {/* Action bar - only in portrait mode */}
      {!isLandscape && (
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
      )}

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

      {/* Help button - hide in landscape since it's in the left panel */}
      {!isLandscape && (
        <Button
          variant="outline"
          size="icon"
          className="fixed bottom-4 right-4 z-30"
          onClick={() => setShowHelp(true)}
          data-testid="button-help"
        >
          <HelpCircle className="w-5 h-5" />
        </Button>
      )}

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
