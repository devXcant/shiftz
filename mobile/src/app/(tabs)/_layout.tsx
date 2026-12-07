import { Tabs } from 'expo-router';
import { CalendarDays, Clock3, Home, UserRound } from 'lucide-react-native';
import { colors } from '@/theme';

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.teal,
      tabBarInactiveTintColor: '#8C999D',
      tabBarLabelStyle: { fontSize: 9, fontWeight: '700', marginBottom: 3 },
      tabBarStyle: {
        height: 66,
        paddingTop: 7,
        paddingBottom: 7,
        borderTopColor: colors.line,
        backgroundColor: colors.white,
      },
      sceneStyle: { backgroundColor: colors.paper },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <Home size={size} color={color} strokeWidth={1.9} /> }} />
      <Tabs.Screen name="shifts" options={{ title: 'Shifts', tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} strokeWidth={1.9} /> }} />
      <Tabs.Screen name="clock" options={{ title: 'Clock', tabBarIcon: ({ color, size }) => <Clock3 size={size} color={color} strokeWidth={1.9} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <UserRound size={size} color={color} strokeWidth={1.9} /> }} />
    </Tabs>
  );
}
