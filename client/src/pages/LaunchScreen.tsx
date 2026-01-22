import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { FolderOpen, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import launchBg from '@assets/PopsicleBridgeLAUNCH:SPLASH_SCREEN_1768959136959.png';

export default function LaunchScreen() {
  const [, navigate] = useLocation();

  return (
    <div 
      className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden"
      style={{
        backgroundImage: `url(${launchBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
      
      <div className="absolute top-4 right-4 z-20 flex gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-testid="button-projects"
              variant="outline"
              size="icon"
              onClick={() => navigate('/archive')}
              className="bg-white/10 backdrop-blur-sm border-white/30 text-white"
            >
              <FolderOpen className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>My Projects</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-testid="button-about"
              variant="outline"
              size="icon"
              onClick={() => navigate('/about')}
              className="bg-white/10 backdrop-blur-sm border-white/30 text-white"
            >
              <Info className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>About</TooltipContent>
        </Tooltip>
      </div>
      
      <div className="relative z-10 flex flex-col items-center justify-center px-6 py-12 text-center">
        <h1 className="text-4xl md:text-5xl font-bold text-white mb-4 drop-shadow-2xl">
          PopsicleBridge
        </h1>
        
        <p className="text-lg md:text-xl text-white/90 font-medium mb-12 drop-shadow-lg">
          Build stronger, learn faster.
        </p>
        
        <Button
          data-testid="button-start-building"
          onClick={() => navigate('/challenges')}
          size="lg"
          className="text-lg font-semibold rounded-full shadow-xl backdrop-blur-sm"
        >
          Start Building
        </Button>
      </div>
      
      <div className="absolute bottom-6 text-white/60 text-sm">
        v1.0.0
      </div>
    </div>
  );
}
