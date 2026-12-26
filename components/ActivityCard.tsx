import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Activity } from "../types/activity";

import { AppText } from "./ui";
import { colors, radius, space } from "./ui/theme";

interface ActivityCardProps {
  featured?: boolean;
  activity: Activity;
  recommended?: boolean;
  distanceKm?: number;
}

export default function ActivityCard({
  activity,
  featured = false,
  recommended,
  distanceKm,
}: ActivityCardProps) {
  const router = useRouter();
  const remaining = Math.max(0, activity.maxParticipants - activity.participants);
  const pending = activity.status === "pending";
  const rejected = activity.status === "rejected";
  const label = pending ? "Menunggu admin" : rejected ? "Ditolak" : !remaining ? "Penuh" : `Sisa ${remaining} tempat`;
  const [failedImage, setFailedImage] = useState<string>();
  const schedule = `${activity.date} · ${activity.time}`;
  const distance = distanceKm != null ? `${distanceKm.toFixed(1).replace(".", ",")} km · ` : "";
  const capacity = `${activity.participants}/${activity.maxParticipants}`;

  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={[activity.title, activity.category, recommended && "Sesuai minat", schedule,
        distance + activity.location, label, capacity + " peserta"].filter(Boolean).join(", ")}
      onPress={() => router.push({ pathname: "/activity/[id]", params: { id: String(activity.id) } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.76 }]}>
      <View style={[styles.photo, featured && styles.hero]}>
        {activity.imageUrl && failedImage !== activity.imageUrl ? (
          <Image key={activity.imageUrl} source={{ uri: activity.imageUrl }} resizeMode="cover"
            style={StyleSheet.absoluteFill} onError={() => setFailedImage(activity.imageUrl)} />
        ) : <Ionicons name="image-outline" size={32} color={colors.secondary} />}
        <View style={styles.category}>
          <AppText variant="caption" numberOfLines={1}>{activity.category}</AppText>
        </View>
      </View>
      <View style={styles.details}>
        <AppText variant={featured ? "detail" : "caption"} tone="pressed">{schedule}</AppText>
        <AppText variant={featured ? "section" : "label"} numberOfLines={2}>{activity.title}</AppText>
        <View style={styles.location}>
          <Ionicons name="location-outline" size={14} color={colors.secondary} />
          <AppText style={{ flex: 1 }} variant={featured ? "detail" : "caption"} tone="muted" numberOfLines={1}>
            {distance}{activity.location}
          </AppText>
        </View>
        {recommended && !featured && <AppText variant="caption" tone="successText">Sesuai minat</AppText>}
        <View style={styles.availability}>
          <AppText variant="caption" tone={pending ? "muted" : rejected || !remaining ? "dangerText" : "successText"}>
            {label}
          </AppText>
          <AppText variant="caption" tone="muted">{capacity}{featured ? " peserta" : ""}</AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0 },
  photo: {
    width: "100%", aspectRatio: 1.27, backgroundColor: colors.border, borderRadius: radius.control,
    alignItems: "center", justifyContent: "center", overflow: "hidden",
  },
  hero: { aspectRatio: 1.85, borderRadius: radius.surface },
  category: {
    position: "absolute", left: space.sm, top: space.sm, maxWidth: "88%", paddingHorizontal: space.sm,
    paddingVertical: 2, backgroundColor: colors.surface, borderRadius: radius.small,
  },
  details: { flex: 1, paddingTop: space.sm, paddingBottom: space.xl, gap: space.xs },
  location: { flexDirection: "row", alignItems: "center", gap: space.xs },
  availability: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
    columnGap: space.xs, marginTop: "auto", paddingTop: space.xs,
  },
});
