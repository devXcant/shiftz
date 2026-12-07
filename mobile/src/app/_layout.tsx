import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { initialiseAttendanceQueue } from '@/lib/attendance-queue';
import { SQLiteProvider } from 'expo-sqlite';
import { colors } from '@/theme';

function NavigationGate() {
  const { token, activeOrg, loading } = useAuth();
  const segments = useSegments();
  const isPublicRoute = segments[0] === 'sign-in' || segments[0] === 'join';

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator color={colors.teal} /></View>;
  }
  if (!token && !isPublicRoute) return <Redirect href="/sign-in" />;
  if (token && segments[0] === 'sign-in' && activeOrg) return <Redirect href="/(tabs)" />;
  if (token && !activeOrg && !isPublicRoute) return <Redirect href="/join" />;

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper }, animation: 'fade' }} />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SQLiteProvider databaseName="ayorshiftz-attendance.db" onInit={initialiseAttendanceQueue}>
        <StatusBar style="dark" />
        <NavigationGate />
      </SQLiteProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
});
