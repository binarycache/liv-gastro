import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { areFontsReady, colors, fontFor, fonts } from "../lib/theme";
import { statusLabel } from "../lib/visits";

export type IconName = keyof typeof Ionicons.glyphMap;

/**
 * The app's text: Source Sans 3 in the weight the style asks for. Android picks
 * a custom font by its file name, so the weight becomes the family and the
 * weight itself is reset (a bold file with a bold weight would be thickened twice).
 */
export function Text({ style, ...props }: TextProps) {
  if (!areFontsReady()) return <RNText {...props} style={style} />;
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  return (
    <RNText
      {...props}
      style={[style, { fontFamily: flat.fontFamily ?? fontFor(flat.fontWeight), fontWeight: "normal" }]}
    />
  );
}

/** A text field in the app's one field style, at least 48 dp tall. */
export function TextInput({ style, placeholderTextColor = colors.placeholder, ...props }: TextInputProps) {
  return (
    <RNTextInput
      placeholderTextColor={placeholderTextColor}
      {...props}
      style={[styles.input, style, areFontsReady() ? { fontFamily: fonts.regular } : null]}
    />
  );
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "dangerOutline" | "link";

const LOOK: Record<ButtonVariant, { box: ViewStyle; fg: string }> = {
  primary: { box: { backgroundColor: colors.tealDark, borderColor: colors.tealDark }, fg: "#FFFFFF" },
  secondary: { box: { backgroundColor: colors.surface, borderColor: colors.navy }, fg: colors.navy },
  danger: { box: { backgroundColor: colors.danger, borderColor: colors.danger }, fg: "#FFFFFF" },
  dangerOutline: { box: { backgroundColor: colors.surface, borderColor: colors.dangerBorder }, fg: colors.danger },
  link: { box: { backgroundColor: "transparent", borderColor: "transparent", paddingHorizontal: 12 }, fg: colors.link },
};

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows a spinner instead of the label and ignores taps. */
  loading?: boolean;
  icon?: IconName;
  /** A smaller second line under the label, for example "Open now". */
  detail?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * The app's buttons: primary (dark teal, white label), secondary (navy outline),
 * danger (red), danger outline and link. Every one is at least 48 dp tall.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  detail,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const look = LOOK[variant];
  const off = disabled || loading;
  const fg = disabled ? colors.slate : look.fg;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)}
      accessibilityState={{ disabled: off, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        look.box,
        disabled && variant !== "link" && styles.buttonDisabled,
        pressed && !off && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" || variant === "danger" ? "#FFFFFF" : colors.navy} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <View style={detail ? styles.textColumn : null}>
            <Text style={[styles.label, { color: fg }]}>{label}</Text>
            {detail ? <Text style={[styles.detail, { color: fg }]}>{detail}</Text> : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

/** A section or condition tag: one style everywhere. */
export function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

/** The kind of visit: an online consultation (brand blue) or a clinic visit (navy). */
export function ModePill({ mode, style }: { mode?: string | null; style?: StyleProp<ViewStyle> }) {
  const video = mode === "video";
  const fg = video ? colors.blueDark : colors.navy;
  return (
    <View style={[styles.pill, { backgroundColor: video ? colors.blueTint : colors.muted }, style]}>
      <Ionicons name={video ? "videocam-outline" : "business-outline"} size={13} color={fg} />
      <Text style={[styles.pillText, { color: fg }]}>{video ? "Online consultation" : "Clinic"}</Text>
    </View>
  );
}

const STATUS_LOOK: Record<string, { bg: string; fg: string; icon: IconName }> = {
  pending: { bg: colors.warningTint, fg: colors.warning, icon: "time-outline" },
  confirmed: { bg: colors.tealTint, fg: colors.tealDark, icon: "checkmark-circle-outline" },
  completed: { bg: colors.slateTint, fg: colors.slate, icon: "checkmark-done-outline" },
  cancelled: { bg: colors.dangerTint, fg: colors.danger, icon: "close-circle-outline" },
  "no-show": { bg: colors.dangerTint, fg: colors.danger, icon: "alert-circle-outline" },
};

/** Where a visit stands, one colour per status. */
export function StatusPill({ status, style }: { status: string; style?: StyleProp<ViewStyle> }) {
  const look = STATUS_LOOK[status || "pending"] ?? STATUS_LOOK.completed;
  return (
    <View style={[styles.pill, { backgroundColor: look.bg }, style]}>
      <Ionicons name={look.icon} size={13} color={look.fg} />
      <Text style={[styles.pillText, { color: look.fg }]}>{statusLabel(status)}</Text>
    </View>
  );
}

/** The small uppercase label above a group: Upcoming, Past, Your schedule. */
export function Overline({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.overline, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** One empty or signed-out state: an icon, a title, a line and an action. */
export function EmptyState({
  icon,
  title,
  message,
  action,
  style,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.empty, style]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.tealDark} />
      </View>
      <Text style={styles.emptyTitle} accessibilityRole="header">
        {title}
      </Text>
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
      {action ? <Button label={action.label} onPress={action.onPress} style={styles.emptyAction} /> : null}
    </View>
  );
}

export type NoticeTone = "warning" | "success" | "error" | "info";

const NOTICE_LOOK: Record<NoticeTone, { bg: string; border: string; fg: string; icon: IconName }> = {
  warning: { bg: colors.warningTint, border: colors.warningBorder, fg: colors.warning, icon: "alert-circle-outline" },
  success: { bg: colors.tealTint, border: colors.tealBorder, fg: colors.tealDark, icon: "checkmark-circle-outline" },
  error: { bg: colors.dangerTint, border: colors.dangerBorder, fg: colors.danger, icon: "close-circle-outline" },
  info: { bg: colors.muted, border: colors.border, fg: colors.navy, icon: "information-circle-outline" },
};

/** A short message in a box: a warning, a success, an error or a plain note. */
export function Notice({ tone, children, style }: { tone: NoticeTone; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const look = NOTICE_LOOK[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: look.bg, borderColor: look.border }, style]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={look.icon} size={18} color={look.fg} style={styles.noticeIcon} />
      <Text style={[styles.noticeText, { color: look.fg }]}>{children}</Text>
    </View>
  );
}

/** The white card every list and form sits in. */
export const card: ViewStyle = {
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  padding: 16,
};

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    marginBottom: 10,
    color: colors.navy,
    fontSize: 16,
  },
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonDisabled: { backgroundColor: colors.border, borderColor: colors.border },
  pressed: { opacity: 0.85 },
  textColumn: { alignItems: "flex-start" },
  label: { fontSize: 15, fontWeight: "700", textAlign: "center" },
  detail: { fontSize: 12, marginTop: 1 },
  tag: {
    backgroundColor: colors.tealTint,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagText: { color: colors.tealDark, fontSize: 13, fontWeight: "600" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontSize: 12, fontWeight: "700" },
  overline: {
    marginTop: 8,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.tealDark,
  },
  empty: { ...card, padding: 24, alignItems: "center" },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.tealTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.navy, textAlign: "center" },
  emptyText: { marginTop: 6, color: colors.body, textAlign: "center", lineHeight: 21 },
  emptyAction: { marginTop: 16, alignSelf: "stretch" },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeIcon: { marginTop: 1 },
  noticeText: { flex: 1, fontWeight: "600", lineHeight: 20 },
});
