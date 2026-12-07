import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { colors, radius } from '@/theme';

export function Mark({ size = 34 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.28 }]}>
      <View style={[styles.markBar, { height: size * 0.5 }]} />
      <View style={[styles.markDot, { width: size * 0.18, height: size * 0.18, borderRadius: size }]} />
    </View>
  );
}

export function BrandLockup({ dark = false }: { dark?: boolean }) {
  return (
    <View style={styles.brandRow}>
      <Mark />
      <Text style={[styles.brandText, dark && { color: colors.white }]}>Ayorshiftz</Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'dark' | 'outline' | 'subtle' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  style?: object;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${variant}`],
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && !loading && styles.buttonPressed,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={variant === 'primary' ? colors.white : colors.teal} /> : icon}
      <Text style={[styles.buttonText, styles[`buttonText_${variant}`]]}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Pill({ label, tone = 'default' }: { label: string; tone?: 'default' | 'amber' | 'green' | 'red' }) {
  return (
    <View style={[styles.pill, styles[`pill_${tone}`]]}>
      <View style={[styles.pillDot, styles[`pillDot_${tone}`]]} />
      <Text style={[styles.pillText, styles[`pillText_${tone}`]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  markBar: { width: 3, backgroundColor: colors.white, borderRadius: 2, transform: [{ rotate: '39deg' }], position: 'absolute' },
  markDot: { position: 'absolute', right: '22%', bottom: '21%', backgroundColor: colors.lime },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { color: colors.ink, fontSize: 20, fontWeight: '800', letterSpacing: -1.2 },
  card: { backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 16 },
  button: { minHeight: 48, paddingHorizontal: 16, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  button_primary: { backgroundColor: colors.teal },
  button_dark: { backgroundColor: colors.navy },
  button_outline: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  button_subtle: { backgroundColor: colors.tealPale },
  button_danger: { backgroundColor: colors.redPale },
  buttonText: { fontSize: 14, fontWeight: '700' },
  buttonText_primary: { color: colors.white },
  buttonText_dark: { color: colors.white },
  buttonText_outline: { color: colors.ink },
  buttonText_subtle: { color: colors.tealDark },
  buttonText_danger: { color: colors.red },
  buttonDisabled: { opacity: 0.52 },
  buttonPressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 9, borderRadius: 30, backgroundColor: '#EFF3F0' },
  pill_default: { backgroundColor: '#EFF3F0' },
  pill_amber: { backgroundColor: colors.amberPale },
  pill_green: { backgroundColor: colors.greenPale },
  pill_red: { backgroundColor: colors.redPale },
  pillDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: '#7C9088' },
  pillDot_default: { backgroundColor: '#7C9088' },
  pillDot_amber: { backgroundColor: colors.amber },
  pillDot_green: { backgroundColor: colors.green },
  pillDot_red: { backgroundColor: colors.red },
  pillText: { fontSize: 10, fontWeight: '700', textTransform: 'capitalize', color: colors.inkSoft },
  pillText_default: { color: colors.inkSoft },
  pillText_amber: { color: '#97611F' },
  pillText_green: { color: colors.green },
  pillText_red: { color: colors.red },
});
