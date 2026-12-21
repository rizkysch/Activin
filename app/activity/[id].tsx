
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { router, useLocalSearchParams } from "expo-router";
import AuthGuard from "../../components/AuthGuard";
import { fetchActivityById } from "../../data/activity";
import { Activity } from "../../types/activity";
import { addActivityToCalendar, calculateDistanceKm, Coordinates, getCurrentCoordinates, scheduleActivityReminder, shareActivity } from "../../lib/deviceAccess";
import { performHapticFeedback } from "../../lib/hapticsFeedback";

export default function ActivityDetailScreen() {
  return (
    <AuthGuard>
      <ActivityDetailContent />
    </AuthGuard>
  );
}

function ActivityDetailContent() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isJoined, setIsJoined] = useState(false);
  const [participants, setParticipants] = useState(0);
  const [deviceActionMessage, setDeviceActionMessage] = useState<string | null>(null);
  const [isUsingDeviceFeature, setIsUsingDeviceFeature] = useState(false);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadActivity = async () => {
      try {
        const foundActivity = id ? await fetchActivityById(Number(id)) : null;
        if (isMounted) {
          setActivity(foundActivity ?? null);
          setParticipants(foundActivity?.participants ?? 0);
          setLoadError(null);
        }
      } catch (error) {
        if (isMounted) {
          setLoadError(
            error instanceof Error ? error.message : "Gagal memuat aktivitas.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    void loadActivity();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleGoBack = () => router.back();
  const handleGoHome = () => router.replace("/");

  if (isLoading) {
    return (
      <View style={styles.emptyState}>
        <ActivityIndicator color="#2f80ed" />
        <Text style={styles.emptyTitle}>Memuat detail aktivitas...</Text>
      </View>
    );
  }

  if (!activity) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyTitle}>
          {loadError ?? "Aktivitas tidak ditemukan"}
        </Text>
        <Pressable onPress={handleGoHome} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const canJoin = isJoined || participants < activity.maxParticipants;

  const handleJoin = () => {
    if (!canJoin) {
      return;
    }

    if (isJoined) {
      setParticipants((current) => Math.max(0, current - 1));
      setIsJoined(false);
      performHapticFeedback("selection");
      return;
    }

    setParticipants((current) => current + 1);
    setIsJoined(true);
    performHapticFeedback("success");
  };

  const runDeviceAction = async (action: () => Promise<string>) => {
    setIsUsingDeviceFeature(true);
    setDeviceActionMessage(null);
    try {
      const message = await action();
      setDeviceActionMessage(message);
      performHapticFeedback("success");
      Alert.alert("Aktivitas", message);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Fitur perangkat gagal dijalankan.";
      setDeviceActionMessage(message);
      performHapticFeedback("error");
      Alert.alert("Tidak dapat menjalankan fitur", message);
    } finally {
      setIsUsingDeviceFeature(false);
    }
  };

  const venue: Coordinates | null = activity.latitude != null && activity.longitude != null
    ? { latitude: activity.latitude, longitude: activity.longitude, accuracy: null }
    : null;

  const deviceActions = [
    {
      label: "Kalender",
      icon: "calendar-outline" as const,
      action: async () => {
        const result = await addActivityToCalendar(activity);
        return result === "saved" ? "Aktivitas berhasil disimpan ke kalender." : result === "done" ? "Form kalender selesai. Periksa kalender perangkat untuk memastikan acara tersimpan." : "Form kalender ditutup tanpa menyimpan.";
      },
    },
    {
      label: "Pengingat",
      icon: "notifications-outline" as const,
      action: async () => {
        await scheduleActivityReminder(activity);
        return "Pengingat lokal dijadwalkan satu jam sebelum aktivitas.";
      },
    },
    {
      label: "Bagikan",
      icon: "share-social-outline" as const,
      action: async () => {
        await shareActivity(activity);
        return "Menu berbagi aktivitas dibuka.";
      },
    },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Image source={{ uri: activity.imageUrl }} style={styles.image} />

      <Text style={styles.category}>{activity.category}</Text>
      <Text style={styles.title}>{activity.title}</Text>

      <View style={styles.quickActions}>
        {deviceActions.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            disabled={isUsingDeviceFeature}
            onPress={() => void runDeviceAction(item.action)}
            style={({ pressed }) => [styles.quickAction, pressed && styles.quickActionPressed, isUsingDeviceFeature && styles.quickActionDisabled]}
          >
            <View style={styles.quickActionIcon}>
              {isUsingDeviceFeature ? <ActivityIndicator size="small" color="#2f80ed" /> : <Ionicons name={item.icon} size={21} color="#2f80ed" />}
            </View>
            <Text style={styles.quickActionLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      {deviceActionMessage ? <Text accessibilityLiveRegion="polite" style={styles.actionMessage}>{deviceActionMessage}</Text> : null}

      <View style={styles.metaBox}>
        <Text style={styles.metaLabel}>Lokasi</Text>
        <Text style={styles.metaValue}>{activity.location}</Text>
      </View>

      {venue ? (
        <View style={styles.metaBox}>
          <Text style={styles.metaLabel}>Jarak ke lokasi acara</Text>
          <Text style={styles.metaValue}>{distanceKm === null ? "Belum dihitung" : distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m garis lurus` : `${distanceKm.toFixed(1)} km garis lurus`}</Text>
          <Text style={styles.distanceNote}>Perkiraan jarak langsung, bukan rute jalan.</Text>
          <Pressable disabled={isUsingDeviceFeature} onPress={() => void runDeviceAction(async () => {
            const current = await getCurrentCoordinates();
            const distance = calculateDistanceKm(current, venue);
            setDistanceKm(distance);
            return `Jarak posisi saat ini ke venue sekitar ${distance < 1 ? `${Math.round(distance * 1000)} meter` : `${distance.toFixed(1)} km`}.`;
          })} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Bandingkan dari lokasi saya</Text></Pressable>
        </View>
      ) : null}

      <View style={styles.metaBox}>
        <Text style={styles.metaLabel}>Tanggal</Text>
        <Text style={styles.metaValue}>{activity.date}</Text>
      </View>

      <View style={styles.metaBox}>
        <Text style={styles.metaLabel}>Waktu</Text>
        <Text style={styles.metaValue}>{activity.time}</Text>
      </View>

      <View style={styles.metaBox}>
        <Text style={styles.metaLabel}>Peserta</Text>
        <Text style={styles.metaValue}>
          {participants}/{activity.maxParticipants}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isJoined ? "Batalkan keikutsertaan" : "Join Activity"}
        accessibilityState={{ disabled: !canJoin }}
        onPress={handleJoin}
        disabled={!canJoin}
        style={[
          styles.joinButton,
          isJoined && styles.joinButtonJoined,
          !canJoin && styles.joinButtonDisabled,
        ]}
      >
        <Text style={styles.joinButtonText}>
          {isJoined ? "Batalkan keikutsertaan" : "Join Activity"}
        </Text>
      </Pressable>

      <Pressable onPress={handleGoBack} style={styles.backButton}>
        <Text style={styles.backButtonText}>Back</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  content: {
    padding: 16,
    paddingBottom: 130,
  },
  image: {
    width: "100%",
    height: 240,
    borderRadius: 16,
    marginBottom: 16,
  },
  category: {
    fontSize: 14,
    color: "#4f46e5",
    fontWeight: "600",
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 16,
    color: "#111827",
  },
  metaBox: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  metaLabel: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 4,
  },
  metaValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  distanceNote: { marginTop: 5, fontSize: 12, color: "#6b7280" },
  secondaryButton: { marginTop: 8, paddingVertical: 12, paddingHorizontal: 13, borderRadius: 10, backgroundColor: "#eff6ff", alignItems: "center" as const },
  secondaryButtonText: { color: "#2f80ed", fontWeight: "700" as const },
  actionMessage: { color: "#52647c", fontSize: 13, lineHeight: 19, marginTop: 0, marginBottom: 14 },
  quickActions: { flexDirection: "row", gap: 10, marginTop: -3, marginBottom: 16 },
  quickAction: { flex: 1, minHeight: 74, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "white", borderWidth: 1, borderColor: "#e5eaf2" },
  quickActionPressed: { backgroundColor: "#eff6ff", borderColor: "#93c5fd" },
  quickActionDisabled: { opacity: 0.6 },
  quickActionIcon: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#e8f4ff" },
  quickActionLabel: { color: "#52647c", fontSize: 11, fontWeight: "700", marginTop: 5 },
  joinButton: {
    marginTop: 8,
    backgroundColor: "#0f6ce4",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  joinButtonJoined: {
    backgroundColor: "#dc2626",
  },
  joinButtonDisabled: {
    backgroundColor: "#9ca3af",
  },
  joinButtonText: {
    color: "white",
    fontWeight: "700",
  },
  backButton: {
    marginTop: 16,
    backgroundColor: "#333",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  backButtonText: {
    color: "white",
    fontWeight: "700",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 16,
  },
});
