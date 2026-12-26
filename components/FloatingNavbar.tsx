import Ionicons from "@expo/vector-icons/Ionicons";
import { router, usePathname, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "./ui";
import { colors, layout, radius, space } from "./ui/theme";

const tabs: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selectedIcon: keyof typeof Ionicons.glyphMap;
  href: Href | "create";
}[] = [
  { label: "Aktivitas", icon: "compass-outline", selectedIcon: "compass", href: "/" },
  { label: "Peta", icon: "map-outline", selectedIcon: "map", href: "/map" },
  { label: "Buat", icon: "add", selectedIcon: "add", href: "create" },
  { label: "Aktivitas Saya", icon: "calendar-outline", selectedIcon: "calendar", href: "/my-activities" as Href },
  { label: "Profil", icon: "person-outline", selectedIcon: "person", href: "/auth" },
];

export default function FloatingNavbar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const isHome = pathname === "/" || pathname.startsWith("/activity/") || pathname === "/organizer";

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.tabs}>
        {tabs.map(tab => {
          const create = tab.href === "create";
          const active = tab.href === "/" ? isHome : pathname === tab.href ||
            (tab.href === "/auth" && (pathname === "/admin" || pathname === "/admin-moderation"));
          return (
            <Pressable
              key={tab.label}
              accessibilityRole={create ? "button" : "tab"}
              accessibilityLabel={create ? "Buat aktivitas" : tab.label}
              accessibilityState={create ? undefined : { selected: active }}
              onPress={() => {
                if (tab.href === "create") {
                  if (pathname === "/") router.setParams({ create: "1" });
                  else router.push({ pathname: "/", params: { create: "1" } });
                } else if (pathname !== tab.href) router.replace(tab.href);
              }}
              style={({ pressed }) => [
                styles.item, (tab.href === "/map" || tab.href === "/my-activities") && styles.innerTab,
                pressed && { backgroundColor: colors.tint },
              ]}>
              <View style={[styles.icon, create && styles.add]}>
                <Ionicons name={active ? tab.selectedIcon : tab.icon} size={create ? 26 : 23}
                  color={create ? colors.surface : active ? colors.primary : colors.muted} />
              </View>
              <AppText variant="caption" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}
                tone={active || create ? "pressed" : "muted"}>{tab.label}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 100, elevation: 4,
    alignItems: "center", backgroundColor: colors.surface,
  },
  tabs: {
    width: "100%", maxWidth: layout.contentWidth, height: layout.tabBarHeight,
    flexDirection: "row", paddingHorizontal: space.xs, borderTopWidth: 1, borderColor: colors.border,
  },
  item: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", gap: 2 },
  innerTab: { flex: 1.45 },
  icon: { height: 32, width: 44, justifyContent: "center", alignItems: "center" },
  add: { backgroundColor: colors.primary, borderRadius: radius.control },
});
