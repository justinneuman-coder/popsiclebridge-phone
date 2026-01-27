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
│   ├── PrefabPanel.tsx     # Prefab shapes panel with toggle
│   ├── ActionBar.tsx       # Undo/Redo/Clear/Test actions
│   ├── TopBar.tsx          # Challenge info header
│   ├── FailureReport.tsx   # Test results overlay
│   ├── HelpDialog.tsx      # Help overlay with controls info
│   ├── TestInterstitial.tsx # Pre-test modal
│   ├── StressLegend.tsx    # Stress color legend
│   └── UpgradePrompt.tsx   # Premium upgrade modal
├── lib/
│   ├── types.ts            # TypeScript interfaces
│   ├── bridgeStore.ts      # Zustand store
│   ├── physics.ts          # Truss analysis solver
│   ├── storage.ts          # localStorage utilities
│   └── premiumStore.ts     # Premium/IAP state management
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
- **Bottom-Anchored Build Space**: Canvas now uses flex-end layout to anchor piers at the bottom of the viewport. Zooming out expands workspace upward instead of shrinking the entire view. This keeps piers visible at all zoom levels.
- **Landscape Mode Drag Improvements**: Global pointer events on landscape container allow dragging sticks and prefabs from side panels to center canvas. Prefab drag now correctly calls handlePrefabDragMove.
- **Landscape Help Button**: Help button moved into left panel for landscape mode; fixed floating button hidden in landscape to avoid duplication.
- **Prefab Unlock Promo in Landscape**: Free users see prefab unlock promo in right panel (landscape mode).
- **Two-Finger Pan**: Two-finger drag now pans the canvas viewport (when no stick is selected); pinch still zooms. Users can navigate to different parts of their bridge easily.
- **Rotate Buttons in Toolbar**: Rotate buttons moved from floating over the canvas to the top-right toolbar next to zoom controls. Appear only when a stick is selected on touch devices.
- **60px Touch Detection Radius**: All touch detection for sticks and nodes now uses 60px radius (up from 15-22px), making it much easier to select and reposition sticks on mobile.
- **Landscape 3-Column Layout**: In landscape orientation, UI is split into 25% left (sticks + action buttons), 50% center (full-height scrollable build area), 25% right (prefabs + test button). This maximizes the vertical build space.
- **Touch Tolerance Fix**: NODE_TOLERANCE in touchstart now matches JOINT_TAP_RADIUS (60px) for consistent tap detection
- **Improved Tap-to-Glue UX**: Single tap on unglued node immediately glues (responsive); single tap on glued node delays unglue by 250ms (cancelable by double-tap); double-tap/double-click ALWAYS glues (deterministic, never unglues)
- **Expanded Touch Tolerance**: JOINT_TAP_RADIUS increased to 60px for easier mobile targeting
- **Improved Canvas Positioning**: Bridge positioned at ~70% down from viewport top for building room above; canvas height based on pier height content
- **Minimum Stick Visibility**: Smallest sticks render at minimum 20px length to remain visible at low zoom levels
- **Zoom Controls**: Added zoom in (+) and zoom out (−) buttons in top-right corner with 25% increments, range 25%-200%. Click zoom indicator to reset to 100%.
- **Alignment Snapping**: Horizontal/vertical sticks (within ±10° of axis) automatically align to nearby node coordinates while preserving exact stick length
- **Support Attachment**: Nodes within 50px of pier supports automatically merge when glued
- **Prefab Shapes Panel**: Toggleable panel with 5 predefined truss patterns (Triangle, Square+X, Warren, Pratt, I-Beam) to help beginners build efficiently. Drag a shape from the panel and drop it on the canvas to place. One-time placement (users must drag again for each prefab). Disabled in "advanced" (classroom) mode.
- **Challenge Difficulty Labels**: "Classroom Standard" renamed to "advanced" (no prefabs allowed), "Long Span" renamed to "intermediate"
- **Sandbox Mode Dimension Sliders**: Users can adjust span length (12-72") and pier height (2-14") with sliders in sandbox mode, enabling tall narrow bridges
- **⅛ Stick for Cross-Bracing**: New smallest stick (1.5 inches) that only allows horizontal/vertical positions
- **Free Rotation for All Sticks**: Removed grid snapping during rotation so all stick sizes including quarter can rotate freely
- **Assemblage Movement**: Connected structures can be moved by grabbing any section until glued to a pier
- **Progressive Loading Test Animation**: New test mechanism shows visual weight loading with 4 stages (50%, 90%, Near Limit, Maximum), each showing PASS/FAIL before bridge fails
- **Pre-calculated Failure Load**: Bridge strength is computed in advance using coarse step + binary search refinement
- **Pier Rendering Fix**: Each pier now displays as a single solid structure with 3 contact points on top (previously showed 3 separate legs)
- **Bridge Connectivity Fix**: Connecting to ONE support per pier is now sufficient (previously required connecting to ALL supports)
- **Glue Merge Fix**: Gluing now properly merges nodes within 35px (matches snap radius) instead of only 5px
- **Multi-Contact Pier System**: Each pier has 3 contact points (left, center, right) for flexible bridge attachment
- **Mid-Stick Joints (75% Strength)**: Users can attach sticks to the middle of other sticks; these joints are shown in orange and have 75% strength due to having only one glue contact point
- **Canvas Panning**: Canvas is 1600px wide with slider controls for horizontal/vertical navigation (replaced pan buttons)
- **Rotate vs Move Interaction**: Grabbing green (unglued) nodes triggers rotation mode around the pivot; grabbing brown stick body triggers movement mode
- **Improved Stick Touch Detection**: Uses point-to-line-segment distance for entire stick length (not just midpoint)
- **Landscape Mode Layout**: In landscape orientation, stick bin shows as sidebar on left side of canvas
- **Touch-Friendly Rotation**: On mobile/touch devices, rotate buttons appear when placing sticks (clockwise/counter-clockwise)
- **Explicit Glue System**: Joints start unglued (green dots). Click a joint to select it, then click Glue to connect (turns white). Click Unglue to disconnect (turns green).
- **Magnetic Snapping**: Endpoints snap to nearby existing nodes (within 40px) for easy connection; if no node nearby, snaps to grid (20px)
- **Angle Snapping**: Sticks auto-align to standard angles (0°, 15°, 30°, 45°, etc.) when within 5° - makes alignment on touch devices much easier
- **Click-to-place mode**: Click a stick in the bin to select it, then click on canvas to place
- **Joint Selection**: Click on any joint (green or white dot) to select it for gluing/ungluing
- **Visual States**: Green = unglued/unconnected, White = glued/connected, Blue ring = selected, Orange = mid-stick joint (75% strength)
- **Short Stick Rendering Fix**: Eighth sticks (1.5") now maintain visibility when rotated by avoiding pixel rounding artifacts
- Rotation: Q/E keys (15° steps) on desktop, two-finger twist on touch
- Double-click to disconnect sticks from connected structures

## iOS/Capacitor Build Notes
The app is optimized for iOS deployment via Xcode/Capacitor:
- **Safe Area Support**: CSS uses env() and constant() fallbacks for notch/status bar padding; TopBar and ActionBar apply safe-left/right classes and inline paddingTop/paddingBottom for iOS safe areas
- **Zoom Controls**: Zoom in (up to 200%) and zoom out (down to 25%) buttons with reset to 100%; canvas uses CSS transform scale with coordinate handlers dividing by zoomLevel
- **Vertical Scroll Controls**: Up/down pan buttons added alongside left/right for vertical canvas navigation
- **Prefab Groups**: Prefabs placed on canvas share a prefabGroupId - all members rotate/move as a rigid unit including connected glued nodes
- **Mid-Stick Joint Splitting**: Intentionally breaks prefab rigidity when a prefab member is split with a mid-stick joint
- **Touch Handling**: Native touch event listeners with `{ passive: false }` allow proper preventDefault on iOS WebView
- **Smart Scroll Detection**: Touch on sticks/nodes prevents scroll for interaction; touch on empty canvas allows panning
- **Dynamic Viewport**: Uses h-[100dvh] and overflow-hidden for proper iOS viewport height without white strip
- **Momentum Scrolling**: -webkit-overflow-scrolling: touch enabled on scroll containers
- **Viewport Meta**: viewport-fit=cover and apple-mobile-web-app meta tags configured in index.html

## Premium/Monetization System
Two-tier monetization with Apple In-App Purchase:

### Free Tier
- First Bridge challenge (beginner)
- Classroom Standard challenge (advanced)
- Basic building features

### Premium Tier ($4.99 one-time)
- **Prefab Shapes**: Available for all builds (except advanced mode)
- **Sandbox Mode**: Unlimited sticks, custom span/pier dimensions
- **Long Span Challenge**: 72" intermediate difficulty

### Implementation
- `premiumStore.ts`: Zustand store for premium status with localStorage persistence
- **Apple StoreKit Integration**: Uses `@capgo/native-purchases` Capacitor plugin for real iOS In-App Purchases
- Product ID: `PopsicleBridgePro_Lifetime` (non-consumable, one-time purchase)
- Product Type: `INAPP` (not subscription)
- Features:
  - `isBillingSupported()` check on app launch
  - Dynamic product price fetching from App Store
  - Transaction listener for iOS StoreKit 2
  - Proper error handling for user cancellation, network issues, etc.
- Upgrade prompts appear when trying to access locked features
- Restore Purchases option available in About page and upgrade modal

### Premium UI Locations
- LaunchScreen: Upgrade button (for free users) or Premium badge (for paid users)
- ChallengeSelection: Locked badge on Sandbox and Long Span with upgrade prompt
- About page: Premium section with upgrade/restore buttons
- Builder: Prefab panel only visible for premium users (except advanced mode)
- Builder: Free users see locked prefab promo panel with upgrade button
- ChallengeSelection: Scrollable screen with overflow-auto

### Reviewer Unlock Code
- Click the lock icon 5 times quickly on any upgrade prompt to reveal the code input
- Enter code "12345" to unlock PopsicleBridge Pro for testing/review purposes

## Known Issues (Resolved)

### Coordinate System Fix (Jan 24) - RESOLVED
**Status:** Fixed and verified

**Resolution:**
The coordinate system was actually working correctly. Debug visualization confirmed that click positions map correctly to canvas coordinates. All core functionality verified:
- Stick placement works correctly
- Joint selection works (clicking joints enables Glue button)
- Magnetic snapping works (sticks share nodes when placed near each other)
- Unlock code feature works (5 clicks on lock + code "12345")

**Implementation Notes:**
- Canvas uses (clientX - rect.left) / zoomLevel for coordinate calculation
- getBoundingClientRect() correctly accounts for scroll container offset
- Joint selection uses 40px radius for touch-friendly detection
- Member selection uses 18px point-to-line-segment distance
