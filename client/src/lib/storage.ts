import { Project, Challenge, CHALLENGES } from './types';

const STORAGE_KEY = 'popsiclebridge_projects';

export function loadProjects(): Project[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return [];
    const projects = JSON.parse(data);
    if (!Array.isArray(projects)) return [];
    
    // Migrate old projects: add isGlued field if missing
    return projects.map((project: Project) => ({
      ...project,
      nodes: project.nodes.map(node => ({
        ...node,
        isGlued: node.isGlued !== undefined ? node.isGlued : node.isSupport,
      })),
    }));
  } catch {
    console.warn('Failed to load projects from localStorage');
    return [];
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch (e) {
    console.error('Failed to save projects:', e);
  }
}

export function saveProject(project: Project): void {
  const projects = loadProjects();
  const index = projects.findIndex((p) => p.id === project.id);
  if (index >= 0) {
    projects[index] = { ...project, updatedAt: Date.now() };
  } else {
    projects.push({ ...project, updatedAt: Date.now() });
  }
  saveProjects(projects);
}

export function deleteProject(projectId: string): void {
  const projects = loadProjects();
  saveProjects(projects.filter((p) => p.id !== projectId));
}

export function getProject(projectId: string): Project | undefined {
  return loadProjects().find((p) => p.id === projectId);
}

export function getChallenges(): Challenge[] {
  return CHALLENGES;
}

export function getChallenge(challengeId: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === challengeId);
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function createProject(challenge: Challenge): Project {
  return {
    id: generateId(),
    name: `${challenge.name} - ${new Date().toLocaleDateString()}`,
    challengeId: challenge.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    nodes: [],
    members: [],
    inventory: { ...challenge.inventory },
    bestLoad: 0,
    bestScore: 0,
  };
}
