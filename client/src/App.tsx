import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import LaunchScreen from "@/pages/LaunchScreen";
import ChallengeSelection from "@/pages/ChallengeSelection";
import Builder from "@/pages/Builder";
import Archive from "@/pages/Archive";
import About from "@/pages/About";

function Router() {
  return (
    <Switch>
      <Route path="/" component={LaunchScreen} />
      <Route path="/challenges" component={ChallengeSelection} />
      <Route path="/build/:projectId" component={Builder} />
      <Route path="/archive" component={Archive} />
      <Route path="/about" component={About} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="app-container flex flex-col">
          <Toaster />
          <Router />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
