import { create } from 'zustand';
import { 
  Node, 
  Member, 
  Project, 
  ProjectState, 
  TestState, 
  FailureResult,
  StickLength,
  STICK_LENGTHS,
  Inventory,
  PHYSICS_CONSTANTS,
  RESTRICTED_ROTATION_STICKS
} from './types';
import { saveProject, getProject, getChallenge, generateId } from './storage';

interface BridgeStore {
  project: Project | null;
  history: ProjectState[];
  historyIndex: number;
  testState: TestState;
  selectedMemberId: string | null;
  selectedNodeId: string | null;

  loadProject: (projectId: string) => void;
  setProject: (project: Project) => void;
  
  addNode: (x: number, y: number, isSupport?: boolean, supportType?: 'pin' | 'roller' | null) => Node;
  findNode: (x: number, y: number, threshold?: number) => Node | undefined;
  findMemberAtPoint: (x: number, y: number, threshold?: number) => { member: Member; projX: number; projY: number; t: number } | undefined;
  createMidStickJoint: (memberId: string, x: number, y: number) => Node | null;
  getOrCreateNode: (x: number, y: number) => Node;
  
  addMember: (nodeAId: string, nodeBId: string, length: StickLength, prefabGroupId?: string) => Member | null;
  removeMember: (memberId: string) => void;
  
  canPlaceStick: (length: StickLength) => boolean;
  decrementInventory: (length: StickLength) => void;
  incrementInventory: (length: StickLength) => void;
  
  clearBridge: () => void;
  resetAllNodes: () => void;
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;
  
  setSelectedMember: (memberId: string | null) => void;
  setSelectedNode: (nodeId: string | null) => void;
  glueNode: (nodeId: string) => void;
  unglueNode: (nodeId: string) => void;
  rotateMember: (memberId: string, deltaAngle: number) => void;
  getConnectedNodes: (memberId: string) => Set<string>;
  moveStructure: (memberId: string, deltaX: number, deltaY: number) => void;
  disconnectMember: (memberId: string) => void;
  
  startTest: () => void;
  stopTest: () => void;
  updateTestState: (load: number, stresses: Map<string, number>, displacements: Map<string, { dx: number; dy: number }>) => void;
  setFailureResult: (result: FailureResult | null) => void;
  updateBestScore: (score: number, load: number) => void;
  
  save: () => void;
}

const createInitialTestState = (): TestState => ({
  isTestMode: false,
  currentLoad: 0,
  memberStresses: new Map(),
  nodeDisplacements: new Map(),
  failureResult: null,
});

