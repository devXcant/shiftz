'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@/lib/types';
import type { OrgMembership } from '@/lib/types';

interface SessionContextValue {
  session: Session | null;
  activeOrg: OrgMembership | null;
  activeOrgId: string | null;
  loading: boolean;
  setActiveOrgId: (id: string) => void;
  refresh: () => Promise<Session | null>;
  authenticate: (input: Record<string, unknown>) => Promise<Session | null>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const setActiveOrgId = useCallback((id: string) => {
    setActiveOrgIdState(id);
    sessionStorage.setItem('ayor_active_org', id);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/session', { cache: 'no-store' });
      if (!response.ok) {
        setSession(null);
        setActiveOrgIdState(null);
        return null;
      }
      const data = (await response.json()) as Session | { signedIn: false };
      if (!('organisations' in data)) {
        setSession(null);
        setActiveOrgIdState(null);
        return null;
      }
      const signedInSession: Session = data;
      setSession(signedInSession);
      const stored = sessionStorage.getItem('ayor_active_org');
      const valid = stored && signedInSession.organisations.some((org) => org.organisationId === stored);
      const selected =
        valid && signedInSession.organisations.find((org) => org.organisationId === stored)?.membershipStatus === 'ACTIVE'
          ? stored
          : signedInSession.organisations.find((org) => org.membershipStatus === 'ACTIVE')?.organisationId
            ?? (valid ? stored : signedInSession.organisations[0]?.organisationId ?? null);
      setActiveOrgIdState(selected);
      if (selected) sessionStorage.setItem('ayor_active_org', selected);
      return data;
    } catch {
      setSession(null);
      setActiveOrgIdState(null);
      return null;
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refresh()).finally(() => setLoading(false));
  }, [refresh]);

  const authenticate = useCallback(
    async (input: Record<string, unknown>) => {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = (data as { message?: string | string[] }).message;
        throw new Error(Array.isArray(message) ? message.join(', ') : message || 'Could not sign in');
      }
      return await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await fetch('/api/session', { method: 'DELETE' });
    sessionStorage.removeItem('ayor_active_org');
    setSession(null);
    setActiveOrgIdState(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      activeOrgId,
      activeOrg: session?.organisations.find((org) => org.organisationId === activeOrgId) ?? null,
      loading,
      setActiveOrgId,
      refresh,
      authenticate,
      signOut,
    }),
    [session, activeOrgId, loading, setActiveOrgId, refresh, authenticate, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
