import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { router, useLocalSearchParams, type Href } from "expo-router";
import AuthGuard from "../../components/AuthGuard";
import { fetchActivityById, hideOwnActivity } from "../../data/activity";
import { Activity } from "../../types/activity";
import { addActivityToCalendar, calculateDistanceKm, Coordinates, getCurrentCoordinates, shareActivity } from "../../lib/deviceAccess";
import ActivityReminder from "../../components/ActivityReminder";
import { useAuth } from "../../contexts/AuthContext";
import { getSupabaseClient, isSupabaseConfigured } from "../../lib/supabase";
import * as Notifications from "expo-notifications";
import { joinConfirmationEnabled } from "../../lib/pushNotifications";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityCover, ActivityFact, ActivityHeading } from "../../components/ActivityOverview";
import { AppText, Button } from "../../components/ui";
import { colors, layout, radius, space } from "../../components/ui/theme";

type Membership = {
  joined: boolean;
  changed: boolean;
  host: boolean;
  approved: boolean;
  participants: number;
  capacity: number;
};

async function membershipState(activityId: number, join: boolean | null): Promise<Membership> {
  const { data, error } = await getSupabaseClient().rpc("activity_membership_state", {
    p_activity_id: activityId, p_join: join,
  });
  if (error || !data) {
    throw new Error(error?.code === "PGRST202"
      ? "Fitur peserta belum aktif. Admin perlu menerapkan migrasi Tahap C."
      : "Status peserta tidak dapat dikonfirmasi. Periksa koneksi dan muat ulang.");
  }
  return data as Membership;
}

export default function ActivityDetailScreen() {
  return (
    <AuthGuard>
      <ActivityDetailContent />
    </AuthGuard>
  );
}

