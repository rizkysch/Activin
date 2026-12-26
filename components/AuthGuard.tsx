import type { PropsWithChildren } from "react";
import { ActivityIndicator, View } from "react-native";
import { AppText } from "./ui";
import { colors, space } from "./ui/theme";
import { Redirect } from "expo-router";
import { useAuth } from "../contexts/AuthContext";

export default function AuthGuard({ children }: PropsWithChildren) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
          gap: space.md,
        }}
      >
        <ActivityIndicator color={colors.primary} />
        <AppText variant="detail" tone="muted">
          Memeriksa sesi...
        </AppText>
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/auth" />;
  }

  return children;
}
