import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Activity } from "../types/activity";
import { performHapticFeedback } from "../lib/hapticsFeedback";

interface ActivityCardProps {
  activity: Activity;
}

export default function ActivityCard({
  activity,
}: ActivityCardProps) {
  const router = useRouter();

  const handlePress = () => {
    performHapticFeedback("selection");
    router.push({
      pathname: "/activity/[id]",
      params: { id: String(activity.id) },
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={handlePress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: activity.imageUrl }}
          style={styles.image}
          resizeMode="cover"
        />
        <View style={styles.categoryPill}>
          <Text numberOfLines={1} style={styles.category}>{activity.category}</Text>
        </View>
      </View>
      <View style={styles.details}>
        <Text numberOfLines={2} style={styles.title}>
          {activity.title}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={13} color="#7b8799" />
          <Text numberOfLines={1} style={styles.location}>
            {activity.location}
          </Text>
          <View style={styles.participantCount}>
            <Ionicons name="people-outline" size={12} color="#2f80ed" />
            <Text style={styles.participants}>
              {activity.participants}/{activity.maxParticipants}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    aspectRatio: 0.94,
    marginBottom: 12,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e8edf5",
    shadowColor: "#142443",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
  },
  cardPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
  imageContainer: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#e8edf5",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  categoryPill: {
    position: "absolute",
    left: 10,
    top: 10,
    maxWidth: "85%",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(20,36,67,0.88)",
  },
  category: {
    color: "white",
    fontSize: 10,
    fontWeight: "800",
  },
  details: {
    height: 82,
    minWidth: 0,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  title: {
    color: "#142443",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
  },
  location: {
    flex: 1,
    flexShrink: 1,
    color: "#7b8799",
    fontSize: 11,
  },
  participantCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
  },
  participants: {
    color: "#2f80ed",
    fontSize: 10,
    fontWeight: "700",
  },
});