function ActivityDetailContent() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [membershipError, setMembershipError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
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
          setLoadError(null);
          setMembership(null);
          setMembershipError(null);
          if (foundActivity && isSupabaseConfigured && user) {
            try {
              const state = await membershipState(foundActivity.id, null);
              if (isMounted) setMembership(state);
            } catch (error) {
              if (isMounted) setMembershipError(error instanceof Error ? error.message : "Status peserta belum tersedia.");
            }
          }
        }
      } catch (error) {
        if (isMounted) {
          setLoadError(error instanceof Error ? error.message : "Gagal memuat aktivitas.");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    setIsLoading(true);
    setActivity(null);
    setDeviceActionMessage(null);
    void loadActivity();
    return () => { isMounted = false; };
  }, [id, user, reload]);

  const handleGoBack = () => router.back();
  const handleGoHome = () => router.replace("/");

  if (isLoading || !activity) {
    return (
      <View style={styles.empty}>
        {isLoading ? <ActivityIndicator color={colors.primary} /> :
          <Ionicons name="calendar-outline" size={32} color={colors.secondary} />}
        <AppText variant="label" style={{ textAlign: "center" }}>
          {isLoading ? "Memuat detail aktivitas…" : loadError ?? "Aktivitas tidak ditemukan"}
        </AppText>
        {!isLoading && <Button label="Kembali ke Aktivitas" onPress={handleGoHome} />}
      </View>
    );
  }

  const participants = membership?.participants ?? activity.participants;
  const capacity = membership?.capacity ?? activity.maxParticipants;
  const remaining = Math.max(0, capacity - participants);
  const isJoined = membership?.joined ?? false;
  const blocked = !membership || (!isJoined && (membership.host || !membership.approved || !remaining));
  const status = !membership ? "Status belum tersedia"
    : membership.host ? "Anda penyelenggara"
    : isJoined ? "Anda sudah bergabung" : "Anda belum bergabung";

  const handleMembership = async () => {
    if (blocked || isUsingDeviceFeature || !user) return;
    setIsUsingDeviceFeature(true);
    setDeviceActionMessage(null);
    try {
      const state = await membershipState(activity.id, !isJoined);
      setMembership(state);
      if (!state.changed) {
        setDeviceActionMessage(state.joined ? "Anda sudah terdaftar." : isJoined
          ? "Anda sudah tidak terdaftar." : "Aktivitas sudah penuh atau tidak menerima peserta.");
        return;
      }
      if (!state.joined) {
        setDeviceActionMessage("Keikutsertaan dibatalkan.");
        return;
      }
      setDeviceActionMessage("Berhasil bergabung.");
      try {
        const permission = await Notifications.getPermissionsAsync();
        if (permission.granted && await joinConfirmationEnabled(user.id)) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "Kamu bergabung!",
              body: `Sampai jumpa di ${activity.title} · ${activity.date} ${activity.time}.`,
              data: { screen: "activity", activityId: activity.id, kind: "joined_activity" },
            },
            trigger: null,
          });
        }
      } catch {
        setDeviceActionMessage("Berhasil bergabung. Notifikasi lokal tidak dapat ditampilkan.");
      }
    } catch (error) {
      setMembership(null);
      setMembershipError(error instanceof Error ? error.message : "Muat ulang untuk memeriksa keikutsertaan.");
    } finally {
      setIsUsingDeviceFeature(false);
    }
  };

  const runDeviceAction = async (action: () => Promise<string>) => {
    setIsUsingDeviceFeature(true);
    setDeviceActionMessage(null);
    try {
      const message = await action();
      setDeviceActionMessage(message);
      Alert.alert("Aktivitas", message);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Fitur perangkat gagal dijalankan.";
      setDeviceActionMessage(message);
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
    { label: "Pengingat" } as const,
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
    <View style={[styles.screen, { paddingBottom: layout.tabBarHeight + insets.bottom,
      paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ActivityCover uri={activity.imageUrl} />
        <ActivityHeading category={activity.category} title={activity.title} />
        <View style={styles.section}>
          <ActivityFact icon="calendar-outline" label="Jadwal" value={`${activity.date} · ${activity.time}`} />
          <ActivityFact icon="location-outline" label="Lokasi" value={activity.location}>
            {venue && <>
              {distanceKm !== null && <AppText variant="detail" tone="muted">
                {distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`} garis lurus dari posisi Anda
              </AppText>}
              <Pressable accessibilityRole="button" disabled={isUsingDeviceFeature} style={styles.link}
                onPress={() => void runDeviceAction(async () => {
                  const current = await getCurrentCoordinates();
                  const distance = calculateDistanceKm(current, venue);
                  setDistanceKm(distance);
                  return `Jarak posisi saat ini ke venue sekitar ${distance < 1 ? `${Math.round(distance * 1000)} meter` : `${distance.toFixed(1)} km`}.`;
                })}>
                <Ionicons name="locate-outline" size={18} color={colors.primary} />
                <AppText variant="detail" tone="pressed" style={{ flexShrink: 1 }}>Bandingkan dari lokasi saya</AppText>
              </Pressable>
            </>}
          </ActivityFact>
          <ActivityFact icon="people-outline" label="Peserta"
            value={`${participants}/${capacity} · ${remaining ? `${remaining} tempat tersisa` : "Penuh"}`}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${capacity > 0 ? Math.min(100, participants / capacity * 100) : 0}%` }]} />
            </View>
            <AppText variant="detail" tone={membershipError ? "dangerText" : isJoined ? "successText" : "muted"}
              accessibilityLiveRegion="polite">
              {membershipError ?? status}{membership && !membership.approved ? " · Belum dibuka untuk peserta" : ""}
            </AppText>
            {isSupabaseConfigured && (
              <Pressable accessibilityRole="button" disabled={isUsingDeviceFeature} style={styles.link}
                onPress={() => setReload(value => value + 1)}>
                <Ionicons name="refresh-outline" size={17} color={colors.primary} />
                <AppText variant="detail" tone="pressed" style={{ flexShrink: 1 }}>Muat ulang status peserta</AppText>
              </Pressable>
            )}
          </ActivityFact>
        </View>

        <View style={styles.tools}>
          {deviceActions.map(item => !item.action ? (
            <ActivityReminder key={activity.id} activity={activity} disabled={isUsingDeviceFeature} />
          ) : (
            <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label}
              disabled={isUsingDeviceFeature} onPress={() => void runDeviceAction(item.action)}
              style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.tint },
                isUsingDeviceFeature && { opacity: 0.5 }]}>
              <Ionicons name={item.icon} size={22} color={colors.primary} />
              <AppText variant="detail" style={{ textAlign: "center" }}>{item.label}</AppText>
            </Pressable>
          ))}
        </View>
        {activity.organizerId ? (
          <Pressable accessibilityRole="button" style={styles.organizer}
            onPress={() => router.push({ pathname: "/organizer", params: { activityId: String(activity.id) } } as Href)}>
            <Ionicons name="person-circle-outline" size={32} color={colors.muted} />
            <View style={{ flex: 1, gap: space.xs }}>
              <AppText variant="label">{activity.organizerId === user?.id ? "Diselenggarakan oleh Anda" : "Penyelenggara"}</AppText>
              <AppText variant="detail" tone="muted">Lihat profil dan kegiatan publik</AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
          </Pressable>
        ) : <AppText variant="detail" tone="muted">Penyelenggara belum tercatat</AppText>}

        {isSupabaseConfigured && user && activity.organizerId === user.id && (
          <Button variant="danger" label="Hapus kegiatan saya" disabled={isUsingDeviceFeature}
            onPress={() => Alert.alert("Hapus kegiatan ini?", `“${activity.title}” akan hilang dari katalog, peta dan daftar peserta. Data tetap disimpan.`, [
              { text: "Batal", style: "cancel" },
              { text: "Hapus kegiatan", style: "destructive", onPress: async () => {
                setIsUsingDeviceFeature(true);
                try {
                  await hideOwnActivity(activity);
                  if (router.canGoBack()) router.back();
                  else router.replace("/");
                } catch (reason) {
                  Alert.alert("Kegiatan belum dihapus", reason instanceof Error ? reason.message : "Coba lagi.");
                } finally {
                  setIsUsingDeviceFeature(false);
                }
              } },
            ])} />
        )}
        <Button variant="secondary" label="Kembali" onPress={handleGoBack} />
      </ScrollView>

      {(deviceActionMessage || isUsingDeviceFeature || (membership && !membership.host)) && (
        <View style={styles.footer}>
          {deviceActionMessage && (
            <ScrollView style={{ maxHeight: 78, flexGrow: 0 }}>
              <AppText accessibilityLiveRegion="polite" variant="detail" tone="muted">{deviceActionMessage}</AppText>
            </ScrollView>
          )}
          {isUsingDeviceFeature && <ActivityIndicator color={colors.primary} />}
          {membership && !membership.host && (
            <Button variant={isJoined ? "danger" : "primary"} disabled={blocked || isUsingDeviceFeature}
              onPress={() => void handleMembership()}
              label={isJoined ? "Batalkan keikutsertaan" : !membership.approved ? "Belum dibuka"
                : remaining ? "Gabung aktivitas" : "Aktivitas penuh"} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { alignSelf: "center", width: "100%", maxWidth: layout.contentWidth, padding: space.lg, gap: space.xl },
  section: { borderTopWidth: 1, borderColor: colors.border, paddingTop: space.xl, gap: space.lg },
  link: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  track: { backgroundColor: colors.border, height: 5, borderRadius: radius.small, marginVertical: space.xs },
  fill: { backgroundColor: colors.primary, height: "100%", borderRadius: radius.small },
  tools: { flexDirection: "row", flexWrap: "wrap", borderColor: colors.border, borderTopWidth: 1, borderBottomWidth: 1 },
  tool: { flex: 1, minWidth: 88, paddingVertical: space.lg, alignItems: "center", gap: space.sm },
  organizer: { flexDirection: "row", alignItems: "center", gap: space.md },
  footer: {
    alignSelf: "center", width: "100%", maxWidth: layout.contentWidth, paddingHorizontal: space.lg,
    paddingVertical: space.md, gap: space.sm, borderTopWidth: 1, borderColor: colors.border,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xxl, gap: space.lg },
});
