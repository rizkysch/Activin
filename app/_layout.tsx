import { Stack, useRootNavigationState, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { colors, fonts, typography, TypographyContext, useTypography } from "../components/ui/theme";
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
  const type = useTypography();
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
          backgroundColor: colors.surface,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontFamily: type.section.fontFamily,
          fontSize: type.section.fontSize,
          fontWeight: type.section.fontFamily ? undefined : "600",
        },
        headerShadowVisible: false,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Aktivitas" }} />
      <Stack.Screen name="auth" options={{ title: "Profil" }} />
      <Stack.Screen name="admin" options={{ title: "Panel Admin" }} />
      <Stack.Screen name="admin-moderation" options={{ title: "Moderasi aktivitas" }} />
      <Stack.Screen name="my-activities" options={{ title: "Aktivitas Saya" }} />
      <Stack.Screen name="organizer" options={{ title: "Profil penyelenggara" }} />
      <Stack.Screen name="notes" options={{ title: "Catatan" }} />
      <Stack.Screen name="haptics" options={{ title: "Uji Getaran" }} />
      <Stack.Screen name="battery" options={{ title: "Status Baterai" }} />
      <Stack.Screen name="device-lab" options={{ title: "Lab Perangkat" }} />
      <Stack.Screen name="map" options={{ title: "Peta Aktivitas" }} />
      <Stack.Screen name="demo" options={{ title: "demo modul 5" }} />
      <Stack.Screen name="local-notifications" options={{ title: "Notifikasi Lokal" }} />
      <Stack.Screen name="push-registration" options={{ title: "Registrasi Push" }} />
      <Stack.Screen name="notification-routing" options={{ title: "Receiver & Routing" }} />
      <Stack.Screen name="module-6" options={{ title: "Notifikasi Aktivitas" }} />
      <Stack.Screen
        name="activity/[id]"
        options={{ title: "Detail Aktivitas" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts(fonts);
  return (
    <AuthProvider>
      <TypographyContext.Provider value={loaded ? typography.inter : typography.system}>
        <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <RootStack />
          <FloatingNavbar />
        </View>
      </TypographyContext.Provider>
    </AuthProvider>
  );
}
