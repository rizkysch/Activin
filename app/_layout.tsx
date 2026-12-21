import { Stack, router, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { AuthProvider } from "../contexts/AuthContext";
import * as Notifications from "expo-notifications";
import FloatingNavbar from "../components/FloatingNavbar";

const staticNotificationRoutes = new Set([
  "/",
  "/auth",
  "/notes",
  "/haptics",
  "/battery",
  "/device-lab",
  "/camera-lab",
  "/push",
  "/admin",
]);

function isNotificationData(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidNotificationRoute(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//")
  ) {
    return false;
  }

  const pathname = value.split(/[?#]/, 1)[0];
  return (
    staticNotificationRoutes.has(pathname) ||
    /^\/activity\/\d+$/.test(pathname)
  );
}

function routeFromNotificationData(data: Record<string, unknown> | undefined) {
  const screen = data?.screen;
  router.push(isValidNotificationRoute(screen) ? (screen as Href) : "/");
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function RootStack() {
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: "#142443",
        },
        headerTintColor: "#fff",
        headerTitleStyle: {
          fontWeight: "700",
        },
        headerShadowVisible: false,
        contentStyle: {
          backgroundColor: "#f4f7fb",
        },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Aktivitas" }} />
      <Stack.Screen name="auth" options={{ title: "Akun" }} />
      <Stack.Screen name="admin" options={{ title: "Moderasi Aktivitas" }} />
      <Stack.Screen name="notes" options={{ title: "Catatan" }} />
      <Stack.Screen name="haptics" options={{ title: "Uji Getaran" }} />
      <Stack.Screen name="battery" options={{ title: "Status Baterai" }} />
      <Stack.Screen name="device-lab" options={{ title: "Lab Perangkat" }} />
       <Stack.Screen name="camera-lab" options={{ title: "Lab camera" }} />
      <Stack.Screen
        name="activity/[id]"
        options={{ title: "Detail Aktivitas" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const lastHandledResponse = useRef<string | null>(null);

  useEffect(() => {
    const handleNotificationResponse = (
      response: Notifications.NotificationResponse,
    ) => {
      const responseKey = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      if (lastHandledResponse.current === responseKey) return;
      lastHandledResponse.current = responseKey;

      const data = response.notification.request.content.data;
      routeFromNotificationData(isNotificationData(data) ? data : undefined);
    };

    const receivedSubscription =
      Notifications.addNotificationReceivedListener((notification) => {
        console.log(
          "Notifikasi diterima saat aplikasi aktif:",
          notification.request.content,
        );
      });

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse,
      );

    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handleNotificationResponse(response);
      })
      .catch((error: unknown) => {
        console.error("Gagal membaca respons notifikasi terakhir:", error);
      });

    return () => {
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, []);

  return (
    <AuthProvider>
      <View style={{ flex: 1 }}>
        <RootStack />
        <FloatingNavbar />
      </View>
    </AuthProvider>
  );
}
