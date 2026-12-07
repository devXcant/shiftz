import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react-native';
import { BrandLockup, Button, Card, Pill } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { apiRequest } from '@/lib/api';
import { colors, radius } from '@/theme';

type InviteInfo = { organisationName: string; roles: string[]; state: string; valid: boolean };

export default function JoinScreen() {
  const { join } = useAuth();
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function checkInvite() {
    setError('');
    setBusy(true);
    try {
      const result = await apiRequest<InviteInfo>(`join/${encodeURIComponent(code.trim().toUpperCase())}`);
      setInvite(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Invitation not found.'); }
    finally { setBusy(false); }
  }

  async function acceptInvite() {
    setError('');
    setBusy(true);
    try {
      await join(code, fullName, email, password, phone || undefined);
      router.replace('/(tabs)');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not join this organisation.'); }
    finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}><BrandLockup /><Link href="/sign-in" asChild><Pressable style={styles.back}><ArrowLeft size={14} color={colors.inkSoft} /><Text style={styles.backText}>Sign in</Text></Pressable></Link></View>
        <View style={styles.content}>
          <View style={styles.eyebrow}><View style={styles.dot} /><Text style={styles.eyebrowText}>COMPANY INVITATION</Text></View>
          <Text style={styles.title}>Find your{"\n"}team.</Text>
          <Text style={styles.subtitle}>Enter the invite code your organisation shared with you. Your account can connect to more than one employer.</Text>
          {!invite ? (
            <Card style={styles.card}>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Text style={styles.label}>Invite code</Text>
              <TextInput value={code} onChangeText={(value) => setCode(value.toUpperCase())} placeholder="e.g. 7KQ2M8PF" placeholderTextColor={colors.muted} autoCapitalize="characters" autoCorrect={false} style={styles.input} maxLength={24} />
              <Button title="Check invitation" icon={<ArrowRight size={15} color={colors.white} />} onPress={checkInvite} loading={busy} disabled={code.trim().length < 6} style={{ marginTop: 16 }} />
            </Card>
          ) : (
            <Card style={styles.card}>
              <Pill label={invite.valid ? 'Invitation available' : invite.state.toLowerCase()} tone={invite.valid ? 'green' : 'amber'} />
              <Text style={styles.orgName}>{invite.organisationName}</Text>
              <Text style={styles.roleHint}>{invite.roles.map((role) => role.replaceAll('_', ' ').toLowerCase()).join(' · ')}</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {invite.valid && <>
                <Text style={styles.label}>Your name</Text>
                <TextInput value={fullName} onChangeText={setFullName} style={styles.input} autoComplete="name" placeholder="Full name" placeholderTextColor={colors.muted} />
                <Text style={[styles.label, styles.spaced]}>Email address</Text>
                <TextInput value={email} onChangeText={setEmail} style={styles.input} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@company.co.uk" placeholderTextColor={colors.muted} />
                <Text style={[styles.label, styles.spaced]}>Password</Text>
                <TextInput value={password} onChangeText={setPassword} style={styles.input} secureTextEntry autoCapitalize="none" placeholder="At least 10 characters" placeholderTextColor={colors.muted} />
                <Text style={[styles.label, styles.spaced]}>Telephone <Text style={styles.optional}>Optional</Text></Text>
                <TextInput value={phone} onChangeText={setPhone} style={styles.input} keyboardType="phone-pad" placeholder="+44" placeholderTextColor={colors.muted} />
                <Button title="Join this organisation" icon={<ArrowRight size={15} color={colors.white} />} onPress={acceptInvite} loading={busy} disabled={!fullName || !email || password.length < 10} style={{ marginTop: 19 }} />
              </>}
              <Pressable onPress={() => { setInvite(null); setError(''); }} style={styles.changeCode}><Text style={styles.changeCodeText}>Use a different invite code</Text></Pressable>
            </Card>
          )}
          <View style={styles.secureNote}><ShieldCheck size={14} color={colors.teal} /><Text style={styles.secureText}>Your application is linked only to the organisation named above.</Text></View>
        </View>
        <View style={styles.footer}><Text style={styles.footerText}>AYORSHIFTZ  ·  YOUR TEAM, IN SYNC</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1 },
  header: { paddingHorizontal: 22, paddingTop: Platform.OS === 'ios' ? 65 : 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { color: colors.inkSoft, fontSize: 11, fontWeight: '700' },
  content: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 43, paddingBottom: 26 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 7, backgroundColor: colors.teal },
  eyebrowText: { color: colors.tealDark, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  title: { marginTop: 17, color: colors.ink, fontSize: 45, lineHeight: 47, letterSpacing: -2.3, fontWeight: '700' },
  subtitle: { marginTop: 12, marginBottom: 24, color: colors.muted, fontSize: 13, lineHeight: 20 },
  card: { padding: 18 },
  label: { color: colors.inkSoft, fontSize: 10, fontWeight: '700', marginBottom: 7 },
  input: { height: 47, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.white, color: colors.ink, fontSize: 13 },
  error: { marginBottom: 13, padding: 10, backgroundColor: colors.redPale, color: colors.red, borderRadius: 7, fontSize: 10, lineHeight: 16 },
  orgName: { marginTop: 14, color: colors.ink, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  roleHint: { marginTop: 5, marginBottom: 20, color: colors.muted, fontSize: 10, textTransform: 'capitalize' },
  spaced: { marginTop: 14 },
  optional: { color: colors.muted, fontWeight: '400' },
  changeCode: { marginTop: 16, alignSelf: 'center' },
  changeCodeText: { color: colors.teal, fontSize: 10, fontWeight: '700' },
  secureNote: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 18 },
  secureText: { maxWidth: 290, color: colors.muted, fontSize: 9, lineHeight: 14 },
  footer: { padding: 18, borderTopWidth: 1, borderTopColor: colors.line },
  footerText: { color: '#91A09F', fontSize: 8, letterSpacing: 1.2, textAlign: 'center' },
});
