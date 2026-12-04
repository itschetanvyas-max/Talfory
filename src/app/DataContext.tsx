import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DataProvider, Session } from '@/data/provider';
import type { OrgRole } from '@/data/types';
import { can, type Permission } from '@/lib/permissions';

interface Ctx {
  provider: DataProvider;
  session: Session | null;
  loading: boolean;
  signIn: (input: { email: string; password: string; demoRole?: OrgRole }) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (s: Session) => void;
  can: (p: Permission) => boolean;
}

const DataCtx = createContext<Ctx | null>(null);

export function DataProviderRoot({ provider, children }: { provider: DataProvider; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    provider
      .getSession()
      .then((s) => alive && setSession(s))
      .catch(() => alive && setSession(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [provider]);

  const signIn = useCallback(async (input: { email: string; password: string; demoRole?: OrgRole }) => {
    setSession(await provider.signIn(input));
  }, [provider]);
  const signOut = useCallback(async () => {
    await provider.signOut();
    setSession(null);
  }, [provider]);

  const value = useMemo<Ctx>(
    () => ({ provider, session, loading, signIn, signOut, setSession, can: (p) => can(session?.role, p) }),
    [provider, session, loading, signIn, signOut],
  );
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function useData() {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData must be used inside DataProviderRoot');
  return c;
}
