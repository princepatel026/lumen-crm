import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, errorMessage } from '../lib/api';
import type { User, Workspace } from '../types';

interface AuthContextValue {
  user: User | null;
  workspace: Workspace | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; title?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateSession: (user?: User | null, workspace?: Workspace | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const result = await api.get<{ user: User; workspace: Workspace }>('/auth/me');
      setUser(result.user);
      setWorkspace(result.workspace);
    } catch {
      setUser(null);
      setWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    function onUnauthorized() {
      setUser(null);
      setWorkspace(null);
    }
    window.addEventListener('lumen:unauthorized', onUnauthorized);
    return () => window.removeEventListener('lumen:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const result = await api.post<{ user: User; workspace: Workspace }>('/auth/login', { email, password });
      setUser(result.user);
      setWorkspace(result.workspace);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; title?: string }) => {
      try {
        const result = await api.post<{ user: User; workspace: Workspace }>('/auth/register', input);
        setUser(result.user);
        setWorkspace(result.workspace);
      } catch (error) {
        throw new Error(errorMessage(error));
      }
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Even if the request fails, clear the local session view.
    }
    setUser(null);
    setWorkspace(null);
  }, []);

  const updateSession = useCallback((nextUser?: User | null, nextWorkspace?: Workspace | null) => {
    if (nextUser !== undefined) setUser(nextUser);
    if (nextWorkspace !== undefined) setWorkspace(nextWorkspace);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, workspace, loading, login, register, logout, refresh, updateSession }),
    [user, workspace, loading, login, register, logout, refresh, updateSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function useCurrency(): string {
  return useAuth().workspace?.currency ?? 'USD';
}
