import { Link } from 'expo-router';
import { ArrowRight, Bell, Building2, CalendarDays, ChevronRight, Clock3, MapPin, ShieldCheck, UsersRound } from 'lucide-react-native';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Pill } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useMyWork } from '@/hooks/use-my-work';
import { formatDate, formatTime } from '@/lib/api';
import { colors, radius } from '@/theme';

export default function HomeScreen() {
  const { user, activeOrg } = useAuth();
  const { assignments, events, loading, error, refresh } = useMyWork();
  const now = new Date();
  const next = assignments[0];
  const latest = [...events].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
  const state = latest?.type === 'CLOCK_IN' || latest?.type === 'BREAK_END' ? 'working' : latest?.type === 'BREAK_START' ? 'break' : 'off';
  const firstName = user?.fullName.split(' ')[0] ?? 'there';
  const upcomingToday = assignments.filter(({ shift }) => new Date(shift.startsAt).toDateString() === now.toDateString()).length;

  if (activeOrg?.membershipStatus === 'PENDING_APPROVAL') {
    return (
      <ScrollView contentContainerStyle={styles.pendingWrap}>
        <View style={styles.pendingIcon}><UsersRound size={22} color={colors.teal} /></View>
        <Text style={styles.pendingKicker}>APPLICATION RECEIVED</Text>
        <Text style={styles.pendingTitle}>You’re on your way in.</Text>
        <Text style={styles.pendingCopy}>{activeOrg.name} needs to approve your membership. Your workspace and shifts will become available when your application is reviewed.</Text>
        <Pill label="Waiting for approval" tone="amber" />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.teal} />}
    >
      <View style={styles.top}>
        <View><Text style={styles.dateText}>{formatDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</Text><Text style={styles.greeting}>Good {greeting()}, {firstName}.</Text></View>
        <View style={styles.topActions}><Pressable accessibilityLabel="Notifications" style={styles.iconButton}><Bell size={18} color={colors.inkSoft} /></Pressable><View style={styles.avatar}><Text style={styles.avatarText}>{initials(user?.fullName)}</Text></View></View>
      </View>
      <View style={styles.orgLine}><Building2 size={13} color={colors.teal} /><Text style={styles.orgName}>{activeOrg?.name ?? 'Your organisation'}</Text><ChevronRight size={13} color={colors.muted} /></View>
      {error ? <View style={styles.inlineError}><Text style={styles.inlineErrorText}>{error}</Text></View> : null}

      <View style={styles.heroCard}>
        <View style={styles.heroTop}><View style={styles.heroOverline}><View style={styles.liveDot} /><Text style={styles.heroOverlineText}>YOUR NEXT SHIFT</Text></View><Text style={styles.heroCount}>{assignments.length} scheduled</Text></View>
        {loading && !next ? <ActivityIndicator color={colors.lime} style={{ alignSelf: 'flex-start', marginTop: 26 }} /> : next ? (
          <>
            <Text style={styles.heroTitle}>{next.shift.title}</Text>
            <View style={styles.heroSite}><MapPin size={13} color={colors.lime} /><Text style={styles.heroSiteText}>{next.shift.site.name}</Text></View>
            <View style={styles.heroDetails}>
              <View style={styles.heroDetail}><CalendarDays size={14} color="#B5C9CB" /><Text style={styles.heroDetailText}>{formatDate(next.shift.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })}</Text></View>
              <View style={styles.heroDetail}><Clock3 size={14} color="#B5C9CB" /><Text style={styles.heroDetailText}>{formatTime(next.shift.startsAt)}–{formatTime(next.shift.endsAt)}</Text></View>
            </View>
            <Link href="/(tabs)/shifts" asChild><Pressable style={styles.heroButton}><Text style={styles.heroButtonText}>View shift details</Text><ArrowRight size={14} color={colors.navy} /></Pressable></Link>
          </>
        ) : (
          <View style={styles.noShift}><Text style={styles.noShiftTitle}>No upcoming shift assigned</Text><Text style={styles.noShiftCopy}>Your manager’s next assignment will appear here.</Text></View>
        )}
      </View>

      <View style={styles.metrics}>
        <Card style={styles.metricCard}><View style={styles.metricTop}><CalendarDays size={15} color={colors.teal} /><Text style={styles.metricLabel}>TODAY</Text></View><Text style={styles.metricValue}>{loading ? '—' : upcomingToday}</Text><Text style={styles.metricCaption}>shifts scheduled</Text></Card>
        <Card style={styles.metricCard}><View style={styles.metricTop}><Clock3 size={15} color={state === 'working' ? colors.green : colors.amber} /><Text style={styles.metricLabel}>ATTENDANCE</Text></View><Text style={styles.metricValueSmall}>{state === 'working' ? 'On shift' : state === 'break' ? 'On break' : 'Off shift'}</Text><Text style={styles.metricCaption}>{latest ? `Since ${formatTime(latest.occurredAt)}` : 'No clock event yet'}</Text></Card>
      </View>

      <View style={styles.sectionHead}><View><Text style={styles.sectionTitle}>Coming up</Text><Text style={styles.sectionSubtitle}>Your next assignments</Text></View><Link href="/(tabs)/shifts" asChild><Pressable style={styles.sectionLink}><Text style={styles.sectionLinkText}>See all</Text><ArrowRight size={12} color={colors.teal} /></Pressable></Link></View>
      {loading && assignments.length === 0 ? <View style={styles.loadingRow}><ActivityIndicator color={colors.teal} /></View> : assignments.length === 0 ? (
        <Card style={styles.emptyCard}><CalendarDays size={18} color={colors.teal} /><Text style={styles.emptyTitle}>Your schedule is clear</Text><Text style={styles.emptyCopy}>New shifts assigned to you will show up here.</Text></Card>
      ) : assignments.slice(0, 3).map(({ id, shift }) => (
        <Link key={id} href="/(tabs)/shifts" asChild>
          <Pressable style={styles.shiftRow}>
            <View style={styles.dateTile}><Text style={styles.dateTileDay}>{new Date(shift.startsAt).getDate()}</Text><Text style={styles.dateTileMonth}>{new Date(shift.startsAt).toLocaleDateString('en-GB', { month: 'short' })}</Text></View>
            <View style={styles.shiftInfo}><Text style={styles.shiftName}>{shift.title}</Text><Text style={styles.shiftMeta}>{shift.site.name} · {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}</Text></View>
            <ChevronRight size={16} color="#9AA6A8" />
          </Pressable>
        </Link>
      ))}

      <View style={styles.notice}><ShieldCheck size={14} color={colors.teal} /><Text style={styles.noticeText}>Ayorshiftz only uses location when you choose to clock in. No continuous tracking.</Text></View>
    </ScrollView>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

function initials(name?: string) {
  return (name ?? 'AY').split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 19, paddingTop: 22, paddingBottom: 26 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  greeting: { marginTop: 5, color: colors.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.7 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: { width: 35, height: 35, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 35, height: 35, borderRadius: 20, backgroundColor: '#DDE9E3', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.tealDark, fontSize: 10, fontWeight: '800' },
  orgLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 11 },
  orgName: { color: colors.inkSoft, fontSize: 10, fontWeight: '600', flex: 1 },
  inlineError: { marginTop: 12, padding: 10, borderRadius: 7, backgroundColor: colors.redPale },
  inlineErrorText: { color: colors.red, fontSize: 10 },
  heroCard: { marginTop: 22, padding: 18, borderRadius: radius.lg, backgroundColor: colors.navy, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroOverline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: colors.lime },
  heroOverlineText: { color: '#A8C7C4', fontSize: 8, fontWeight: '800', letterSpacing: 1.1 },
  heroCount: { color: '#A7B8BB', fontSize: 9 },
  heroTitle: { marginTop: 22, color: colors.white, fontSize: 23, letterSpacing: -0.6, fontWeight: '700' },
  heroSite: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  heroSiteText: { color: '#D3DFDF', fontSize: 11 },
  heroDetails: { flexDirection: 'row', gap: 18, marginTop: 19 },
  heroDetail: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroDetailText: { color: '#D1DEDE', fontSize: 10 },
  heroButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, paddingHorizontal: 12, height: 38, borderRadius: 8, backgroundColor: colors.lime },
  heroButtonText: { color: colors.navy, fontSize: 10, fontWeight: '800' },
  noShift: { marginTop: 22, paddingVertical: 12 },
  noShiftTitle: { color: colors.white, fontSize: 17, fontWeight: '700' },
  noShiftCopy: { marginTop: 6, color: '#AABDBF', fontSize: 10, lineHeight: 16 },
  metrics: { flexDirection: 'row', gap: 10, marginTop: 12 },
  metricCard: { flex: 1, padding: 13, minHeight: 96 },
  metricTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricLabel: { color: colors.muted, fontSize: 8, letterSpacing: 0.8, fontWeight: '800' },
  metricValue: { marginTop: 11, color: colors.ink, fontSize: 24, lineHeight: 26, fontWeight: '700' },
  metricValueSmall: { marginTop: 13, color: colors.ink, fontSize: 14, fontWeight: '700' },
  metricCaption: { marginTop: 3, color: colors.muted, fontSize: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 25, marginBottom: 11 },
  sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '700', letterSpacing: -0.3 },
  sectionSubtitle: { marginTop: 3, color: colors.muted, fontSize: 9 },
  sectionLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sectionLinkText: { color: colors.teal, fontSize: 9, fontWeight: '700' },
  shiftRow: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.line },
  dateTile: { width: 41, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.tealPale },
  dateTileDay: { color: colors.tealDark, fontSize: 15, lineHeight: 17, fontWeight: '800' },
  dateTileMonth: { marginTop: 2, color: colors.tealDark, fontSize: 8, textTransform: 'uppercase', fontWeight: '700' },
  shiftInfo: { flex: 1 },
  shiftName: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  shiftMeta: { marginTop: 4, color: colors.muted, fontSize: 9 },
  emptyCard: { alignItems: 'center', padding: 22 },
  emptyTitle: { marginTop: 10, color: colors.ink, fontSize: 12, fontWeight: '700' },
  emptyCopy: { marginTop: 5, color: colors.muted, fontSize: 9, textAlign: 'center' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 20, padding: 11, borderRadius: 8, backgroundColor: colors.tealPale },
  noticeText: { flex: 1, color: colors.tealDark, fontSize: 9, lineHeight: 14 },
  loadingRow: { padding: 23, alignItems: 'center' },
  pendingWrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28, backgroundColor: colors.paper },
  pendingIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealPale },
  pendingKicker: { marginTop: 18, color: colors.teal, fontSize: 9, letterSpacing: 1.1, fontWeight: '800' },
  pendingTitle: { marginTop: 10, color: colors.ink, fontSize: 25, fontWeight: '700', textAlign: 'center', letterSpacing: -0.7 },
  pendingCopy: { marginTop: 10, color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: 'center' },
});
