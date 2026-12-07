import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, BrandLockup, Card } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { colors, radius } from '@/theme';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      router.replace('/(tabs)');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sign in. Check your details.');
    } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.top}>
          <BrandLockup />
          <View style={styles.topRule} />
          <Text style={styles.topNote}>WORKFORCE OPERATIONS</Text>
        </View>
        <View style={styles.content}>
          <View style={styles.eyebrow}><View style={styles.eyebrowDot} /><Text style={styles.eyebrowText}>YOUR WORKSPACE, ON THE MOVE</Text></View>
          <Text style={styles.title}>Welcome{"\n"}back.</Text>
          <Text style={styles.subtitle}>Sign in to see your upcoming shifts and keep your day on track.</Text>
          <Card style={styles.formCard}>
            {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text></View> : null}
            <Text style={styles.label}>Work email</Text>
            <TextInput
              style={styles.input}
              placeholder="you@company.co.uk"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              accessibilityLabel="Work email"
            />
            <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Your password"
              placeholderTextColor={colors.muted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              accessibilityLabel="Password"
            />
            <Button title="Sign in" onPress={submit} loading={busy} disabled={!email || !password} style={styles.submit} />
            <View style={styles.formFoot}><Text style={styles.formFootText}>Joining a company for the first time?</Text><Link href="/join" asChild><Pressable><Text style={styles.link}>Use an invite link</Text></Pressable></Link></View>
          </Card>
          <View style={styles.securityNote}><Text style={styles.securityGlyph}>✦</Text><Text style={styles.securityText}>Your organisation keeps its own private workspace.</Text></View>
        </View>
        <View style={styles.bottom}><Text style={styles.bottomText}>AYORSHIFTZ  ·  EVERY SHIFT, IN SYNC</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1 },
  top: { paddingHorizontal: 24, paddingTop: Platform.OS === 'ios' ? 66 : 42 },
  topRule: { height: 1, backgroundColor: colors.line, marginTop: 20 },
  topNote: { position: 'absolute', right: 24, top: Platform.OS === 'ios' ? 76 : 52, color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 1.4 },
  content: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 44, paddingBottom: 28 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrowDot: { width: 7, height: 7, backgroundColor: colors.teal, borderRadius: 7 },
  eyebrowText: { color: colors.tealDark, fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  title: { marginTop: 18, color: colors.ink, fontSize: 48, lineHeight: 49, letterSpacing: -2.6, fontWeight: '700' },
  subtitle: { maxWidth: 340, marginTop: 13, marginBottom: 26, color: colors.muted, fontSize: 14, lineHeight: 22 },
  formCard: { padding: 18 },
  label: { color: colors.inkSoft, fontSize: 11, fontWeight: '700', marginBottom: 7 },
  input: { height: 48, paddingHorizontal: 13, borderColor: colors.line, borderWidth: 1, borderRadius: radius.sm, backgroundColor: colors.white, color: colors.ink, fontSize: 14 },
  submit: { marginTop: 22 },
  error: { padding: 10, borderRadius: 7, backgroundColor: colors.redPale, marginBottom: 14 },
  errorText: { color: colors.red, fontSize: 11, lineHeight: 17 },
  formFoot: { alignItems: 'center', marginTop: 17 },
  formFootText: { color: colors.muted, fontSize: 10 },
  link: { marginTop: 5, color: colors.teal, fontSize: 11, fontWeight: '700' },
  securityNote: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 18 },
  securityGlyph: { color: colors.teal, fontSize: 12 },
  securityText: { color: colors.muted, fontSize: 9 },
  bottom: { paddingHorizontal: 24, paddingVertical: 18, borderTopColor: colors.line, borderTopWidth: 1 },
  bottomText: { color: '#91A09F', fontSize: 8, letterSpacing: 1.2, textAlign: 'center' },
});
