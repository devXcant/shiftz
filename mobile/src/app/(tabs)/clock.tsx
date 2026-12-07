import { useFocusEffect } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useSQLiteContext } from 'expo-sqlite';
import { Activity, CheckCircle2, Clock3, LocateFixed, MapPin, ShieldCheck, WifiOff } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Pill } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useMyWork } from '@/hooks/use-my-work';
import { apiRequest, formatDate, formatTime } from '@/lib/api';
import { queueAttendance, readQueuedAttendance, removeQueuedAttendance } from '@/lib/attendance-queue';
import type { AttendancePayload, ClockEventType } from '@/lib/types';
import { colors } from '@/theme';

type ClockState = 'off' | 'working' | 'break';

function nextState(kind?: ClockEventType): ClockState {
  if (kind === 'CLOCK_IN' || kind === 'BREAK_END') return 'working';
  if (kind === 'BREAK_START') return 'break';
  return 'off';
}

export default function ClockScreen() {
  const { activeOrg, activeOrgId, token } = useAuth();
  const { assignments, events, loading, error: workError, refresh } = useMyWork();
  const db = useSQLiteContext();
  const [pendingEvents, setPendingEvents] = useState<Awaited<ReturnType<typeof readQueuedAttendance>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadQueue = useCallback(async () => {
    if (!activeOrgId) return;
    setPendingEvents(await readQueuedAttendance(db, activeOrgId));
  }, [db, activeOrgId]);

  useFocusEffect(useCallback(() => { void loadQueue(); }, [loadQueue]));

  const chronological = useMemo(() => {
    const server = events.map((event) => ({ kind: event.type, occurredAt: event.occurredAt, shiftId: event.shiftId }));
    const queued = pendingEvents.map((entry) => ({ kind: entry.event.kind, occurredAt: entry.event.occurredAt, shiftId: entry.event.shiftId ?? null }));
    return [...server, ...queued].sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
  }, [events, pendingEvents]);
  const last = chronological.at(-1);
  const state = nextState(last?.kind);
  const shift = (last?.shiftId ? assignments.find((assignment) => assignment.shift.id === last.shiftId) : undefined)
    ?? assignments[0];

  async function syncQueue() {
    if (!activeOrgId || !token) return;
    const queued = await readQueuedAttendance(db, activeOrgId);
    if (!queued.length) {
      setPendingEvents([]);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await apiRequest<{ clientEventId: string; status: string; reason?: string }[]>(
        `orgs/${activeOrgId}/attendance/events`,
        token,
        { method: 'POST', body: JSON.stringify({ events: queued.map((entry) => entry.event) }) },
      );
      const accepted = new Set(result.filter((row) => row.status === 'recorded' || row.status === 'duplicate').map((row) => row.clientEventId));
      for (const id of accepted) await removeQueuedAttendance(db, id);
      const rejected = result.filter((row) => row.status === 'rejected');
      for (const row of rejected) await removeQueuedAttendance(db, row.clientEventId);
      setPendingEvents(await readQueuedAttendance(db, activeOrgId));
      if (rejected.length) setError(`One queued event was not accepted (${rejected[0].reason ?? 'check your shift assignment'}). Ask your supervisor to review it.`);
      else setMessage(`${accepted.size} attendance event${accepted.size === 1 ? '' : 's'} synced.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Still offline. Your event remains saved on this device.');
    } finally { setBusy(false); }
  }

  async function sendEvent(kind: ClockEventType) {
    if (!activeOrgId || !token || !shift) {
      setError('You need an assigned shift before clocking in.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    const event: AttendancePayload = {
      clientEventId: Crypto.randomUUID(),
      kind,
      occurredAt: new Date().toISOString(),
      ...(kind === 'CLOCK_IN' ? { shiftId: shift.shift.id } : last?.shiftId ? { shiftId: last.shiftId } : {}),
    };

    try {
      if (kind === 'CLOCK_IN') {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.granted) {
          try {
            const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            event.location = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracyMetres: position.coords.accuracy,
            };
          } catch {
            // Attendance can still be recorded; the API records missing location as a review flag.
          }
        }
      }

      const response = await apiRequest<{ clientEventId: string; status: string; reason?: string; flags?: string[] }[]>(
        `orgs/${activeOrgId}/attendance/events`,
        token,
        { method: 'POST', body: JSON.stringify({ events: [event] }) },
      );
      const result = response[0];
      if (result?.status === 'rejected') throw new Error(`Not recorded: ${result.reason ?? 'check your shift assignment'}.`);
      setMessage(result?.flags?.length ? `Recorded for review: ${result.flags.join(', ').toLowerCase().replaceAll('_', ' ')}.` : 'Attendance recorded.');
      await refresh();
    } catch (reason) {
      const status = (reason as { status?: number }).status;
      if (status === undefined || status >= 500) {
        await queueAttendance(db, activeOrgId, event);
        setPendingEvents(await readQueuedAttendance(db, activeOrgId));
        setMessage('Connection unavailable. Saved on this device; sync when you’re back online. Offline events sync without GPS and may be flagged for review.');
      } else {
        setError(reason instanceof Error ? reason.message : 'Could not record this clock event.');
      }
    } finally { setBusy(false); }
  }

  if (activeOrg?.membershipStatus === 'PENDING_APPROVAL') {
    return <ScrollView style={styles.screen} contentContainerStyle={styles.pending}><Activity size={20} color={colors.teal} /><Text style={styles.pendingTitle}>Waiting for approval</Text><Text style={styles.pendingCopy}>{activeOrg.name} must approve your membership before clocking becomes available.</Text></ScrollView>;
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { void refresh(); void loadQueue(); }} tintColor={colors.teal} />}
    >
      <View style={styles.heading}><Text style={styles.kicker}>ATTENDANCE</Text><Text style={styles.title}>Your shift clock</Text><Text style={styles.subtitle}>Clock events are recorded only when you choose an action.</Text></View>
      {(workError || error) ? <View style={styles.error}><Text style={styles.errorText}>{error || workError}</Text></View> : null}
      {message ? <View style={styles.success}><CheckCircle2 size={15} color={colors.green} /><Text style={styles.successText}>{message}</Text></View> : null}

      <Card style={styles.shiftCard}>
        <View style={styles.shiftTop}><Text style={styles.shiftLabel}>ASSIGNED SHIFT</Text><Pill label={shift?.status?.toLowerCase() ?? 'no shift'} tone={shift ? 'green' : 'default'} /></View>
        {shift ? <>
          <Text style={styles.shiftName}>{shift.shift.title}</Text>
          <View style={styles.meta}><MapPin size={13} color={colors.teal} /><Text style={styles.metaText}>{shift.shift.site.name}</Text></View>
          <View style={styles.meta}><Clock3 size={13} color={colors.teal} /><Text style={styles.metaText}>{formatDate(shift.shift.startsAt)} · {formatTime(shift.shift.startsAt)}–{formatTime(shift.shift.endsAt)}</Text></View>
          {shift.shift.site.address && <Text style={styles.address}>{shift.shift.site.address}</Text>}
          {shift.shift.site.instructions && <View style={styles.instructions}><Text style={styles.instructionsLabel}>SITE NOTES</Text><Text style={styles.instructionsText}>{shift.shift.site.instructions}</Text></View>}
        </> : <Text style={styles.noShift}>No upcoming assigned shift. Ask your manager to add you to the rota.</Text>}
      </Card>

      <View style={styles.stateCard}>
        <View style={[styles.stateDot, state === 'working' && styles.stateDotWorking, state === 'break' && styles.stateDotBreak]} />
        <View style={styles.stateCopy}><Text style={styles.stateTitle}>{state === 'working' ? 'Clocked in' : state === 'break' ? 'On break' : 'Not clocked in'}</Text><Text style={styles.stateSub}>{last ? `Last event ${formatTime(last.occurredAt)}` : 'No recent attendance event'}</Text></View>
        {pendingEvents.length > 0 && <View style={styles.offlineTag}><WifiOff size={12} color="#9B6B27" /><Text style={styles.offlineCount}>{pendingEvents.length}</Text></View>}
      </View>

      {state === 'off' && <Button title={shift ? 'Clock in' : 'No shift to clock into'} icon={<LocateFixed size={16} color={colors.white} />} onPress={() => void sendEvent('CLOCK_IN')} loading={busy} disabled={!shift} style={styles.primaryAction} />}
      {state === 'working' && <View style={styles.actionRow}><Button title="Start break" variant="outline" onPress={() => void sendEvent('BREAK_START')} loading={busy} style={styles.flexAction} /><Button title="Clock out" variant="dark" onPress={() => void sendEvent('CLOCK_OUT')} loading={busy} style={styles.flexAction} /></View>}
      {state === 'break' && <View style={styles.actionRow}><Button title="End break" onPress={() => void sendEvent('BREAK_END')} loading={busy} style={styles.flexAction} /><Button title="Clock out" variant="dark" onPress={() => void sendEvent('CLOCK_OUT')} loading={busy} style={styles.flexAction} /></View>}

      {pendingEvents.length > 0 && <Button title={`Sync ${pendingEvents.length} pending event${pendingEvents.length === 1 ? '' : 's'}`} variant="outline" icon={<WifiOff size={15} color={colors.teal} />} onPress={() => void syncQueue()} loading={busy} style={styles.syncButton} />}
      <View style={styles.privacy}><ShieldCheck size={14} color={colors.teal} /><Text style={styles.privacyText}>Ayorshiftz requests location only at clock-in. If offline, your event is saved without GPS and synced later for review.</Text></View>
      <Text style={styles.historyTitle}>Recent events</Text>
      {[...events].reverse().slice(0, 5).map((event) => <View style={styles.historyRow} key={event.id}><View style={styles.historyMark}><Activity size={13} color={event.flags.length ? colors.amber : colors.teal} /></View><View style={styles.historyText}><Text style={styles.historyName}>{event.type.replaceAll('_', ' ').toLowerCase()}</Text><Text style={styles.historyTime}>{formatDate(event.occurredAt)} · {formatTime(event.occurredAt)}</Text></View>{event.flags.length > 0 && <Pill label="review" tone="amber" />}</View>)}
      {!loading && events.length === 0 && pendingEvents.length === 0 && <Text style={styles.noHistory}>No attendance history in the last few days.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 30 },
  heading: { marginBottom: 17 },
  kicker: { color: colors.teal, fontSize: 8, letterSpacing: 1.3, fontWeight: '800' },
  title: { marginTop: 6, color: colors.ink, fontSize: 25, letterSpacing: -0.8, fontWeight: '700' },
  subtitle: { marginTop: 5, color: colors.muted, fontSize: 10, lineHeight: 16 },
  error: { marginBottom: 12, padding: 11, backgroundColor: colors.redPale, borderRadius: 8 },
  errorText: { color: colors.red, fontSize: 10, lineHeight: 15 },
  success: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 12, padding: 11, backgroundColor: colors.greenPale, borderRadius: 8 },
  successText: { flex: 1, color: colors.green, fontSize: 10, lineHeight: 15 },
  shiftCard: { padding: 15 },
  shiftTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shiftLabel: { color: colors.muted, fontSize: 8, letterSpacing: 1.05, fontWeight: '800' },
  shiftName: { marginTop: 14, color: colors.ink, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 9 },
  metaText: { color: colors.inkSoft, fontSize: 10 },
  address: { marginTop: 7, color: colors.muted, fontSize: 9 },
  instructions: { marginTop: 12, padding: 10, backgroundColor: colors.tealPale, borderRadius: 7 },
  instructionsLabel: { color: colors.tealDark, fontSize: 7, fontWeight: '800', letterSpacing: 1 },
  instructionsText: { marginTop: 4, color: colors.inkSoft, fontSize: 9, lineHeight: 14 },
  noShift: { marginTop: 14, color: colors.muted, fontSize: 10, lineHeight: 16 },
  stateCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 13, borderRadius: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  stateDot: { width: 10, height: 10, borderRadius: 10, backgroundColor: '#9CA9A6' },
  stateDotWorking: { backgroundColor: colors.green },
  stateDotBreak: { backgroundColor: colors.amber },
  stateCopy: { flex: 1 },
  stateTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  stateSub: { marginTop: 3, color: colors.muted, fontSize: 8 },
  offlineTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 7, borderRadius: 20, backgroundColor: colors.amberPale },
  offlineCount: { color: '#97611F', fontSize: 9, fontWeight: '800' },
  primaryAction: { marginTop: 14, minHeight: 58, borderRadius: 13 },
  actionRow: { flexDirection: 'row', gap: 9, marginTop: 14 },
  flexAction: { flex: 1, minHeight: 52 },
  syncButton: { marginTop: 10 },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 13, padding: 10, borderRadius: 8, backgroundColor: colors.tealPale },
  privacyText: { flex: 1, color: colors.tealDark, fontSize: 8, lineHeight: 13 },
  historyTitle: { marginTop: 24, marginBottom: 5, color: colors.ink, fontSize: 13, fontWeight: '700' },
  historyRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: colors.line },
  historyMark: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealPale },
  historyText: { flex: 1 },
  historyName: { color: colors.ink, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  historyTime: { marginTop: 3, color: colors.muted, fontSize: 8 },
  noHistory: { paddingVertical: 14, color: colors.muted, fontSize: 9 },
  pending: { flex: 1, backgroundColor: colors.paper, padding: 25, justifyContent: 'center', alignItems: 'center' },
  pendingTitle: { marginTop: 11, color: colors.ink, fontWeight: '700', fontSize: 19 },
  pendingCopy: { marginTop: 7, color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
});
