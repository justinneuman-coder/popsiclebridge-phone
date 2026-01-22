export type StickLength = 'full' | 'threeQuarter' | 'half' | 'quarter' | 'eighth';
export type SupportType = 'pin' | 'roller';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'sandbox';
export type FailureMode = 'tension' | 'buckling' | 'instability';

export interface Node {
  id: string;
  x: number;
  y: number;
  isSupport: boolean;
  supportType: SupportType | null;
  isGlued: boolean;
  isMidStickJoint?: boolean; // Joint created by connecting to middle of another stick (50% strength)
}

export interface Member {
  id: string;
  nodeA: string;
  nodeB: string;
  length: StickLength;
  physicalLength: number;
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
    id: 'classroom-standard',
    name: 'Classroom Standard',
    description: 'The classic classroom challenge. Balance strength and efficiency.',
    spanDistance: 54,
    inventory: { full: 40, threeQuarter: 25, half: 20, quarter: 15, eighth: 30 },
    benchmarkScore: 750,
    difficulty: 'intermediate',
  },
  {
    id: 'long-span',
    name: 'Long Span Challenge',
    description: 'Push your engineering skills with this demanding long-span bridge.',
    spanDistance: 72,
    inventory: { full: 60, threeQuarter: 35, half: 30, quarter: 20, eighth: 40 },
    benchmarkScore: 600,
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
