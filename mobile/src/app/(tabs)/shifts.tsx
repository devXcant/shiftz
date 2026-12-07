import { useFocusEffect } from 'expo-router';
import { CalendarDays, ChevronRight, Clock3, MapPin, RotateCw } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Pill } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { apiRequest, formatDate, formatTime } from '@/lib/api';
import type { ShiftAssignment } from '@/lib/types';
import { colors } from '@/theme';

export default function ShiftsScreen() {
  const { activeOrg, activeOrgId, token } = useAuth();
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ShiftAssignment | null>(null);

  const refresh = useCallback(async () => {
    if (!activeOrgId || !token || activeOrg?.membershipStatus !== 'ACTIVE') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 30);
    try {
      const result = await apiRequest<ShiftAssignment[]>(
        `orgs/${activeOrgId}/me/shifts?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
        token,
      );
      setAssignments(result.sort((a, b) => new Date(a.shift.startsAt).getTime() - new Date(b.shift.startsAt).getTime()));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load your shifts.'); }
    finally { setLoading(false); }
  }, [activeOrgId, activeOrg?.membershipStatus, token]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const grouped = assignments.reduce<Record<string, ShiftAssignment[]>>((groups, item) => {
    const key = new Date(item.shift.startsAt).toDateString();
    (groups[key] ??= []).push(item);
    return groups;
  }, {});

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.teal} />}>
        <View style={styles.header}><Text style={styles.kicker}>YOUR SCHEDULE</Text><Text style={styles.title}>My shifts</Text><Text style={styles.subtitle}>Confirmed assignments across your organisations.</Text></View>
        {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text></View> : null}
        <View style={styles.summaryRow}>
          <Card style={styles.summary}><CalendarDays size={15} color={colors.teal} /><Text style={styles.summaryValue}>{loading ? '—' : assignments.length}</Text><Text style={styles.summaryLabel}>next 30 days</Text></Card>
          <Card style={styles.summary}><Clock3 size={15} color={colors.teal} /><Text style={styles.summaryValue}>{loading ? '—' : assignments.filter(({ shift }) => new Date(shift.startsAt).toDateString() === new Date().toDateString()).length}</Text><Text style={styles.summaryLabel}>today</Text></Card>
        </View>
        {loading && assignments.length === 0 ? <ActivityIndicator style={{ marginTop: 35 }} color={colors.teal} /> : Object.keys(grouped).length === 0 ? (
          <Card style={styles.empty}><CalendarDays size={21} color={colors.teal} /><Text style={styles.emptyTitle}>No shifts on your calendar</Text><Text style={styles.emptyCopy}>Your manager’s next assignment will appear here. Pull down to refresh.</Text></Card>
        ) : Object.entries(grouped).map(([day, items]) => (
          <View key={day} style={styles.dayGroup}>
            <View style={styles.dayHeading}><Text style={styles.dayTitle}>{formatDate(items[0].shift.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })}</Text><Text style={styles.dayCount}>{items.length} shift{items.length === 1 ? '' : 's'}</Text></View>
            {items.map((assignment) => (
              <Pressable key={assignment.id} onPress={() => setSelected(assignment)} style={({ pressed }) => [styles.shiftCard, pressed && { opacity: 0.83 }]}>
                <View style={styles.shiftDate}><Text style={styles.shiftDateDay}>{new Date(assignment.shift.startsAt).getDate()}</Text><Text style={styles.shiftDateMonth}>{new Date(assignment.shift.startsAt).toLocaleDateString('en-GB', { month: 'short' })}</Text></View>
                <View style={styles.shiftBody}><View style={styles.shiftTop}><Text style={styles.shiftName}>{assignment.shift.title}</Text><Pill label={assignment.status.toLowerCase()} tone="green" /></View><View style={styles.meta}><MapPin size={12} color={colors.teal} /><Text style={styles.metaText}>{assignment.shift.site.name}</Text></View><View style={styles.meta}><Clock3 size={12} color={colors.muted} /><Text style={styles.metaText}>{formatTime(assignment.shift.startsAt)}–{formatTime(assignment.shift.endsAt)}</Text></View></View>
                <ChevronRight size={16} color="#A1ABAC" />
              </Pressable>
            ))}
          </View>
        ))}
        <View style={styles.tip}><RotateCw size={13} color={colors.teal} /><Text style={styles.tipText}>If your rota changes, pull down to get the latest assignment.</Text></View>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.scrim} onPress={() => setSelected(null)}>
          <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
            {selected && <>
              <View style={styles.sheetHandle} />
              <Pill label={selected.status.toLowerCase()} tone="green" />
              <Text style={styles.sheetTitle}>{selected.shift.title}</Text>
              <Text style={styles.sheetDate}>{formatDate(selected.shift.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
              <View style={styles.detailRow}><Clock3 size={15} color={colors.teal} /><Text style={styles.detailText}>{formatTime(selected.shift.startsAt)}–{formatTime(selected.shift.endsAt)}</Text></View>
              <View style={styles.detailRow}><MapPin size={15} color={colors.teal} /><Text style={styles.detailText}>{selected.shift.site.name}{selected.shift.site.address ? `\n${selected.shift.site.address}` : ''}</Text></View>
              {selected.shift.site.instructions && <View style={styles.instructions}><Text style={styles.instructionsLabel}>SITE INSTRUCTIONS</Text><Text style={styles.detailText}>{selected.shift.site.instructions}</Text></View>}
              <Text style={styles.breakNote}>Scheduled break: {selected.shift.breakMinutes} minutes</Text>
              <View style={styles.sheetActions}><Pressable style={styles.linkButton} onPress={() => setSelected(null)}><Text style={styles.linkButtonText}>Close details</Text></Pressable></View>
            </>}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 28 },
  header: { marginBottom: 17 },
  kicker: { color: colors.teal, fontSize: 8, fontWeight: '800', letterSpacing: 1.2 },
  title: { marginTop: 6, color: colors.ink, fontSize: 25, letterSpacing: -0.8, fontWeight: '700' },
  subtitle: { marginTop: 5, color: colors.muted, fontSize: 10 },
  error: { padding: 10, borderRadius: 7, backgroundColor: colors.redPale, marginBottom: 12 },
  errorText: { color: colors.red, fontSize: 10 },
  summaryRow: { flexDirection: 'row', gap: 9, marginBottom: 22 },
  summary: { flex: 1, minHeight: 88, padding: 12 },
  summaryValue: { marginTop: 6, color: colors.ink, fontSize: 21, fontWeight: '700' },
  summaryLabel: { marginTop: 1, color: colors.muted, fontSize: 8 },
  dayGroup: { marginBottom: 19 },
  dayHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  dayTitle: { color: colors.inkSoft, fontSize: 11, fontWeight: '700' },
  dayCount: { color: colors.muted, fontSize: 8 },
  shiftCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, padding: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  shiftDate: { width: 40, height: 43, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealPale },
  shiftDateDay: { color: colors.tealDark, fontSize: 15, fontWeight: '800', lineHeight: 17 },
  shiftDateMonth: { color: colors.tealDark, fontSize: 8, fontWeight: '700', textTransform: 'uppercase' },
  shiftBody: { flex: 1 },
  shiftTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  shiftName: { flex: 1, color: colors.ink, fontSize: 11, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  metaText: { color: colors.inkSoft, fontSize: 9 },
  empty: { alignItems: 'center', padding: 23 },
  emptyTitle: { marginTop: 10, color: colors.ink, fontSize: 12, fontWeight: '700' },
  emptyCopy: { maxWidth: 260, marginTop: 5, color: colors.muted, fontSize: 9, lineHeight: 14, textAlign: 'center' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 7, padding: 10, backgroundColor: colors.tealPale, borderRadius: 8 },
  tipText: { flex: 1, color: colors.tealDark, fontSize: 8 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,24,33,0.42)' },
  sheet: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 32, backgroundColor: colors.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, marginBottom: 18, borderRadius: 4, backgroundColor: '#C9D1CE' },
  sheetTitle: { marginTop: 14, color: colors.ink, fontSize: 23, fontWeight: '700', letterSpacing: -0.6 },
  sheetDate: { marginTop: 5, color: colors.muted, fontSize: 11 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 18 },
  detailText: { flex: 1, color: colors.inkSoft, fontSize: 11, lineHeight: 17 },
  instructions: { marginTop: 16, padding: 12, borderRadius: 9, backgroundColor: colors.tealPale },
  instructionsLabel: { marginBottom: 5, color: colors.tealDark, fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  breakNote: { marginTop: 17, color: colors.muted, fontSize: 9 },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 15 },
  linkButton: { paddingVertical: 9, paddingHorizontal: 4 },
  linkButtonText: { color: colors.teal, fontSize: 11, fontWeight: '700' },
});
