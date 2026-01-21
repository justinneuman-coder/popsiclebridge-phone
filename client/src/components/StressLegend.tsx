export default function StressLegend() {
  return (
    <div 
      className="absolute bottom-4 right-4 bg-card/90 backdrop-blur-sm rounded-lg p-3 shadow-lg border border-border"
      data-testid="stress-legend"
    >
      <div className="text-xs font-medium mb-2 text-foreground">Stress Level</div>
      <div className="flex items-center gap-1">
        <div 
          className="h-3 w-16 rounded-full"
          style={{
            background: 'linear-gradient(to right, rgb(70, 130, 180), rgb(255, 200, 0), rgb(255, 100, 0), rgb(255, 0, 25))',
          }}
        />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground mt-1">
        <span>Safe</span>
        <span>Critical</span>
      </div>
    </div>
  );
}
