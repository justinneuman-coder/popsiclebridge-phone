import { Node, Member, FailureResult, FailureMode, PHYSICS_CONSTANTS, STICK_LENGTHS } from './types';

interface PhysicsResult {
  displacements: Map<string, { dx: number; dy: number }>;
  memberStresses: Map<string, number>;
  failedMember: { id: string; mode: FailureMode } | null;
  isUnstable: boolean;
}

function gaussianElimination(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const augmented = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[maxRow][col])) {
        maxRow = row;
      }
    }
    [augmented[col], augmented[maxRow]] = [augmented[maxRow], augmented[col]];

    if (Math.abs(augmented[col][col]) < 1e-10) {
      return null;
    }

    for (let row = col + 1; row < n; row++) {
      const factor = augmented[row][col] / augmented[col][col];
      for (let j = col; j <= n; j++) {
        augmented[row][j] -= factor * augmented[col][j];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = augmented[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= augmented[i][j] * x[j];
    }
    x[i] = sum / augmented[i][i];
  }

  return x;
}

export function solveStructure(
  nodes: Node[],
  members: Member[],
  load: number
): PhysicsResult {
  const result: PhysicsResult = {
    displacements: new Map(),
    memberStresses: new Map(),
    failedMember: null,
    isUnstable: false,
  };

  if (nodes.length === 0 || members.length === 0) {
    return result;
  }

  const usedNodeIds = new Set<string>();
  members.forEach((m) => {
    usedNodeIds.add(m.nodeA);
    usedNodeIds.add(m.nodeB);
  });

  const activeNodes = nodes.filter((n) => usedNodeIds.has(n.id) || n.isSupport);

  const nodeIndexMap = new Map<string, number>();
  activeNodes.forEach((node, index) => {
    nodeIndexMap.set(node.id, index);
  });

  const n = activeNodes.length;
  const dof = n * 2;

  if (n === 0) {
    return result;
  }

  const K = Array.from({ length: dof }, () => Array(dof).fill(0));
  const F = Array(dof).fill(0);

  const { ELASTIC_MODULUS, AREA, GRID_UNIT } = PHYSICS_CONSTANTS;

  for (const member of members) {
    const nodeA = nodes.find((n) => n.id === member.nodeA);
    const nodeB = nodes.find((n) => n.id === member.nodeB);
    if (!nodeA || !nodeB) continue;

    const dx = nodeB.x - nodeA.x;
    const dy = nodeB.y - nodeA.y;
    const L = Math.sqrt(dx * dx + dy * dy) / GRID_UNIT;

    if (L < 0.01) continue;

    const c = dx / (L * GRID_UNIT);
    const s = dy / (L * GRID_UNIT);
    const k = (ELASTIC_MODULUS * AREA) / L;

    const localK = [
      [k * c * c, k * c * s, -k * c * c, -k * c * s],
      [k * c * s, k * s * s, -k * c * s, -k * s * s],
      [-k * c * c, -k * c * s, k * c * c, k * c * s],
      [-k * c * s, -k * s * s, k * c * s, k * s * s],
    ];

    const iA = nodeIndexMap.get(member.nodeA)!;
    const iB = nodeIndexMap.get(member.nodeB)!;
    const dofs = [iA * 2, iA * 2 + 1, iB * 2, iB * 2 + 1];

    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        K[dofs[i]][dofs[j]] += localK[i][j];
      }
    }
  }

  let midX = 0;
  const supportNodes = activeNodes.filter((n) => n.isSupport);
  if (supportNodes.length >= 2) {
    midX = (supportNodes[0].x + supportNodes[1].x) / 2;
  }

  let loadNodeIndex = -1;
  let minDistToMid = Infinity;
  activeNodes.forEach((node, index) => {
    if (!node.isSupport) {
      const dist = Math.abs(node.x - midX);
      if (dist < minDistToMid) {
        minDistToMid = dist;
        loadNodeIndex = index;
      }
    }
  });

  if (loadNodeIndex < 0) {
    supportNodes.forEach((node) => {
      const dist = Math.abs(node.x - midX);
      if (dist < minDistToMid) {
        minDistToMid = dist;
        const index = activeNodes.findIndex((n) => n.id === node.id);
        if (index >= 0) loadNodeIndex = index;
      }
    });
  }

  if (loadNodeIndex >= 0) {
    F[loadNodeIndex * 2 + 1] = load;
  } else {
    result.isUnstable = true;
    return result;
  }

  const fixedDOFs: number[] = [];
  activeNodes.forEach((node, index) => {
    if (node.isSupport) {
      if (node.supportType === 'pin') {
        fixedDOFs.push(index * 2);
        fixedDOFs.push(index * 2 + 1);
      } else if (node.supportType === 'roller') {
        fixedDOFs.push(index * 2 + 1);
      }
    }
  });

  const freeDOFs: number[] = [];
  for (let i = 0; i < dof; i++) {
    if (!fixedDOFs.includes(i)) {
      freeDOFs.push(i);
    }
  }

  if (freeDOFs.length === 0) {
    return result;
  }

  const Kff = freeDOFs.map((i) => freeDOFs.map((j) => K[i][j]));
  const Ff = freeDOFs.map((i) => F[i]);

  const uf = gaussianElimination(Kff, Ff);

  if (!uf) {
    result.isUnstable = true;
    return result;
  }

  const u = Array(dof).fill(0);
  freeDOFs.forEach((dofIndex, i) => {
    u[dofIndex] = uf[i];
  });

  activeNodes.forEach((node, index) => {
    result.displacements.set(node.id, {
      dx: u[index * 2],
      dy: u[index * 2 + 1],
    });
  });

  const { TENSION_STRENGTH, BUCKLING_CONSTANT } = PHYSICS_CONSTANTS;

  for (const member of members) {
    const nodeA = activeNodes.find((n) => n.id === member.nodeA);
    const nodeB = activeNodes.find((n) => n.id === member.nodeB);
    if (!nodeA || !nodeB) continue;

    const iA = nodeIndexMap.get(member.nodeA);
    const iB = nodeIndexMap.get(member.nodeB);
    if (iA === undefined || iB === undefined) continue;

    const dx = nodeB.x - nodeA.x;
    const dy = nodeB.y - nodeA.y;
    const L = Math.sqrt(dx * dx + dy * dy) / GRID_UNIT;

    if (L < 0.01) continue;

    const c = dx / (L * GRID_UNIT);
    const s = dy / (L * GRID_UNIT);

    const uA = u[iA * 2];
    const vA = u[iA * 2 + 1];
    const uB = u[iB * 2];
    const vB = u[iB * 2 + 1];

    const elongation = c * (uB - uA) + s * (vB - vA);
    const axialForce = (ELASTIC_MODULUS * AREA / L) * elongation;

    let capacity: number;
    let mode: FailureMode;

    if (axialForce > 0) {
      capacity = TENSION_STRENGTH;
      mode = 'tension';
    } else {
      const physicalLength = STICK_LENGTHS[member.length];
      capacity = BUCKLING_CONSTANT / (physicalLength * physicalLength);
      mode = 'buckling';
    }

    // Apply 25% strength reduction if either endpoint is a mid-stick joint
    // (Changed from 50% - was too harsh and made trusses weaker than flat spans)
    if (nodeA.isMidStickJoint || nodeB.isMidStickJoint) {
      capacity *= 0.75;
    }

    const utilization = Math.abs(axialForce) / capacity;
    result.memberStresses.set(member.id, utilization);

    if (utilization > 1.0 && !result.failedMember) {
      result.failedMember = { id: member.id, mode };
    }
  }

  return result;
}

