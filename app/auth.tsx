import { useState } from "react";
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  getAccountRole,
  signInWithEmail,
  signOut,
  signUpWithEmail,
  type AccountRole,
} from "../lib/auth";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured } from "../lib/supabase";
import { registerAndSavePushTokenForUser } from "../lib/activityPush";

type AuthMode = "signIn" | "signUp";

export default function AuthScreen() {
  const {
    user,
    role,
    isLoading: isCheckingSession,
    error: sessionError,
  } = useAuth();
  const [mode, setMode] = useState<AuthMode>("signIn");
  const [loginRole, setLoginRole] = useState<AccountRole>("user");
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
        const { user: signedInUser } = await signInWithEmail(email, password);
        if (!signedInUser) {
          throw new Error("Sesi login tidak berhasil dibuat.");
        }

        let accountRole: AccountRole;
        try {
          accountRole = await getAccountRole(signedInUser.id);
        } catch (roleError) {
          await signOut();
          throw roleError;
        }

        if (accountRole !== loginRole) {
          await signOut();
          setErrorMessage(
            loginRole === "admin"
              ? "Akun ini belum ditetapkan sebagai admin."
              : "Akun ini terdaftar sebagai admin. Pilih login Admin.",
          );
          return;
        }

        try {
          await registerAndSavePushTokenForUser(signedInUser.id);
        } catch (pushError) {
          Alert.alert(
            "Token notifikasi belum tersimpan",
            pushError instanceof Error
              ? pushError.message
              : "Login berhasil, tetapi perangkat gagal didaftarkan untuk notifikasi.",
          );
        }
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
    <View
      accessibilityLiveRegion="polite"
      style={{
        marginTop: 16,
        padding: 12,
        borderRadius: 8,
        backgroundColor: isError ? "#fef2f2" : "#f0fdf4",
      }}
    >
      <Text style={{ color: isError ? "#b91c1c" : "#166534", lineHeight: 20 }}>
        {message}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 20,
          paddingBottom: 130,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            padding: 20,
            borderRadius: 16,
            backgroundColor: "white",
          }}
        >
          <Text style={{ fontSize: 24, fontWeight: "700", color: "#111827" }}>
            {user ? "Akun Anda" : mode === "signIn" ? "Masuk" : "Buat akun"}
          </Text>
          <Text style={{ marginTop: 6, color: "#6b7280", lineHeight: 20 }}>
            {user
              ? `Akun ${role === "admin" ? "Admin" : role === "user" ? "User" : "belum terverifikasi"} • ${
                  Platform.OS === "web"
                    ? "Sesi tersimpan di browser."
                    : "Sesi tersimpan dengan aman di perangkat."
                }`
              : "Masuk atau daftar untuk menggunakan akun Activin."}
          </Text>

          {!isSupabaseConfigured ? (
            <View
              style={{
                marginTop: 16,
                padding: 12,
                borderRadius: 8,
                backgroundColor: "#fef2f2",
              }}
            >
              <Text style={{ color: "#b91c1c", lineHeight: 20 }}>
                Konfigurasi Supabase belum diisi. Isi
                EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY pada
                file .env.
              </Text>
            </View>
          ) : isCheckingSession ? (
            <View
              style={{
                alignItems: "center",
                paddingVertical: 28,
              }}
            >
              <ActivityIndicator color="#2f80ed" />
              <Text style={{ marginTop: 10, color: "#4b5563" }}>
                Memeriksa sesi...
              </Text>
            </View>
          ) : user ? (
            <>
              <Text
                accessibilityLabel="Email akun"
                style={{ marginTop: 18, color: "#374151" }}
              >
                {user.email}
              </Text>
              {role === "admin" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/admin")}
                  style={{
                    marginTop: 16,
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 10,
                    backgroundColor: "#142443",
                  }}
                >
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    Buka Panel Admin
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                onPress={() => void handleSignOut()}
                style={{
                  marginTop: 18,
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 10,
                  backgroundColor: isSubmitting ? "#93c5fd" : "#2f80ed",
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    Keluar
                  </Text>
                )}
              </Pressable>
            </>
          ) : isSupabaseConfigured ? (
            <>
              <TextInput
                accessibilityLabel="Email"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholder="Email"
                placeholderTextColor="#9ca3af"
                value={email}
                onChangeText={setEmail}
                style={{
                  marginTop: 20,
                  minHeight: 48,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderColor: "#d1d5db",
                  borderRadius: 8,
                  color: "#111827",
                }}
              />
              <TextInput
                accessibilityLabel="Kata sandi"
                autoComplete={mode === "signUp" ? "new-password" : "password"}
                placeholder="Kata sandi (minimal 6 karakter)"
                placeholderTextColor="#9ca3af"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                style={{
                  marginTop: 10,
                  minHeight: 48,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderColor: "#d1d5db",
                  borderRadius: 8,
                  color: "#111827",
                }}
              />
              {mode === "signIn" ? (
                <>
                  <Text
                    style={{
                      marginTop: 16,
                      color: "#374151",
                      fontWeight: "600",
                    }}
                  >
                    Masuk sebagai
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                    {(["user", "admin"] as const).map((option) => {
                      const selected = loginRole === option;
                      return (
                        <Pressable
                          key={option}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => setLoginRole(option)}
                          style={{
                            flex: 1,
                            minHeight: 44,
                            alignItems: "center",
                            justifyContent: "center",
                            borderWidth: 1,
                            borderColor: selected ? "#2f80ed" : "#d1d5db",
                            borderRadius: 9,
                            backgroundColor: selected ? "#eff6ff" : "white",
                          }}
                        >
                          <Text
                            style={{
                              color: selected ? "#1d4ed8" : "#4b5563",
                              fontWeight: "700",
                            }}
                          >
                            {option === "admin" ? "Admin" : "User"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <Text style={{ marginTop: 12, color: "#6b7280", lineHeight: 20 }}>
                  Akun baru dibuat sebagai User. Peran Admin ditetapkan oleh
                  pengelola melalui Supabase.
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                onPress={() => void handleSubmit()}
                style={{
                  marginTop: 14,
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 10,
                  backgroundColor: isSubmitting ? "#93c5fd" : "#2f80ed",
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={{ color: "white", fontWeight: "700" }}>
                    {mode === "signIn" ? "Masuk" : "Daftar"}
                  </Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                onPress={() => {
                  setMode(mode === "signIn" ? "signUp" : "signIn");
                  setLoginRole("user");
                  setErrorMessage(null);
                  setNotice(null);
                }}
                style={{ alignItems: "center", paddingVertical: 16 }}
              >
                <Text style={{ color: "#2f80ed", fontWeight: "600" }}>
                  {mode === "signIn"
                    ? "Belum punya akun? Daftar"
                    : "Sudah punya akun? Masuk"}
                </Text>
              </Pressable>
            </>
          ) : null}

          {errorMessage || sessionError
            ? showMessage(errorMessage ?? sessionError ?? "", true)
            : null}
          {notice ? showMessage(notice, false) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
