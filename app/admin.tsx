import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import AdminGuard from "../components/AdminGuard";
import {
  fetchActivitiesForModeration,
  type ActivityReviewStatus,
  type ModerationActivity,
} from "../data/activity";
import {
  moderateActivity,
  type ActivityWorkflowAction,
} from "../lib/activityPush";

type ActivityFilter = "pending" | "all";
type ReviewAction = Exclude<ActivityWorkflowAction, "submitted">;

const statusLabels: Record<ActivityReviewStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  deleted: "Dihapus",
};

function AdminDashboard() {
  const [activities, setActivities] = useState<ModerationActivity[]>([]);
  const [filter, setFilter] = useState<ActivityFilter>("pending");
  const [isLoading, setIsLoading] = useState(true);
  const [busyActivity, setBusyActivity] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const reloadActivities = useCallback(async () => {
    setErrorMessage(null);
    try {
      setActivities(await fetchActivitiesForModeration());
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memuat aktivitas.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;
    void fetchActivitiesForModeration()
      .then((loadedActivities) => {
        if (isActive) setActivities(loadedActivities);
      })
      .catch((error: unknown) => {
        if (!isActive) return;
        setErrorMessage(
          error instanceof Error ? error.message : "Gagal memuat aktivitas.",
        );
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const runAction = async (
    activity: ModerationActivity,
    action: ReviewAction,
  ) => {
    if (busyActivity) return;

    setBusyActivity(`${activity.id}:${action}`);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const result = await moderateActivity(activity.id, action);
      const actionLabel =
        action === "approve"
          ? "Aktivitas disetujui"
          : action === "reject"
            ? "Pengajuan ditolak"
            : "Aktivitas dihapus";
      const deliverySummary =
        result.failed > 0
          ? ` Push diterima untuk ${result.sent} perangkat; ${result.failed} gagal${
              result.errors?.length ? `: ${result.errors.join("; ")}` : "."
            }`
          : result.sent > 0
            ? ` Push diterima layanan untuk ${result.sent} perangkat.`
            : " Tidak ada perangkat tujuan yang terdaftar.";

      setFeedback(`${actionLabel}.${deliverySummary}`);
      setActivities(await fetchActivitiesForModeration());
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal memproses aktivitas.",
      );
      try {
        setActivities(await fetchActivitiesForModeration());
      } catch (reloadError) {
        const reloadMessage =
          reloadError instanceof Error
            ? reloadError.message
            : "Gagal memuat ulang daftar.";
        setErrorMessage((current) =>
          current ? `${current} ${reloadMessage}` : reloadMessage,
        );
      }
    } finally {
      setBusyActivity(null);
    }
  };

  const confirmDelete = (activity: ModerationActivity) => {
    Alert.alert(
      "Hapus aktivitas?",
      `"${activity.title}" akan disembunyikan dari daftar aktivitas.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => void runAction(activity, "delete"),
        },
      ],
    );
  };

  const visibleActivities =
    filter === "pending"
      ? activities.filter((activity) => activity.status === "pending")
      : activities;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#f4f7fb" }}
      contentContainerStyle={{
        padding: 18,
        paddingBottom: 130,
        maxWidth: 760,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <View
        style={{
          padding: 20,
          borderRadius: 18,
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: "#e5eaf2",
        }}
      >
        <Text style={{ color: "#142443", fontSize: 24, fontWeight: "800" }}>
          Moderasi Aktivitas
        </Text>
        <Text style={{ marginTop: 6, color: "#68758a", lineHeight: 21 }}>
          Tinjau pengajuan user. Aktivitas baru baru terlihat oleh semua orang
          setelah disetujui.
        </Text>

        <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
          {(["pending", "all"] as const).map((option) => {
            const selected = filter === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(option)}
                style={{
                  minHeight: 42,
                  paddingHorizontal: 15,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 10,
                  backgroundColor: selected ? "#2f80ed" : "#eef2f7",
                }}
              >
                <Text
                  style={{
                    color: selected ? "white" : "#4b5563",
                    fontWeight: "700",
                  }}
                >
                  {option === "pending"
                    ? `Menunggu (${activities.filter((item) => item.status === "pending").length})`
                    : "Semua aktivitas"}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            disabled={isLoading}
            onPress={() => {
              setIsLoading(true);
              void reloadActivities();
            }}
            style={{
              minHeight: 42,
              minWidth: 44,
              marginLeft: "auto",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 10,
              backgroundColor: "#eef2f7",
            }}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#2f80ed" />
            ) : (
              <Ionicons name="refresh-outline" size={20} color="#2f80ed" />
            )}
          </Pressable>
        </View>
      </View>

      {errorMessage ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 12,
            padding: 13,
            borderRadius: 10,
            color: "#b91c1c",
            backgroundColor: "#fef2f2",
          }}
        >
          {errorMessage}
        </Text>
      ) : null}
      {feedback ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 12,
            padding: 13,
            borderRadius: 10,
            color: "#166534",
            backgroundColor: "#f0fdf4",
          }}
        >
          {feedback}
        </Text>
      ) : null}

      {isLoading && activities.length === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 36 }}>
          <ActivityIndicator color="#2f80ed" />
          <Text style={{ marginTop: 10, color: "#68758a" }}>
            Memuat aktivitas...
          </Text>
        </View>
      ) : visibleActivities.length === 0 ? (
        <View
          style={{
            marginTop: 14,
            padding: 20,
            borderRadius: 14,
            backgroundColor: "white",
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#68758a", textAlign: "center" }}>
            {filter === "pending"
              ? "Belum ada pengajuan yang menunggu persetujuan."
              : "Belum ada aktivitas."}
          </Text>
        </View>
      ) : (
        visibleActivities.map((activity) => {
          return (
            <View
              key={activity.id}
              style={{
                marginTop: 14,
                padding: 16,
                borderRadius: 14,
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#e5eaf2",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: "#142443",
                      fontSize: 17,
                      fontWeight: "800",
                    }}
                  >
                    {activity.title}
                  </Text>
                  <Text style={{ marginTop: 5, color: "#68758a" }}>
                    {activity.category} · {activity.location}
                  </Text>
                </View>
                <Text
                  style={{
                    color:
                      activity.status === "approved" ? "#047857" : "#b45309",
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  {statusLabels[activity.status]}
                </Text>
              </View>

              <Text style={{ marginTop: 10, color: "#68758a", fontSize: 12 }}>
                {activity.date} · {activity.time} · dibuat{" "}
                {new Date(activity.createdAt).toLocaleString("id-ID")}
              </Text>
              {activity.createdBy ? (
                <Text
                  numberOfLines={1}
                  style={{ marginTop: 4, color: "#9ca3af", fontSize: 11 }}
                >
                  User ID: {activity.createdBy}
                </Text>
              ) : null}

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 14,
                }}
              >
                {activity.status === "pending" ? (
                  <>
                    <ModerationButton
                      title="Setujui"
                      disabled={Boolean(busyActivity)}
                      loading={busyActivity === `${activity.id}:approve`}
                      onPress={() => void runAction(activity, "approve")}
                      color="#047857"
                    />
                    <ModerationButton
                      title="Tolak"
                      disabled={Boolean(busyActivity)}
                      loading={busyActivity === `${activity.id}:reject`}
                      onPress={() => void runAction(activity, "reject")}
                      color="#b45309"
                    />
                  </>
                ) : null}
                  <ModerationButton
                    title="Hapus"
                    disabled={Boolean(busyActivity)}
                    loading={busyActivity === `${activity.id}:delete`}
                    onPress={() => confirmDelete(activity)}
                    color="#b91c1c"
                  />
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function ModerationButton({
  title,
  disabled,
  loading,
  onPress,
  color,
}: {
  title: string;
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
  color: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 42,
        minWidth: 96,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: color,
        opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
      })}
    >
      {loading ? <ActivityIndicator size="small" color="white" /> : null}
      <Text style={{ color: "white", fontWeight: "700" }}>{title}</Text>
    </Pressable>
  );
}

export default function AdminScreen() {
  return (
    <AdminGuard>
      <AdminDashboard />
    </AdminGuard>
  );
}
