export type StickLength = 'full' | 'threeQuarter' | 'half' | 'quarter' | 'eighth';
export type SupportType = 'pin' | 'roller';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'sandbox';
export type FailureMode = 'tension' | 'buckling' | 'instability';
export type PrefabShapeId = 'triangle' | 'squareX' | 'warren' | 'pratt' | 'ibeam';

// Prefab shape definition - relative coordinates for nodes and member connections
export interface PrefabShape {
  id: PrefabShapeId;
  name: string;
  description: string;
  stickCount: number;
  // Nodes are defined as relative grid positions (will be scaled by GRID_UNIT)
  nodes: { x: number; y: number }[];
  // Members connect node indices and specify which stick length to use
  members: { from: number; to: number; length: StickLength }[];
  // Bounding box for thumbnail rendering (in grid units)
  width: number;
  height: number;
}

export interface Node {
  id: string;
  x: number;
  y: number;
  isSupport: boolean;
  supportType: SupportType | null;
  isGlued: boolean;
  isMidStickJoint?: boolean; // Joint created by connecting to middle of another stick (75% strength)
}

export interface Member {
  id: string;
  nodeA: string;
  nodeB: string;
  length: StickLength;
  physicalLength: number;
  prefabGroupId?: string; // If set, this member is part of a prefab and should move/rotate with the group
}

export interface Inventory {
  full: number;
  threeQuarter: number;
  half: number;
  quarter: number;
  eighth: number;
}

export interface Project {
  id: string;
  name: string;
  challengeId: string;
  createdAt: number;
  updatedAt: number;
  nodes: Node[];
  members: Member[];
  inventory: Inventory;
  bestLoad: number;
  bestScore: number;
}

export interface Challenge {
  id: string;
  name: string;
  description: string;
  spanDistance: number;
  inventory: Inventory;
  benchmarkScore: number;
  difficulty: Difficulty;
}

export interface FailureResult {
  mode: FailureMode;
  failedMemberId?: string;
  failedNodeId?: string;
  maxLoad: number;
  explanation: string;
  suggestion: string;
}

export interface ProjectState {
  nodes: Node[];
  members: Member[];
  inventory: Inventory;
}

export interface TestState {
  isTestMode: boolean;
  currentLoad: number;
  memberStresses: Map<string, number>;
  nodeDisplacements: Map<string, { dx: number; dy: number }>;
  failureResult: FailureResult | null;
}

export const STICK_LENGTHS: Record<StickLength, number> = {
  full: 12,
  threeQuarter: 9,
  half: 6,
  quarter: 3,
  eighth: 1.5,
};

// Eighth sticks can only be placed horizontally or vertically (for cross-bracing)
export const RESTRICTED_ROTATION_STICKS: StickLength[] = ['eighth'];

export const STICK_DISPLAY_NAMES: Record<StickLength, string> = {
  full: 'Full',
  threeQuarter: '¾',
  half: '½',
  quarter: '¼',
  eighth: '⅛',
};

export const PHYSICS_CONSTANTS = {
  STICK_WIDTH: 1,
  STICK_THICKNESS: 0.2,
  AREA: 0.2,
  ELASTIC_MODULUS: 10000,
  TENSION_STRENGTH: 100,
  BUCKLING_CONSTANT: 5000,
  GRID_UNIT: 20,
  SNAP_RADIUS: 35,
  LOAD_INCREMENT: 2,
  DEFORMATION_SCALE: 8,
};

export const CHALLENGES: Challenge[] = [
  {
    id: 'first-bridge',
    name: 'First Bridge',
    description: 'Perfect for beginners. Build your first bridge with plenty of sticks to experiment.',
    spanDistance: 36,
    inventory: { full: 25, threeQuarter: 15, half: 15, quarter: 10, eighth: 20 },
    benchmarkScore: 500,
    difficulty: 'beginner',
  },
  {
    id: 'long-span',
    name: 'Long Span Challenge',
    description: 'Push your engineering skills with this demanding long-span bridge.',
    spanDistance: 72,
    inventory: { full: 60, threeQuarter: 35, half: 30, quarter: 20, eighth: 40 },
    benchmarkScore: 600,
    difficulty: 'intermediate',
  },
  {
    id: 'classroom-standard',
    name: 'Classroom Standard',
    description: 'The classic classroom challenge. No prefab shapes - build from scratch.',
    spanDistance: 54,
    inventory: { full: 40, threeQuarter: 25, half: 20, quarter: 15, eighth: 30 },
    benchmarkScore: 750,
    difficulty: 'advanced',
  },
  {
    id: 'sandbox',
    name: 'Sandbox Mode',
    description: 'No limits. Experiment freely with unlimited sticks and custom span.',
    spanDistance: 48,
    inventory: { full: 999, threeQuarter: 999, half: 999, quarter: 999, eighth: 999 },
    benchmarkScore: 0,
    difficulty: 'sandbox',
  },
];

