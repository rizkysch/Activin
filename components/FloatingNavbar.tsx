import Ionicons from "@expo/vector-icons/Ionicons";
import { router, usePathname, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { performHapticFeedback } from "../lib/hapticsFeedback";

const tabs: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
}[] = [
  { label: "Home", icon: "home-outline", href: "/" },
  { label: "Perangkat", icon: "hardware-chip-outline", href: "/device-lab" },
  { label: "Catatan", icon: "create-outline", href: "/notes" },
  { label: "Getaran", icon: "phone-portrait-outline", href: "/haptics" },
  { label: "Baterai", icon: "battery-half-outline", href: "/battery" },
  { label: "Akun", icon: "person-outline", href: "/auth" },
];

export default function FloatingNavbar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const isHome = pathname === "/" || pathname.startsWith("/activity/");

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 100,
        elevation: 100,
        alignItems: "center",
      }}
    >
      <View
        style={{
          width: "94%",
          maxWidth: 760,
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-around",
          marginBottom: Math.max(insets.bottom, 10) + 10,
          paddingHorizontal: 5,
          paddingVertical: 7,
          borderRadius: 22,
          backgroundColor: "rgba(255,255,255,0.97)",
          borderWidth: 1,
          borderColor: "#e7ecf3",
          shadowColor: "#142443",
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: 0.14,
          shadowRadius: 14,
          elevation: 12,
        }}
      >
        {tabs.map((tab) => {
          const active = tab.href === "/" ? isHome : pathname === tab.href;
          return (
            <Pressable
              key={tab.label}
              accessibilityRole="button"
              accessibilityLabel={`Buka halaman ${tab.label}`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (pathname !== tab.href) {
                  performHapticFeedback("selection");
                  router.replace(tab.href);
                }
              }}
              style={({ pressed }) => ({
                flex: 1,
                minWidth: 0,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 4,
                opacity: pressed ? 0.62 : 1,
              })}
            >
              <Ionicons
                name={tab.icon}
                size={20}
                color={active ? "#2f80ed" : "#718096"}
              />
              <Text
                numberOfLines={1}
                style={{
                  marginTop: 3,
                  color: active ? "#2f80ed" : "#718096",
                  fontSize: 9,
                  fontWeight: active ? "800" : "600",
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
