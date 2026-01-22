import { useRef, useCallback, useEffect } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { PrefabShape, PREFAB_SHAPES, PrefabShapeId, PHYSICS_CONSTANTS } from '@/lib/types';

interface PrefabPanelProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  selectedPrefab: PrefabShapeId | null;
  onSelectPrefab: (prefabId: PrefabShapeId | null) => void;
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
      }}
    />
  );
}

export default function PrefabPanel({
  enabled,
  onToggle,
  selectedPrefab,
  onSelectPrefab,
  disabled = false,
}: PrefabPanelProps) {
  const handleSelectPrefab = useCallback((prefabId: PrefabShapeId) => {
    if (disabled) return;
    if (selectedPrefab === prefabId) {
      onSelectPrefab(null);
    } else {
      onSelectPrefab(prefabId);
    }
  }, [disabled, selectedPrefab, onSelectPrefab]);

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
              onClick={() => handleSelectPrefab(shape.id)}
              className={`
                flex flex-col items-center p-2 rounded-lg transition-all cursor-pointer
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover-elevate'}
                ${selectedPrefab === shape.id ? 'ring-2 ring-primary bg-primary/10' : 'bg-accent/50'}
                border border-border min-w-[90px]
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
