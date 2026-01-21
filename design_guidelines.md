# PopsicleBridge Design Guidelines

## Design Approach

**Reference-Based Approach**: Drawing from Linear's precision + Apple's tactile interfaces + Figma's canvas-centric workflow. This is a tools-focused application where precision, clarity, and focused interaction are paramount.

## Core Design Principles

1. **Workshop Authenticity**: Evoke the feeling of a physical engineering workspace—tactile, precise, grounded
2. **Clarity Under Pressure**: UI must remain readable during physics simulation and failure states
3. **Touch-First Precision**: Large tap targets, clear visual feedback, gesture-friendly interactions
4. **Data Transparency**: Physics behavior should be visually obvious, not mysterious

---

## Typography

**Font Stack**: 
- Primary: 'Inter' (via Google Fonts) - UI text, labels, numbers
- Monospace: 'JetBrains Mono' - technical readouts, load values, coordinates

**Scale**:
- Display (Challenge titles, launch screen): text-4xl (36px), font-bold
- Headings (Screen titles): text-2xl (24px), font-semibold
- Body (Instructions, labels): text-base (16px), font-medium
- Small (Counts, metadata): text-sm (14px), font-normal
- Technical (Load values, stats): text-lg (18px), font-mono, font-semibold

---

## Layout System

**Spacing Primitives**: Tailwind units of **2, 4, 8, 12, 16**
- Component padding: p-4 (mobile), p-8 (desktop)
- Section gaps: gap-4 (dense), gap-8 (standard), gap-12 (loose)
- Touch targets: minimum h-12 w-12 (48px)
- Canvas margins: m-2 (mobile), m-4 (desktop)

**Grid System**:
- Canvas workspace: CSS Grid with defined areas
- Stick bin: flex with gap-2, wraps on narrow viewports
- Challenge cards: grid-cols-1 md:grid-cols-2 lg:grid-cols-3

---

## Component Library

### Core UI Elements

**Buttons**:
- Primary CTA: Large pill-shaped (rounded-full), min-h-14, px-8, font-semibold, subtle inner shadow for depth
- Secondary: Ghost style with border-2, min-h-12, px-6
- Tool buttons: Square (w-12 h-12), icon-only, subtle hover lift
- Stick bin items: Rounded-lg cards, drag handles, visual stack representation

**Cards** (Challenge selection):
- Rounded-xl, border-2, backdrop-blur effect
- Inner padding: p-6
- Difficulty badge: Small pill in top-right (px-3 py-1, rounded-full, text-xs)
- Hover state: Subtle scale-105 transform

**Input Fields** (Sandbox mode):
- Span distance input: Clean underline style, text-center, font-mono
- Overlap sliders: Track with notches at 0.25 intervals, chunky thumb (w-6 h-6)

### Navigation

**Top Bar** (Build screen):
- Fixed height: h-16
- Flex layout: justify-between items-center
- Left: Challenge name (truncate on mobile)
- Center: Stick count display (badge style)
- Right: Undo/Redo cluster

**Sidebar** (Desktop workshop view):
- Fixed width: w-64
- Tool palette: Vertically stacked icon buttons with labels
- Sticky position during scroll

### Canvas Workspace

**Grid Rendering**:
- Fine grid lines: 1px solid with 15% opacity
- Major grid lines (every 4 units): 1px solid with 30% opacity
- Axis origin marked subtly

**Sticks**:
- Wood grain texture: Repeating SVG pattern overlay with 40% opacity
- Rounded ends: Border radius = stick width / 2
- Stroke width: 2px for selected state, 1px default
- Shadow: Drop-shadow(0 2px 4px rgba(0,0,0,0.15)) for depth

**Glue Joints**:
- Circular blob at connection points
- Size scales with overlap value (r = 4px at 1.0 overlap, r = 2px at 0.3)
- Subtle inner glow when selected

**Supports (Clamps)**:
- Stylized mechanical clamp illustration (SVG)
- Pin support: Cross-hatch pattern fill
- Roller support: Wheel/circle element visible
- Drop shadow beneath to "ground" them

### Data Displays

**Stick Inventory Bins**:
- Isometric stack visualization (CSS transform: rotateX(-15deg))
- Count badge overlaid on top-right
- Depleted state: Grayscale filter + opacity-50

**Load Counter** (During test):
- Fixed position top-center during simulation
- Large font-mono text (text-3xl)
- Animated counting up
- Unit label (lbs/kg) in smaller text

**Stress Visualization Legend**:
- Horizontal gradient bar showing color mapping
- Labels at 0%, 50%, 80%, 100%
- Position: Floating bottom-right with backdrop-blur

### Overlays & Modals

**Failure Report**:
- Full-screen overlay with backdrop-blur-md
- Centered card: max-w-2xl, rounded-2xl, p-8
- Three sections: Failure details, Breakdown chart, Action buttons
- Chart: Simple bar graph showing member utilization
- Dismiss: Large "Build Again" primary button + ghost "Learn More"

**Interstitial** (Pre-test):
- Centered message with animated ellipsis
- Semi-transparent overlay (bg-opacity-80)
- Duration: 1-2 seconds

**Confirmation Dialogs**:
- Compact centered card (max-w-md)
- Two-button footer: Destructive red + neutral gray

---

## Animations

**Principle: Purposeful Motion Only**

Used sparingly:
1. **Stick placement**: 200ms ease-out fade-in on successful drop
2. **Failure animation**: 
   - Break: 300ms custom cubic-bezier for snap effect
   - Collapse: 800ms ease-in with realistic gravity curve
3. **Stress color transitions**: 150ms linear interpolation between states
4. **Button feedback**: 100ms scale on tap (scale-95)
5. **Page transitions**: 200ms fade between screens

Never animate: Grid lines, static labels, canvas pan/zoom

---

## Images

**Launch Screen**:
- Background: Use provided `PopsicleBridge_Workbench_background.png` as full-viewport background
- Position: center center, cover
- Overlay: Dark gradient (from transparent to black-40%) to ensure text readability
- Logo: Centered `Popsiclebridge_wordmark.png`, max-width: 80% viewport
- Button: Positioned below logo with blurred background (backdrop-blur-xl, bg-white/20)

**Challenge Cards**:
- No images needed - rely on clean iconography and typography

**Empty States**:
- Optional: Illustration of a simple truss diagram when canvas is empty
- Style: Line art, minimal, educational

---

## Accessibility

- Touch targets: Minimum 48x48px
- Focus states: 3px outline with 2px offset on all interactive elements
- Color contrast: Ensure 4.5:1 minimum for all text
- Loading states: Skeleton screens during data fetch
- Error states: Inline validation messages with icons
- Screen reader: Aria labels on canvas elements describing structure

---

## Responsive Behavior

**Mobile (<768px)**:
- Single column stack
- Canvas: min-height 60vh
- Stick bin: Horizontal scroll if needed
- Action bar: Full-width sticky bottom

**Desktop (≥768px)**:
- Three-column layout (Tools | Canvas | Info)
- Canvas: Flexible height, min 70vh
- Persistent toolbars
- Keyboard shortcuts enabled (U for undo, R for redo, Delete for remove)