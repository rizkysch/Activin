import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import type { Activity } from "../types/activity";
import { AppText, Button } from "./ui";
import { colors, layout, radius, space } from "./ui/theme";

type Props = {
  activity: Activity;
  index: number;
  total: number;
  side: boolean;
  onNext: () => void;
  onClose: () => void;
};

export default function MapActivityPreview({ activity, index, total, side, onNext, onClose }: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <ScrollView style={side ? styles.side : styles.bottom} contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <AppText variant="label" tone="pressed" numberOfLines={1} style={{ flex: 1 }}>{activity.category}</AppText>
        {total > 1 && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Aktivitas ${index + 1} dari ${total}. Berikutnya`}
            onPress={onNext} style={styles.row}>
            <AppText variant="detail" tone="pressed">{index + 1}/{total} · Berikutnya</AppText>
            <Ionicons name="arrow-forward" size={16} color={colors.primary} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Tutup ringkasan" onPress={onClose} style={styles.close}>
          <Ionicons name="close" size={23} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.info}>
        {!!activity.imageUrl && !failed && (
          <Image source={{ uri: activity.imageUrl }} style={styles.image} onError={() => setFailed(true)} />
        )}
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="section" accessibilityRole="header" accessibilityLiveRegion="polite">{activity.title}</AppText>
          <AppText variant="detail" tone="muted">{activity.location}</AppText>
          <AppText variant="detail" tone="pressed">{activity.date} · {activity.time}</AppText>
        </View>
      </View>
      <Button label="Lihat detail aktivitas"
        onPress={() => router.push({ pathname: "/activity/[id]", params: { id: String(activity.id) } })} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  side: { width: "42%", maxWidth: 400, flexGrow: 0, borderLeftWidth: 1, borderColor: colors.border },
  bottom: { maxHeight: "44%", flexGrow: 0, borderTopWidth: 1, borderColor: colors.border },
  content: { width: "100%", maxWidth: layout.contentWidth, alignSelf: "center", paddingHorizontal: space.lg, paddingBottom: space.md },
  row: { flexDirection: "row", alignItems: "center", minHeight: layout.controlHeight, gap: space.xs },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  info: { flexDirection: "row", alignItems: "flex-start", gap: space.md, paddingBottom: space.lg },
  image: { width: 76, height: 76, borderRadius: radius.control, backgroundColor: colors.border },
});
