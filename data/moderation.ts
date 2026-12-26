import { getSupabaseClient } from "../lib/supabase";

export const statusLabels = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
} as const;

export type ReviewStatus = keyof typeof statusLabels;
export type ActivityFilter = ReviewStatus | "all";
export type ReviewAction = "approve" | "reject" | "delete";
export type ModerationActivity = {
  id: number;
  title: string;
  category: string;
  location: string;
  date: string;
  time: string;
  image_url: string;
  created_at: string;
  participants: number;
  max_participants: number;
  status: ReviewStatus;
};

export const moderationPageSize = 20;

export async function checkAdminAccess() {
  const { data, error } = await getSupabaseClient().rpc("is_admin");
  if (error) throw new Error("Tidak dapat memeriksa akses admin.");
  return data === true;
}

async function countActivities(status: ReviewStatus) {
  const { count, error } = await getSupabaseClient().from("activities")
    .select("id", { count: "exact", head: true }).eq("status", status);
  if (error || count == null) throw new Error("Statistik aktivitas gagal dimuat.");
  return count;
}

export async function fetchActivitiesForModeration(filter: ActivityFilter, page: number) {
  const start = page * moderationPageSize;
  let query = getSupabaseClient().from("activities")
    .select("id,title,category,location,date,time,image_url,participants,max_participants,status,created_at");
  query = filter === "all" ? query.neq("status", "deleted") : query.eq("status", filter);
  const [rows, pending, approved, rejected] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(start, start + moderationPageSize - 1),
    countActivities("pending"), countActivities("approved"), countActivities("rejected"),
  ]);
  if (rows.error) throw new Error("Daftar moderasi gagal dimuat.");
  return {
    items: rows.data as ModerationActivity[],
    counts: { pending, approved, rejected, all: pending + approved + rejected },
  };
}

export async function moderateActivity(item: ModerationActivity, action: ReviewAction, reviewer: string) {
  if (!Number.isSafeInteger(item.id) || item.id <= 0 ||
      !Object.hasOwn(statusLabels, item.status) || (action !== "delete" && item.status !== "pending")) {
    throw new Error("Tindakan tidak sesuai dengan status kegiatan.");
  }
  const next = { approve: "approved", reject: "rejected", delete: "deleted" }[action];
  const client = getSupabaseClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user || auth.user.id !== reviewer || !(await checkAdminAccess())) {
    throw new Error("Sesi atau akses admin berubah. Buka kembali Profil.");
  }

  // RLS enforces is_admin(). Match the status on screen so a stale decision cannot
  // overwrite another review. The approval trigger handles Phase E in this transaction.
  const { data, error } = await client.from("activities")
    .update({ status: next, reviewed_by: reviewer, reviewed_at: new Date().toISOString() })
    .eq("id", item.id).eq("status", item.status)
    .select("id,status").maybeSingle();
  if (error) throw new Error("Perubahan belum terkonfirmasi. Periksa kembali status kegiatan.");
  if (!data || data.status !== next) throw new Error("Status sudah berubah atau akses berakhir. Periksa daftar terbaru.");
}
