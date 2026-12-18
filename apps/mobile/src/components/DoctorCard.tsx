import type { ReactNode } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "../lib/theme";
import { doctorImageSource } from "../lib/doctor-images";
import { Text } from "./ui";

type DoctorLike = { name: string; slug?: string | null; imageColor?: string | null };

export function initials(name: string) {
  return name
    .replace(/^Dr\.?\s*/i, "")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** A doctor's round portrait, or their initials on their colour when the app has no photo. */
export function DoctorAvatar({ doctor, size = 104 }: { doctor: DoctorLike; size?: number }) {
  const photo = doctorImageSource(doctor);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (photo) {
    return (
      <Image
        source={photo}
        style={[styles.avatar, round]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[styles.avatar, styles.fallback, round, { backgroundColor: doctor.imageColor || colors.navy }]}>
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.3) }]}>{initials(doctor.name)}</Text>
    </View>
  );
}

/**
 * The doctor card layout every doctor screen shares: the round portrait next to
 * the name and credentials. The lines under the name are passed as children.
 */
export function DoctorIntro({
  doctor,
  size = 104,
  showName = true,
  children,
  style,
}: {
  doctor: DoctorLike;
  size?: number;
  /** Off where the screen title already names the doctor. */
  showName?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      <DoctorAvatar doctor={doctor} size={size} />
      <View style={styles.text}>
        {showName ? (
          <Text style={styles.name} accessibilityRole="header">
            {doctor.name}
          </Text>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** The text styles of the lines in a doctor card. */
export const doctorText = StyleSheet.create({
  specialty: { marginTop: 4, color: colors.tealDark, fontWeight: "700", fontSize: 14 },
  detail: { marginTop: 4, color: colors.body, fontSize: 14, lineHeight: 20 },
  fee: { marginTop: 6, fontSize: 18, fontWeight: "800", color: colors.navy },
  small: { marginTop: 4, color: colors.body, fontSize: 13 },
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 16 },
  avatar: { backgroundColor: colors.muted },
  fallback: { alignItems: "center", justifyContent: "center" },
  initials: { color: "#FFFFFF", fontWeight: "800" },
  text: { flex: 1 },
  name: { fontSize: 18, fontWeight: "800", color: colors.navy },
});