export function getFailureExplanation(mode: FailureMode): { explanation: string; suggestion: string } {
  switch (mode) {
    case 'tension':
      return {
        explanation: "This stick snapped under tension—it was being pulled apart. The fibers gave way because the load exceeded what the wood could hold.",
        suggestion: "Add a parallel stick to share the load, or use a thicker member configuration.",
      };
    case 'buckling':
      return {
        explanation: "This stick buckled under compression—it bent sideways instead of crushing straight. Long thin sticks buckle more easily than short ones.",
        suggestion: "Use a shorter stick, or add a diagonal to brace it at the midpoint.",
      };
    case 'instability':
      return {
        explanation: "The bridge collapsed because it wasn't stable—it could move without any load. Every structure needs triangles to be rigid.",
        suggestion: "Add diagonal bracing to turn rectangles into triangles.",
      };
  }
}

export function validateBridgeConnectivity(nodes: Node[], members: Member[]): boolean {
  if (members.length === 0) return false;

  const supportNodes = nodes.filter((n) => n.isSupport);
  if (supportNodes.length < 2) return false;

  // Group supports by pier (nodes with similar x are on the same pier)
  // Sort by x to identify left and right piers
  const sortedSupports = [...supportNodes].sort((a, b) => a.x - b.x);
  const midX = (sortedSupports[0].x + sortedSupports[sortedSupports.length - 1].x) / 2;
  
  const leftPierSupports = supportNodes.filter(n => n.x < midX);
  const rightPierSupports = supportNodes.filter(n => n.x >= midX);
  
  if (leftPierSupports.length === 0 || rightPierSupports.length === 0) return false;

  const adjacency = new Map<string, Set<string>>();
  nodes.forEach((n) => adjacency.set(n.id, new Set()));

  members.forEach((m) => {
    adjacency.get(m.nodeA)?.add(m.nodeB);
    adjacency.get(m.nodeB)?.add(m.nodeA);
  });

  // Also add virtual connections between nodes near supports and the supports themselves
  const PROXIMITY_THRESHOLD = PHYSICS_CONSTANTS.SNAP_RADIUS;
  for (const support of supportNodes) {
    for (const node of nodes) {
      if (node.id === support.id) continue;
      const dist = Math.sqrt((node.x - support.x) ** 2 + (node.y - support.y) ** 2);
      if (dist < PROXIMITY_THRESHOLD) {
        adjacency.get(support.id)?.add(node.id);
        adjacency.get(node.id)?.add(support.id);
      }
    }
  }

  // Start BFS from any support on the left pier that has connections
  let startNode: Node | null = null;
  for (const support of leftPierSupports) {
    const neighbors = adjacency.get(support.id);
    if (neighbors && neighbors.size > 0) {
      startNode = support;
      break;
    }
  }
  
  if (!startNode) return false; // No left support is connected to anything

  const visited = new Set<string>();
  const queue = [startNode.id];
  visited.add(startNode.id);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adjacency.get(current) || new Set();
    Array.from(neighbors).forEach((neighbor) => {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    });
  }

  // Check if at least one support from the right pier is reachable
  return rightPierSupports.some((n) => visited.has(n.id));
}

