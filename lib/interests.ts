import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

export const interestCategories = ["Movie", "Sport", "Game", "Workshop"] as const;
export type Interest = typeof interestCategories[number];

export function useInterests(userId?: string) {
  const [result, setResult] = useState<{ owner: string; values: Interest[]; failed: boolean }>();
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision(value => value + 1);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!userId || !isSupabaseConfigured) {
      setResult(undefined);
      return;
    }
    setResult(undefined);
    async function read(owner: string) {
      try {
        const { data, error } = await getSupabaseClient().from("user_activity_interests")
          .select("category").eq("user_id", owner);
        if (error) throw error;
        const values = interestCategories.filter(category => data.some(row => row.category === category));
        if (active) setResult({ owner, values, failed: false });
      } catch {
        if (active) setResult({ owner, values: [], failed: true });
      }
    }
    void read(userId);
    return () => { active = false; };
  }, [userId, revision]));

  const current = result?.owner === userId ? result : undefined;
  return { values: current?.values, failed: current?.failed, reload };
}
