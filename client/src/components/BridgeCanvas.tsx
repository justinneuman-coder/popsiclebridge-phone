import { useRef, useEffect, useState, useCallback } from 'react';
import { useBridgeStore } from '@/lib/bridgeStore';
import { Node, Member, STICK_LENGTHS, StickLength, PHYSICS_CONSTANTS } from '@/lib/types';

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

interface BridgeCanvasProps {
  width: number;
  height: number;
  onDragStart?: (length: StickLength) => void;
  onDragEnd?: () => void;
  dragStickLength: StickLength | null;
  dragPosition: { x: number; y: number } | null;
}

const GRID_SIZE = PHYSICS_CONSTANTS.GRID_UNIT;
const STICK_WIDTH = 8;
const WOOD_COLOR = '#D4A574';
const WOOD_HIGHLIGHT = '#E8C9A0';
const WOOD_SHADOW = '#B88B5A';
const GLUE_COLOR = '#F5F0E6';
const SUPPORT_COLOR = '#4A4A4A';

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
  dragStickLength,
  dragPosition,
}: BridgeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { 
    project, 
    testState,
    selectedMemberId,
    setSelectedMember,
    addMember,
    getOrCreateNode,
    findNode,
    rotateMember,
    moveStructure,
    disconnectMember,
  } = useBridgeStore();

  const [touchStartAngle, setTouchStartAngle] = useState<number | null>(null);
  const [touchCenter, setTouchCenter] = useState<{ x: number; y: number } | null>(null);

  const [moveState, setMoveState] = useState<MoveState>({
    isMoving: false,
    memberId: null,
    lastX: 0,
    lastY: 0,
  });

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setCanvasOffset({ x: rect.left, y: rect.top });
  }, [width, height]);

  const snapToGrid = useCallback((x: number, y: number): { x: number; y: number } => {
    return {
      x: Math.round(x / GRID_SIZE) * GRID_SIZE,
      y: Math.round(y / GRID_SIZE) * GRID_SIZE,
    };
  }, []);

  const snapToNodeOrGrid = useCallback((x: number, y: number): { x: number; y: number; nodeId?: string } => {
    if (!project) return snapToGrid(x, y);

    for (const node of project.nodes) {
      const dist = Math.sqrt((node.x - x) ** 2 + (node.y - y) ** 2);
      if (dist < PHYSICS_CONSTANTS.SNAP_RADIUS) {
        return { x: node.x, y: node.y, nodeId: node.id };
      }
    }

    return snapToGrid(x, y);
  }, [project, snapToGrid]);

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
      const centerX = dragPosition.x - canvasOffset.x;
      const centerY = dragPosition.y - canvasOffset.y;
      const current = dragStateRef.current;

      if (current.isDragging && current.stickLength === dragStickLength) {
        const prevCenterX = (current.startX + current.endX) / 2;
        const prevCenterY = (current.startY + current.endY) / 2;
        
        let angle = current.angle;
        const dist = Math.sqrt((centerX - prevCenterX) ** 2 + (centerY - prevCenterY) ** 2);
        if (dist > 5) {
          angle = Math.atan2(centerY - prevCenterY, centerX - prevCenterX);
        }

        const endpoints = calculateStickEndpoints(centerX, centerY, angle, dragStickLength);
        const snappedStart = snapToNodeOrGrid(endpoints.startX, endpoints.startY);
        const snappedEnd = snapToNodeOrGrid(endpoints.endX, endpoints.endY);

        const stickLengthPx = STICK_LENGTHS[dragStickLength] * GRID_SIZE;
        const actualDist = Math.sqrt(
          (snappedEnd.x - snappedStart.x) ** 2 + (snappedEnd.y - snappedStart.y) ** 2
        );
        const isValid = Math.abs(actualDist - stickLengthPx) < GRID_SIZE * 0.8 && 
                        snappedStart.x >= 0 && snappedStart.x <= width &&
                        snappedEnd.x >= 0 && snappedEnd.x <= width &&
                        snappedStart.y >= 0 && snappedStart.y <= height &&
                        snappedEnd.y >= 0 && snappedEnd.y <= height;

        if (snappedStart.x !== current.startX || snappedStart.y !== current.startY ||
            snappedEnd.x !== current.endX || snappedEnd.y !== current.endY ||
            angle !== current.angle || isValid !== current.isValid) {
          setDragState({
            isDragging: true,
            stickLength: dragStickLength,
            startX: snappedStart.x,
            startY: snappedStart.y,
            endX: snappedEnd.x,
            endY: snappedEnd.y,
            angle,
            isValid,
          });
        }
      } else {
        const endpoints = calculateStickEndpoints(centerX, centerY, 0, dragStickLength);
        setDragState({
          isDragging: true,
          stickLength: dragStickLength,
          ...endpoints,
          angle: 0,
          isValid: false,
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
  }, [dragStickLength, dragPosition, canvasOffset, width, height, calculateStickEndpoints, snapToNodeOrGrid, getOrCreateNode, addMember]);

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
    const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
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

  const drawGlueJoint = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const radius = 5;
    
    ctx.save();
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
    ctx.restore();
  }, []);

  const drawPier = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number, canvasHeight: number, type: 'pin' | 'roller') => {
    ctx.save();
    
    const pierWidth = 50;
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
      const offset = row % 2 === 0 ? 0 : 12;
      for (let col = -1; col <= 1; col++) {
        const brickX = x + col * 24 + offset;
        ctx.strokeStyle = '#4A3A2A';
        ctx.lineWidth = 1;
        ctx.strokeRect(brickX - 10, rowY, 20, 12);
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
    
    for (const node of supportNodes) {
      const dx = displacements.get(node.id)?.dx || 0;
      const dy = displacements.get(node.id)?.dy || 0;
      drawPier(ctx, node.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE, node.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE, height, node.supportType!);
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

    for (const node of project.nodes) {
      if (node.isSupport) continue;

      const connectedMembers = project.members.filter(
        (m) => m.nodeA === node.id || m.nodeB === node.id
      );

      if (connectedMembers.length > 1) {
        const dx = displacements.get(node.id)?.dx || 0;
        const dy = displacements.get(node.id)?.dy || 0;
        drawGlueJoint(
          ctx, 
          node.x + dx * PHYSICS_CONSTANTS.DEFORMATION_SCALE, 
          node.y + dy * PHYSICS_CONSTANTS.DEFORMATION_SCALE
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

  }, [project, width, height, testState, selectedMemberId, dragState, drawGrid, drawStick, drawGlueJoint, drawPier, drawRuler]);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    for (const member of project.members) {
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      const midX = (nodeA.x + nodeB.x) / 2;
      const midY = (nodeA.y + nodeB.y) / 2;
      const dist = Math.sqrt((x - midX) ** 2 + (y - midY) ** 2);

      if (dist < 20) {
        setSelectedMember(member.id);
        return;
      }
    }

    setSelectedMember(null);
  }, [project, testState.isTestMode, setSelectedMember]);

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

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode || !selectedMemberId) return;
    if (e.touches.length !== 2) return;

    const touch1 = e.touches[0];
    const touch2 = e.touches[1];
    const angle = Math.atan2(
      touch2.clientY - touch1.clientY,
      touch2.clientX - touch1.clientX
    );
    const centerX = (touch1.clientX + touch2.clientX) / 2;
    const centerY = (touch1.clientY + touch2.clientY) / 2;

    setTouchStartAngle(angle);
    setTouchCenter({ x: centerX, y: centerY });
  }, [project, testState.isTestMode, selectedMemberId]);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!selectedMemberId || touchStartAngle === null || e.touches.length !== 2) return;

    const touch1 = e.touches[0];
    const touch2 = e.touches[1];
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
  }, [selectedMemberId, touchStartAngle, rotateMember]);

  const handleTouchEnd = useCallback(() => {
    setTouchStartAngle(null);
    setTouchCenter(null);
  }, []);

  const findMemberAtPoint = useCallback((x: number, y: number): string | null => {
    if (!project) return null;
    
    for (const member of project.members) {
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      const midX = (nodeA.x + nodeB.x) / 2;
      const midY = (nodeA.y + nodeB.y) / 2;
      const dist = Math.sqrt((x - midX) ** 2 + (y - midY) ** 2);

      if (dist < 20) {
        return member.id;
      }
    }
    return null;
  }, [project]);

  const canMoveStructure = useCallback((memberId: string): boolean => {
    if (!project) return false;
    
    const member = project.members.find(m => m.id === memberId);
    if (!member) return false;

    const visited = new Set<string>();
    const toVisit = [member.nodeA, member.nodeB];

    while (toVisit.length > 0) {
      const nodeId = toVisit.pop()!;
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);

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

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode || dragStickLength) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const memberId = findMemberAtPoint(x, y);
    if (memberId && canMoveStructure(memberId)) {
      setSelectedMember(memberId);
      setMoveState({
        isMoving: true,
        memberId,
        lastX: x,
        lastY: y,
      });
      e.preventDefault();
    }
  }, [project, testState.isTestMode, dragStickLength, findMemberAtPoint, canMoveStructure, setSelectedMember]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!moveState.isMoving || !moveState.memberId) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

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
  }, [moveState, moveStructure]);

  const handleMouseUp = useCallback(() => {
    if (moveState.isMoving) {
      setMoveState({
        isMoving: false,
        memberId: null,
        lastX: 0,
        lastY: 0,
      });
    }
  }, [moveState.isMoving]);

  const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project || testState.isTestMode) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const memberId = findMemberAtPoint(x, y);
    if (memberId) {
      disconnectMember(memberId);
    }
  }, [project, testState.isTestMode, findMemberAtPoint, disconnectMember]);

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
      className="touch-none cursor-grab"
      style={{ cursor: moveState.isMoving ? 'grabbing' : 'grab' }}
      data-testid="canvas-bridge"
    />
  );
}
