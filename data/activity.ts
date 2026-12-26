import { Activity } from "../types/activity";
import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import { File } from "expo-file-system";

const ACTIVITIES_API_URL = "https://dummyjson.com/todos?limit=8";
const categoryOptions = ["Movie", "Sport", "Game", "Workshop"];
const activityImages: Record<string, string> = {
  Movie: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=1200&q=80",
  Sport: "https://images.unsplash.com/photo-1541534401786-2077eed87a74?auto=format&fit=crop&w=1200&q=80",
  Game: "https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1200&q=80",
  Workshop: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1200&q=80",
};

interface CommonsSearchResponse {
  query?: {
    pages?: Record<string, { imageinfo?: Array<{ thumburl?: string }> }>;
  };
}

const imageCache = new Map<string, string>();
const sessionCreatedActivities: Activity[] = [];

async function findActivityImage(title: string, fallback: string): Promise<string> {
  const cacheKey = title.trim().toLowerCase();
  const cachedImage = imageCache.get(cacheKey);
  if (cachedImage) return cachedImage;

  try {
    const query = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: title,
      gsrnamespace: "6",
      gsrlimit: "1",
      prop: "imageinfo",
      iiprop: "url",
      iiurlwidth: "900",
      format: "json",
      origin: "*",
    });
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`);
    if (!response.ok) return fallback;
    const result = (await response.json()) as CommonsSearchResponse;
    const imageUrl = Object.values(result.query?.pages ?? {})[0]?.imageinfo?.[0]?.thumburl;
    if (!imageUrl) return fallback;
    imageCache.set(cacheKey, imageUrl);
    return imageUrl;
  } catch {
    return fallback;
  }
}

function getActivityCategory(title: string, index: number): string {
  const normalizedTitle = title.toLowerCase();
  if (/film|movie|cinema|watch/.test(normalizedTitle)) return "Movie";
  if (/run|walk|sport|exercise|workout|bike|hike/.test(normalizedTitle)) return "Sport";
  if (/game|play|gaming|puzzle/.test(normalizedTitle)) return "Game";
  if (/paint|draw|cook|learn|class|workshop|create/.test(normalizedTitle)) return "Workshop";
  return categoryOptions[index % categoryOptions.length];
}

interface TodoApiItem {
  id: number;
  todo: string;
  completed: boolean;
  userId: number;
}

interface TodoApiResponse {
  todos: TodoApiItem[];
}

export interface NewActivityInput {
  title: string;
  category: string;
  location: string;
  date: string;
  time: string;
  maxParticipants: number;
  latitude?: number;
  longitude?: number;
  coverImage?: {
    uri: string;
    name: string;
    mimeType: string;
  };
}

interface CreatedTodoResponse {
  id: number;
  todo: string;
}

interface SupabaseActivityRow {
  id: number;
  title: string;
  category: string;
  location: string;
  date: string;
  time: string;
  participants: number;
  max_participants: number;
  status?: string;
  created_by?: string | null;
  image_url: string;
  latitude?: number | null;
  longitude?: number | null;
}

function mapSupabaseActivity(row: SupabaseActivityRow): Activity {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    location: row.location,
    date: row.date,
    time: row.time,
    participants: row.participants,
    maxParticipants: row.max_participants,
    status: row.status,
    organizerId: row.created_by,
    imageUrl: row.image_url,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
  };
}

function isTodoApiResponse(value: unknown): value is TodoApiResponse {
  if (typeof value !== "object" || value === null || !("todos" in value)) {
    return false;
  }

  return (
    Array.isArray(value.todos) &&
    value.todos.every(
      (item: unknown) =>
        typeof item === "object" &&
        item !== null &&
        "id" in item && typeof item.id === "number" &&
        "todo" in item && typeof item.todo === "string" &&
        "completed" in item && typeof item.completed === "boolean" &&
        "userId" in item && typeof item.userId === "number",
    )
  );
}

const activityFields = "id,title,category,location,date,time,participants,max_participants,image_url,latitude,longitude,status,created_by";

export type Collection = "joined" | "hosted" | "public";
export const pageSize = 24;

// Apply ownership and membership filters before pagination, independently of the Home feed.
export async function fetchCollection(kind: Collection, owner: string, page: number) {
  const fields = kind === "joined" ? activityFields + ",activity_memberships!inner(user_id)" : activityFields;
  let query = getSupabaseClient().from("activities").select(fields, { count: "exact" });
  if (kind === "joined") {
    query = query.eq("activity_memberships.user_id", owner).eq("status", "approved");
  } else {
    query = query.eq("created_by", owner);
    query = kind === "public" ? query.eq("status", "approved") : query.neq("status", "deleted");
  }
  const start = page * pageSize;
  const { data, error, count } = await query.order("id", { ascending: false }).range(start, start + pageSize - 1);
  if (error) throw new Error("Daftar kegiatan gagal dimuat. Periksa koneksi dan coba lagi.");
  return { items: (data as unknown as SupabaseActivityRow[]).map(mapSupabaseActivity), total: count ?? data.length };
}

export async function fetchActivities(): Promise<Activity[]> {
  if (isSupabaseConfigured) {
    const { data, error } = await getSupabaseClient()
      .from("activities")
      .select(activityFields)
      .eq("status", "approved")
      .order("id", { ascending: false })
      .limit(1000);

    if (error) {
      throw new Error(`Gagal mengambil aktivitas dari Supabase: ${error.message}`);
    }

    return (data as SupabaseActivityRow[]).map(mapSupabaseActivity);
  }

  const response = await fetch(ACTIVITIES_API_URL);
  if (!response.ok) {
    throw new Error(`Gagal mengambil aktivitas (HTTP ${response.status}).`);
  }

  const data: unknown = await response.json();
  if (!isTodoApiResponse(data)) {
    throw new Error("Format data aktivitas dari API tidak sesuai.");
  }

  // DummyJSON menyediakan data contoh todo; metadata meetup di bawah hanya untuk demo UI.
  const fetchedActivities = await Promise.all(data.todos.map(async (todo, index) => ({
    id: todo.id,
    title: todo.todo,
    category: getActivityCategory(todo.todo, index),
    location: "Malang",
    date: `${20 + (index % 10)} September 2026`,
    time: `${String(10 + (index % 10)).padStart(2, "0")}:00`,
    participants: todo.completed ? 3 : 1,
    maxParticipants: 5 + (index % 6),
    imageUrl: await findActivityImage(
      todo.todo,
      activityImages[getActivityCategory(todo.todo, index)],
    ),
  })));
  return [...sessionCreatedActivities, ...fetchedActivities];
}

export async function hideOwnActivity(activity: Activity) {
  if (!activity.status || !Number.isSafeInteger(activity.id) || activity.id < 1) {
    throw new Error("Data kegiatan tidak lengkap. Muat ulang detail kegiatan.");
  }
  const { data, error } = await getSupabaseClient().rpc("hide_own_activity", {
    p_id: activity.id, p_status: activity.status,
  });
  if (error?.code === "PGRST202") throw new Error("Admin perlu menerapkan migrasi hapus kegiatan.");
  if (error) throw new Error("Penghapusan belum terkonfirmasi. Periksa koneksi lalu muat ulang.");
  if (data !== true) throw new Error("Status atau akses berubah. Muat ulang kegiatan ini.");
}

export async function fetchActivityById(id: number): Promise<Activity | null> {
  if (isSupabaseConfigured) {
    const { data, error } = await getSupabaseClient()
      .from("activities")
      .select(activityFields)
      .eq("id", id)
      .neq("status", "deleted")
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal mengambil detail aktivitas: ${error.message}`);
    }

    return data ? mapSupabaseActivity(data as SupabaseActivityRow) : null;
  }

  const allActivities = await fetchActivities();
  return allActivities.find((activity) => activity.id === id) ?? null;
}

