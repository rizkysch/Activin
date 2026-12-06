import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";

type HapticOption = {
  id: string;
  title: string;
  description: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  run: () => Promise<void>;
};

type Feedback = {
  kind: "success" | "error";
  message: string;
};

const impactOptions: HapticOption[] = [
  {
    id: "light",
    title: "Light Impact",
    description: "Getaran ringan untuk sentuhan lembut.",
    color: "#2f80ed",
    icon: "hand-left-outline",
    run: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  },
  {
    id: "medium",
    title: "Medium Impact",
    description: "Getaran sedang dengan intensitas seimbang.",
    color: "#7c3aed",
    icon: "hand-left-outline",
    run: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  },
  {
    id: "heavy",
    title: "Heavy Impact",
    description: "Getaran kuat untuk respons yang lebih tegas.",
    color: "#ea580c",
    icon: "hand-left-outline",
    run: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  },
];

const notificationOptions: HapticOption[] = [
  {
    id: "success",
    title: "Success Notification",
    description: "Pola notifikasi untuk menandai keberhasilan.",
    color: "#16a34a",
    icon: "checkmark-circle-outline",
    run: () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  },
  {
    id: "warning",
    title: "Warning Notification",
    description: "Pola notifikasi untuk memberikan peringatan.",
    color: "#d97706",
    icon: "warning-outline",
    run: () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  },
  {
    id: "error",
    title: "Error Notification",
    description: "Pola notifikasi untuk menandai kegagalan.",
    color: "#dc2626",
    icon: "close-circle-outline",
    run: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  },
];

export default function HapticsScreen() {
  const [activeTest, setActiveTest] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const playHaptic = async (option: HapticOption) => {
    if (activeTest) return;

    setActiveTest(option.id);
    setFeedback(null);
    try {
      await option.run();
      setFeedback({
        kind: "success",
        message: `${option.title}: permintaan haptic telah dijalankan.`,
      });
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? `Tidak dapat menjalankan haptic: ${error.message}`
            : "Tidak dapat menjalankan haptic pada perangkat ini.",
      });
    } finally {
      setActiveTest(null);
    }
  };

  const renderOption = (option: HapticOption) => {
    const isActive = activeTest === option.id;

    return (
      <Pressable
        key={option.id}
        accessibilityRole="button"
        accessibilityLabel={`${option.title}. ${option.description}`}
        disabled={activeTest !== null}
        onPress={() => void playHaptic(option)}
        style={({ pressed }) => ({
          minHeight: 76,
          flexDirection: "row",
          alignItems: "center",
          padding: 14,
          borderRadius: 16,
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: pressed ? option.color : "#e5eaf2",
          opacity: activeTest !== null && !isActive ? 0.55 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        })}
      >
        <View
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 14,
            backgroundColor: `${option.color}14`,
          }}
        >
          <Ionicons name={option.icon} size={22} color={option.color} />
        </View>
        <View style={{ flex: 1, marginLeft: 13 }}>
          <Text style={{ color: "#142443", fontSize: 15, fontWeight: "700" }}>
            {option.title}
          </Text>
          <Text
            style={{
              marginTop: 4,
              color: "#68758a",
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            {option.description}
          </Text>
        </View>
        {isActive ? (
          <ActivityIndicator color={option.color} />
        ) : (
          <Ionicons name="play-circle-outline" size={23} color={option.color} />
        )}
      </Pressable>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
        padding: 20,
        paddingBottom: 130,
      }}
    >
      <Text
        style={{
          color: "#2f80ed",
          fontSize: 12,
          fontWeight: "800",
          letterSpacing: 1.4,
        }}
      >
        DEVICE ACCESS · EXPO HAPTICS
      </Text>
      <Text
        style={{
          marginTop: 8,
          color: "#142443",
          fontSize: 28,
          fontWeight: "800",
        }}
      >
        Uji getaran perangkat
      </Text>
      <Text style={{ marginTop: 6, color: "#68758a", fontSize: 15, lineHeight: 22 }}>
        Pilih jenis respons untuk merasakan haptic feedback di perangkatmu.
      </Text>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginTop: 20,
          marginBottom: 24,
          padding: 15,
          borderRadius: 16,
          backgroundColor: "#e8f4ff",
        }}
      >
        <Ionicons name="phone-portrait-outline" size={22} color="#2f80ed" />
        <Text
          style={{
            flex: 1,
            marginLeft: 11,
            color: "#35516f",
            fontSize: 13,
            lineHeight: 19,
          }}
        >
          Coba di HP dengan getaran aktif. Respons dapat berbeda sesuai model
          perangkat dan pengaturan sistem.
        </Text>
      </View>

      <Text
        style={{
          marginBottom: 10,
          color: "#142443",
          fontSize: 13,
          fontWeight: "800",
          letterSpacing: 1,
        }}
      >
        IMPACT
      </Text>
      <View style={{ gap: 10 }}>{impactOptions.map(renderOption)}</View>

      <Text
        style={{
          marginTop: 24,
          marginBottom: 10,
          color: "#142443",
          fontSize: 13,
          fontWeight: "800",
          letterSpacing: 1,
        }}
      >
        NOTIFICATION
      </Text>
      <View style={{ gap: 10 }}>{notificationOptions.map(renderOption)}</View>

      {feedback ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 18,
            padding: 13,
            borderRadius: 12,
            backgroundColor: feedback.kind === "success" ? "#f0fdf4" : "#fef2f2",
          }}
        >
          <Text
            style={{
              color: feedback.kind === "success" ? "#166534" : "#b91c1c",
              lineHeight: 20,
            }}
          >
            {feedback.message}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
