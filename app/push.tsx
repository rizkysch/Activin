import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { registerForPushNotificationsAsync } from "../lib/notificationService";
import {
  getCurrentActivityPushUserId,
  savePushTokenForUser,
} from "../lib/activityPush";

type Feedback = { tone: "success" | "error"; message: string } | null;

const palette = {
  ink: "#142443",
  blue: "#2f80ed",
  muted: "#68758a",
  border: "#e5eaf2",
  background: "#f4f7fb",
};

export default function PushNotificationsScreen() {
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [tokenSaved, setTokenSaved] = useState<boolean | null>(null);

  const register = async () => {
    if (loading) return;

    setLoading(true);
    setFeedback(null);
    setExpoPushToken(null);
    setTokenSaved(null);
    let token: string | null = null;
    try {
      token = await registerForPushNotificationsAsync();
      setExpoPushToken(token);
      if (!token) return;

      const userId = await getCurrentActivityPushUserId();
      await savePushTokenForUser(userId, token);
      setTokenSaved(true);
      setFeedback({ tone: "success", message: "Token didapat dan tersimpan." });
    } catch (error: unknown) {
      if (token) setTokenSaved(false);
      setFeedback({
        tone: "error",
        message: error instanceof Error
          ? token
            ? `Token didapat tetapi gagal disimpan: ${error.message}`
            : error.message
          : "Terjadi kesalahan saat mendaftarkan perangkat.",
      });
    } finally {
      setLoading(false);
    }
  };

  const copyToken = async () => {
    if (!expoPushToken) return;

    try {
      await Clipboard.setStringAsync(expoPushToken);
      setFeedback({ tone: "success", message: "Token berhasil disalin." });
    } catch (error) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error ? error.message : "Token gagal disalin.",
      });
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: 18,
        paddingBottom: 130,
        maxWidth: 640,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <View
        style={{
          padding: 22,
          borderRadius: 22,
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: palette.border,
        }}
      >
        <View
          style={{
            width: 52,
            height: 52,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 17,
            backgroundColor: "#e8f4ff",
          }}
        >
          <Ionicons name="notifications-outline" size={27} color={palette.blue} />
        </View>
        <Text
          style={{
            marginTop: 16,
            color: palette.ink,
            fontSize: 23,
            fontWeight: "800",
          }}
        >
          Remote Push Notifications
        </Text>
        <Text style={{ marginTop: 7, color: palette.muted, lineHeight: 21 }}>
          Daftarkan perangkat fisik untuk mendapatkan Expo Push Token Activin.
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: loading, disabled: loading }}
          disabled={loading}
          onPress={() => void register()}
          style={({ pressed }) => ({
            minHeight: 50,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 9,
            marginTop: 20,
            paddingHorizontal: 14,
            borderRadius: 13,
            backgroundColor: pressed ? "#246bd0" : palette.blue,
            opacity: loading ? 0.75 : 1,
          })}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Ionicons name="key-outline" size={19} color="white" />
          )}
          <Text style={{ color: "white", fontWeight: "700" }}>
            {loading ? "Mendaftarkan..." : "Daftarkan & Ambil Push Token"}
          </Text>
        </Pressable>

        {expoPushToken ? (
          <View
            style={{
              marginTop: 18,
              padding: 14,
              borderRadius: 13,
              backgroundColor: "#f8fafc",
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <Text
              style={{
                color: palette.ink,
                fontSize: 12,
                fontWeight: "800",
                letterSpacing: 0.5,
              }}
            >
              EXPO PUSH TOKEN
            </Text>
            <Text
              selectable
              style={{
                marginTop: 8,
                color: palette.muted,
                fontSize: 12,
                lineHeight: 18,
              }}
            >
              {expoPushToken}
            </Text>
            <Text
              style={{
                marginTop: 8,
                color: tokenSaved === false ? "#b91c1c" : "#047857",
                fontSize: 12,
                lineHeight: 18,
              }}
            >
              {tokenSaved
                ? "Perangkat tersimpan untuk menerima pemberitahuan aktivitas baru."
                : "Token berhasil diambil, tetapi belum tersimpan untuk pemberitahuan aktivitas baru."}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void copyToken()}
              style={({ pressed }) => ({
                minHeight: 42,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                marginTop: 12,
                borderRadius: 10,
                backgroundColor: pressed ? "#d8eaff" : "#e8f4ff",
              })}
            >
              <Ionicons name="copy-outline" size={17} color={palette.blue} />
              <Text style={{ color: palette.blue, fontWeight: "700" }}>
                Salin Token
              </Text>
            </Pressable>
          </View>
        ) : null}

        {feedback ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{
              marginTop: 12,
              color: feedback.tone === "error" ? "#b91c1c" : "#047857",
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {feedback.message}
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}
