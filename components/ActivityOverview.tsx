import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { AppText } from "./ui";
import { colors, radius, space } from "./ui/theme";

export function ActivityCover({ uri, placeholder }: { uri?: string; placeholder?: string }) {
  const [failed, setFailed] = useState<string>();
  return (
    <View style={styles.cover}>
      {uri && uri !== failed ? (
        <Image key={uri} source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover"
          onError={() => setFailed(uri)} />
      ) : <>
        <Ionicons name="image-outline" size={32} color={colors.secondary} />
        <AppText variant="detail" tone="muted" style={{ textAlign: "center" }}>
          {uri ? "Foto tidak tersedia" : placeholder ?? "Belum ada foto"}
        </AppText>
      </>}
    </View>
  );
}

export function ActivityHeading({ title, category }: { title: string; category: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="label" tone="pressed">{category}</AppText>
      <AppText variant="title" accessibilityRole="header">{title}</AppText>
    </View>
  );
}

export function ActivityFact({ icon, label, value, children }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; value: string; children?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={21} color={colors.muted} />
      <View style={{ flex: 1, gap: space.xs }}>
        <AppText variant="detail" tone="muted">{label}</AppText>
        <AppText variant="label">{value}</AppText>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.background, borderRadius: radius.surface,
    alignItems: "center", justifyContent: "center", overflow: "hidden", gap: space.sm,
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
});
