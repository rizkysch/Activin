import { Stack } from "expo-router";
import { View } from "react-native";
import { AuthProvider } from "../contexts/AuthContext";
import * as Notifications from "expo-notifications";
import FloatingNavbar from "../components/FloatingNavbar";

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
  return (
    <AuthProvider>
      <View style={{ flex: 1 }}>
        <RootStack />
        <FloatingNavbar />
      </View>
    </AuthProvider>
  );
}
