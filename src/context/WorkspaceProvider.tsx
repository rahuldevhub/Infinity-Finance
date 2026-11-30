import { useEffect, useMemo, useState } from 'react';
import { WorkspaceContext, WORKSPACES } from './WorkspaceContext';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<string>(() => localStorage.getItem('workspace') || 'infinity');
  const workspace = useMemo(() => WORKSPACES.find((w) => w.id === id) || WORKSPACES[0], [id]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', workspace.accent);
    root.style.setProperty('--accent-rgb', workspace.accentRgb);
    localStorage.setItem('workspace', workspace.id);
  }, [workspace]);

  const value = useMemo(
    () => ({ workspace, setWorkspace: setId, workspaces: WORKSPACES }),
    [workspace]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

