import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Card } from '@/components/ui/card';
import { Member, STICK_DISPLAY_NAMES } from '@/lib/types';
import { X, Trash2, RotateCcw, RotateCw } from 'lucide-react';

interface MemberInspectorProps {
  member: Member;
  onClose: () => void;
  onDelete: () => void;
  onUpdateOverlap: (overlapA: number, overlapB: number) => void;
  onRotate?: (deltaAngle: number) => void;
  canMove?: boolean;
}

export default function MemberInspector({
  member,
  onClose,
  onDelete,
  onUpdateOverlap,
  onRotate,
  canMove,
}: MemberInspectorProps) {
  return (
    <Card 
      className="absolute top-4 left-4 p-4 w-64 shadow-lg z-20"
      data-testid="member-inspector"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Stick Properties</h3>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          data-testid="button-close-inspector"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <div className="space-y-4">
        <div>
          <span className="text-sm text-muted-foreground">Length</span>
          <p className="font-medium">{STICK_DISPLAY_NAMES[member.length]} Stick</p>
        </div>

        {onRotate && (
          <div>
            <span className="text-sm text-muted-foreground mb-2 block">Rotate</span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onRotate(-Math.PI / 12)}
                className="flex-1 gap-1"
                data-testid="button-rotate-left"
              >
                <RotateCcw className="w-4 h-4" />
                Q
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onRotate(Math.PI / 12)}
                className="flex-1 gap-1"
                data-testid="button-rotate-right"
              >
                E
                <RotateCw className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2 text-center">
              Press Q/E to rotate, or use two fingers on touch
            </p>
          </div>
        )}

        {canMove && (
          <div className="bg-muted/50 rounded-md p-2">
            <p className="text-xs text-muted-foreground text-center">
              Drag to move this structure
            </p>
          </div>
        )}

        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-muted-foreground">Glue at End A</span>
            <span className="text-sm font-mono">{Math.round(member.overlapA * 100)}%</span>
          </div>
          <Slider
            value={[member.overlapA]}
            min={0.1}
            max={1}
            step={0.1}
            onValueChange={([value]) => onUpdateOverlap(value, member.overlapB)}
            data-testid="slider-overlap-a"
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-muted-foreground">Glue at End B</span>
            <span className="text-sm font-mono">{Math.round(member.overlapB * 100)}%</span>
          </div>
          <Slider
            value={[member.overlapB]}
            min={0.1}
            max={1}
            step={0.1}
            onValueChange={([value]) => onUpdateOverlap(member.overlapA, value)}
            data-testid="slider-overlap-b"
          />
        </div>

        <Button
          variant="destructive"
          size="sm"
          className="w-full gap-2"
          onClick={onDelete}
          data-testid="button-delete-member"
        >
          <Trash2 className="w-4 h-4" />
          Remove Stick
        </Button>
      </div>
    </Card>
  );
}
