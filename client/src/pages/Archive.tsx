import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Calendar, Trophy, Pencil, Trash2, FolderOpen } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { loadProjects, saveProject, deleteProject as removeProject, getChallenge } from '@/lib/storage';
import { Project } from '@/lib/types';

export default function Archive() {
  const [, navigate] = useLocation();
  const [projects, setProjects] = useState<Project[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  useEffect(() => {
    setProjects(loadProjects());
  }, []);

  const handleOpenProject = (projectId: string) => {
    navigate(`/build/${projectId}`);
  };

  const handleStartRename = (project: Project) => {
    setEditingId(project.id);
    setEditName(project.name);
  };

  const handleSaveRename = (project: Project) => {
    if (editName.trim()) {
      const updated = { ...project, name: editName.trim() };
      saveProject(updated);
      setProjects(loadProjects());
    }
    setEditingId(null);
  };

  const handleDeleteProject = (projectId: string) => {
    removeProject(projectId);
    setProjects(loadProjects());
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-background overflow-hidden">
      <header 
        className="sticky top-0 z-[100] bg-background/95 backdrop-blur-sm border-b border-border flex-shrink-0"
        style={{ 
          paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)'
        }}
      >
        <div className="container mx-auto px-4 py-3 flex items-center gap-4">
          <Button
            data-testid="button-back"
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-semibold">My Projects</h1>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overflow-x-hidden -webkit-overflow-scrolling-touch">
        <div className="container mx-auto px-4 py-8">
        {projects.length === 0 ? (
          <div className="text-center py-16">
            <FolderOpen className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">No projects yet</h2>
            <p className="text-muted-foreground mb-6">
              Start building bridges to see them here.
            </p>
            <Button
              data-testid="button-start-building"
              onClick={() => navigate('/challenges')}
            >
              Start Building
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => {
              const challenge = getChallenge(project.challengeId);
              return (
                <Card
                  key={project.id}
                  data-testid={`card-project-${project.id}`}
                  className="p-4 hover-elevate active-elevate-2"
                >
                  <div className="flex items-start justify-between mb-3">
                    {editingId === project.id ? (
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => handleSaveRename(project)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(project);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 mr-2"
                        autoFocus
                        data-testid="input-project-name"
                      />
                    ) : (
                      <h3 className="font-semibold truncate flex-1">{project.name}</h3>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                    <Calendar className="w-4 h-4" />
                    <span>{formatDate(project.updatedAt)}</span>
                  </div>

                  {challenge && (
                    <Badge variant="secondary" className="mb-3">
                      {challenge.name}
                    </Badge>
                  )}

                  {project.bestScore > 0 && (
                    <div className="flex items-center gap-2 text-sm mb-4">
                      <Trophy className="w-4 h-4 text-chart-4" />
                      <span className="font-mono font-semibold">{project.bestScore}</span>
                      <span className="text-muted-foreground">best score</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <Button
                      data-testid={`button-open-${project.id}`}
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleOpenProject(project.id)}
                    >
                      Open
                    </Button>
                    <Button
                      data-testid={`button-rename-${project.id}`}
                      variant="secondary"
                      size="icon"
                      onClick={() => handleStartRename(project)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          data-testid={`button-delete-${project.id}`}
                          variant="secondary"
                          size="icon"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete project?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently delete "{project.name}". This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteProject(project.id)}
                            className="bg-destructive text-destructive-foreground"
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        </div>
      </main>
    </div>
  );
}
