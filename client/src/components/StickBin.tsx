import { useRef, useCallback } from 'react';
import { StickLength, STICK_DISPLAY_NAMES, Inventory } from '@/lib/types';

interface StickBinProps {
  inventory: Inventory;
  onDragStart: (length: StickLength, position: { x: number; y: number }) => void;
  onDragMove: (position: { x: number; y: number }) => void;
  onDragEnd: () => void;
  onSelect?: (length: StickLength | null) => void;
  selectedLength?: StickLength | null;
  disabled?: boolean;
}

const stickTypes: { key: keyof Inventory; length: StickLength; widthPercent: number }[] = [
  { key: 'full', length: 'full', widthPercent: 100 },
  { key: 'threeQuarter', length: 'threeQuarter', widthPercent: 75 },
  { key: 'half', length: 'half', widthPercent: 50 },
  { key: 'quarter', length: 'quarter', widthPercent: 25 },
  { key: 'eighth', length: 'eighth', widthPercent: 12.5 },
];

export default function StickBin({
  inventory,
  onDragStart,
  onDragMove,
  onDragEnd,
  onSelect,
  selectedLength,
  disabled = false,
}: StickBinProps) {
  const isDraggingRef = useRef(false);
  const pointerStartPos = useRef<{ x: number; y: number } | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, length: StickLength) => {
      if (disabled || inventory[length as keyof Inventory] <= 0) return;

      pointerStartPos.current = { x: e.clientX, y: e.clientY };
      isDraggingRef.current = false;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [disabled, inventory]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent, length: StickLength) => {
      if (!pointerStartPos.current) return;
      
      const dx = e.clientX - pointerStartPos.current.x;
      const dy = e.clientY - pointerStartPos.current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Only start drag if moved more than 10 pixels
      if (distance > 10 && !isDraggingRef.current) {
        isDraggingRef.current = true;
        onDragStart(length, { x: e.clientX, y: e.clientY });
      }
      
      if (isDraggingRef.current) {
        onDragMove({ x: e.clientX, y: e.clientY });
      }
    },
    [onDragStart, onDragMove]
  );

  const handlePointerUp = useCallback((length: StickLength) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      onDragEnd();
    } else if (pointerStartPos.current && onSelect) {
      // It was a click (not a drag) - toggle selection
      if (selectedLength === length) {
        onSelect(null);
      } else {
        onSelect(length);
      }
    }
    pointerStartPos.current = null;
  }, [onDragEnd, onSelect, selectedLength]);

  return (
    <div 
      className="bg-card border-t border-border p-3 md:p-4"
      data-testid="stick-bin"
    >
      <div className="flex justify-center gap-2 md:gap-4 flex-wrap">
        {stickTypes.map(({ key, length, widthPercent }) => {
          const count = inventory[key];
          const isEmpty = count <= 0;

          return (
            <div
              key={key}
              data-testid={`stick-bin-${length}`}
              className={`
                relative flex flex-col items-center p-2 md:p-3 rounded-lg transition-all
                ${isEmpty ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover-elevate'}
                ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
                ${selectedLength === length ? 'ring-2 ring-primary bg-primary/10' : 'bg-accent/50'}
                border border-border min-w-[60px] md:min-w-[80px]
              `}
              onPointerDown={(e) => handlePointerDown(e, length)}
              onPointerMove={(e) => handlePointerMove(e, length)}
              onPointerUp={() => handlePointerUp(length)}
              onPointerCancel={() => handlePointerUp(length)}
            >
              <div className="relative mb-2 h-10 flex items-center justify-center w-full">
                <div
                  className="h-2 rounded-full shadow-sm"
                  style={{
                    width: `${Math.max(widthPercent * 0.6, 20)}%`,
                    minWidth: '20px',
                    background: isEmpty
                      ? 'linear-gradient(180deg, #B8B0A8 0%, #9A928A 100%)'
                      : 'linear-gradient(180deg, #E8C9A0 0%, #D4A574 50%, #B88B5A 100%)',
                    boxShadow: isEmpty ? 'none' : '0 2px 4px rgba(0,0,0,0.15)',
                  }}
                />
                {!isEmpty && count > 1 && (
                  <>
                    <div
                      className="absolute h-2 rounded-full opacity-60"
                      style={{
                        width: `${Math.max(widthPercent * 0.6, 20)}%`,
                        minWidth: '20px',
                        background: 'linear-gradient(180deg, #E8C9A0 0%, #D4A574 50%, #B88B5A 100%)',
                        transform: 'translateY(-3px)',
                        zIndex: -1,
                      }}
                    />
                    <div
                      className="absolute h-2 rounded-full opacity-30"
                      style={{
                        width: `${Math.max(widthPercent * 0.6, 20)}%`,
                        minWidth: '20px',
                        background: 'linear-gradient(180deg, #E8C9A0 0%, #D4A574 50%, #B88B5A 100%)',
                        transform: 'translateY(-6px)',
                        zIndex: -2,
                      }}
                    />
                  </>
                )}
              </div>

              <div className="flex flex-col items-center">
                <span className="text-xs font-semibold text-foreground">
                  {STICK_DISPLAY_NAMES[length]}
                </span>
                <span className={`text-lg font-bold font-mono ${isEmpty ? 'text-muted-foreground' : 'text-foreground'}`}>
                  {count}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