export interface FailureLoadResult {
  failureLoad: number;
  failureMode: FailureMode;
  failedMemberId?: string;
  isUnstable: boolean;
}

export function computeFailureLoad(
  nodes: Node[],
  members: Member[],
  maxLoad: number = 500
): FailureLoadResult {
  const coarseStep = PHYSICS_CONSTANTS.LOAD_INCREMENT * 5;
  let load = 0;
  let lastGoodLoad = 0;
  
  while (load <= maxLoad) {
    const result = solveStructure(nodes, members, load);
    
    if (result.isUnstable) {
      return {
        failureLoad: Math.max(load, coarseStep),
        failureMode: 'instability',
        isUnstable: true,
      };
    }
    
    if (result.failedMember) {
      const refinedResult = binarySearchFailure(nodes, members, lastGoodLoad, load);
      return refinedResult;
    }
    
    lastGoodLoad = load;
    load += coarseStep;
  }
  
  return {
    failureLoad: maxLoad,
    failureMode: 'tension',
    isUnstable: false,
  };
}

function binarySearchFailure(
  nodes: Node[],
  members: Member[],
  lowLoad: number,
  highLoad: number
): FailureLoadResult {
  const precision = PHYSICS_CONSTANTS.LOAD_INCREMENT / 2;
  let failureResult: FailureLoadResult = {
    failureLoad: highLoad,
    failureMode: 'tension',
    isUnstable: false,
  };
  
  while (highLoad - lowLoad > precision) {
    const midLoad = (lowLoad + highLoad) / 2;
    const result = solveStructure(nodes, members, midLoad);
    
    if (result.isUnstable) {
      return {
        failureLoad: midLoad,
        failureMode: 'instability',
        isUnstable: true,
      };
    }
    
    if (result.failedMember) {
      failureResult = {
        failureLoad: midLoad,
        failureMode: result.failedMember.mode,
        failedMemberId: result.failedMember.id,
        isUnstable: false,
      };
      highLoad = midLoad;
    } else {
      lowLoad = midLoad;
    }
  }
  
  return failureResult;
}
