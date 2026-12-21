import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Battery from "expo-battery";

function getBatteryStateLabel(state: Battery.BatteryState): string {
  switch (state) {
    case Battery.BatteryState.CHARGING:
      return "Sedang mengisi daya";
    case Battery.BatteryState.FULL:
      return "Baterai penuh";
    case Battery.BatteryState.UNPLUGGED:
      return "Tidak terhubung ke pengisi daya";
    case Battery.BatteryState.NOT_CHARGING:
      return "Terhubung, tetapi tidak mengisi daya";
    default:
      return "Status pengisian tidak diketahui";
  }
}

export default function BatteryScreen() {
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [powerState, setPowerState] = useState<Battery.PowerState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const subscriptions: { remove: () => void }[] = [];

    const loadPowerState = async () => {
      try {
        const available = await Battery.isAvailableAsync();
        if (!isMounted) return;

        setIsSupported(available);
        if (!available) return;

        subscriptions.push(
          Battery.addBatteryLevelListener(({ batteryLevel }) => {
            if (isMounted) {
              setPowerState((current) =>
                current ? { ...current, batteryLevel } : current,
              );
            }
          }),
          Battery.addBatteryStateListener(({ batteryState }) => {
            if (isMounted) {
              setPowerState((current) =>
                current ? { ...current, batteryState } : current,
              );
            }
          }),
          Battery.addLowPowerModeListener(({ lowPowerMode }) => {
            if (isMounted) {
              setPowerState((current) =>
                current ? { ...current, lowPowerMode } : current,
              );
            }
          }),
        );

        setPowerState(await Battery.getPowerStateAsync());
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? `Tidak dapat membaca status baterai: ${loadError.message}`
              : "Tidak dapat membaca status baterai perangkat.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadPowerState();

    return () => {
      isMounted = false;
      subscriptions.forEach((subscription) => subscription.remove());
    };
  }, []);

  const refreshPowerState = async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      setPowerState(await Battery.getPowerStateAsync());
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? `Tidak dapat memperbarui status baterai: ${refreshError.message}`
          : "Tidak dapat memperbarui status baterai perangkat.",
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const batteryPercent =
    powerState && powerState.batteryLevel >= 0
      ? Math.round(powerState.batteryLevel * 100)
      : null;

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
        DEVICE ACCESS · EXPO BATTERY
      </Text>
      <Text
        style={{
          marginTop: 8,
          color: "#142443",
          fontSize: 28,
          fontWeight: "800",
        }}
      >
        Status baterai
      </Text>
      <Text
        style={{
          marginTop: 6,
          color: "#68758a",
          fontSize: 15,
          lineHeight: 22,
        }}
      >
        Lihat daya perangkat dan status pengisian secara langsung.
      </Text>

      {isSupported === false ? (
        <View
          style={{
            marginTop: 20,
            padding: 16,
            borderRadius: 16,
            backgroundColor: "#fff7ed",
            borderWidth: 1,
            borderColor: "#fed7aa",
          }}
        >
          <Text style={{ color: "#9a3412", fontWeight: "700" }}>
            Informasi baterai tidak didukung pada perangkat ini.
          </Text>
          <Text style={{ marginTop: 6, color: "#9a3412", lineHeight: 20 }}>
            Coba gunakan perangkat Android atau iPhone fisik. iOS Simulator tidak
            menyediakan akses status baterai.
          </Text>
        </View>
      ) : (
        <>
          <View
            style={{
              alignItems: "center",
              marginTop: 22,
              padding: 22,
              borderRadius: 20,
              backgroundColor: "white",
              borderWidth: 1,
              borderColor: "#e5eaf2",
            }}
          >
            <View
              style={{
                width: 76,
                height: 76,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 24,
                backgroundColor: "#e8f4ff",
              }}
            >
              <Ionicons
                name={
                  powerState?.batteryState === Battery.BatteryState.CHARGING
                    ? "battery-charging-outline"
                    : "battery-half-outline"
                }
                size={38}
                color="#2f80ed"
              />
            </View>
            {isLoading ? (
              <ActivityIndicator
                style={{ marginTop: 16 }}
                color="#2f80ed"
                accessibilityLabel="Memuat status baterai"
              />
            ) : (
              <Text
                accessibilityLabel={
                  batteryPercent === null
                    ? "Persentase baterai tidak diketahui"
                    : `Baterai ${batteryPercent} persen`
                }
                style={{
                  marginTop: 12,
                  color: "#142443",
                  fontSize: 42,
                  fontWeight: "800",
                }}
              >
                {batteryPercent === null ? "—" : `${batteryPercent}%`}
              </Text>
            )}
            <Text
              style={{
                marginTop: 4,
                color: "#68758a",
                fontSize: 14,
                textAlign: "center",
              }}
            >
              {powerState
                ? getBatteryStateLabel(powerState.batteryState)
                : "Memuat informasi baterai..."}
            </Text>
            {batteryPercent !== null ? (
              <View
                accessibilityLabel={`Daya baterai ${batteryPercent} persen`}
                style={{
                  width: "100%",
                  height: 9,
                  marginTop: 20,
                  overflow: "hidden",
                  borderRadius: 8,
                  backgroundColor: "#e8edf5",
                }}
              >
                <View
                  style={{
                    width: `${batteryPercent}%`,
                    height: "100%",
                    borderRadius: 8,
                    backgroundColor:
                      batteryPercent <= 20 ? "#dc2626" : "#2f80ed",
                  }}
                />
              </View>
            ) : null}
          </View>

          <View
            style={{
              marginTop: 14,
              padding: 16,
              borderRadius: 16,
              backgroundColor: "white",
              borderWidth: 1,
              borderColor: "#e5eaf2",
            }}
          >
            <Text style={{ color: "#142443", fontWeight: "700" }}>
              Mode hemat daya
            </Text>
            <Text style={{ marginTop: 6, color: "#68758a" }}>
              {powerState
                ? powerState.lowPowerMode
                  ? "Aktif"
                  : "Tidak aktif"
                : "Memuat status..."}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Perbarui status baterai"
            disabled={isLoading || isRefreshing}
            onPress={() => void refreshPowerState()}
            style={({ pressed }) => ({
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginTop: 14,
              borderRadius: 12,
              backgroundColor: pressed ? "#1d4ed8" : "#2f80ed",
              opacity: isLoading || isRefreshing ? 0.65 : 1,
            })}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Ionicons name="refresh-outline" size={18} color="white" />
            )}
            <Text style={{ color: "white", fontWeight: "700" }}>
              {isRefreshing ? "Memperbarui..." : "Perbarui status"}
            </Text>
          </Pressable>

          {error ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                marginTop: 14,
                padding: 13,
                borderRadius: 12,
                backgroundColor: "#fef2f2",
              }}
            >
              <Text style={{ color: "#b91c1c", lineHeight: 20 }}>{error}</Text>
            </View>
          ) : null}
        </>
      )}

      <Text
        style={{
          marginTop: 16,
          color: "#71829a",
          fontSize: 12,
          lineHeight: 18,
        }}
      >
        Status diperbarui saat sistem mengirim perubahan. Pembaruan otomatis
        bergantung pada perangkat dan sistem operasi.
      </Text>
    </ScrollView>
  );
}
