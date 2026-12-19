import { Ionicons } from '@expo/vector-icons';
import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { useAppTheme, type AppColors } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export function Screen({ children, scroll = true }: { children: React.ReactNode; scroll?: boolean }) {
  const { colors } = useAppTheme();
  const content = (
    <View style={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36 }}>{children}</View>
  );
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

export function ScreenTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ marginBottom: 18, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{title}</Text>
        {subtitle ? (
          <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 }}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 18,
          padding: padded ? 16 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Text
      style={{
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 8,
        marginTop: 4,
      }}
    >
      {children}
    </Text>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  small = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  small?: boolean;
}) {
  const { colors } = useAppTheme();
  const palette = buttonPalette(colors, variant);
  const blocked = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      onPress={blocked ? undefined : onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 12,
        paddingVertical: small ? 9 : 13,
        paddingHorizontal: small ? 12 : 16,
        backgroundColor: palette.background,
        borderWidth: palette.border ? 1 : 0,
        borderColor: palette.border,
        opacity: blocked ? 0.55 : pressed ? 0.85 : 1,
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
      })}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : icon ? (
        <Ionicons name={icon} size={small ? 15 : 17} color={palette.text} />
      ) : null}
      <Text style={{ color: palette.text, fontSize: small ? 13 : 15, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

function buttonPalette(colors: AppColors, variant: ButtonVariant): { background: string; text: string; border?: string } {
  switch (variant) {
    case 'secondary':
      return { background: colors.surfaceMuted, text: colors.text, border: colors.border };
    case 'ghost':
      return { background: 'transparent', text: colors.primary };
    case 'danger':
      return { background: colors.dangerSoft, text: colors.danger };
    case 'primary':
    default:
      return { background: colors.primary, text: colors.primaryText };
  }
}

export function IconButton({
  icon,
  label,
  onPress,
  tone = 'default',
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
      })}
    >
      <Ionicons name={icon} size={19} color={tone === 'danger' ? colors.danger : colors.textMuted} />
    </Pressable>
  );
}

export function Chip({
  label,
  active = false,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.primarySoft : colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? colors.primary : colors.textMuted} /> : null}
      <Text style={{ color: active ? colors.primary : colors.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  error,
  hint,
  ltr = false,
  multiline = false,
  ...rest
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string | null;
  hint?: string;
  ltr?: boolean;
  multiline?: boolean;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'multiline' | 'style'>) {
  const { colors } = useAppTheme();
  const { isRtl } = useI18n();
  const inputStyle: StyleProp<TextStyle> = [
    {
      backgroundColor: colors.input,
      borderColor: error ? colors.danger : colors.border,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.text,
      textAlign: ltr ? 'left' : isRtl ? 'right' : 'left',
      writingDirection: ltr ? 'ltr' : isRtl ? 'rtl' : 'ltr',
    },
    multiline && { minHeight: 92, textAlignVertical: 'top' as const },
  ];
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={inputStyle}
        {...rest}
      />
      {error ? (
        <Text style={{ color: colors.danger, fontSize: 12, marginTop: 5 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 5 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Badge({ label, tone = 'muted' }: { label: string; tone?: 'muted' | 'primary' | 'success' | 'warning' }) {
  const { colors } = useAppTheme();
  const map = {
    muted: { bg: colors.surfaceMuted, fg: colors.textMuted },
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: 'rgba(16, 185, 129, 0.14)', fg: colors.success },
    warning: { bg: 'rgba(245, 158, 11, 0.16)', fg: colors.warning },
  } as const;
  const palette = map[tone];
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: palette.bg }}>
      <Text style={{ color: palette.fg, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 42, paddingHorizontal: 20 }}>
      <View
        style={{
          width: 58,
          height: 58,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.primarySoft,
          marginBottom: 14,
        }}
      >
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      {hint ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6, maxWidth: 300 }}>
          {hint}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  return <View style={[{ height: 1, backgroundColor: colors.border }, style]} />;
}

export function InfoRow({
  icon,
  label,
  value,
}: {
  icon?: IconName;
  label: string;
  value: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {icon ? <Ionicons name={icon} size={15} color={colors.textMuted} /> : null}
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text>
      </View>
      <View style={{ flexShrink: 0 }}>
        {typeof value === 'string' ? (
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{value}</Text>
        ) : (
          value
        )}
      </View>
    </View>
  );
}
