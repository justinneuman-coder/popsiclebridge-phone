import { Button } from '@/components/ui/button';
import { ArrowLeft, Package, Save, FolderOpen } from 'lucide-react';
import { useLocation } from 'wouter';
import { Inventory } from '@/lib/types';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface TopBarProps {
  challengeName: string;
  inventory: Inventory;
  initialInventory: Inventory;
  onSave?: () => void;
}

function getTotalSticks(inv: Inventory): number {
  return inv.full + inv.threeQuarter + inv.half + inv.quarter + inv.eighth;
}

export default function TopBar({ challengeName, inventory, initialInventory, onSave }: TopBarProps) {
  const [, navigate] = useLocation();
  const used = getTotalSticks(initialInventory) - getTotalSticks(inventory);
  const total = getTotalSticks(initialInventory);

  const handleSaveAndExit = () => {
    if (onSave) onSave();
    navigate('/archive');
  };

  return (
    <header 
      className="sticky top-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border safe-left safe-right"
      style={{ 
        paddingTop: 'max(env(safe-area-inset-top, 0px), 8px)',
      }}
    >
      <div className="flex items-center justify-between px-3 py-2 md:px-4 md:py-3 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-testid="button-back"
                variant="ghost"
                size="icon"
                onClick={() => navigate('/challenges')}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Back to Challenges</TooltipContent>
          </Tooltip>
          <h1 className="text-base md:text-lg font-semibold truncate">{challengeName}</h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-accent/50 px-3 py-1.5 rounded-full shrink-0">
            <Package className="w-4 h-4 text-muted-foreground" />
            <span className="font-mono text-sm font-semibold">
              <span className="text-foreground">{used}</span>
              <span className="text-muted-foreground">/{total}</span>
            </span>
          </div>
          
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-testid="button-save-exit"
                variant="secondary"
                size="sm"
                onClick={handleSaveAndExit}
                className="gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">Save</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Save & Go to Projects</TooltipContent>
          </Tooltip>
          
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-testid="button-projects"
                variant="ghost"
                size="icon"
                onClick={() => navigate('/archive')}
              >
                <FolderOpen className="w-5 h-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>My Projects</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
