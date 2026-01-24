import { useRef, useEffect, useState, useCallback } from 'react';
import { useBridgeStore } from '@/lib/bridgeStore';
import { Node, Member, STICK_LENGTHS, StickLength, PHYSICS_CONSTANTS, RESTRICTED_ROTATION_STICKS, PrefabShapeId, PREFAB_SHAPES } from '@/lib/types';

interface DragState {
  isDragging: boolean;
  stickLength: StickLength | null;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  angle: number;
  isValid: boolean;
}

interface MoveState {
  isMoving: boolean;
  memberId: string | null;
  lastX: number;
  lastY: number;
}

interface RotateState {
  isRotating: boolean;
  memberId: string | null;
  pivotNodeId: string | null;
  pivotX: number;
  pivotY: number;
  startAngle: number;
}

interface BridgeCanvasProps {
  width: number;
  height: number;
  zoomLevel?: number;
  onZoomChange?: (zoom: number) => void;
  minZoom?: number;
  maxZoom?: number;
  onDragStart?: (length: StickLength) => void;
  onDragEnd?: () => void;
  dragStickLength: StickLength | null;
  dragPosition: { x: number; y: number } | null;
  selectedStickLength?: StickLength | null;
  dragPrefabId?: PrefabShapeId | null;
  dragPrefabPosition?: { x: number; y: number } | null;
  finalDropPositionRef?: React.MutableRefObject<{ x: number; y: number } | null>;
  onStickPlaced?: () => void;
  onPrefabPlaced?: () => void;
  onMidStickJointCreated?: () => void;
  onPan?: (deltaX: number, deltaY: number) => void;
}

const GRID_SIZE = PHYSICS_CONSTANTS.GRID_UNIT;
const STICK_WIDTH = 8;
const WOOD_COLOR = '#D4A574';
const WOOD_HIGHLIGHT = '#E8C9A0';
const WOOD_SHADOW = '#B88B5A';
const GLUE_COLOR = '#F5F0E6';
const SUPPORT_COLOR = '#4A4A4A';

// Standalone helper function to find member at point (for native event handlers)
function findMemberAtPointStandalone(x: number, y: number, project: { nodes: Node[]; members: Member[] }): string | null {
  const CLICK_TOLERANCE = 60; // Touch-friendly: match node tap radius
  
  for (const member of project.members) {
    const startNode = project.nodes.find(n => n.id === member.nodeA);
    const endNode = project.nodes.find(n => n.id === member.nodeB);
    if (!startNode || !endNode) continue;
    
    const A = x - startNode.x;
    const B = y - startNode.y;
    const C = endNode.x - startNode.x;
    const D = endNode.y - startNode.y;
    
    const len2 = C * C + D * D;
    if (len2 === 0) continue;
    
    const t = Math.max(0, Math.min(1, (A * C + B * D) / len2));
    const closestX = startNode.x + t * C;
    const closestY = startNode.y + t * D;
    
    const dist = Math.sqrt((x - closestX) ** 2 + (y - closestY) ** 2);
    if (dist <= CLICK_TOLERANCE) {
      return member.id;
    }
  }
  return null;
}

// Standalone helper to check if touch is near any node
// Uses 60px radius to match the JOINT_TAP_RADIUS in tap handler
function isNearNode(x: number, y: number, project: { nodes: Node[] }): boolean {
  const NODE_TOLERANCE = 60;
  for (const node of project.nodes) {
    const dist = Math.sqrt((node.x - x) ** 2 + (node.y - y) ** 2);
    if (dist <= NODE_TOLERANCE) {
      return true;
    }
  }
  return false;
}

function getStressColor(utilization: number): string {
  if (utilization < 0.5) {
    const t = utilization / 0.5;
    const r = Math.round(70 + t * (255 - 70));
    const g = Math.round(130 + t * (200 - 130));
    const b = Math.round(180 - t * 180);
    return `rgb(${r}, ${g}, ${b})`;
  } else if (utilization < 0.8) {
    const t = (utilization - 0.5) / 0.3;
    const r = 255;
    const g = Math.round(200 - t * 100);
    const b = 0;
    return `rgb(${r}, ${g}, ${b})`;
  } else {
    const t = Math.min((utilization - 0.8) / 0.2, 1);
    const r = 255;
    const g = Math.round(100 - t * 100);
    const b = Math.round(t * 50);
    return `rgb(${r}, ${g}, ${b})`;
  }
}