// Prefab shapes for helping beginners build efficient structures
// All dimensions are in grid units (1 grid unit = 20px = ~1 inch)
export const PREFAB_SHAPES: PrefabShape[] = [
  {
    id: 'triangle',
    name: 'Triangle',
    description: 'The fundamental rigid unit - the strongest shape in engineering',
    stickCount: 3,
    nodes: [
      { x: 0, y: 3 },    // Bottom left
      { x: 6, y: 3 },    // Bottom right
      { x: 3, y: 0 },    // Top center
    ],
    members: [
      { from: 0, to: 1, length: 'half' },      // Bottom
      { from: 0, to: 2, length: 'quarter' },   // Left diagonal
      { from: 1, to: 2, length: 'quarter' },   // Right diagonal
    ],
    width: 6,
    height: 3,
  },
  {
    id: 'squareX',
    name: 'Square + X',
    description: 'Shows how to stabilize a weak square shape with diagonal bracing',
    stickCount: 6,
    nodes: [
      { x: 0, y: 0 },    // Top left
      { x: 6, y: 0 },    // Top right
      { x: 6, y: 6 },    // Bottom right
      { x: 0, y: 6 },    // Bottom left
    ],
    members: [
      { from: 0, to: 1, length: 'half' },      // Top
      { from: 1, to: 2, length: 'half' },      // Right
      { from: 2, to: 3, length: 'half' },      // Bottom
      { from: 3, to: 0, length: 'half' },      // Left
      { from: 0, to: 2, length: 'threeQuarter' }, // Diagonal 1
      { from: 1, to: 3, length: 'threeQuarter' }, // Diagonal 2
    ],
    width: 6,
    height: 6,
  },
  {
    id: 'warren',
    name: 'Warren Truss',
    description: 'Alternating triangles - the classic efficient pattern used in real bridges',
    stickCount: 7,
    nodes: [
      { x: 0, y: 3 },    // Bottom left
      { x: 6, y: 3 },    // Bottom middle
      { x: 12, y: 3 },   // Bottom right
      { x: 3, y: 0 },    // Top left
      { x: 9, y: 0 },    // Top right
    ],
    members: [
      { from: 0, to: 1, length: 'half' },      // Bottom left
      { from: 1, to: 2, length: 'half' },      // Bottom right
      { from: 3, to: 4, length: 'half' },      // Top
      { from: 0, to: 3, length: 'quarter' },   // Left diagonal
      { from: 3, to: 1, length: 'quarter' },   // Inner left diagonal
      { from: 1, to: 4, length: 'quarter' },   // Inner right diagonal
      { from: 4, to: 2, length: 'quarter' },   // Right diagonal
    ],
    width: 12,
    height: 3,
  },
  {
    id: 'pratt',
    name: 'Pratt Truss',
    description: 'Verticals plus diagonals - good for teaching compression vs tension paths',
    stickCount: 9,
    nodes: [
      { x: 0, y: 3 },    // Bottom left
      { x: 6, y: 3 },    // Bottom middle
      { x: 12, y: 3 },   // Bottom right
      { x: 0, y: 0 },    // Top left
      { x: 6, y: 0 },    // Top middle
      { x: 12, y: 0 },   // Top right
    ],
    members: [
      { from: 0, to: 1, length: 'half' },      // Bottom left
      { from: 1, to: 2, length: 'half' },      // Bottom right
      { from: 3, to: 4, length: 'half' },      // Top left
      { from: 4, to: 5, length: 'half' },      // Top right
      { from: 0, to: 3, length: 'quarter' },   // Left vertical
      { from: 1, to: 4, length: 'quarter' },   // Middle vertical
      { from: 2, to: 5, length: 'quarter' },   // Right vertical
      { from: 0, to: 4, length: 'half' },      // Left diagonal
      { from: 4, to: 2, length: 'half' },      // Right diagonal
    ],
    width: 12,
    height: 3,
  },
  {
    id: 'ibeam',
    name: 'I-Beam',
    description: 'Parallel chords with spacers - the intuitive beam shape',
    stickCount: 6,
    nodes: [
      { x: 0, y: 0 },    // Top left
      { x: 6, y: 0 },    // Top middle
      { x: 12, y: 0 },   // Top right
      { x: 0, y: 3 },    // Bottom left
      { x: 6, y: 3 },    // Bottom middle
      { x: 12, y: 3 },   // Bottom right
    ],
    members: [
      { from: 0, to: 1, length: 'half' },      // Top left
      { from: 1, to: 2, length: 'half' },      // Top right
      { from: 3, to: 4, length: 'half' },      // Bottom left
      { from: 4, to: 5, length: 'half' },      // Bottom right
      { from: 0, to: 3, length: 'quarter' },   // Left vertical
      { from: 2, to: 5, length: 'quarter' },   // Right vertical
    ],
    width: 12,
    height: 3,
  },
];
