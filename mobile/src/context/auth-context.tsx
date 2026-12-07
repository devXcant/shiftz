import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest } from '@/lib/api';
import type { OrganisationMembership, User, UserSession } from '@/lib/types';

const TOKEN_KEY = 'ayorshiftz.access-token';
const ORG_KEY = 'ayorshiftz.active-organisation';

interface AuthContextValue {
  user: User | null;
  organisations: OrganisationMembership[];
  activeOrg: OrganisationMembership | null;
  activeOrgId: string | null;
  token: string | null;
  loading: boolean;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  join: (code: string, fullName: string, email: string, password: string, phone?: string) => Promise<void>;
  switchOrganisation: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organisations, setOrganisations] = useState<OrganisationMembership[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const applySession = useCallback(async (nextToken: string, preferredOrg?: string | null) => {
    const data = await apiRequest<UserSession>('auth/me', nextToken);
    setUser(data.user);
    setOrganisations(data.organisations);
    const stored = preferredOrg ?? await SecureStore.getItemAsync(ORG_KEY);
    const storedMembership = data.organisations.find((org) => org.organisationId === stored);
    const selected = storedMembership?.membershipStatus === 'ACTIVE'
      ? stored
      : data.organisations.find((org) => org.membershipStatus === 'ACTIVE')?.organisationId
        ?? storedMembership?.organisationId
        ?? data.organisations[0]?.organisationId
        ?? null;
    setActiveOrgId(selected);
    if (selected) await SecureStore.setItemAsync(ORG_KEY, selected);
    setToken(nextToken);
  }, []);

  const signOut = useCallback(async () => {
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(ORG_KEY)]);
    setToken(null);
    setUser(null);
    setOrganisations([]);
    setActiveOrgId(null);
    setError('');
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    await applySession(token, activeOrgId);
  }, [token, activeOrgId, applySession]);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!saved) return;
        const data = await apiRequest<UserSession>('auth/me', saved);
        if (!active) return;
        setToken(saved);
        setUser(data.user);
        setOrganisations(data.organisations);
        const storedOrg = await SecureStore.getItemAsync(ORG_KEY);
        const storedMembership = data.organisations.find((org) => org.organisationId === storedOrg);
        const selected = storedMembership?.membershipStatus === 'ACTIVE'
          ? storedOrg
          : data.organisations.find((org) => org.membershipStatus === 'ACTIVE')?.organisationId
            ?? storedMembership?.organisationId
            ?? data.organisations[0]?.organisationId
            ?? null;
        setActiveOrgId(selected);
        if (selected) await SecureStore.setItemAsync(ORG_KEY, selected);
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await SecureStore.deleteItemAsync(ORG_KEY);
      } finally {
        if (active) setLoading(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setError('');
    const result = await apiRequest<{ accessToken: string; user: User }>('auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED,
    });
    await applySession(result.accessToken);
  }, [applySession]);

  const join = useCallback(async (code: string, fullName: string, email: string, password: string, phone?: string) => {
    setError('');
    const result = await apiRequest<{ accessToken: string; organisationId: string }>(
      `join/${encodeURIComponent(code.trim().toUpperCase())}`,
      null,
      { method: 'POST', body: JSON.stringify({ fullName, email, password, phone }) },
    );
    await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED,
    });
    await applySession(result.accessToken, result.organisationId);
  }, [applySession]);

  const switchOrganisation = useCallback(async (id: string) => {
    if (!organisations.some((org) => org.organisationId === id)) return;
    setActiveOrgId(id);
    await SecureStore.setItemAsync(ORG_KEY, id);
  }, [organisations]);

  const activeOrg = organisations.find((org) => org.organisationId === activeOrgId) ?? null;
  const value = useMemo<AuthContextValue>(() => ({
    user, organisations, activeOrg, activeOrgId, token, loading, error,
    signIn, join, switchOrganisation, signOut, refresh, clearError: () => setError(''),
  }), [user, organisations, activeOrg, activeOrgId, token, loading, error, signIn, join, switchOrganisation, signOut, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