export default function BridgeCanvas({
  width,
  height,
  zoomLevel = 1,
  onZoomChange,
  minZoom = 0.5,
  maxZoom = 2.5,
  dragStickLength,
  dragPosition,
  selectedStickLength,
  dragPrefabId,
  dragPrefabPosition,
  finalDropPositionRef,
  onStickPlaced,
  onPrefabPlaced,
  onMidStickJointCreated,
  onPan,
}: BridgeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { 
    project, 
    testState,
    selectedMemberId,
    selectedNodeId,
    setSelectedMember,
    setSelectedNode,
    addMember,
    getOrCreateNode,
    findNode,
    findMemberAtPoint: storeFindMemberAtPoint,
    createMidStickJoint,
    rotateMember,
    moveStructure,
    disconnectMember,
    glueNode,
    unglueNode,
  } = useBridgeStore();

  const [touchStartAngle, setTouchStartAngle] = useState<number | null>(null);
  const [touchCenter, setTouchCenter] = useState<{ x: number; y: number } | null>(null);
  const [panStart, setPanStart] = useState<{ x: number; y: number } | null>(null);

  const [moveState, setMoveState] = useState<MoveState>({
    isMoving: false,
    memberId: null,
    lastX: 0,
    lastY: 0,
  });

  const [rotateState, setRotateState] = useState<RotateState>({
    isRotating: false,
    memberId: null,
    pivotNodeId: null,
    pivotX: 0,
    pivotY: 0,
    startAngle: 0,
  });

  const [pendingInteraction, setPendingInteraction] = useState<{
    type: 'rotate' | 'move' | null;
    memberId: string | null;
    pivotNodeId?: string | null;
    pivotX?: number;
    pivotY?: number;
    startAngle?: number;
    startX: number;
    startY: number;
    nodeId?: string | null; // Track touched node for tap-to-glue
    nodeIsGlued?: boolean; // Track if node was glued at touch start
  } | null>(null);

  const [dragState, setDragState] = useState<DragState>({
    isDragging: false,
    stickLength: null,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    angle: 0,
    isValid: false,
  });

  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  
  // Track prefab drag state in refs for use in event handlers
  const dragPrefabIdRef = useRef<PrefabShapeId | null>(null);
  dragPrefabIdRef.current = dragPrefabId || null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setCanvasOffset({ x: rect.left, y: rect.top });
  }, [width, height, zoomLevel]);

  // Track move state in a ref for use in native event listeners
  const moveStateRef = useRef(moveState);
  moveStateRef.current = moveState;
  
  // Track touch rotation state in a ref
  const touchStartAngleRef = useRef(touchStartAngle);
  touchStartAngleRef.current = touchStartAngle;

  // Track if we're interacting with canvas elements (not scrolling)
  const isInteractingRef = useRef(false);
  
  // Track pinch-to-zoom state
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const isPinchingRef = useRef(false);
  
  // Track pan state for manual scrolling when touching empty areas
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null);
  
  // Track tap position for click-to-glue on touch devices
  const tapStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  
  // Track last tap for double-tap detection
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  
  // Timer for delayed single-tap action (allows double-tap to cancel it)
  const singleTapTimerRef = useRef<number | null>(null);
  
  // Keep zoom props in refs for native event handlers
  const zoomLevelRef = useRef(zoomLevel);
  zoomLevelRef.current = zoomLevel;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const minZoomRef = useRef(minZoom);
  minZoomRef.current = minZoom;
  const maxZoomRef = useRef(maxZoom);
  maxZoomRef.current = maxZoom;

  // Native touch event listeners for iOS WebView compatibility
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const getTouchDistance = (touches: TouchList): number => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const handleNativeTouchStart = (e: TouchEvent) => {
      // Check if touch is on a stick/node/element we can interact with
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        const x = (touch.clientX - rect.left) / zoomLevelRef.current;
        const y = (touch.clientY - rect.top) / zoomLevelRef.current;
        
        // Record tap start for tap-to-glue detection
        tapStartRef.current = { x, y, time: Date.now() };
        
        // Check the store for project and drag state
        const store = useBridgeStore.getState();
        const project = store.project;
        
        // If we're dragging a stick or prefab, prevent scroll
        if (dragPrefabIdRef.current || dragStateRef.current.isDragging) {
          isInteractingRef.current = true;
          isPanningRef.current = false;
          e.preventDefault();
          return;
        }
        
        if (project) {
          // Check for member hit
          const memberId = findMemberAtPointStandalone(x, y, project);
          // Check for node hit
          const nodeHit = isNearNode(x, y, project);
          
          if (memberId || nodeHit) {
            isInteractingRef.current = true;
            isPanningRef.current = false;
            e.preventDefault();
          } else {
            // Touch on empty area - start panning
            isInteractingRef.current = false;
            isPanningRef.current = true;
            const scrollContainer = canvas.parentElement;
            if (scrollContainer) {
              panStartRef.current = {
                x: touch.clientX,
                y: touch.clientY,
                scrollLeft: scrollContainer.scrollLeft,
                scrollTop: scrollContainer.scrollTop,
              };
            }
            e.preventDefault();
          }
        }
      } else if (e.touches.length === 2) {
        // Two-finger gesture - could be rotation or pinch zoom
        isInteractingRef.current = true;
        isPinchingRef.current = true;
        isPanningRef.current = false;
        pinchStartDistanceRef.current = getTouchDistance(e.touches);
        pinchStartZoomRef.current = zoomLevelRef.current;
        e.preventDefault();
      }
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      // Handle pinch-to-zoom
      if (e.touches.length === 2 && isPinchingRef.current && pinchStartDistanceRef.current !== null) {
        const currentDistance = getTouchDistance(e.touches);
        const scale = currentDistance / pinchStartDistanceRef.current;
        const newZoom = Math.max(minZoomRef.current, Math.min(maxZoomRef.current, pinchStartZoomRef.current * scale));
        
        if (onZoomChangeRef.current) {
          onZoomChangeRef.current(newZoom);
        }
        e.preventDefault();
        return;
      }
      
      // Handle panning when touching empty area
      if (isPanningRef.current && panStartRef.current && e.touches.length === 1) {
        const touch = e.touches[0];
        const scrollContainer = canvas.parentElement;
        if (scrollContainer) {
          const dx = panStartRef.current.x - touch.clientX;
          const dy = panStartRef.current.y - touch.clientY;
          scrollContainer.scrollLeft = panStartRef.current.scrollLeft + dx;
          scrollContainer.scrollTop = panStartRef.current.scrollTop + dy;
        }
        e.preventDefault();
        return;
      }
      
      // Prevent default if we're actively interacting with elements
      if (isInteractingRef.current || moveStateRef.current.isMoving || touchStartAngleRef.current !== null) {
        e.preventDefault();
      }
    };

    const handleNativeTouchEnd = (e: TouchEvent) => {
      // Check for tap-to-glue: if touch was quick and didn't move much
      if (tapStartRef.current && e.changedTouches.length === 1) {
        const touch = e.changedTouches[0];
        const rect = canvas.getBoundingClientRect();
        const x = (touch.clientX - rect.left) / zoomLevelRef.current;
        const y = (touch.clientY - rect.top) / zoomLevelRef.current;
        
        const dx = x - tapStartRef.current.x;
        const dy = y - tapStartRef.current.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const duration = Date.now() - tapStartRef.current.time;
        
        // If touch was short (< 300ms) and didn't move much (< 15px), treat as tap
        const TAP_DURATION = 300;
        const TAP_DISTANCE = 15;
        
        if (duration < TAP_DURATION && dist < TAP_DISTANCE) {
          const store = useBridgeStore.getState();
          const project = store.project;
          const now = Date.now();
          
          // Check for double-tap (two taps within 400ms and 40px)
          const DOUBLE_TAP_TIME = 400;
          const DOUBLE_TAP_DIST = 40;
          const isDoubleTap = lastTapRef.current && 
            (now - lastTapRef.current.time) < DOUBLE_TAP_TIME &&
            Math.sqrt((x - lastTapRef.current.x) ** 2 + (y - lastTapRef.current.y) ** 2) < DOUBLE_TAP_DIST;
          
          if (project && !store.testState.isTestMode) {
            // Check for node hit - toggle glue on tap or double-tap
            // Use larger radius (60px) for easier touch targeting
            const JOINT_TAP_RADIUS = 60;
            let closestNode: typeof project.nodes[0] | null = null;
            let closestDist = JOINT_TAP_RADIUS;
            
            for (const node of project.nodes) {
              if (node.isSupport) continue;
              const nodeDist = Math.sqrt((x - node.x) ** 2 + (y - node.y) ** 2);
              if (nodeDist < closestDist) {
                closestDist = nodeDist;
                closestNode = node;
              }
            }
            
            if (closestNode) {
              // Double-tap ALWAYS GLUES (deterministic)
              // Single tap: GLUE is immediate (responsive), UNGLUE is delayed (cancelable by double-tap)
              if (isDoubleTap) {
                // Cancel any pending unglue action
                if (singleTapTimerRef.current) {
                  clearTimeout(singleTapTimerRef.current);
                  singleTapTimerRef.current = null;
                }
                // Double-tap: ALWAYS glue (never unglue) - deterministic behavior
                if (!closestNode.isGlued) {
                  store.glueNode(closestNode.id);
                }
                // If already glued, stays glued - no action needed
                // Clear last tap to prevent triple-tap detection
                lastTapRef.current = null;
              } else {
                // Single tap: immediate glue, delayed unglue
                if (!closestNode.isGlued) {
                  // Glue immediately (responsive)
                  store.glueNode(closestNode.id);
                } else {
                  // Delay unglue to allow double-tap to cancel it
                  if (singleTapTimerRef.current) {
                    clearTimeout(singleTapTimerRef.current);
                  }
                  const nodeId = closestNode.id;
                  singleTapTimerRef.current = window.setTimeout(() => {
                    singleTapTimerRef.current = null;
                    // Re-read current state to avoid stale data
                    const currentStore = useBridgeStore.getState();
                    const currentNode = currentStore.project?.nodes.find(n => n.id === nodeId);
                    if (currentNode && currentNode.isGlued && !currentNode.isSupport) {
                      currentStore.unglueNode(nodeId);
                    }
                  }, 250); // 250ms delay for unglue only
                }
                // Track for potential double-tap
                lastTapRef.current = { x, y, time: now };
              }
              store.setSelectedNode(closestNode.id);
            } else {
              // No node hit - clear any pending single-tap timer
              if (singleTapTimerRef.current) {
                clearTimeout(singleTapTimerRef.current);
                singleTapTimerRef.current = null;
              }
              // Track tap for potential double-tap
              lastTapRef.current = { x, y, time: now };
            }
          } else {
            // Track tap even if not hitting a node
            lastTapRef.current = { x, y, time: now };
          }
        }
      }
      
      isInteractingRef.current = false;
      isPinchingRef.current = false;
      isPanningRef.current = false;
      pinchStartDistanceRef.current = null;
      panStartRef.current = null;
      tapStartRef.current = null;
    };

    // Use passive: false so we can call preventDefault on iOS
    canvas.addEventListener('touchstart', handleNativeTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
    canvas.addEventListener('touchend', handleNativeTouchEnd, { passive: true });

    return () => {
      canvas.removeEventListener('touchstart', handleNativeTouchStart);
      canvas.removeEventListener('touchmove', handleNativeTouchMove);
      canvas.removeEventListener('touchend', handleNativeTouchEnd);
    };
  }, []);

  const snapToGrid = useCallback((x: number, y: number): { x: number; y: number } => {
    return {
      x: Math.round(x / GRID_SIZE) * GRID_SIZE,
      y: Math.round(y / GRID_SIZE) * GRID_SIZE,
    };
  }, []);

  // Magnetic snap radius for endpoints - slightly larger for touch devices
  const MAGNETIC_SNAP_RADIUS = 40; // Snap when within 40px
  const ANGLE_SNAP_THRESHOLD = 5 * Math.PI / 180; // 5 degrees in radians
  const STANDARD_ANGLES = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300, 315, 330, 345].map(d => d * Math.PI / 180);

  // Snap endpoint to nearest node (magnetic attraction)
  const snapEndpointToNode = useCallback((x: number, y: number): { x: number; y: number; nodeId?: string; snapped: boolean } => {
    if (!project) return { x, y, snapped: false };

    let closestNode: { x: number; y: number; nodeId: string; dist: number } | null = null;
    
    for (const node of project.nodes) {
      const dist = Math.sqrt((node.x - x) ** 2 + (node.y - y) ** 2);
      if (dist < MAGNETIC_SNAP_RADIUS) {
        if (!closestNode || dist < closestNode.dist) {
          closestNode = { x: node.x, y: node.y, nodeId: node.id, dist };
        }
      }
    }

    if (closestNode) {
      return { x: closestNode.x, y: closestNode.y, nodeId: closestNode.nodeId, snapped: true };
    }

    return { x, y, snapped: false };
  }, [project]);

  // Alignment snap - only applies when angle is near horizontal or vertical
  const ALIGNMENT_SNAP_RADIUS = 60; // Check nodes within this distance for alignment
  const ALIGNMENT_TOLERANCE = 15; // Snap if within this many pixels of alignment
  
  // Combined magnetic snap: first try nodes, then alignment (if angle provided), then grid
  // Pass currentAngle to enable alignment snapping only for horizontal/vertical sticks
  const magneticSnap = useCallback((x: number, y: number, currentAngle?: number): { x: number; y: number; snappedToNode: boolean; nodeId?: string } => {
    if (!project) return { x, y, snappedToNode: false };
    
    // First try to snap to existing node (highest priority)
    const nodeSnap = snapEndpointToNode(x, y);
    if (nodeSnap.snapped) {
      return { x: nodeSnap.x, y: nodeSnap.y, snappedToNode: true, nodeId: nodeSnap.nodeId };
    }
    
    // Second: try alignment snapping - only for horizontal or vertical sticks
    // Check if angle is near horizontal (0° or 180°) or vertical (90° or 270°)
    const ANGLE_THRESHOLD = 10 * Math.PI / 180; // 10 degrees threshold
    const isNearHorizontal = currentAngle !== undefined && (
      Math.abs(currentAngle) < ANGLE_THRESHOLD ||
      Math.abs(currentAngle - Math.PI) < ANGLE_THRESHOLD ||
      Math.abs(currentAngle + Math.PI) < ANGLE_THRESHOLD
    );
    const isNearVertical = currentAngle !== undefined && (
      Math.abs(currentAngle - Math.PI / 2) < ANGLE_THRESHOLD ||
      Math.abs(currentAngle + Math.PI / 2) < ANGLE_THRESHOLD
    );
    
    if (isNearHorizontal || isNearVertical) {
      let alignedX = x;
      let alignedY = y;
      let alignedToX = false;
      let alignedToY = false;
      let closestXDist = ALIGNMENT_TOLERANCE;
      let closestYDist = ALIGNMENT_TOLERANCE;
      
      for (const node of project.nodes) {
        const distX = Math.abs(node.x - x);
        const distY = Math.abs(node.y - y);
        const dist = Math.sqrt(distX ** 2 + distY ** 2);
        
        if (dist < ALIGNMENT_SNAP_RADIUS) {
          // For horizontal sticks, align Y coordinates (same horizontal line)
          if (isNearHorizontal && distY < closestYDist) {
            alignedY = node.y;
            alignedToY = true;
            closestYDist = distY;
          }
          // For vertical sticks, align X coordinates (same vertical line)
          if (isNearVertical && distX < closestXDist) {
            alignedX = node.x;
            alignedToX = true;
            closestXDist = distX;
          }
        }
      }
      
      // If we found alignment, use aligned coordinates
      if (alignedToX || alignedToY) {
        const gridSnapped = snapToGrid(x, y);
        const finalX = alignedToX ? alignedX : gridSnapped.x;
        const finalY = alignedToY ? alignedY : gridSnapped.y;
        return { x: finalX, y: finalY, snappedToNode: false };
      }
    }
    
    // Otherwise snap to grid
    const gridSnapped = snapToGrid(x, y);
    return { x: gridSnapped.x, y: gridSnapped.y, snappedToNode: false };
  }, [project, snapEndpointToNode, snapToGrid]);

  // Snap angle to nearest standard angle if within threshold
  const snapAngle = useCallback((angle: number): number => {
    // Normalize angle to 0-2π range
    let normalizedAngle = angle % (2 * Math.PI);
    if (normalizedAngle < 0) normalizedAngle += 2 * Math.PI;
    
    for (const standardAngle of STANDARD_ANGLES) {
      let diff = Math.abs(normalizedAngle - standardAngle);
      // Handle wrap-around at 0/360
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      
      if (diff <= ANGLE_SNAP_THRESHOLD) {
        return standardAngle;
      }
    }
    
    // Also check 360 degrees (same as 0)
    if (normalizedAngle > 2 * Math.PI - ANGLE_SNAP_THRESHOLD) {
      return 0;
    }
    
    return angle; // No snap
  }, []);

  const calculateStickEndpoints = useCallback((
    centerX: number,
    centerY: number,
    angle: number,
    length: StickLength
  ) => {
    const halfLength = (STICK_LENGTHS[length] * GRID_SIZE) / 2;
    const dx = Math.cos(angle) * halfLength;
    const dy = Math.sin(angle) * halfLength;

    return {
      startX: centerX - dx,
      startY: centerY - dy,
      endX: centerX + dx,
      endY: centerY + dy,
    };
  }, []);

  const dragStateRef = useRef(dragState);
  dragStateRef.current = dragState;

  useEffect(() => {
    if (dragStickLength && dragPosition) {
      // Compute offset from live rect to handle scroll/zoom changes
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const offsetX = rect?.left ?? canvasOffset.x;
      const offsetY = rect?.top ?? canvasOffset.y;
      
      // Divide by zoomLevel to convert screen coords to canvas coords
      const centerX = (dragPosition.x - offsetX) / zoomLevel;
      const centerY = (dragPosition.y - offsetY) / zoomLevel;
      const current = dragStateRef.current;

      if (current.isDragging && current.stickLength === dragStickLength) {
        const prevCenterX = (current.startX + current.endX) / 2;
        const prevCenterY = (current.startY + current.endY) / 2;
        
        let angle = current.angle;
        const dist = Math.sqrt((centerX - prevCenterX) ** 2 + (centerY - prevCenterY) ** 2);
        if (dist > 5) {
          angle = Math.atan2(centerY - prevCenterY, centerX - prevCenterX);
        }
        
        // Eighth sticks can only be horizontal or vertical
        if (RESTRICTED_ROTATION_STICKS.includes(dragStickLength)) {
          const rightAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
          let closestAngle = rightAngles[0];
          let minDiff = Infinity;
          for (const ra of rightAngles) {
            const diff = Math.abs(angle - ra);
            if (diff < minDiff) {
              minDiff = diff;
              closestAngle = ra;
            }
          }
          angle = closestAngle;
        } else {
          // Apply angle snapping for non-restricted sticks
          angle = snapAngle(angle);
        }

        // Calculate endpoints from center
        const endpoints = calculateStickEndpoints(centerX, centerY, angle, dragStickLength);
        
        // Apply magnetic snapping to endpoints (node first, then alignment for H/V, then grid)
        // Pass the angle so alignment only applies to horizontal/vertical sticks
        const startSnap = magneticSnap(endpoints.startX, endpoints.startY, angle);
        const endSnap = magneticSnap(endpoints.endX, endpoints.endY, angle);
        
        let finalStartX = endpoints.startX;
        let finalStartY = endpoints.startY;
        let finalEndX = endpoints.endX;
        let finalEndY = endpoints.endY;
        
        // If start snaps (to node or grid), recalculate end to preserve length
        if (startSnap.snappedToNode) {
          // Priority snap to existing node
          finalStartX = startSnap.x;
          finalStartY = startSnap.y;
          const stickLengthPx = STICK_LENGTHS[dragStickLength] * GRID_SIZE;
          finalEndX = finalStartX + Math.cos(angle) * stickLengthPx;
          finalEndY = finalStartY + Math.sin(angle) * stickLengthPx;
          // Check if end also snaps to a node
          const endCheck = magneticSnap(finalEndX, finalEndY, angle);
          if (endCheck.snappedToNode) {
            finalEndX = endCheck.x;
            finalEndY = endCheck.y;
          }
        } else if (endSnap.snappedToNode) {
          // If only end snaps to node, recalculate start
          finalEndX = endSnap.x;
          finalEndY = endSnap.y;
          const stickLengthPx = STICK_LENGTHS[dragStickLength] * GRID_SIZE;
          finalStartX = finalEndX - Math.cos(angle) * stickLengthPx;
          finalStartY = finalEndY - Math.sin(angle) * stickLengthPx;
        } else {
          // Check for horizontal/vertical alignment with existing nodes
          const stickLengthPx = STICK_LENGTHS[dragStickLength] * GRID_SIZE;
          const ANGLE_THRESHOLD = 10 * Math.PI / 180;
          const isNearHorizontal = Math.abs(angle) < ANGLE_THRESHOLD ||
            Math.abs(angle - Math.PI) < ANGLE_THRESHOLD ||
            Math.abs(angle + Math.PI) < ANGLE_THRESHOLD;
          const isNearVertical = Math.abs(angle - Math.PI / 2) < ANGLE_THRESHOLD ||
            Math.abs(angle + Math.PI / 2) < ANGLE_THRESHOLD;
          
          let aligned = false;
          
          if (isNearHorizontal && project) {
            // Find closest node within alignment radius that we can align Y to
            const ALIGN_RADIUS = 60;
            const ALIGN_TOLERANCE = 15;
            let bestAlignY: number | null = null;
            let bestAlignDist = ALIGN_TOLERANCE;
            
            for (const node of project.nodes) {
              const distToStart = Math.sqrt((node.x - endpoints.startX) ** 2 + (node.y - endpoints.startY) ** 2);
              const distToEnd = Math.sqrt((node.x - endpoints.endX) ** 2 + (node.y - endpoints.endY) ** 2);
              
              if (distToStart < ALIGN_RADIUS || distToEnd < ALIGN_RADIUS) {
                const yDiff = Math.abs(node.y - endpoints.startY);
                if (yDiff < bestAlignDist) {
                  bestAlignY = node.y;
                  bestAlignDist = yDiff;
                }
              }
            }
            
            if (bestAlignY !== null) {
              // Align to this Y, snap center X to grid, preserve length
              const snappedCenterX = snapToGrid(centerX, centerY).x;
              finalStartX = snappedCenterX - stickLengthPx / 2;
              finalEndX = snappedCenterX + stickLengthPx / 2;
              finalStartY = bestAlignY;
              finalEndY = bestAlignY;
              aligned = true;
            }
          } else if (isNearVertical && project) {
            // Find closest node within alignment radius that we can align X to
            const ALIGN_RADIUS = 60;
            const ALIGN_TOLERANCE = 15;
            let bestAlignX: number | null = null;
            let bestAlignDist = ALIGN_TOLERANCE;
            
            for (const node of project.nodes) {
              const distToStart = Math.sqrt((node.x - endpoints.startX) ** 2 + (node.y - endpoints.startY) ** 2);
              const distToEnd = Math.sqrt((node.x - endpoints.endX) ** 2 + (node.y - endpoints.endY) ** 2);
              
              if (distToStart < ALIGN_RADIUS || distToEnd < ALIGN_RADIUS) {
                const xDiff = Math.abs(node.x - endpoints.startX);
                if (xDiff < bestAlignDist) {
                  bestAlignX = node.x;
                  bestAlignDist = xDiff;
                }
              }
            }
            
            if (bestAlignX !== null) {
              // Align to this X, snap center Y to grid, preserve length
              const snappedCenterY = snapToGrid(centerX, centerY).y;
              finalStartY = snappedCenterY - stickLengthPx / 2;
              finalEndY = snappedCenterY + stickLengthPx / 2;
              finalStartX = bestAlignX;
              finalEndX = bestAlignX;
              aligned = true;
            }
          }
          
          if (!aligned) {
            // No alignment - apply grid snapping to center, preserving angle
            const snappedCenter = snapToGrid(centerX, centerY);
            const snappedEndpoints = calculateStickEndpoints(snappedCenter.x, snappedCenter.y, angle, dragStickLength);
            finalStartX = snappedEndpoints.startX;
            finalStartY = snappedEndpoints.startY;
            finalEndX = snappedEndpoints.endX;
            finalEndY = snappedEndpoints.endY;
          }
        }

        // Check validity - stick is within canvas bounds
        const isValid = finalStartX >= 0 && finalStartX <= width &&
                        finalEndX >= 0 && finalEndX <= width &&
                        finalStartY >= 0 && finalStartY <= height &&
                        finalEndY >= 0 && finalEndY <= height;

        if (finalStartX !== current.startX || finalStartY !== current.startY ||
            finalEndX !== current.endX || finalEndY !== current.endY ||
            angle !== current.angle || isValid !== current.isValid) {
          setDragState({
            isDragging: true,
            stickLength: dragStickLength,
            startX: finalStartX,
            startY: finalStartY,
            endX: finalEndX,
            endY: finalEndY,
            angle,
            isValid,
          });
        }
      } else {
        // First drag update - start horizontal
        const endpoints = calculateStickEndpoints(centerX, centerY, 0, dragStickLength);
        const isValid = endpoints.startX >= 0 && endpoints.startX <= width &&
                        endpoints.endX >= 0 && endpoints.endX <= width &&
                        endpoints.startY >= 0 && endpoints.startY <= height &&
                        endpoints.endY >= 0 && endpoints.endY <= height;
        setDragState({
          isDragging: true,
          stickLength: dragStickLength,
          ...endpoints,
          angle: 0,
          isValid,
        });
      }
    } else if (!dragStickLength && dragStateRef.current.isDragging) {
      const current = dragStateRef.current;
      if (current.isValid && current.stickLength) {
        const startNode = getOrCreateNode(current.startX, current.startY);
        const endNode = getOrCreateNode(current.endX, current.endY);
        addMember(startNode.id, endNode.id, current.stickLength);
      }
      setDragState({
        isDragging: false,
        stickLength: null,
        startX: 0,
        startY: 0,
        endX: 0,
        endY: 0,
        angle: 0,
        isValid: false,
      });
    }
  }, [dragStickLength, dragPosition, canvasOffset, width, height, calculateStickEndpoints, snapEndpointToNode, getOrCreateNode, addMember]);

  const drawGrid = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.strokeStyle = 'rgba(100, 90, 80, 0.15)';
    ctx.lineWidth = 1;

    for (let x = 0; x <= width; x += GRID_SIZE) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    for (let y = 0; y <= height; y += GRID_SIZE) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(100, 90, 80, 0.3)';
    for (let x = 0; x <= width; x += GRID_SIZE * 4) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += GRID_SIZE * 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }, [width, height]);

  const drawStick = useCallback((
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string = WOOD_COLOR,
    isSelected: boolean = false,
    alpha: number = 1
  ) => {
    ctx.save();
    ctx.globalAlpha = alpha;

    const angle = Math.atan2(y2 - y1, x2 - x1);
    let length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    
    // Ensure minimum length for visibility (especially for very short sticks)
    // Use 20px minimum to stay visible even at 50% zoom
    if (length < 20) length = 20;
    
    const centerX = (x1 + x2) / 2;
    const centerY = (y1 + y2) / 2;

    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    if (isSelected) {
      ctx.shadowColor = 'rgba(230, 126, 34, 0.6)';
      ctx.shadowBlur = 15;
    }

    ctx.fillStyle = WOOD_SHADOW;
    ctx.beginPath();
    ctx.roundRect(-length / 2, -STICK_WIDTH / 2 + 2, length, STICK_WIDTH, STICK_WIDTH / 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-length / 2, -STICK_WIDTH / 2, length, STICK_WIDTH, STICK_WIDTH / 2);
    ctx.fill();

    const gradient = ctx.createLinearGradient(0, -STICK_WIDTH / 2, 0, STICK_WIDTH / 2);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
    gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.1)');
    gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0.05)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.15)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(-length / 2, -STICK_WIDTH / 2, length, STICK_WIDTH, STICK_WIDTH / 2);
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = 'rgba(230, 126, 34, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-length / 2, -STICK_WIDTH / 2, length, STICK_WIDTH, STICK_WIDTH / 2);
      ctx.stroke();
    }

    ctx.restore();
  }, []);

  const drawJoint = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number, isGlued: boolean, isSelected: boolean, isMidStickJoint: boolean = false) => {
    const radius = isSelected ? 10 : 7;
    
    ctx.save();
    
    // Draw selection ring if selected
    if (isSelected) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 1)'; // Blue ring
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    
    if (isMidStickJoint) {
      // Mid-stick joint = orange/amber dot to indicate 75% strength
      ctx.fillStyle = '#F59E0B'; // Amber color
      ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
      ctx.shadowBlur = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      
      // Draw "50%" indicator
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('½', x, y);
    } else if (isGlued) {
      // Glued = white/cream colored dot
      ctx.fillStyle = GLUE_COLOR;
      ctx.shadowColor = 'rgba(200, 190, 170, 0.5)';
      ctx.shadowBlur = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      const highlight = ctx.createRadialGradient(x - radius / 3, y - radius / 3, 0, x, y, radius);
      highlight.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
      highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Unglued = green dot (shows it's clickable)
      ctx.fillStyle = 'rgba(46, 204, 113, 0.9)';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(46, 204, 113, 1)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    
    ctx.restore();
  }, []);

  const drawPier = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number, canvasHeight: number, type: 'pin' | 'roller') => {
    ctx.save();
    
    // Wider pier to accommodate 3 contact points (20px spacing = 40px between outer points)
    const pierWidth = 70;
    const pierHeight = canvasHeight - y + 20;
    
    const pierGrad = ctx.createLinearGradient(x - pierWidth/2, y, x + pierWidth/2, y);
    pierGrad.addColorStop(0, '#8B7355');
    pierGrad.addColorStop(0.3, '#A08060');
    pierGrad.addColorStop(0.5, '#B8956F');
    pierGrad.addColorStop(0.7, '#A08060');
    pierGrad.addColorStop(1, '#7A6248');
    ctx.fillStyle = pierGrad;
    
    ctx.beginPath();
    ctx.moveTo(x - pierWidth/2, y);
    ctx.lineTo(x + pierWidth/2, y);
    ctx.lineTo(x + pierWidth/2 + 10, canvasHeight + 20);
    ctx.lineTo(x - pierWidth/2 - 10, canvasHeight + 20);
    ctx.closePath();
    ctx.fill();
    
    ctx.strokeStyle = '#5A4A3A';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    ctx.fillStyle = '#6B5B4B';
    for (let row = 0; row < 4; row++) {
      const rowY = y + 20 + row * 25;
      const offset = row % 2 === 0 ? 0 : 15;
      for (let col = -2; col <= 2; col++) {
        const brickX = x + col * 20 + offset;
        if (Math.abs(brickX - x) < pierWidth/2) {
          ctx.strokeStyle = '#4A3A2A';
          ctx.lineWidth = 1;
          ctx.strokeRect(brickX - 10, rowY, 20, 12);
        }
      }
    }
    
    ctx.fillStyle = '#9A8575';
    ctx.fillRect(x - pierWidth/2 - 5, y - 8, pierWidth + 10, 12);
    ctx.strokeStyle = '#5A4A3A';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - pierWidth/2 - 5, y - 8, pierWidth + 10, 12);
    
    if (type === 'pin') {
      ctx.fillStyle = '#4A4A4A';
      ctx.beginPath();
      ctx.arc(x, y - 2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6A6A6A';
      ctx.beginPath();
      ctx.arc(x, y - 2, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#4A4A4A';
      ctx.beginPath();
      ctx.arc(x - 10, y - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 10, y - 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }, []);

  const drawRuler = useCallback((ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number, supportNodes: { x: number }[]) => {
    ctx.save();
    
    const rulerY = canvasHeight - 25;
    const rulerHeight = 20;
    
    ctx.fillStyle = '#E8DED0';
    ctx.fillRect(0, rulerY, canvasWidth, rulerHeight);
    ctx.strokeStyle = '#8B7355';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, rulerY, canvasWidth, rulerHeight);
    
    ctx.strokeStyle = '#5A4A3A';
    ctx.fillStyle = '#5A4A3A';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    
    const unitsPerGrid = 1;
    for (let x = 0; x <= canvasWidth; x += GRID_SIZE) {
      const unitValue = Math.round(x / GRID_SIZE) * unitsPerGrid;
      const isMajor = unitValue % 4 === 0;
      
      ctx.beginPath();
      ctx.moveTo(x, rulerY);
      ctx.lineTo(x, rulerY + (isMajor ? 12 : 6));
      ctx.stroke();
      
      if (isMajor) {
        ctx.fillText(`${unitValue}"`, x, rulerY + 18);
      }
    }
    
    if (supportNodes.length >= 2) {
      const leftX = Math.min(...supportNodes.map(n => n.x));
      const rightX = Math.max(...supportNodes.map(n => n.x));
      const spanUnits = Math.round((rightX - leftX) / GRID_SIZE);
      
      ctx.fillStyle = '#C0392B';
      ctx.font = 'bold 11px sans-serif';
      const midX = (leftX + rightX) / 2;
      ctx.fillText(`SPAN: ${spanUnits}"`, midX, rulerY - 5);
      
      ctx.strokeStyle = '#C0392B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftX, rulerY - 10);
      ctx.lineTo(rightX, rulerY - 10);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(leftX, rulerY - 14);
      ctx.lineTo(leftX, rulerY - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rightX, rulerY - 14);
      ctx.lineTo(rightX, rulerY - 6);
      ctx.stroke();
    }
    
    ctx.restore();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !project) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F5F2EB';
    ctx.fillRect(0, 0, width, height);

    drawGrid(ctx);

    const displacements = testState.nodeDisplacements;

    const supportNodes = project.nodes.filter(n => n.isSupport && n.supportType);
    
    drawRuler(ctx, width, height, supportNodes);
    
    // Group support nodes by pier (nodes within 50px of each other are on same pier)
    // Only draw one pier per group, centered on the middle node
    const piersDrawn: { x: number; type: 'pin' | 'roller' }[] = [];
    for (const node of supportNodes) {
      // Check if we already drew a pier near this location
      const existingPier = piersDrawn.find(p => Math.abs(p.x - node.x) < 50);
      if (!existingPier) {
        // Find all supports in this pier group to calculate center
        const pierGroup = supportNodes.filter(n => Math.abs(n.x - node.x) < 50);
        const centerX = pierGroup.reduce((sum, n) => sum + n.x, 0) / pierGroup.length;
        const centerNode = pierGroup.find(n => n.x === centerX) || pierGroup[Math.floor(pierGroup.length / 2)];
        
        const dx = displacements.get(centerNode.id)?.dx || 0;
        const dy = displacements.get(centerNode.id)?.dy || 0;
        drawPier(ctx, centerNode.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE, centerNode.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE, height, centerNode.supportType!);
        piersDrawn.push({ x: centerNode.x, type: centerNode.supportType! });
      }
    }

    // Draw green contact dots for ALL support nodes (including those without supportType)
    const allSupportNodes = project.nodes.filter(n => n.isSupport);
    for (const node of allSupportNodes) {
      const dx = displacements.get(node.id)?.dx || 0;
      const dy = displacements.get(node.id)?.dy || 0;
      const nx = node.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
      const ny = node.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
      
      // Check if this support has members connected to it
      const connectedMembers = project.members.filter(
        m => m.nodeA === node.id || m.nodeB === node.id
      );
      const hasConnection = connectedMembers.length > 0;
      const isSelected = node.id === selectedNodeId;
      
      ctx.save();
      if (isSelected) {
        // Selected support contact point - blue ring
        ctx.fillStyle = hasConnection ? '#FFFFFF' : '#4ADE80';
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(nx, ny - 12, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (hasConnection) {
        // Connected support contact point - white
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, ny - 12, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Available support contact point - green
        ctx.fillStyle = '#4ADE80';
        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, ny - 12, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw connection anchor points on all nodes when dragging, selecting from inventory, or when a placed stick is selected
    const showConnectionPoints = dragState.isDragging || selectedStickLength || selectedMemberId;
    if (showConnectionPoints) {
      for (const node of project.nodes) {
        const nx = node.x;
        const ny = node.y;
        
        // Check if drag endpoints are near this node (only relevant when dragging)
        let isNearby = false;
        if (dragState.isDragging) {
          const distToStart = Math.sqrt((nx - dragState.startX) ** 2 + (ny - dragState.startY) ** 2);
          const distToEnd = Math.sqrt((nx - dragState.endX) ** 2 + (ny - dragState.endY) ** 2);
          isNearby = distToStart < PHYSICS_CONSTANTS.SNAP_RADIUS * 1.5 || distToEnd < PHYSICS_CONSTANTS.SNAP_RADIUS * 1.5;
        }
        
        // Draw anchor indicator
        ctx.save();
        if (isNearby) {
          // Highlight when close during drag - larger green glow
          ctx.fillStyle = 'rgba(46, 204, 113, 0.9)';
          ctx.beginPath();
          ctx.arc(nx, ny, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(46, 204, 113, 1)';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if ((selectedStickLength || selectedMemberId) && !dragState.isDragging) {
          // When stick is selected from inventory OR a placed member is selected, show all connection points in green
          ctx.fillStyle = 'rgba(46, 204, 113, 0.7)';
          ctx.beginPath();
          ctx.arc(nx, ny, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(46, 204, 113, 1)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          // Subtle indicator for available connection points during drag
          ctx.fillStyle = 'rgba(100, 100, 100, 0.4)';
          ctx.beginPath();
          ctx.arc(nx, ny, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    for (const member of project.members) {
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      const dxA = displacements.get(nodeA.id)?.dx || 0;
      const dyA = displacements.get(nodeA.id)?.dy || 0;
      const dxB = displacements.get(nodeB.id)?.dx || 0;
      const dyB = displacements.get(nodeB.id)?.dy || 0;

      const x1 = nodeA.x + dxA * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
      const y1 = nodeA.y + dyA * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
      const x2 = nodeB.x + dxB * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
      const y2 = nodeB.y + dyB * PHYSICS_CONSTANTS.DEFORMATION_SCALE;

      const stress = testState.memberStresses.get(member.id) || 0;
      const color = testState.isTestMode ? getStressColor(stress) : WOOD_COLOR;
      const isSelected = member.id === selectedMemberId;

      drawStick(ctx, x1, y1, x2, y2, color, isSelected);
    }

    // Draw all joints (nodes that connect sticks)
    for (const node of project.nodes) {
      if (node.isSupport) continue;

      const connectedMembers = project.members.filter(
        (m) => m.nodeA === node.id || m.nodeB === node.id
      );

      // Show joint if connected to any stick
      if (connectedMembers.length >= 1) {
        const dx = displacements.get(node.id)?.dx || 0;
        const dy = displacements.get(node.id)?.dy || 0;
        const isSelected = node.id === selectedNodeId;
        drawJoint(
          ctx, 
          node.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE, 
          node.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE,
          node.isGlued,
          isSelected,
          node.isMidStickJoint || false
        );
      }
    }

    if (dragState.isDragging && dragState.stickLength) {
      const color = dragState.isValid ? WOOD_COLOR : '#CCA080';
      drawStick(
        ctx,
        dragState.startX,
        dragState.startY,
        dragState.endX,
        dragState.endY,
        color,
        false,
        dragState.isValid ? 0.8 : 0.5
      );

      if (dragState.isValid) {
        ctx.fillStyle = 'rgba(46, 204, 113, 0.8)';
        ctx.beginPath();
        ctx.arc(dragState.startX, dragState.startY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dragState.endX, dragState.endY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (testState.isTestMode && testState.currentLoad > 0) {
      const midX = width / 2;
      const loadNodes = project.nodes.filter((n) => !n.isSupport);
      if (loadNodes.length > 0) {
        const sortedByCenter = loadNodes.sort(
          (a, b) => Math.abs(a.x - midX) - Math.abs(b.x - midX)
        );
        const loadNode = sortedByCenter[0];
        const dx = displacements.get(loadNode.id)?.dx || 0;
        const dy = displacements.get(loadNode.id)?.dy || 0;
        const loadX = loadNode.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE;
        const loadY = loadNode.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE;

        ctx.save();
        ctx.strokeStyle = '#E74C3C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(loadX, loadY - 40);
        ctx.lineTo(loadX, loadY);
        ctx.stroke();

        ctx.fillStyle = '#E74C3C';
        ctx.beginPath();
        ctx.moveTo(loadX, loadY);
        ctx.lineTo(loadX - 8, loadY - 12);
        ctx.lineTo(loadX + 8, loadY - 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw prefab preview when dragging
    if (dragPrefabId && dragPrefabPosition) {
      const shape = PREFAB_SHAPES.find(s => s.id === dragPrefabId);
      if (shape) {
        // Use live rect for accurate positioning during scroll/zoom
        // Divide by zoomLevel to convert screen coords to canvas coords
        const liveRect = canvas.getBoundingClientRect();
        const dropX = (dragPrefabPosition.x - liveRect.left) / zoomLevel;
        const dropY = (dragPrefabPosition.y - liveRect.top) / zoomLevel;
        
        const snapToGridFn = (val: number) => Math.round(val / GRID_SIZE) * GRID_SIZE;
        const centerX = snapToGridFn(dropX);
        const centerY = snapToGridFn(dropY);

        const shapeMinX = Math.min(...shape.nodes.map(n => n.x));
        const shapeMaxX = Math.max(...shape.nodes.map(n => n.x));
        const shapeMinY = Math.min(...shape.nodes.map(n => n.y));
        const shapeMaxY = Math.max(...shape.nodes.map(n => n.y));
        const shapeCenterX = (shapeMinX + shapeMaxX) / 2;
        const shapeCenterY = (shapeMinY + shapeMaxY) / 2;

        ctx.save();
        ctx.globalAlpha = 0.6;
        
        // Draw prefab sticks
        ctx.strokeStyle = WOOD_COLOR;
        ctx.lineWidth = STICK_WIDTH;
        ctx.lineCap = 'round';

        for (const memberDef of shape.members) {
          const nodeA = shape.nodes[memberDef.from];
          const nodeB = shape.nodes[memberDef.to];
          const ax = snapToGridFn(centerX + (nodeA.x - shapeCenterX) * GRID_SIZE);
          const ay = snapToGridFn(centerY + (nodeA.y - shapeCenterY) * GRID_SIZE);
          const bx = snapToGridFn(centerX + (nodeB.x - shapeCenterX) * GRID_SIZE);
          const by = snapToGridFn(centerY + (nodeB.y - shapeCenterY) * GRID_SIZE);
          
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }

        // Draw prefab nodes
        ctx.fillStyle = '#4ADE80';
        ctx.strokeStyle = '#22C55E';
        ctx.lineWidth = 2;

        for (const nodePos of shape.nodes) {
          const nx = snapToGridFn(centerX + (nodePos.x - shapeCenterX) * GRID_SIZE);
          const ny = snapToGridFn(centerY + (nodePos.y - shapeCenterY) * GRID_SIZE);
          
          ctx.beginPath();
          ctx.arc(nx, ny, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.restore();
      }
    }

  }, [project, width, height, testState, selectedMemberId, selectedNodeId, dragState, selectedStickLength, dragPrefabId, dragPrefabPosition, canvasOffset, drawGrid, drawStick, drawJoint, drawPier, drawRuler]);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomLevel;
    const y = (e.clientY - rect.top) / zoomLevel;

    // Helper to snap to grid
    const snapToGridFn = (val: number) => Math.round(val / GRID_SIZE) * GRID_SIZE;

    // If a stick is selected, place it at click position
    if (selectedStickLength) {
      const stickLengthPx = STICK_LENGTHS[selectedStickLength] * GRID_SIZE;
      
      // Check if click is near an existing node to snap to it
      const clickSnap = snapEndpointToNode(x, y);
      
      let startX: number, startY: number, endX: number, endY: number;
      
      if (clickSnap.snapped) {
        // Start from the snapped node, extend horizontally
        startX = clickSnap.x;
        startY = clickSnap.y;
        endX = startX + stickLengthPx;
        endY = startY;
      } else {
        // Snap to grid and place centered, horizontal
        const snappedX = snapToGridFn(x);
        const snappedY = snapToGridFn(y);
        startX = snappedX - stickLengthPx / 2;
        startY = snappedY;
        endX = snappedX + stickLengthPx / 2;
        endY = snappedY;
      }
      
      // Check bounds
      if (startX >= 0 && startX <= width && endX >= 0 && endX <= width && startY >= 0 && startY <= height && endY >= 0 && endY <= height) {
        // Check if endpoints land on mid-stick positions (not at existing nodes)
        const existingStartNode = findNode(startX, startY, PHYSICS_CONSTANTS.SNAP_RADIUS);
        const existingEndNode = findNode(endX, endY, PHYSICS_CONSTANTS.SNAP_RADIUS);
        
        let startNode = existingStartNode;
        let endNode = existingEndNode;
        let createdMidStickJoint = false;
        
        // Check if start point lands on middle of another stick
        if (!existingStartNode) {
          const midStickHit = storeFindMemberAtPoint(startX, startY, 15);
          if (midStickHit) {
            // Create mid-stick joint
            const newNode = createMidStickJoint(midStickHit.member.id, midStickHit.projX, midStickHit.projY);
            if (newNode) {
              startNode = newNode;
              createdMidStickJoint = true;
            }
          }
        }
        
        // Check if end point lands on middle of another stick
        if (!existingEndNode) {
          const midStickHit = storeFindMemberAtPoint(endX, endY, 15);
          if (midStickHit) {
            // Create mid-stick joint
            const newNode = createMidStickJoint(midStickHit.member.id, midStickHit.projX, midStickHit.projY);
            if (newNode) {
              endNode = newNode;
              createdMidStickJoint = true;
            }
          }
        }
        
        // Create nodes if they don't exist
        if (!startNode) startNode = getOrCreateNode(startX, startY);
        if (!endNode) endNode = getOrCreateNode(endX, endY);
        
        addMember(startNode.id, endNode.id, selectedStickLength);
        
        if (createdMidStickJoint) {
          onMidStickJointCreated?.();
        }
        
        onStickPlaced?.();
      }
      return;
    }

    // Check for node (joint) click - click on a joint to glue/unglue it directly
    // Use larger detection radius and check all non-support nodes
    const JOINT_CLICK_RADIUS = 40; // Increased for easier touch/click detection
    let closestNode: typeof project.nodes[0] | null = null;
    let closestDist = JOINT_CLICK_RADIUS;
    
    for (const node of project.nodes) {
      if (node.isSupport) continue; // Can't select supports
      
      const dist = Math.sqrt((x - node.x) ** 2 + (y - node.y) ** 2);
      if (dist < closestDist) {
        closestDist = dist;
        closestNode = node;
      }
    }
    
    if (closestNode) {
      // Toggle glue state: if unglued, glue it; if glued, unglue it
      if (!closestNode.isGlued) {
        // Glue the node directly - this is the easy/intuitive behavior
        glueNode(closestNode.id);
        setSelectedNode(closestNode.id); // Also select it for visual feedback
      } else {
        // Already glued - unglue it (toggle behavior)
        unglueNode(closestNode.id);
        setSelectedNode(closestNode.id); // Also select it for visual feedback
      }
      return;
    }

    // Otherwise, check for member selection - use point-to-line-segment distance
    for (const member of project.members) {
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      // Calculate distance from click point to the line segment
      const ax = nodeA.x, ay = nodeA.y;
      const bx = nodeB.x, by = nodeB.y;
      const px = x, py = y;
      
      const abx = bx - ax, aby = by - ay;
      const apx = px - ax, apy = py - ay;
      const abLen2 = abx * abx + aby * aby;
      
      // Project point onto line, clamped to segment
      let t = abLen2 > 0 ? (apx * abx + apy * aby) / abLen2 : 0;
      t = Math.max(0, Math.min(1, t));
      
      const closestX = ax + t * abx;
      const closestY = ay + t * aby;
      const dist = Math.sqrt((px - closestX) ** 2 + (py - closestY) ** 2);

      if (dist < 15) {
        setSelectedMember(member.id);
        return;
      }
    }

    // Clicked on empty space - deselect everything
    setSelectedMember(null);
    setSelectedNode(null);
  }, [project, testState.isTestMode, setSelectedMember, setSelectedNode, selectedStickLength, snapEndpointToNode, getOrCreateNode, addMember, width, height, onStickPlaced, findNode, storeFindMemberAtPoint, createMidStickJoint, onMidStickJointCreated, glueNode, unglueNode]);

  // Track previous prefab drag state to detect when drag ends
  const prevDragPrefabIdRef = useRef<PrefabShapeId | null>(null);
  
  // Handle prefab placement when drag ends (dragPrefabId goes from non-null to null)
  useEffect(() => {
    // If we were dragging and now we're not, place the prefab
    const dropPosition = finalDropPositionRef?.current || dragPrefabPosition;
    if (prevDragPrefabIdRef.current && !dragPrefabId && dropPosition) {
      const prefabId = prevDragPrefabIdRef.current;
      const canvas = canvasRef.current;
      if (!canvas) {
        prevDragPrefabIdRef.current = dragPrefabId || null;
        return;
      }
      
      const rect = canvas.getBoundingClientRect();
      // Divide by zoomLevel to convert screen coords to canvas coords
      const dropX = (dropPosition.x - rect.left) / zoomLevel;
      const dropY = (dropPosition.y - rect.top) / zoomLevel;
      
      // Clear the ref after use
      if (finalDropPositionRef) {
        finalDropPositionRef.current = null;
      }
      
      // Check if drop is within canvas
      if (dropX >= 0 && dropX <= width && dropY >= 0 && dropY <= height) {
        const shape = PREFAB_SHAPES.find(s => s.id === prefabId);
        if (shape) {
          const snapToGridFn = (val: number) => Math.round(val / GRID_SIZE) * GRID_SIZE;

          const centerX = snapToGridFn(dropX);
          const centerY = snapToGridFn(dropY);

          const shapeMinX = Math.min(...shape.nodes.map(n => n.x));
          const shapeMaxX = Math.max(...shape.nodes.map(n => n.x));
          const shapeMinY = Math.min(...shape.nodes.map(n => n.y));
          const shapeMaxY = Math.max(...shape.nodes.map(n => n.y));
          const shapeCenterX = (shapeMinX + shapeMaxX) / 2;
          const shapeCenterY = (shapeMinY + shapeMaxY) / 2;

          const createdNodes: Node[] = [];
          let allWithinBounds = true;

          for (const nodePos of shape.nodes) {
            const relX = (nodePos.x - shapeCenterX) * GRID_SIZE;
            const relY = (nodePos.y - shapeCenterY) * GRID_SIZE;
            const finalX = snapToGridFn(centerX + relX);
            const finalY = snapToGridFn(centerY + relY);

            if (finalX < 0 || finalX > width || finalY < 0 || finalY > height) {
              allWithinBounds = false;
              break;
            }

            const existingNode = findNode(finalX, finalY, PHYSICS_CONSTANTS.SNAP_RADIUS);
            if (existingNode) {
              createdNodes.push(existingNode);
            } else {
              const newNode = getOrCreateNode(finalX, finalY);
              createdNodes.push(newNode);
            }
          }

          if (allWithinBounds) {
            // Generate a unique group ID for this prefab so all members move/rotate together
            const prefabGroupId = `prefab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            
            for (const memberDef of shape.members) {
              const nodeA = createdNodes[memberDef.from];
              const nodeB = createdNodes[memberDef.to];
              if (nodeA && nodeB) {
                addMember(nodeA.id, nodeB.id, memberDef.length, prefabGroupId);
              }
            }
            onPrefabPlaced?.();
          }
        }
      }
    }
    
    prevDragPrefabIdRef.current = dragPrefabId || null;
  }, [dragPrefabId, dragPrefabPosition, finalDropPositionRef, width, height, findNode, getOrCreateNode, addMember, onPrefabPlaced]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedMemberId || testState.isTestMode) return;

      const rotationStep = Math.PI / 12;
      
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        rotateMember(selectedMemberId, -rotationStep);
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        rotateMember(selectedMemberId, rotationStep);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMemberId, testState.isTestMode, rotateMember]);

  const findMemberAtPoint = useCallback((x: number, y: number): string | null => {
    if (!project) return null;
    
    const CLICK_TOLERANCE = 60; // Touch-friendly: match node tap radius
    
    for (const member of project.members) {
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      // Point-to-line-segment distance calculation
      const A = x - nodeA.x;
      const B = y - nodeA.y;
      const C = nodeB.x - nodeA.x;
      const D = nodeB.y - nodeA.y;
      
      const len2 = C * C + D * D;
      if (len2 === 0) continue;
      
      const t = Math.max(0, Math.min(1, (A * C + B * D) / len2));
      const closestX = nodeA.x + t * C;
      const closestY = nodeA.y + t * D;
      
      const dist = Math.sqrt((x - closestX) ** 2 + (y - closestY) ** 2);
      if (dist <= CLICK_TOLERANCE) {
        return member.id;
      }
    }
    return null;
  }, [project]);

  // Find if point is on an unglued (green) node for rotation
  // Returns the node, whether it's unglued, the best member to rotate, and valid pivot
  const findNodeAtPoint = useCallback((x: number, y: number): { 
    nodeId: string; 
    isUnglued: boolean;
    memberId: string | null;
    pivotNodeId: string | null;
    canRotate: boolean;
  } | null => {
    if (!project) return null;
    
    const NODE_TOLERANCE = 60; // Touch-friendly: match joint tap radius
    
    for (const node of project.nodes) {
      if (node.isSupport) continue;
      const dist = Math.sqrt((node.x - x) ** 2 + (node.y - y) ** 2);
      if (dist <= NODE_TOLERANCE) {
        // Find connected members
        const connectedMembers = project.members.filter(
          m => m.nodeA === node.id || m.nodeB === node.id
        );
        
        if (connectedMembers.length === 0) {
          return { nodeId: node.id, isUnglued: !node.isGlued, memberId: null, pivotNodeId: null, canRotate: false };
        }
        
        // Pick the best member - use angle from grabbed node to touch point to find closest aligned member
        let bestMember = connectedMembers[0];
        if (connectedMembers.length > 1) {
          // Calculate angle from node to touch point
          const touchAngle = Math.atan2(y - node.y, x - node.x);
          let minAngleDiff = Infinity;
          
          for (const member of connectedMembers) {
            const otherNodeId = member.nodeA === node.id ? member.nodeB : member.nodeA;
            const otherNode = project.nodes.find(n => n.id === otherNodeId);
            if (otherNode) {
              // Angle from grabbed node toward the other end of this member
              const memberAngle = Math.atan2(otherNode.y - node.y, otherNode.x - node.x);
              // Find angular difference (normalized to [-PI, PI])
              let angleDiff = Math.abs(touchAngle - memberAngle);
              if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
              
              if (angleDiff < minAngleDiff) {
                minAngleDiff = angleDiff;
                bestMember = member;
              }
            }
          }
        }
        
        const pivotNodeId = bestMember.nodeA === node.id ? bestMember.nodeB : bestMember.nodeA;
        const pivotNode = project.nodes.find(n => n.id === pivotNodeId);
        
        // Cannot rotate if:
        // - Grabbed node is glued (attached to something)
        // - Pivot node is a support
        // - Pivot node is glued (fixed in place, part of larger structure)
        const canRotate = !node.isGlued && pivotNode && !pivotNode.isSupport && !pivotNode.isGlued;
        
        return { 
          nodeId: node.id, 
          isUnglued: !node.isGlued, 
          memberId: bestMember.id,
          pivotNodeId,
          canRotate: !!canRotate
        };
      }
    }
    return null;
  }, [project]);

  const canMoveStructure = useCallback((memberId: string): boolean => {
    if (!project) return false;
    
    const member = project.members.find(m => m.id === memberId);
    if (!member) return false;

    // Only follow connections through GLUED nodes
    const visited = new Set<string>();
    const toVisit = [member.nodeA, member.nodeB];

    while (toVisit.length > 0) {
      const nodeId = toVisit.pop()!;
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);

      const node = project.nodes.find(n => n.id === nodeId);
      // If this node is not glued, don't traverse through it to find more members
      // (unless it's an endpoint of the current member being dragged)
      if (!node?.isGlued && nodeId !== member.nodeA && nodeId !== member.nodeB) {
        continue;
      }

      for (const m of project.members) {
        if (m.nodeA === nodeId && !visited.has(m.nodeB)) {
          toVisit.push(m.nodeB);
        }
        if (m.nodeB === nodeId && !visited.has(m.nodeA)) {
          toVisit.push(m.nodeA);
        }
      }
    }

    return !project.nodes.some(n => visited.has(n.id) && n.isSupport);
  }, [project]);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode) return;
    
    // Two-finger gesture
    if (e.touches.length === 2) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const centerX = (touch1.clientX + touch2.clientX) / 2;
      const centerY = (touch1.clientY + touch2.clientY) / 2;
      
      if (selectedMemberId) {
        // Two-finger rotation for selected member
        const angle = Math.atan2(
          touch2.clientY - touch1.clientY,
          touch2.clientX - touch1.clientX
        );
        setTouchStartAngle(angle);
        setTouchCenter({ x: centerX, y: centerY });
      } else {
        // Two-finger pan when no member selected
        setPanStart({ x: centerX, y: centerY });
      }
      return;
    }
    
    // Single-finger touch - set up pending interaction
    if (e.touches.length === 1 && !dragStickLength) {
      const touch = e.touches[0];
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const x = (touch.clientX - rect.left) / zoomLevel;
      const y = (touch.clientY - rect.top) / zoomLevel;

      // Check both node and member hits
      const nodeHit = findNodeAtPoint(x, y);
      const memberId = findMemberAtPoint(x, y);
      
      // If touching the selected member's body, prioritize movement over rotation
      if (memberId && memberId === selectedMemberId && canMoveStructure(memberId)) {
        setMoveState({
          isMoving: true,
          memberId,
          lastX: x,
          lastY: y,
        });
        return;
      }
      
      // Check if touching a node (green or white) - store it for tap-to-glue detection
      if (nodeHit) {
        const touchedNode = project.nodes.find(n => n.id === nodeHit.nodeId);
        if (touchedNode && !touchedNode.isSupport) {
          // If can rotate, prepare for potential rotation; otherwise just track for tap
          if (nodeHit.canRotate && nodeHit.memberId && nodeHit.pivotNodeId) {
            const pivotNode = project.nodes.find(n => n.id === nodeHit.pivotNodeId);
            if (pivotNode && canMoveStructure(nodeHit.memberId)) {
              const startAngle = Math.atan2(y - pivotNode.y, x - pivotNode.x);
              setPendingInteraction({
                type: 'rotate',
                memberId: nodeHit.memberId,
                pivotNodeId: nodeHit.pivotNodeId,
                pivotX: pivotNode.x,
                pivotY: pivotNode.y,
                startAngle,
                startX: x,
                startY: y,
                nodeId: nodeHit.nodeId,
                nodeIsGlued: touchedNode.isGlued,
              });
              return;
            }
          }
          // Node touched but can't rotate - still track for tap-to-glue
          setPendingInteraction({
            type: null,
            memberId: null,
            startX: x,
            startY: y,
            nodeId: nodeHit.nodeId,
            nodeIsGlued: touchedNode.isGlued,
          });
          return;
        }
      }

      // Otherwise check if touching stick body - prepare for potential movement
      if (memberId && canMoveStructure(memberId)) {
        setPendingInteraction({
          type: 'move',
          memberId,
          startX: x,
          startY: y,
        });
      }
    }
  }, [project, testState.isTestMode, selectedMemberId, dragStickLength, findMemberAtPoint, findNodeAtPoint, canMoveStructure, zoomLevel, setMoveState]);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    // Two-finger gestures
    if (e.touches.length === 2) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const centerX = (touch1.clientX + touch2.clientX) / 2;
      const centerY = (touch1.clientY + touch2.clientY) / 2;
      
      // Two-finger rotation when member selected
      if (selectedMemberId && touchStartAngle !== null) {
        const currentAngle = Math.atan2(
          touch2.clientY - touch1.clientY,
          touch2.clientX - touch1.clientX
        );

        const deltaAngle = currentAngle - touchStartAngle;
        const snapStep = Math.PI / 12;
        if (Math.abs(deltaAngle) >= snapStep * 0.7) {
          const snappedDelta = Math.round(deltaAngle / snapStep) * snapStep;
          rotateMember(selectedMemberId, snappedDelta);
          setTouchStartAngle(touchStartAngle + snappedDelta);
        }
        return;
      }
      
      // Two-finger pan when no member selected
      if (panStart && onPan) {
        const deltaX = centerX - panStart.x;
        const deltaY = centerY - panStart.y;
        onPan(-deltaX, -deltaY);
        setPanStart({ x: centerX, y: centerY });
        return;
      }
    }

    // Single-finger - check for pending interaction activation
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const x = (touch.clientX - rect.left) / zoomLevel;
      const y = (touch.clientY - rect.top) / zoomLevel;

      // Check if we have a pending interaction that should be activated
      const DRAG_THRESHOLD = 5;
      if (pendingInteraction && !rotateState.isRotating && !moveState.isMoving) {
        const dx = x - pendingInteraction.startX;
        const dy = y - pendingInteraction.startY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist >= DRAG_THRESHOLD) {
          if (pendingInteraction.type === 'rotate' && pendingInteraction.memberId) {
            setSelectedMember(pendingInteraction.memberId);
            setRotateState({
              isRotating: true,
              memberId: pendingInteraction.memberId,
              pivotNodeId: pendingInteraction.pivotNodeId || null,
              pivotX: pendingInteraction.pivotX || 0,
              pivotY: pendingInteraction.pivotY || 0,
              startAngle: pendingInteraction.startAngle || 0,
            });
            setPendingInteraction(null);
          } else if (pendingInteraction.type === 'move' && pendingInteraction.memberId) {
            setSelectedMember(pendingInteraction.memberId);
            setMoveState({
              isMoving: true,
              memberId: pendingInteraction.memberId,
              lastX: pendingInteraction.startX,
              lastY: pendingInteraction.startY,
            });
            setPendingInteraction(null);
          }
        }
        return;
      }
    
      // Single-finger rotation when grabbed by green node
      if (rotateState.isRotating && rotateState.memberId) {
        const currentAngle = Math.atan2(y - rotateState.pivotY, x - rotateState.pivotX);
        const deltaAngle = currentAngle - rotateState.startAngle;
        
        const snapStep = Math.PI / 12;
        if (Math.abs(deltaAngle) >= snapStep * 0.5) {
          const snappedDelta = Math.round(deltaAngle / snapStep) * snapStep;
          if (snappedDelta !== 0) {
            rotateMember(rotateState.memberId, snappedDelta);
            setRotateState(prev => ({
              ...prev,
              startAngle: prev.startAngle + snappedDelta,
            }));
          }
        }
        return;
      }
    
      // Single-finger movement of structures
      if (moveState.isMoving && moveState.memberId) {
        const deltaX = x - moveState.lastX;
        const deltaY = y - moveState.lastY;

        if (Math.abs(deltaX) >= GRID_SIZE || Math.abs(deltaY) >= GRID_SIZE) {
          const snapDeltaX = Math.round(deltaX / GRID_SIZE) * GRID_SIZE;
          const snapDeltaY = Math.round(deltaY / GRID_SIZE) * GRID_SIZE;
          
          if (snapDeltaX !== 0 || snapDeltaY !== 0) {
            moveStructure(moveState.memberId, snapDeltaX, snapDeltaY);
            setMoveState(prev => ({
              ...prev,
              lastX: prev.lastX + snapDeltaX,
              lastY: prev.lastY + snapDeltaY,
            }));
          }
        }
      }
    }
  }, [selectedMemberId, touchStartAngle, rotateMember, moveState, moveStructure, zoomLevel, rotateState, pendingInteraction, setSelectedMember, panStart, onPan]);

  const handleTouchEnd = useCallback(() => {
    setTouchStartAngle(null);
    setTouchCenter(null);
    setPanStart(null);
    
    // End movement state
    if (moveState.isMoving) {
      setMoveState({
        isMoving: false,
        memberId: null,
        lastX: 0,
        lastY: 0,
      });
    }
    
    // End rotation state
    if (rotateState.isRotating) {
      setRotateState({
        isRotating: false,
        memberId: null,
        pivotNodeId: null,
        pivotX: 0,
        pivotY: 0,
        startAngle: 0,
      });
    }
    
    // NOTE: Tap-to-glue is handled by the native handleNativeTouchEnd handler
    // to avoid double-triggering. This handler only clears movement/rotation states.
    
    // Clear pending interaction
    if (pendingInteraction) {
      setPendingInteraction(null);
    }
  }, [moveState.isMoving, rotateState.isRotating, pendingInteraction]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode || dragStickLength) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomLevel;
    const y = (e.clientY - rect.top) / zoomLevel;

    // Check both node and member hits
    const nodeHit = findNodeAtPoint(x, y);
    const memberId = findMemberAtPoint(x, y);
    
    // If clicking on the selected member's body, prioritize movement over rotation
    if (memberId && memberId === selectedMemberId && canMoveStructure(memberId)) {
      setMoveState({
        isMoving: true,
        memberId,
        lastX: x,
        lastY: y,
      });
      return;
    }
    
    // Check if clicking a green (unglued) node - prepare for potential rotation
    if (nodeHit && nodeHit.canRotate && nodeHit.memberId && nodeHit.pivotNodeId) {
      const pivotNode = project.nodes.find(n => n.id === nodeHit.pivotNodeId);
      if (pivotNode && canMoveStructure(nodeHit.memberId)) {
        const startAngle = Math.atan2(y - pivotNode.y, x - pivotNode.x);
        setPendingInteraction({
          type: 'rotate',
          memberId: nodeHit.memberId,
          pivotNodeId: nodeHit.pivotNodeId,
          pivotX: pivotNode.x,
          pivotY: pivotNode.y,
          startAngle,
          startX: x,
          startY: y,
        });
        return;
      }
    }

    // Otherwise check if clicking stick body - prepare for potential movement
    if (memberId && canMoveStructure(memberId)) {
      setPendingInteraction({
        type: 'move',
        memberId,
        startX: x,
        startY: y,
      });
    }
  }, [project, testState.isTestMode, dragStickLength, findMemberAtPoint, findNodeAtPoint, canMoveStructure, zoomLevel, selectedMemberId, setMoveState]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomLevel;
    const y = (e.clientY - rect.top) / zoomLevel;

    // Check if we have a pending interaction that should be activated
    const DRAG_THRESHOLD = 5;
    if (pendingInteraction && !rotateState.isRotating && !moveState.isMoving) {
      const dx = x - pendingInteraction.startX;
      const dy = y - pendingInteraction.startY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist >= DRAG_THRESHOLD) {
        if (pendingInteraction.type === 'rotate' && pendingInteraction.memberId) {
          setSelectedMember(pendingInteraction.memberId);
          setRotateState({
            isRotating: true,
            memberId: pendingInteraction.memberId,
            pivotNodeId: pendingInteraction.pivotNodeId || null,
            pivotX: pendingInteraction.pivotX || 0,
            pivotY: pendingInteraction.pivotY || 0,
            startAngle: pendingInteraction.startAngle || 0,
          });
          setPendingInteraction(null);
        } else if (pendingInteraction.type === 'move' && pendingInteraction.memberId) {
          setSelectedMember(pendingInteraction.memberId);
          setMoveState({
            isMoving: true,
            memberId: pendingInteraction.memberId,
            lastX: pendingInteraction.startX,
            lastY: pendingInteraction.startY,
          });
          setPendingInteraction(null);
        }
      }
      return;
    }

    // Handle rotation mode
    if (rotateState.isRotating && rotateState.memberId) {
      const currentAngle = Math.atan2(y - rotateState.pivotY, x - rotateState.pivotX);
      const deltaAngle = currentAngle - rotateState.startAngle;
      
      const snapStep = Math.PI / 12;
      if (Math.abs(deltaAngle) >= snapStep * 0.5) {
        const snappedDelta = Math.round(deltaAngle / snapStep) * snapStep;
        if (snappedDelta !== 0) {
          rotateMember(rotateState.memberId, snappedDelta);
          setRotateState(prev => ({
            ...prev,
            startAngle: prev.startAngle + snappedDelta,
          }));
        }
      }
      return;
    }
    
    // Handle movement mode
    if (!moveState.isMoving || !moveState.memberId) return;

    const deltaX = x - moveState.lastX;
    const deltaY = y - moveState.lastY;

    if (Math.abs(deltaX) >= GRID_SIZE || Math.abs(deltaY) >= GRID_SIZE) {
      const snapDeltaX = Math.round(deltaX / GRID_SIZE) * GRID_SIZE;
      const snapDeltaY = Math.round(deltaY / GRID_SIZE) * GRID_SIZE;
      
      if (snapDeltaX !== 0 || snapDeltaY !== 0) {
        moveStructure(moveState.memberId, snapDeltaX, snapDeltaY);
        setMoveState(prev => ({
          ...prev,
          lastX: prev.lastX + snapDeltaX,
          lastY: prev.lastY + snapDeltaY,
        }));
      }
    }
  }, [moveState, moveStructure, rotateState, rotateMember, zoomLevel, pendingInteraction, setSelectedMember]);

  const handleMouseUp = useCallback(() => {
    if (moveState.isMoving) {
      setMoveState({
        isMoving: false,
        memberId: null,
        lastX: 0,
        lastY: 0,
      });
    }
    if (rotateState.isRotating) {
      setRotateState({
        isRotating: false,
        memberId: null,
        pivotNodeId: null,
        pivotX: 0,
        pivotY: 0,
        startAngle: 0,
      });
    }
    if (pendingInteraction) {
      setPendingInteraction(null);
    }
  }, [moveState.isMoving, rotateState.isRotating, pendingInteraction]);

  const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomLevel;
    const y = (e.clientY - rect.top) / zoomLevel;

    // First check for node hit - double-click ALWAYS glues (never unglues)
    const GLUE_RADIUS = 60;
    let closestNode: typeof project.nodes[0] | null = null;
    let closestDist = GLUE_RADIUS;
    
    for (const node of project.nodes) {
      if (node.isSupport) continue;
      const nodeDist = Math.sqrt((x - node.x) ** 2 + (y - node.y) ** 2);
      if (nodeDist < closestDist) {
        closestDist = nodeDist;
        closestNode = node;
      }
    }
    
    if (closestNode) {
      // Double-click on node - ALWAYS glue (deterministic "double-click glues things")
      if (!closestNode.isGlued) {
        glueNode(closestNode.id);
      }
      // If already glued, stays glued - no action needed
      setSelectedNode(closestNode.id);
      return;
    }

    // If no node hit, check for member to disconnect
    const memberId = findMemberAtPoint(x, y);
    if (memberId) {
      disconnectMember(memberId);
    }
  }, [project, testState.isTestMode, findMemberAtPoint, disconnectMember, zoomLevel, glueNode, setSelectedNode]);


  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onClick={handleCanvasClick}
      onDoubleClick={handleDoubleClick}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="cursor-grab"
      style={{ 
        cursor: moveState.isMoving ? 'grabbing' : 'grab',
        touchAction: 'none',
        transform: `scale(${zoomLevel})`,
        transformOrigin: 'top left',
      }}
      data-testid="canvas-bridge"
    />
  );
}
