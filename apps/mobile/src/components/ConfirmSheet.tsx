import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../lib/theme";
import { Button, Text, type ButtonVariant, type IconName } from "./ui";

export type SheetAction = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
};

type Tone = "default" | "success" | "danger";

const TONE: Record<Tone, { bg: string; fg: string }> = {
  default: { bg: colors.muted, fg: colors.navy },
  success: { bg: colors.tealTint, fg: colors.tealDark },
  danger: { bg: colors.dangerTint, fg: colors.danger },
};

type Props = {
  visible: boolean;
  title: string;
  message?: string;
  icon?: IconName;
  tone?: Tone;
  /** Shown top to bottom; put the main action first. */
  actions: SheetAction[];
  /**
   * The back button or a tap outside the sheet. Leave it out to keep the sheet
   * open until one of the actions is chosen.
   */
  onClose?: () => void;
};

/**
 * The app's own confirm and result sheet, used instead of the system alert:
 * it slides over the screen from the bottom, in the app's type and colours,
 * and a destructive action is red.
 */
export function ConfirmSheet({ visible, title, message, icon, tone = "default", actions, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const look = TONE[tone];
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => onClose?.()}
    >
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          disabled={!onClose}
          accessible={!!onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <View style={styles.backdrop} />
        </Pressable>
        <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]} accessibilityViewIsModal>
          {icon ? (
            <View style={[styles.icon, { backgroundColor: look.bg }]}>
              <Ionicons name={icon} size={26} color={look.fg} />
            </View>
          ) : null}
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.actions}>
            {actions.map((action) => (
              <Button
                key={action.label}
                label={action.label}
                onPress={action.onPress}
                variant={action.variant ?? "primary"}
                loading={action.loading}
                disabled={action.disabled}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { flex: 1, backgroundColor: "rgba(0, 20, 45, 0.55)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.navy },
  message: { marginTop: 8, fontSize: 16, lineHeight: 23, color: colors.body },
  actions: { marginTop: 20, gap: 10 },
});
