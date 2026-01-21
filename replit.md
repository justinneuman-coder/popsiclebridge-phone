# PopsicleBridge

## Overview
PopsicleBridge is an educational physics simulator for popsicle-stick bridge building. Users can select challenges, build bridges by dragging sticks onto a canvas, test them with real physics simulation, and learn from failure feedback.

## Tech Stack
- Frontend: React 18 + Vite, TypeScript
- State: Zustand for global state management
- Styling: Tailwind CSS + shadcn/ui components
- Canvas: HTML5 Canvas for bridge rendering
- Persistence: localStorage (client-side only)

## Project Structure
```
client/src/
├── pages/
│   ├── LaunchScreen.tsx    # Home screen with navigation
│   ├── ChallengeSelection.tsx # Challenge picker
│   ├── Builder.tsx         # Main bridge building canvas
│   ├── Archive.tsx         # Saved projects list
│   └── About.tsx           # About the app
├── components/
│   ├── BridgeCanvas.tsx    # Canvas workspace for building
│   ├── StickBin.tsx        # Inventory display/drag source
│   ├── ActionBar.tsx       # Undo/Redo/Clear/Test actions
│   ├── TopBar.tsx          # Challenge info header
│   ├── FailureReport.tsx   # Test results overlay
│   ├── HelpDialog.tsx      # Help overlay with controls info
│   ├── TestInterstitial.tsx # Pre-test modal
│   └── StressLegend.tsx    # Stress color legend
├── lib/
│   ├── types.ts            # TypeScript interfaces
│   ├── bridgeStore.ts      # Zustand store
│   ├── physics.ts          # Truss analysis solver
│   └── storage.ts          # localStorage utilities
└── hooks/
    └── use-debounce.ts     # Debounce utility hook
```

## Key Features

### Building
- Drag sticks from inventory bin to canvas
- Sticks snap to grid intersection points
- Free rotation of sticks during placement
- Member selection and deletion
- Undo/redo with keyboard shortcuts (Ctrl+Z, Ctrl+Shift+Z)
- Auto-save to localStorage

### Physics Simulation
- 2D truss analysis using stiffness matrix method
- Gaussian elimination solver
- Load ramping simulation
- Stress visualization with color gradient (green=safe, red=danger)
- Failure detection: tension rupture, compression buckling, instability
- Deformation display during testing

### Challenges
- 4 preset challenges: First Steps, Simple Span, River Crossing, Sandbox
- Each challenge has:
  - Span distance between supports
  - Limited stick inventory
  - Benchmark score targets

## Development Commands
```bash
npm run dev       # Start dev server on port 5000
npm run build     # Build for production
npm run check     # TypeScript check
```

## Recent Changes
- **Click-to-place mode**: Click a stick in the bin to select it, then click on canvas to place (easiest method)
- **Improved drag-and-drop**: Sticks start horizontal, snap to existing nodes automatically
- **Visual connection indicators**: Green highlights show when endpoints can connect to existing nodes
- **Auto-connect**: Stick endpoints within 35px of each other automatically connect
- Rotation: Q/E keys (15° steps) on desktop, two-finger twist on touch, auto-snaps to horizontal/vertical
- Double-click to disconnect sticks from connected structures
- Drag-to-move: pick up and drag placed sticks/structures (connected structures move as a unit)
- Simplified joint system: joints are automatic and uniform strength (sticks fail before joints)
