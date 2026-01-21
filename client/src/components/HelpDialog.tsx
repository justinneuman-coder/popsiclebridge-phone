import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { X, HelpCircle } from 'lucide-react';

interface HelpDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

function useIsTouchDevice() {
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    const checkTouch = () => {
      setIsTouch(
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
      );
    };
    checkTouch();
  }, []);

  return isTouch;
}

export default function HelpDialog({ isOpen, onClose }: HelpDialogProps) {
  const isTouch = useIsTouchDevice();

  if (!isOpen) return null;

  const desktopCommands = [
    { action: 'Place stick (easy)', instruction: 'Click a stick type in the bin, then click on canvas to place it' },
    { action: 'Place stick (drag)', instruction: 'Drag from stick bin onto canvas' },
    { action: 'Connect sticks', instruction: 'Place stick endpoints near each other - they auto-connect' },
    { action: 'Select stick', instruction: 'Click on a placed stick' },
    { action: 'Move stick/structure', instruction: 'Click and drag a stick' },
    { action: 'Rotate stick/structure', instruction: 'Select stick, press Q/E (15° steps)' },
    { action: 'Disconnect stick', instruction: 'Double-click a stick to separate it' },
    { action: 'Delete stick', instruction: 'Select stick, then press Delete' },
    { action: 'Undo/Redo', instruction: 'Ctrl+Z / Ctrl+Shift+Z' },
  ];

  const touchCommands = [
    { action: 'Place stick (easy)', instruction: 'Tap a stick type, then tap on canvas to place it' },
    { action: 'Place stick (drag)', instruction: 'Drag from stick bin onto canvas' },
    { action: 'Connect sticks', instruction: 'Place stick endpoints near each other - they auto-connect' },
    { action: 'Select stick', instruction: 'Tap on a placed stick' },
    { action: 'Move stick/structure', instruction: 'Tap and drag a stick' },
    { action: 'Rotate stick/structure', instruction: 'Select stick, two-finger twist' },
    { action: 'Disconnect stick', instruction: 'Double-tap a stick to separate it' },
    { action: 'Delete stick', instruction: 'Select stick, then use Clear button' },
    { action: 'Undo/Redo', instruction: 'Tap Undo/Redo buttons' },
  ];

  const commands = isTouch ? touchCommands : desktopCommands;

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <Card 
        className="w-full max-w-md p-6 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        data-testid="help-dialog"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold" data-testid="help-dialog-title">
              {isTouch ? 'Touch Controls' : 'Keyboard & Mouse Controls'}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            data-testid="button-close-help"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="space-y-3" data-testid="help-commands-list">
          {commands.map((cmd, index) => (
            <div 
              key={index}
              className="flex flex-col gap-1 py-2 border-b border-border last:border-0"
              data-testid={`help-command-${index}`}
            >
              <span className="font-medium text-sm" data-testid={`help-action-${index}`}>{cmd.action}</span>
              <span className="text-sm text-muted-foreground" data-testid={`help-instruction-${index}`}>{cmd.instruction}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground text-center">
            Tip: Sticks placed near each other will connect automatically. Double-click to disconnect them if needed!
          </p>
        </div>

        <Button 
          className="w-full mt-4" 
          onClick={onClose}
          data-testid="button-got-it"
        >
          Got it!
        </Button>
      </Card>
    </div>
  );
}
