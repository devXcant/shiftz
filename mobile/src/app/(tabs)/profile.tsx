import { router } from 'expo-router';
import { ArrowRight, Building2, ChevronRight, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react-native';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Mark, Pill } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { colors } from '@/theme';

export default function ProfileScreen() {
  const { user, organisations, activeOrg, activeOrgId, switchOrganisation, signOut } = useAuth();

  async function logout() {
    await signOut();
    router.replace('/sign-in');
  }

  function confirmLogout() {
    Alert.alert('Sign out?', 'You can sign back in with your Ayorshiftz account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { void logout(); } },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}><Text style={styles.kicker}>YOUR ACCOUNT</Text><Text style={styles.title}>Profile</Text></View>
      <Card style={styles.userCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(user?.fullName)}</Text></View>
        <View style={styles.userCopy}><Text style={styles.name}>{user?.fullName ?? 'Ayorshiftz user'}</Text><View style={styles.emailLine}><Mail size={12} color={colors.muted} /><Text style={styles.email}>{user?.email}</Text></View></View>
      </Card>

      <View style={styles.sectionTitleRow}><Building2 size={15} color={colors.teal} /><Text style={styles.sectionTitle}>Your organisations</Text></View>
      <Text style={styles.sectionHint}>Each employer has a separate workspace and access permissions.</Text>
      <View style={styles.orgList}>
        {organisations.map((org) => {
          const selected = org.organisationId === activeOrgId;
          return (
            <Pressable key={org.organisationId} onPress={() => void switchOrganisation(org.organisationId)} style={[styles.orgCard, selected && styles.orgCardActive]}>
              <View style={styles.orgMark}><Mark size={30} /></View>
              <View style={styles.orgCopy}><Text style={styles.orgName}>{org.name}</Text><Text style={styles.orgRole}>{org.roles.map((role) => role.replaceAll('_', ' ').toLowerCase()).join(' · ')}</Text></View>
              <View style={styles.orgRight}>{org.membershipStatus === 'ACTIVE' ? <Pill label={selected ? 'Active' : 'Switch'} tone={selected ? 'green' : 'default'} /> : <Pill label="Pending" tone="amber" />}</View>
            </Pressable>
          );
        })}
      </View>
      <Pressable style={styles.joinRow} onPress={() => router.push('/join')}><View style={styles.joinIcon}><UserRound size={15} color={colors.teal} /></View><View style={styles.joinCopy}><Text style={styles.joinTitle}>Join another organisation</Text><Text style={styles.joinSub}>Use a company invite code</Text></View><ChevronRight size={16} color={colors.muted} /></Pressable>

      <View style={styles.sectionTitleRow}><ShieldCheck size={15} color={colors.teal} /><Text style={styles.sectionTitle}>Privacy & security</Text></View>
      <Card style={styles.privacyCard}><Text style={styles.privacyTitle}>Your data stays scoped</Text><Text style={styles.privacyText}>Ayorshiftz keeps employer workspaces separate. Location is only requested at clock-in and is never continuously tracked.</Text></Card>

      <Pressable style={styles.signOut} onPress={confirmLogout}><LogOut size={16} color={colors.red} /><Text style={styles.signOutText}>Sign out</Text><ArrowRight size={14} color={colors.red} /></Pressable>
      <Text style={styles.footer}>AYORSHIFTZ · {activeOrg?.name ?? 'WORKFORCE OPERATIONS'}</Text>
    </ScrollView>
  );
}

function initials(name?: string) {
  return (name ?? 'AY').split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 19, paddingTop: 23, paddingBottom: 32 },
  header: { marginBottom: 17 },
  kicker: { color: colors.teal, fontSize: 8, fontWeight: '800', letterSpacing: 1.2 },
  title: { marginTop: 6, color: colors.ink, fontSize: 25, letterSpacing: -0.8, fontWeight: '700' },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DCE9E2' },
  avatarText: { color: colors.tealDark, fontSize: 13, fontWeight: '800' },
  userCopy: { flex: 1 },
  name: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  emailLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  email: { color: colors.muted, fontSize: 9 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 25 },
  sectionTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  sectionHint: { marginTop: 5, color: colors.muted, fontSize: 9 },
  orgList: { gap: 8, marginTop: 11 },
  orgCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  orgCardActive: { borderColor: '#A8CDC0', backgroundColor: '#FBFDFB' },
  orgMark: { width: 30, height: 30 },
  orgCopy: { flex: 1 },
  orgName: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  orgRole: { marginTop: 4, color: colors.muted, fontSize: 8, textTransform: 'capitalize' },
  orgRight: { alignItems: 'flex-end' },
  joinRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 9, padding: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9D8D1', borderRadius: 10 },
  joinIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: colors.tealPale },
  joinCopy: { flex: 1 },
  joinTitle: { color: colors.tealDark, fontSize: 10, fontWeight: '700' },
  joinSub: { marginTop: 3, color: colors.muted, fontSize: 8 },
  privacyCard: { marginTop: 10, padding: 13 },
  privacyTitle: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  privacyText: { marginTop: 6, color: colors.muted, fontSize: 9, lineHeight: 15 },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 26, paddingVertical: 13, borderTopWidth: 1, borderTopColor: colors.line },
  signOutText: { flex: 1, color: colors.red, fontSize: 11, fontWeight: '700' },
  footer: { marginTop: 17, color: '#A0AAA8', textAlign: 'center', fontSize: 7, letterSpacing: 1.1 },
});