export const useBridgeStore = create<BridgeStore>((set, get) => ({
  project: null,
  history: [],
  historyIndex: -1,
  testState: createInitialTestState(),
  selectedMemberId: null,
  selectedNodeId: null,

  loadProject: (projectId: string) => {
    const project = getProject(projectId);
    if (project) {
      set({ 
        project, 
        history: [], 
        historyIndex: -1,
        testState: createInitialTestState(),
        selectedMemberId: null,
        selectedNodeId: null,
      });
      get().pushHistory();
    }
  },

  setProject: (project: Project) => {
    set({ project });
  },

  addNode: (x: number, y: number, isSupport = false, supportType = null) => {
    const { project } = get();
    if (!project) throw new Error('No project loaded');

    const node: Node = {
      id: generateId(),
      x,
      y,
      isSupport,
      supportType,
      isGlued: isSupport, // Supports are always glued
    };

    set({
      project: {
        ...project,
        nodes: [...project.nodes, node],
      },
    });

    return node;
  },

  findNode: (x: number, y: number, threshold = 5) => {
    const { project } = get();
    if (!project) return undefined;

    return project.nodes.find(
      (n) => Math.abs(n.x - x) < threshold && Math.abs(n.y - y) < threshold
    );
  },

  // Find if a point is on the middle of a member (not at endpoints)
  findMemberAtPoint: (x: number, y: number, threshold = 15) => {
    const { project } = get();
    if (!project) return undefined;

    for (const member of project.members) {
      const nodeA = project.nodes.find(n => n.id === member.nodeA);
      const nodeB = project.nodes.find(n => n.id === member.nodeB);
      if (!nodeA || !nodeB) continue;

      // Skip if point is near either endpoint
      const distToA = Math.sqrt((x - nodeA.x) ** 2 + (y - nodeA.y) ** 2);
      const distToB = Math.sqrt((x - nodeB.x) ** 2 + (y - nodeB.y) ** 2);
      if (distToA < threshold * 2 || distToB < threshold * 2) continue;

      // Calculate distance from point to line segment
      const dx = nodeB.x - nodeA.x;
      const dy = nodeB.y - nodeA.y;
      const lengthSq = dx * dx + dy * dy;
      if (lengthSq === 0) continue;

      // Project point onto line, clamped to segment
      const t = Math.max(0.1, Math.min(0.9, ((x - nodeA.x) * dx + (y - nodeA.y) * dy) / lengthSq));
      const projX = nodeA.x + t * dx;
      const projY = nodeA.y + t * dy;
      
      const dist = Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
      if (dist < threshold) {
        return { member, projX, projY, t };
      }
    }
    return undefined;
  },

  // Create a mid-stick joint by splitting a member at a point
  createMidStickJoint: (memberId: string, x: number, y: number) => {
    const { project, pushHistory } = get();
    if (!project) return null;

    const member = project.members.find(m => m.id === memberId);
    if (!member) return null;

    const nodeA = project.nodes.find(n => n.id === member.nodeA);
    const nodeB = project.nodes.find(n => n.id === member.nodeB);
    if (!nodeA || !nodeB) return null;

    pushHistory();

    // Create new mid-stick joint node
    const midNode: Node = {
      id: generateId(),
      x,
      y,
      isSupport: false,
      supportType: null,
      isGlued: true, // Mid-stick joints are always glued
      isMidStickJoint: true, // Mark as 75% strength joint
    };

    // Calculate the proportions for splitting the stick
    const totalLength = Math.sqrt((nodeB.x - nodeA.x) ** 2 + (nodeB.y - nodeA.y) ** 2);
    const distToA = Math.sqrt((x - nodeA.x) ** 2 + (y - nodeA.y) ** 2);
    const distToB = Math.sqrt((x - nodeB.x) ** 2 + (y - nodeB.y) ** 2);

    // Determine appropriate stick lengths for the split
    const originalLength = member.length;
    
    // Remove original member
    const newMembers = project.members.filter(m => m.id !== memberId);
    
    // Create two new members (keep same stick type for simplicity - the joint is weaker, not the sticks)
    // Note: Splitting a prefab member breaks the prefab group rigidity (intentional - mid-stick joints modify the structure)
    const member1: Member = {
      id: generateId(),
      nodeA: member.nodeA,
      nodeB: midNode.id,
      length: originalLength,
      physicalLength: distToA,
      // Don't preserve prefabGroupId - splitting breaks the rigid prefab
    };
    
    const member2: Member = {
      id: generateId(),
      nodeA: midNode.id,
      nodeB: member.nodeB,
      length: originalLength,
      physicalLength: distToB,
      // Don't preserve prefabGroupId - splitting breaks the rigid prefab
    };

    set({
      project: {
        ...project,
        nodes: [...project.nodes, midNode],
        members: [...newMembers, member1, member2],
      },
    });

    return midNode;
  },

  getOrCreateNode: (x: number, y: number) => {
    const { project } = get();
    if (!project) return get().addNode(x, y);
    
    // Use larger snap radius for support nodes (50px) to make pier connections easier
    const SUPPORT_SNAP_RADIUS = 50;
    
    // First check for nearby support nodes with larger radius
    const nearbySupport = project.nodes.find(n => 
      n.isSupport && 
      Math.abs(n.x - x) < SUPPORT_SNAP_RADIUS && 
      Math.abs(n.y - y) < SUPPORT_SNAP_RADIUS
    );
    if (nearbySupport) return nearbySupport;
    
    // Then check for regular nodes with normal snap radius
    const existing = get().findNode(x, y, PHYSICS_CONSTANTS.SNAP_RADIUS);
    if (existing) return existing;
    
    return get().addNode(x, y);
  },

  addMember: (nodeAId: string, nodeBId: string, length: StickLength, prefabGroupId?: string) => {
    const { project, canPlaceStick, decrementInventory, pushHistory } = get();
    if (!project) return null;
    
    if (!canPlaceStick(length)) return null;

    if (nodeAId === nodeBId) return null;

    const nodeA = project.nodes.find((n) => n.id === nodeAId);
    const nodeB = project.nodes.find((n) => n.id === nodeBId);
    if (!nodeA || !nodeB) return null;

    const dx = nodeB.x - nodeA.x;
    const dy = nodeB.y - nodeA.y;
    if (Math.sqrt(dx * dx + dy * dy) < 1) return null;

    const existingMember = project.members.find(
      (m) =>
        (m.nodeA === nodeAId && m.nodeB === nodeBId) ||
        (m.nodeA === nodeBId && m.nodeB === nodeAId)
    );
    if (existingMember) return null;

    const member: Member = {
      id: generateId(),
      nodeA: nodeAId,
      nodeB: nodeBId,
      length,
      physicalLength: STICK_LENGTHS[length],
      prefabGroupId,
    };

    set({
      project: {
        ...project,
        members: [...project.members, member],
      },
    });

    decrementInventory(length);
    pushHistory();

    return member;
  },

  removeMember: (memberId: string) => {
    const { project, incrementInventory, pushHistory } = get();
    if (!project) return;

    const member = project.members.find((m) => m.id === memberId);
    if (!member) return;

    const otherMembers = project.members.filter((m) => m.id !== memberId);
    
    const usedNodeIds = new Set<string>();
    otherMembers.forEach((m) => {
      usedNodeIds.add(m.nodeA);
      usedNodeIds.add(m.nodeB);
    });

    const remainingNodes = project.nodes.filter(
      (n) => n.isSupport || usedNodeIds.has(n.id)
    );

    set({
      project: {
        ...project,
        members: otherMembers,
        nodes: remainingNodes,
      },
      selectedMemberId: null,
    });

    incrementInventory(member.length);
    pushHistory();
  },


  canPlaceStick: (length: StickLength) => {
    const { project } = get();
    if (!project) return false;

    const inventoryKey = length === 'threeQuarter' ? 'threeQuarter' : length;
    return project.inventory[inventoryKey] > 0;
  },

  decrementInventory: (length: StickLength) => {
    const { project } = get();
    if (!project) return;

    const key = length as keyof Inventory;
    set({
      project: {
        ...project,
        inventory: {
          ...project.inventory,
          [key]: Math.max(0, project.inventory[key] - 1),
        },
      },
    });
  },

  incrementInventory: (length: StickLength) => {
    const { project } = get();
    if (!project) return;

    const key = length as keyof Inventory;
    set({
      project: {
        ...project,
        inventory: {
          ...project.inventory,
          [key]: project.inventory[key] + 1,
        },
      },
    });
  },

  clearBridge: () => {
    const { project, pushHistory } = get();
    if (!project) return;

    const challenge = getChallenge(project.challengeId);
    if (!challenge) return;

    const supportNodes = project.nodes.filter((n) => n.isSupport);

    set({
      project: {
        ...project,
        nodes: supportNodes,
        members: [],
        inventory: { ...challenge.inventory },
      },
      selectedMemberId: null,
      selectedNodeId: null,
    });

    pushHistory();
  },

  resetAllNodes: () => {
    const { project } = get();
    if (!project) return;

    const challenge = getChallenge(project.challengeId);
    if (!challenge) return;

    // Clear ALL nodes including supports - they will be recreated by the Builder effect
    set({
      project: {
        ...project,
        nodes: [],
        members: [],
        inventory: { ...challenge.inventory },
      },
      selectedMemberId: null,
      selectedNodeId: null,
    });
  },

  undo: () => {
    const { history, historyIndex, project } = get();
    if (historyIndex <= 0 || !project) return;

    const newIndex = historyIndex - 1;
    const state = history[newIndex];

    set({
      project: {
        ...project,
        nodes: state.nodes,
        members: state.members,
        inventory: state.inventory,
      },
      historyIndex: newIndex,
      selectedMemberId: null,
      selectedNodeId: null,
    });
  },

  redo: () => {
    const { history, historyIndex, project } = get();
    if (historyIndex >= history.length - 1 || !project) return;

    const newIndex = historyIndex + 1;
    const state = history[newIndex];

    set({
      project: {
        ...project,
        nodes: state.nodes,
        members: state.members,
        inventory: state.inventory,
      },
      historyIndex: newIndex,
      selectedMemberId: null,
      selectedNodeId: null,
    });
  },

  pushHistory: () => {
    const { project, history, historyIndex } = get();
    if (!project) return;

    const newState: ProjectState = {
      nodes: [...project.nodes],
      members: [...project.members],
      inventory: { ...project.inventory },
    };

    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newState);

    if (newHistory.length > 100) {
      newHistory.shift();
    }

    set({
      history: newHistory,
      historyIndex: newHistory.length - 1,
    });
  },

  setSelectedMember: (memberId: string | null) => {
    set({ selectedMemberId: memberId, selectedNodeId: null });
  },

  setSelectedNode: (nodeId: string | null) => {
    set({ selectedNodeId: nodeId, selectedMemberId: null });
  },

  glueNode: (nodeId: string) => {
    const { project, pushHistory, setSelectedNode } = get();
    if (!project) return;

    const node = project.nodes.find(n => n.id === nodeId);
    if (!node || node.isSupport) return; // Can't change support glue state

    // Use a larger radius for finding supports (50px) vs regular nodes (SNAP_RADIUS = 35px)
    // This makes it easier to connect sticks to pier supports
    const SUPPORT_MERGE_RADIUS = 50;
    
    // First check for nearby support nodes with larger radius
    const nearbySupports = project.nodes.filter(n => 
      n.id !== nodeId && 
      n.isSupport &&
      Math.abs(n.x - node.x) < SUPPORT_MERGE_RADIUS && 
      Math.abs(n.y - node.y) < SUPPORT_MERGE_RADIUS
    );
    
    // Also find non-support nodes at the same position with normal radius
    const nodesAtPosition = project.nodes.filter(n => 
      n.id !== nodeId && 
      !n.isSupport &&
      Math.abs(n.x - node.x) < PHYSICS_CONSTANTS.SNAP_RADIUS && 
      Math.abs(n.y - node.y) < PHYSICS_CONSTANTS.SNAP_RADIUS
    );
    
    // Combine - supports take priority
    const allNearbyNodes = [...nearbySupports, ...nodesAtPosition];

    if (allNearbyNodes.length === 0) {
      // No other nodes to merge with - just mark as glued
      pushHistory();
      set({
        project: {
          ...project,
          nodes: project.nodes.map(n =>
            n.id === nodeId ? { ...n, isGlued: true } : n
          ),
        },
      });
      return;
    }
    
    // Use the closest support if any, otherwise merge with closest regular node
    const supportNode = nearbySupports.length > 0 ? nearbySupports.reduce((closest, n) => {
      const dist = Math.abs(n.x - node.x) + Math.abs(n.y - node.y);
      const closestDist = Math.abs(closest.x - node.x) + Math.abs(closest.y - node.y);
      return dist < closestDist ? n : closest;
    }) : null;
    
    if (supportNode) {
      // Merge the selected node INTO the support (not the other way around)
      pushHistory();
      
      // Update all members to reference the support node instead of the selected node
      const updatedMembers = project.members.map(member => {
        let nodeA = member.nodeA;
        let nodeB = member.nodeB;
        
        if (member.nodeA === nodeId) {
          nodeA = supportNode.id;
        }
        if (member.nodeB === nodeId) {
          nodeB = supportNode.id;
        }
        
        return { ...member, nodeA, nodeB };
      });
      
      // Remove the selected node (keep the support node)
      const updatedNodes = project.nodes.filter(n => n.id !== nodeId);
      
      set({
        project: {
          ...project,
          nodes: updatedNodes,
          members: updatedMembers,
        },
        selectedNodeId: supportNode.id,
      });
      return;
    }

    // Merge all nodes at this position into the selected node (no supports involved)
    pushHistory();
    
    // Get all node IDs that will be merged into the selected node
    const mergeNodeIds = nodesAtPosition.map(n => n.id);
    
    // Update all members to reference the selected node instead of the merged nodes
    const updatedMembers = project.members.map(member => {
      let nodeA = member.nodeA;
      let nodeB = member.nodeB;
      
      if (mergeNodeIds.includes(member.nodeA)) {
        nodeA = nodeId;
      }
      if (mergeNodeIds.includes(member.nodeB)) {
        nodeB = nodeId;
      }
      
      return { ...member, nodeA, nodeB };
    });
    
    // Remove the merged nodes and mark the selected node as glued
    const updatedNodes = project.nodes
      .filter(n => !mergeNodeIds.includes(n.id))
      .map(n => n.id === nodeId ? { ...n, isGlued: true } : n);
    
    set({
      project: {
        ...project,
        nodes: updatedNodes,
        members: updatedMembers,
      },
      selectedNodeId: nodeId,
    });
  },

  unglueNode: (nodeId: string) => {
    const { project, pushHistory } = get();
    if (!project) return;

    const node = project.nodes.find(n => n.id === nodeId);
    if (!node || node.isSupport) return; // Can't unglue supports

    // Find all members connected to this node
    const connectedMembers = project.members.filter(
      m => m.nodeA === nodeId || m.nodeB === nodeId
    );

    // If only one or no members are connected, just mark as unglued
    if (connectedMembers.length <= 1) {
      pushHistory();
      set({
        project: {
          ...project,
          nodes: project.nodes.map(n =>
            n.id === nodeId ? { ...n, isGlued: false } : n
          ),
        },
      });
      return;
    }

    // Split the node: create a new node for each member except the first
    pushHistory();
    
    const newNodes: Node[] = [];
    const updatedMembers = [...project.members];
    
    // Keep the first member attached to the original node, create new nodes for the rest
    for (let i = 1; i < connectedMembers.length; i++) {
      const member = connectedMembers[i];
      const newNode: Node = {
        id: generateId(),
        x: node.x,
        y: node.y,
        isSupport: false,
        supportType: null,
        isGlued: false,
      };
      newNodes.push(newNode);
      
      // Update the member to point to the new node
      const memberIndex = updatedMembers.findIndex(m => m.id === member.id);
      if (memberIndex >= 0) {
        if (updatedMembers[memberIndex].nodeA === nodeId) {
          updatedMembers[memberIndex] = { ...updatedMembers[memberIndex], nodeA: newNode.id };
        } else {
          updatedMembers[memberIndex] = { ...updatedMembers[memberIndex], nodeB: newNode.id };
        }
      }
    }
    
    // Mark the original node as unglued
    const updatedNodes = project.nodes.map(n =>
      n.id === nodeId ? { ...n, isGlued: false } : n
    );
    
    set({
      project: {
        ...project,
        nodes: [...updatedNodes, ...newNodes],
        members: updatedMembers,
      },
      selectedNodeId: null,
    });
  },

  rotateMember: (memberId: string, deltaAngle: number) => {
    const { project, pushHistory, getConnectedNodes } = get();
    if (!project) return;

    const member = project.members.find((m) => m.id === memberId);
    if (!member) return;

    // If this member is part of a prefab group, rotate the entire group
    let membersToRotate: Member[];
    if (member.prefabGroupId) {
      membersToRotate = project.members.filter(m => m.prefabGroupId === member.prefabGroupId);
    } else {
      membersToRotate = [member];
    }
    
    // Get all node IDs for the group
    const groupNodeIds = new Set<string>();
    for (const m of membersToRotate) {
      groupNodeIds.add(m.nodeA);
      groupNodeIds.add(m.nodeB);
    }
    
    // Also add connected glued nodes (for both prefab and non-prefab cases)
    // This ensures consistency with moveStructure behavior
    const connectedNodeIds = getConnectedNodes(memberId);
    connectedNodeIds.forEach(id => groupNodeIds.add(id));
    
    // Check if any node is a support
    const hasSupport = project.nodes.some(n => groupNodeIds.has(n.id) && n.isSupport);
    if (hasSupport) return;

    // Calculate pivot as the center of all nodes in the group
    const groupNodes = project.nodes.filter(n => groupNodeIds.has(n.id));
    if (groupNodes.length === 0) return;
    
    const pivotX = groupNodes.reduce((sum, n) => sum + n.x, 0) / groupNodes.length;
    const pivotY = groupNodes.reduce((sum, n) => sum + n.y, 0) / groupNodes.length;
    
    // For prefab groups, always allow free 360° rotation (no snapping)
    // For individual sticks, apply snapping rules
    let adjustedDelta = deltaAngle;
    
    if (!member.prefabGroupId) {
      // Individual stick rotation logic with snapping
      const nodeA = project.nodes.find((n) => n.id === member.nodeA);
      const nodeB = project.nodes.find((n) => n.id === member.nodeB);
      if (!nodeA || !nodeB) return;
      
      const currentAngle = Math.atan2(nodeB.y - nodeA.y, nodeB.x - nodeA.x);
      let newAngle = currentAngle + deltaAngle;
      
      // Eighth sticks can only be horizontal or vertical
      const isRestrictedStick = RESTRICTED_ROTATION_STICKS.includes(member.length);
      if (isRestrictedStick) {
        const rightAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI];
        let closestAngle = rightAngles[0];
        let minDiff = Infinity;
        for (const angle of rightAngles) {
          const diff = Math.abs(((newAngle - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (diff < minDiff) {
            minDiff = diff;
            closestAngle = angle;
          }
        }
        newAngle = closestAngle;
      } else {
        // Regular sticks snap to cardinal angles when close
        const snapThreshold = Math.PI / 24;
        const cardinalAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI];
        for (const cardinal of cardinalAngles) {
          const diff = Math.abs(((newAngle - cardinal + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (diff < snapThreshold) {
            newAngle = cardinal;
            break;
          }
        }
      }
      
      adjustedDelta = newAngle - currentAngle;
    }

    // Rotate all nodes in the group around the pivot
    const rotatedPositions = new Map<string, { x: number; y: number }>();
    const cos = Math.cos(adjustedDelta);
    const sin = Math.sin(adjustedDelta);
    
    for (const node of groupNodes) {
      const dx = node.x - pivotX;
      const dy = node.y - pivotY;
      const newX = pivotX + dx * cos - dy * sin;
      const newY = pivotY + dx * sin + dy * cos;
      rotatedPositions.set(node.id, { x: Math.round(newX), y: Math.round(newY) });
    }

    const wouldGoNegative = Array.from(rotatedPositions.values()).some(
      pos => pos.x < 0 || pos.y < 0
    );
    if (wouldGoNegative) return;

    set({
      project: {
        ...project,
        nodes: project.nodes.map((n) => {
          const rotated = rotatedPositions.get(n.id);
          if (rotated) {
            return { ...n, x: rotated.x, y: rotated.y };
          }
          return n;
        }),
      },
    });

    pushHistory();
  },

  getConnectedNodes: (memberId: string): Set<string> => {
    const { project } = get();
    if (!project) return new Set();

    const member = project.members.find(m => m.id === memberId);
    if (!member) return new Set();

    // Only follow connections through GLUED nodes
    const visited = new Set<string>();
    const toVisit = [member.nodeA, member.nodeB];

    while (toVisit.length > 0) {
      const nodeId = toVisit.pop()!;
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);

      const node = project.nodes.find(n => n.id === nodeId);
      // If this node is not glued, don't traverse through it to find more members
      // (unless it's an endpoint of the current member being dragged)
      if (!node?.isGlued && nodeId !== member.nodeA && nodeId !== member.nodeB) {
        continue;
      }

      for (const m of project.members) {
        if (m.nodeA === nodeId && !visited.has(m.nodeB)) {
          toVisit.push(m.nodeB);
        }
        if (m.nodeB === nodeId && !visited.has(m.nodeA)) {
          toVisit.push(m.nodeA);
        }
      }
    }

    return visited;
  },

  moveStructure: (memberId: string, deltaX: number, deltaY: number) => {
    const { project, pushHistory, getConnectedNodes } = get();
    if (!project) return;

    const member = project.members.find(m => m.id === memberId);
    if (!member) return;
    
    // Collect all node IDs to move
    const nodeIdsToMove = new Set<string>();
    
    // If member is part of a prefab group, include all nodes from the group
    if (member.prefabGroupId) {
      const groupMembers = project.members.filter(m => m.prefabGroupId === member.prefabGroupId);
      for (const m of groupMembers) {
        nodeIdsToMove.add(m.nodeA);
        nodeIdsToMove.add(m.nodeB);
      }
    }
    
    // Also add connected nodes
    const connectedNodeIds = getConnectedNodes(memberId);
    connectedNodeIds.forEach(id => nodeIdsToMove.add(id));
    
    if (nodeIdsToMove.size === 0) return;

    const hasSupport = project.nodes.some(n => nodeIdsToMove.has(n.id) && n.isSupport);
    if (hasSupport) return;

    const nodesToMove = project.nodes.filter(n => nodeIdsToMove.has(n.id));
    
    // --- ALIGNMENT SNAPPING ---
    // Check if any moving node is close to aligning with a stationary node
    // Pick the NEAREST alignment target, not just the first one found
    const ALIGNMENT_SNAP_THRESHOLD = 15; // Snap if within 15px of alignment
    const stationaryNodes = project.nodes.filter(n => !nodeIdsToMove.has(n.id));
    
    let bestAlignDeltaX = 0;
    let bestAlignDeltaY = 0;
    let minXDiff = ALIGNMENT_SNAP_THRESHOLD + 1;
    let minYDiff = ALIGNMENT_SNAP_THRESHOLD + 1;
    
    for (const movingNode of nodesToMove) {
      const newX = movingNode.x + deltaX;
      const newY = movingNode.y + deltaY;
      
      for (const staticNode of stationaryNodes) {
        // Check horizontal alignment (same Y level) - find nearest
        const yDiff = Math.abs(newY - staticNode.y);
        if (yDiff > 0 && yDiff <= ALIGNMENT_SNAP_THRESHOLD && yDiff < minYDiff) {
          minYDiff = yDiff;
          bestAlignDeltaY = staticNode.y - newY;
        }
        
        // Check vertical alignment (same X level) - find nearest
        const xDiff = Math.abs(newX - staticNode.x);
        if (xDiff > 0 && xDiff <= ALIGNMENT_SNAP_THRESHOLD && xDiff < minXDiff) {
          minXDiff = xDiff;
          bestAlignDeltaX = staticNode.x - newX;
        }
      }
    }
    
    // Apply alignment adjustments
    const finalDeltaX = deltaX + bestAlignDeltaX;
    const finalDeltaY = deltaY + bestAlignDeltaY;
    
    const wouldGoNegative = nodesToMove.some(n => 
      n.x + finalDeltaX < 0 || n.y + finalDeltaY < 0
    );
    if (wouldGoNegative) return;

    set({
      project: {
        ...project,
        nodes: project.nodes.map((n) => {
          if (nodeIdsToMove.has(n.id)) {
            return { ...n, x: n.x + finalDeltaX, y: n.y + finalDeltaY };
          }
          return n;
        }),
      },
    });

    pushHistory();
  },

  disconnectMember: (memberId: string) => {
    const { project, pushHistory } = get();
    if (!project) return;

    const member = project.members.find((m) => m.id === memberId);
    if (!member) return;

    const nodeA = project.nodes.find((n) => n.id === member.nodeA);
    const nodeB = project.nodes.find((n) => n.id === member.nodeB);
    if (!nodeA || !nodeB) return;

    if (nodeA.isSupport || nodeB.isSupport) return;

    const otherMembersAtA = project.members.filter(
      (m) => m.id !== memberId && (m.nodeA === member.nodeA || m.nodeB === member.nodeA)
    );
    const otherMembersAtB = project.members.filter(
      (m) => m.id !== memberId && (m.nodeA === member.nodeB || m.nodeB === member.nodeB)
    );

    if (otherMembersAtA.length === 0 && otherMembersAtB.length === 0) return;

    const newNodes: Node[] = [...project.nodes];
    let newNodeAId = member.nodeA;
    let newNodeBId = member.nodeB;

    if (otherMembersAtA.length > 0) {
      const newNode: Node = {
        id: generateId(),
        x: nodeA.x,
        y: nodeA.y,
        isSupport: false,
        supportType: null,
        isGlued: false,
      };
      newNodes.push(newNode);
      newNodeAId = newNode.id;
    }

    if (otherMembersAtB.length > 0) {
      const newNode: Node = {
        id: generateId(),
        x: nodeB.x,
        y: nodeB.y,
        isSupport: false,
        supportType: null,
        isGlued: false,
      };
      newNodes.push(newNode);
      newNodeBId = newNode.id;
    }

    set({
      project: {
        ...project,
        nodes: newNodes,
        members: project.members.map((m) =>
          m.id === memberId
            ? { ...m, nodeA: newNodeAId, nodeB: newNodeBId }
            : m
        ),
      },
    });

    pushHistory();
  },

  startTest: () => {
    set({
      testState: {
        isTestMode: true,
        currentLoad: 0,
        memberStresses: new Map(),
        nodeDisplacements: new Map(),
        failureResult: null,
      },
      selectedMemberId: null,
      selectedNodeId: null,
    });
  },

  stopTest: () => {
    set({
      testState: createInitialTestState(),
    });
  },

  updateTestState: (load, stresses, displacements) => {
    set({
      testState: {
        ...get().testState,
        currentLoad: load,
        memberStresses: stresses,
        nodeDisplacements: displacements,
      },
    });
  },

  setFailureResult: (result: FailureResult | null) => {
    set({
      testState: {
        ...get().testState,
        failureResult: result,
      },
    });
  },

  updateBestScore: (score: number, load: number) => {
    const { project } = get();
    if (!project) return;

    if (score > project.bestScore) {
      set({
        project: {
          ...project,
          bestScore: score,
          bestLoad: load,
        },
      });
      get().save();
    }
  },

  save: () => {
    const { project } = get();
    if (project) {
      saveProject(project);
    }
  },
}));