export async function createActivityOnApi(input: NewActivityInput): Promise<Activity> {
  if (isSupabaseConfigured) {
    const client = getSupabaseClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) throw new Error("Masuk ke akun sebelum membuat aktivitas.");
    let imageUrl = activityImages[input.category] ?? activityImages.Workshop;
    let uploadedImagePath: string | null = null;

    if (input.coverImage) {
      const extensionByMimeType: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      };
      const extension = extensionByMimeType[input.coverImage.mimeType];
      if (!extension) throw new Error("Format gambar cover tidak didukung.");

      let imageData: ArrayBuffer;
      try {
        imageData = await new File(input.coverImage.uri).arrayBuffer();
      } catch (error) {
        const reason = error instanceof Error ? error.message : "URI file tidak valid.";
        throw new Error(`Gambar cover tidak dapat dibaca dari perangkat: ${reason}`);
      }
      if (imageData.byteLength === 0) {
        throw new Error("File gambar cover kosong. Pilih atau ambil gambar lagi.");
      }
      if (imageData.byteLength > 5 * 1024 * 1024) {
        throw new Error("Ukuran gambar maksimal 5 MB.");
      }

      uploadedImagePath = `${authData.user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
      const { error: uploadError } = await client.storage
        .from("activity-covers")
        .upload(uploadedImagePath, imageData, {
          contentType: input.coverImage.mimeType,
          upsert: false,
        });
      if (uploadError) {
        if (/bucket.*not found|not found.*bucket/i.test(uploadError.message)) {
          throw new Error(
            "Bucket gambar 'activity-covers' belum tersedia pada proyek Supabase ini. Terapkan migrasi supabase/migrations/20261207120000_ensure_activity_cover_bucket.sql di proyek yang sama dengan EXPO_PUBLIC_SUPABASE_URL, lalu coba lagi.",
          );
        }
        throw new Error(`Gagal mengunggah gambar cover: ${uploadError.message}`);
      }
      imageUrl = client.storage.from("activity-covers").getPublicUrl(uploadedImagePath).data.publicUrl;
    }

    const { data, error } = await getSupabaseClient()
      .from("activities")
      .insert({
        title: input.title,
        category: input.category,
        location: input.location,
        date: input.date,
        time: input.time,
        created_by: authData.user.id,
        max_participants: input.maxParticipants,
        image_url: imageUrl,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
      })
      .select(activityFields)
      .single();

    if (error) {
      if (uploadedImagePath) {
        try {
          await getSupabaseClient().storage.from("activity-covers").remove([uploadedImagePath]);
        } catch {
          // Preserve the activity insert error if cleanup also fails.
        }
      }
      if (
        (input.latitude !== undefined || input.longitude !== undefined) &&
        /latitude|longitude/i.test(error.message)
      ) {
        throw new Error(
          "Koordinat lokasi belum dapat disimpan. Terapkan migrasi Supabase 20261207090000_add_activity_coordinates.sql, lalu coba lagi.",
        );
      }
      throw new Error(`Gagal membuat aktivitas di Supabase: ${error.message}`);
    }

    const createdActivity = mapSupabaseActivity(data as SupabaseActivityRow);
    // Community notifications are queued only by the database approval trigger.
    return createdActivity;
  }

  const response = await fetch("https://dummyjson.com/todos/add", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ todo: input.title, completed: false, userId: 1 }),
  });
  if (!response.ok) {
    throw new Error(`Gagal membuat aktivitas (HTTP ${response.status}).`);
  }

  const result: unknown = await response.json();
  if (
    typeof result !== "object" || result === null ||
    !("id" in result) || typeof result.id !== "number" ||
    !("todo" in result) || typeof result.todo !== "string"
  ) {
    throw new Error("Respons pembuatan aktivitas dari API tidak sesuai.");
  }

  const created = result as CreatedTodoResponse;
  const category = input.category;
  const createdActivity: Activity = {
    id: created.id,
    title: created.todo,
    category,
    location: input.location,
    date: input.date,
    time: input.time,
    participants: 1,
    maxParticipants: input.maxParticipants,
    imageUrl: input.coverImage?.uri ?? await findActivityImage(created.todo, activityImages[category] ?? activityImages.Workshop),
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
  };
  sessionCreatedActivities.unshift(createdActivity);
  return createdActivity;
}
