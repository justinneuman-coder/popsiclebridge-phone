import { Button } from '@/components/ui/button';
import { Undo2, Redo2, Trash2, Play, Link, Unlink } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface ActionBarProps {
  canUndo: boolean;
  canRedo: boolean;
  canTest: boolean;
  canGlue: boolean;
  canUnglue: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onTest: () => void;
  onGlue: () => void;
  onUnglue: () => void;
  disabled?: boolean;
}

export default function ActionBar({
  canUndo,
  canRedo,
  canTest,
  canGlue,
  canUnglue,
  onUndo,
  onRedo,
  onClear,
  onTest,
  onGlue,
  onUnglue,
  disabled = false,
}: ActionBarProps) {
  return (
    <div 
      className="bg-card border-t border-border p-3 md:p-4 safe-left safe-right"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}
    >
      <div className="flex items-center justify-center gap-2 md:gap-4 flex-wrap">
        <Button
          data-testid="button-glue"
          variant="secondary"
          size="default"
          onClick={onGlue}
          disabled={!canGlue || disabled}
          className="gap-2"
        >
          <Link className="w-4 h-4" />
          <span className="hidden sm:inline">Glue</span>
        </Button>

        <Button
          data-testid="button-unglue"
          variant="secondary"
          size="default"
          onClick={onUnglue}
          disabled={!canUnglue || disabled}
          className="gap-2"
        >
          <Unlink className="w-4 h-4" />
          <span className="hidden sm:inline">Unglue</span>
        </Button>

        <div className="w-px h-6 bg-border hidden sm:block" />

        <Button
          data-testid="button-undo"
          variant="secondary"
          size="default"
          onClick={onUndo}
          disabled={!canUndo || disabled}
          className="gap-2"
        >
          <Undo2 className="w-4 h-4" />
          <span className="hidden sm:inline">Undo</span>
        </Button>

        <Button
          data-testid="button-redo"
          variant="secondary"
          size="default"
          onClick={onRedo}
          disabled={!canRedo || disabled}
          className="gap-2"
        >
          <Redo2 className="w-4 h-4" />
          <span className="hidden sm:inline">Redo</span>
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              data-testid="button-clear"
              variant="secondary"
              size="default"
              disabled={disabled}
              className="gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">Clear</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove all sticks?</AlertDialogTitle>
              <AlertDialogDescription>
                This will reset the canvas and return all sticks to your inventory. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-clear">Cancel</AlertDialogCancel>
              <AlertDialogAction
                data-testid="button-confirm-clear"
                onClick={onClear}
                className="bg-destructive text-destructive-foreground"
              >
                Clear All
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Button
          data-testid="button-test-bridge"
          size="lg"
          onClick={onTest}
          disabled={!canTest || disabled}
          className="gap-2"
        >
          <Play className="w-4 h-4" />
          Test Bridge
        </Button>
      </div>
    </div>
  );
}
