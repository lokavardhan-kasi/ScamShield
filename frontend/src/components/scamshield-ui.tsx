import type { PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';

const textTones = {
  main: Colors.light.text,
  secondary: Colors.light.textSecondary,
  primary: Colors.light.primary,
  onPrimary: Colors.light.onPrimary,
  muted: Colors.light.primaryMuted,
  danger: Colors.light.danger,
} as const;

const textVariants = StyleSheet.create({
  screenTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  sectionTitle: { fontSize: 17, lineHeight: 23, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  small: { fontSize: 13, lineHeight: 19, fontWeight: '500' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  large: { fontSize: 28, lineHeight: 34, fontWeight: '800' },
});

type ScamTextProps = TextProps & {
  tone?: keyof typeof textTones;
  variant?: keyof typeof textVariants;
};

export function ScamText({
  tone = 'main',
  variant = 'body',
  style,
  ...props
}: ScamTextProps) {
  return (
    <Text
      {...props}
      style={[textVariants[variant], { color: textTones[tone] }, style]}
    />
  );
}

type ScamScreenProps = PropsWithChildren<{
  withTabBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}>;

export function ScamScreen({ children, withTabBar = false, contentStyle }: ScamScreenProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          withTabBar && Platform.OS === 'web' ? styles.webTabSpace : undefined,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={[styles.content, contentStyle]}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function SurfaceCard({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.surfaceCard, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'light';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const buttonColors: Record<ButtonVariant, { background: string; border: string; text: string }> = {
  primary: {
    background: Colors.light.primary,
    border: Colors.light.primary,
    text: Colors.light.onPrimary,
  },
  secondary: {
    background: Colors.light.backgroundElement,
    border: Colors.light.primary,
    text: Colors.light.primary,
  },
  light: {
    background: Colors.light.onPrimary,
    border: Colors.light.onPrimary,
    text: Colors.light.primary,
  },
  danger: {
    background: Colors.light.danger,
    border: Colors.light.danger,
    text: Colors.light.onPrimary,
  },
};

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  loadingLabel,
  style,
}: ActionButtonProps) {
  const colors = buttonColors[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.background, borderColor: colors.border },
        style,
        pressed && !disabled && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}>
      <View style={styles.buttonContent}>
        {loading && <ActivityIndicator color={colors.text} size="small" />}
        <ScamText
          tone={variant === 'secondary' || variant === 'light' ? 'primary' : 'onPrimary'}
          variant="label">
          {loading ? loadingLabel ?? label : label}
        </ScamText>
      </View>
    </Pressable>
  );
}

type ChoiceChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
};

export function ChoiceChip({ label, selected, onPress, disabled = false }: ChoiceChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceChip,
        { backgroundColor: selected ? Colors.light.primary : Colors.light.chip },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <ScamText tone={selected ? 'onPrimary' : 'primary'} variant="small" style={styles.choiceText}>
        {label}
      </ScamText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.four,
    alignItems: 'center',
  },
  webTabSpace: {
    paddingBottom: 104,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  surfaceCard: {
    padding: Spacing.three,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
  },
  button: {
    minHeight: 52,
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.76,
  },
  disabled: {
    opacity: 0.55,
  },
  choiceChip: {
    minHeight: 42,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceText: {
    fontWeight: '700',
  },
});
