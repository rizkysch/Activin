import type { AuthResponse } from "@supabase/supabase-js";
import { getSupabaseClient } from "./supabase";

export type AccountRole = "user" | "admin";

export async function getAccountRole(userId: string): Promise<AccountRole> {
  const { data, error } = await getSupabaseClient()
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal memeriksa peran akun: ${error.message}`);
  }
  if (!data) {
    throw new Error(
      "Peran akun belum tersedia. Pastikan migrasi role sudah diterapkan.",
    );
  }
  if (data.role !== "user" && data.role !== "admin") {
    throw new Error("Peran akun tidak valid.");
  }

  return data.role;
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<AuthResponse["data"]> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: email.trim(),
    password,
  });

  if (error) throw error;
  return data;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthResponse["data"]> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) throw error;
  return data;
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabaseClient().auth.signOut();

  if (error) throw error;
}
