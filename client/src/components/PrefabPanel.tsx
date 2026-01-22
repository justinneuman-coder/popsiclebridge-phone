import { useRef, useCallback, useEffect } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { PrefabShape, PREFAB_SHAPES, PrefabShapeId, PHYSICS_CONSTANTS } from '@/lib/types';

interface PrefabPanelProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  onDragStart: (prefabId: PrefabShapeId, position: { x: number; y: number }) => void;
  onDragMove: (position: { x: number; y: number }) => void;
  onDragEnd: (position: { x: number; y: number }) => void;
  disabled?: boolean;
}

function PrefabThumbnail({ shape, scale = 4 }: { shape: PrefabShape; scale?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const padding = 8;
    const width = shape.width * scale + padding * 2;
    const height = shape.height * scale + padding * 2;

    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = '#D4A574';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    for (const member of shape.members) {
      const fromNode = shape.nodes[member.from];
      const toNode = shape.nodes[member.to];
      
      ctx.beginPath();
      ctx.moveTo(fromNode.x * scale + padding, fromNode.y * scale + padding);
      ctx.lineTo(toNode.x * scale + padding, toNode.y * scale + padding);
      ctx.stroke();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 1;
    
    for (const node of shape.nodes) {
      ctx.beginPath();
      ctx.arc(node.x * scale + padding, node.y * scale + padding, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [shape, scale]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: shape.width * scale + 16,
        height: shape.height * scale + 16,
        pointerEvents: 'none',
      }}
    />
  );
}

export default function PrefabPanel({
  enabled,
  onToggle,
  onDragStart,
  onDragMove,
  onDragEnd,
  disabled = false,
}: PrefabPanelProps) {
  const isDraggingRef = useRef(false);
  const pointerStartPos = useRef<{ x: number; y: number } | null>(null);
  const currentPrefabRef = useRef<PrefabShapeId | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, prefabId: PrefabShapeId) => {
      if (disabled) return;

      pointerStartPos.current = { x: e.clientX, y: e.clientY };
      currentPrefabRef.current = prefabId;
      isDraggingRef.current = false;
    },
    [disabled]
  );

  // Use window-level listeners for drag tracking
  useEffect(() => {
    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (!pointerStartPos.current || !currentPrefabRef.current) return;
      
      const dx = e.clientX - pointerStartPos.current.x;
      const dy = e.clientY - pointerStartPos.current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance > 10 && !isDraggingRef.current) {
        isDraggingRef.current = true;
        onDragStart(currentPrefabRef.current, { x: e.clientX, y: e.clientY });
      }
      
      if (isDraggingRef.current) {
        onDragMove({ x: e.clientX, y: e.clientY });
      }
    };

    const handleGlobalPointerUp = (e: PointerEvent) => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        onDragEnd({ x: e.clientX, y: e.clientY });
      }
      pointerStartPos.current = null;
      currentPrefabRef.current = null;
    };

    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    
    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
    };
  }, [onDragStart, onDragMove, onDragEnd]);

  return (
    <div 
      className="bg-card border-t border-border"
      data-testid="prefab-panel"
    >
      <div className="px-3 py-2 flex items-center gap-3 border-b border-border/50">
        <Switch
          id="prefab-toggle"
          checked={enabled}
          onCheckedChange={onToggle}
          disabled={disabled}
          data-testid="switch-prefab-toggle"
        />
        <Label 
          htmlFor="prefab-toggle" 
          className="text-sm font-medium cursor-pointer select-none"
        >
          Use Prefab Shapes
        </Label>
      </div>
      
      {enabled && (
        <div 
          className="p-3 flex gap-3 overflow-x-auto"
          data-testid="prefab-shapes-container"
        >
          {PREFAB_SHAPES.map((shape) => (
            <div
              key={shape.id}
              data-testid={`prefab-${shape.id}`}
              onPointerDown={(e) => handlePointerDown(e, shape.id)}
              className={`
                flex flex-col items-center p-2 rounded-lg transition-all cursor-grab active:cursor-grabbing
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover-elevate'}
                bg-accent/50 border border-border min-w-[90px] select-none touch-none
              `}
            >
              <div className="mb-1">
                <PrefabThumbnail shape={shape} scale={3} />
              </div>
              <span className="text-xs font-semibold text-foreground text-center whitespace-nowrap">
                {shape.name}
              </span>
              <span className="text-xs text-muted-foreground">
                {shape.stickCount} sticks
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
