import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { AppText, Button, Field, Notice } from "../components/ui";
import { colors, layout, radius, space } from "../components/ui/theme";
import { router } from "expo-router";
import { useAdminAccess } from "../components/AdminGuard";
import ProfileMenu, { DevelopmentMenu } from "../components/ProfileMenu";
import ProfileStats from "../components/ProfileStats";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileCard from "../components/ProfileCard";
import { signInWithEmail, signOut, signUpWithEmail } from "../lib/auth";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured } from "../lib/supabase";

type AuthMode = "signIn" | "signUp";

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { user, isLoading: isCheckingSession, error: sessionError } = useAuth();
  const { access, retry } = useAdminAccess();
  const [mode, setMode] = useState<AuthMode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMessage(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setErrorMessage("Masukkan email dan kata sandi.");
      return;
    }
    if (mode === "signUp" && password.length < 6) {
      setErrorMessage("Kata sandi harus terdiri dari minimal 6 karakter.");
      return;
    }

    setIsSubmitting(true);
    let shouldNavigateToActivities = false;
    try {
      if (mode === "signUp") {
        const { session } = await signUpWithEmail(email, password);
        if (session) {
          // Supabase may create a session immediately when email confirmation
          // is disabled. End it so registration never grants home access.
          await signOut();
          setNotice("Akun berhasil dibuat. Silakan masuk dengan email dan kata sandi Anda.");
        } else {
          setNotice(
            "Akun berhasil dibuat. Periksa email untuk konfirmasi, lalu masuk dengan akun Anda.",
          );
        }
        setMode("signIn");
        setPassword("");
      } else {
        await signInWithEmail(email, password);
        shouldNavigateToActivities = true;
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Autentikasi gagal.",
      );
    } finally {
      setIsSubmitting(false);
    }

    if (shouldNavigateToActivities) {
      router.replace("/");
    }
  };

  const handleSignOut = async () => {
    setErrorMessage(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      await signOut();
      setNotice("Anda berhasil keluar.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal keluar dari akun.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const showMessage = (message: string, isError: boolean) => (
    <Notice message={message} error={isError} />
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: user ? colors.surface : colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: user ? "flex-start" : "center",
          padding: user ? 0 : space.lg,
          paddingBottom: layout.tabBarHeight + insets.bottom + space.xxl,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            alignSelf: "center",
            width: "100%",
            maxWidth: user ? layout.contentWidth : layout.formWidth,
            padding: space.xl,
            borderRadius: radius.surface,
            backgroundColor: colors.surface,
          }}
        >
          {!user && <AppText variant="title" accessibilityRole="header">
            {mode === "signIn" ? "Masuk" : "Buat akun"}
          </AppText>}
          {!user && <AppText variant="detail" tone="muted" style={{ marginTop: space.sm }}>
            Masuk atau daftar untuk menggunakan akun Activin.
          </AppText>}

          {!isSupabaseConfigured ? (
            <Notice error message="Konfigurasi Supabase belum diisi. Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY pada file .env." />
          ) : isCheckingSession ? (
            <View style={{ alignItems: "center", paddingVertical: space.xxl, gap: space.md }}>
              <ActivityIndicator color={colors.primary} />
              <AppText variant="detail" tone="muted">Memeriksa sesi...</AppText>
            </View>
          ) : user ? (
            <>
              <ProfileCard key={user.id} user={user} />
              <ProfileStats key={`stats-${user.id}`} userId={user.id} />
              <ProfileMenu key={`menu-${user.id}`} userId={user.id} access={access} retry={retry} disabled={isSubmitting} />
              <View style={{ marginTop: space.xxl }}>
                <Button label="Keluar" variant="danger" loading={isSubmitting} onPress={() => void handleSignOut()} />
              </View>
            </>
          ) : isSupabaseConfigured ? (
            <View style={{ marginTop: space.xxl, gap: space.lg }}>
              <Field label="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address"
                placeholder="nama@contoh.com" value={email} onChangeText={setEmail} />
              <Field label="Kata sandi" autoComplete={mode === "signUp" ? "new-password" : "password"}
                placeholder="Minimal 6 karakter" secureTextEntry value={password} onChangeText={setPassword} />
              <Button label={mode === "signIn" ? "Masuk" : "Daftar"} loading={isSubmitting}
                onPress={() => void handleSubmit()} />
              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                onPress={() => {
                  setMode(mode === "signIn" ? "signUp" : "signIn");
                  setErrorMessage(null);
                  setNotice(null);
                }}
                style={{ alignItems: "center", justifyContent: "center", minHeight: layout.controlHeight }}
              >
                <AppText variant="label" tone="primary" style={{ textAlign: "center" }}>
                  {mode === "signIn"
                    ? "Belum punya akun? Daftar"
                    : "Sudah punya akun? Masuk"}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {errorMessage || sessionError
            ? showMessage(errorMessage ?? sessionError ?? "", true)
            : null}
          {notice ? showMessage(notice, false) : null}
          {!user && <DevelopmentMenu />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
