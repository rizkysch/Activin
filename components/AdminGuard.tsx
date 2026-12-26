import { useCallback, useState, type PropsWithChildren } from "react";
import { ActivityIndicator, AppState, Pressable, Text, View } from "react-native";
import { Redirect, useFocusEffect } from "expo-router";
import { useAuth } from "../contexts/AuthContext";
import { checkAdminAccess } from "../data/moderation";

type Access = "checking" | "admin" | "user" | "error";

export function useAdminAccess() {
  const { user, isLoading } = useAuth();
  const id = user?.id;
  const [result, setResult] = useState<{ id: string; access: Access }>();
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!id) return;
    let version = 0;
    function verify(account: string) {
      const request = ++version;
      setResult(undefined);
      void checkAdminAccess().then(allowed => {
        if (version === request) setResult({ id: account, access: allowed ? "admin" : "user" });
      }).catch(() => {
        if (version === request) setResult({ id: account, access: "error" });
      });
    }
    verify(id);
    let backgrounded = false;
    const subscription = AppState.addEventListener("change", state => {
      if (state === "background") backgrounded = true;
      if (state === "active" && backgrounded) {
        backgrounded = false;
        verify(id);
      }
    });
    return () => { version++; subscription.remove(); };
  }, [id, revision]));

  const access = isLoading ? "checking" : !id ? "guest" : result?.id === id ? result.access : "checking";
  return { access, retry: () => setRevision(value => value + 1) };
}

export default function AdminGuard({ children }: PropsWithChildren) {
  const { access, retry } = useAdminAccess();
  if (access === "guest") return <Redirect href="/auth" />;
  if (access === "user") return <Redirect href="/" />;
  if (access === "admin") return children;
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
      {access === "error" ? (
        <Pressable accessibilityRole="button" onPress={retry} style={{ padding: 16 }}>
          <Text style={{ color: "#155abe" }}>Akses belum bisa diperiksa. Coba lagi</Text>
        </Pressable>
      ) : (
        <>
          <ActivityIndicator color="#155abe" />
          <Text style={{ color: "#52647c" }}>Memeriksa akses admin…</Text>
        </>
      )}
    </View>
  );
}
