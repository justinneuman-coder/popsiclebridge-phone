import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Shield, GraduationCap, Hammer } from 'lucide-react';

export default function About() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-[100] bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button
            data-testid="button-back"
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-semibold">About PopsicleBridge</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Hammer className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold mb-2">What is PopsicleBridge?</h2>
                <p className="text-muted-foreground">
                  PopsicleBridge is an educational physics simulator that brings the classic 
                  popsicle-stick bridge competition to your device. Build bridges from a limited 
                  inventory of sticks, test them under load, and watch real physics in action.
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-chart-3/10 flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6 text-chart-3" />
              </div>
              <div>
                <h2 className="text-lg font-semibold mb-2">Learning Through Play</h2>
                <p className="text-muted-foreground">
                  PopsicleBridge helps students understand structural engineering concepts through 
                  hands-on experimentation. Learn about tension, compression, buckling, and how 
                  triangles make structures strong—all while having fun building and testing bridges.
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-chart-2/10 flex items-center justify-center shrink-0">
                <Shield className="w-6 h-6 text-chart-2" />
              </div>
              <div>
                <h2 className="text-lg font-semibold mb-2">Your Privacy</h2>
                <p className="text-muted-foreground">
                  All your data stays on your device. No accounts, no tracking, no data collection. 
                  Your bridge designs are stored locally and never leave your device.
                </p>
              </div>
            </div>
          </Card>

          <div className="text-center pt-6 text-muted-foreground text-sm">
            <p>PopsicleBridge v1.0.0</p>
            <p className="mt-2">
              Built with care for educators and students everywhere.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
