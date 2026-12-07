import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { apiRequest } from '@/lib/api';
import type { OwnAttendanceEvent, ShiftAssignment } from '@/lib/types';

export function useMyWork() {
  const { activeOrg, activeOrgId, token } = useAuth();
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [events, setEvents] = useState<OwnAttendanceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!activeOrgId || !token || activeOrg?.membershipStatus !== 'ACTIVE') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const now = new Date();
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 14);
    const attendanceFrom = new Date(now);
    attendanceFrom.setDate(attendanceFrom.getDate() - 3);
    const [shiftResult, eventResult] = await Promise.allSettled([
      apiRequest<ShiftAssignment[]>(
        `orgs/${activeOrgId}/me/shifts?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
        token,
      ),
      apiRequest<OwnAttendanceEvent[]>(
        `orgs/${activeOrgId}/attendance/me?from=${encodeURIComponent(attendanceFrom.toISOString())}&to=${encodeURIComponent(new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString())}`,
        token,
      ),
    ]);
    if (shiftResult.status === 'fulfilled') setAssignments(shiftResult.value);
    else setError(shiftResult.reason instanceof Error ? shiftResult.reason.message : 'Could not load your shifts.');
    if (eventResult.status === 'fulfilled') setEvents(eventResult.value);
    else if (shiftResult.status === 'fulfilled') setError(eventResult.reason instanceof Error ? eventResult.reason.message : 'Could not load attendance history.');
    setLoading(false);
  }, [activeOrgId, activeOrg?.membershipStatus, token]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  return { assignments, events, loading, error, refresh, setError };
}
