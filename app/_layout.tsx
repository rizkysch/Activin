import { Stack, useRootNavigationState, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { AuthProvider } from "../contexts/AuthContext";
import * as Notifications from "expo-notifications";
import FloatingNavbar from "../components/FloatingNavbar";
import { routeToMissionScreen } from "../lib/notificationRouting";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function RootStack() {
  const router = useRouter();
  const navigationState = useRootNavigationState();
  const handledResponses = useRef(new Set<string>());

  useEffect(() => {
    if (!navigationState?.key) return;

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const notification = response.notification;
      const responseKey = `${notification.request.identifier}:${notification.date}`;
      if (handledResponses.current.has(responseKey)) return;
      handledResponses.current.add(responseKey);
      routeToMissionScreen(notification.request.content.data, router);
    };

    const responseSubscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handleResponse(response);
      void Notifications.clearLastNotificationResponseAsync();
    }).catch((error: unknown) => {
      console.warn("Tidak dapat membaca respons notifikasi terakhir.", error);
    });

    return () => responseSubscription.remove();
  }, [navigationState?.key, router]);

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
      <Stack.Screen name="notes" options={{ title: "Catatan" }} />
      <Stack.Screen name="haptics" options={{ title: "Uji Getaran" }} />
      <Stack.Screen name="battery" options={{ title: "Status Baterai" }} />
      <Stack.Screen name="device-lab" options={{ title: "Lab Perangkat" }} />
      <Stack.Screen name="demo" options={{ title: "demo modul 5" }} />
      <Stack.Screen name="local-notifications" options={{ title: "Notifikasi Lokal" }} />
      <Stack.Screen name="push-registration" options={{ title: "Registrasi Push" }} />
      <Stack.Screen name="notification-routing" options={{ title: "Receiver & Routing" }} />
      <Stack.Screen
        name="activity/[id]"
        options={{ title: "Detail Aktivitas" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <View style={{ flex: 1 }}>
        <RootStack />
        <FloatingNavbar />
      </View>
    </AuthProvider>
  );
}
