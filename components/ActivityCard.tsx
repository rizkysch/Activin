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
        <Text numberOfLines={1} style={styles.title}>
          {activity.title}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={13} color="#7b8799" />
          <Text numberOfLines={1} style={styles.location}>
            {activity.location}
          </Text>
          <Text style={styles.participants}>
            {activity.participants}/{activity.maxParticipants}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    aspectRatio: 1,
    marginBottom: 12,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e8edf5",
    shadowColor: "#142443",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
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
    left: 8,
    top: 8,
    maxWidth: "85%",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: "rgba(255,255,255,0.94)",
  },
  category: {
    color: "#2f80ed",
    fontSize: 10,
    fontWeight: "800",
  },
  details: {
    height: 74,
    minWidth: 0,
    justifyContent: "center",
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  title: {
    color: "#142443",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 5,
  },
  location: {
    flex: 1,
    flexShrink: 1,
    color: "#7b8799",
    fontSize: 10,
  },
  participants: {
    color: "#52647c",
    fontSize: 9,
    fontWeight: "700",
  },
});
