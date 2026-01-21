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
- Added member validation (zero-length, duplicate prevention)
- Enhanced physics solver with stability checks
- Added keyboard shortcuts for undo/redo/delete
- Fixed UI guideline compliance (z-index, button variants)
- Added auto-save with debouncing
- Added prominent pier visualization at bridge supports
- Added graduated ruler scale showing span distance
- Sticks place horizontally by default when dragged onto canvas
- Rotation: Q/E keys (15° steps) on desktop, two-finger twist on touch
- Auto-snaps to horizontal/vertical when within 7.5° for easy alignment
- Rotation only works for structures not connected to supports
- Endpoints connect automatically when placed near each other (35px snap radius)
- Double-click any stick to disconnect it from connected sticks
- Drag-to-move: pick up and drag placed sticks/structures
- Connected structures move and rotate as a unit
- Simplified joint system: joints are automatic and uniform strength (sticks fail before joints)
- Glue blobs at joints are purely decorative
