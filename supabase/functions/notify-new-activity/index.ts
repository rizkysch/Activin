// eslint-disable-next-line import/no-unresolved
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type ActivityAction = "submitted" | "approve" | "reject" | "delete";

function isActivityAction(value: unknown): value is ActivityAction {
  return (
    value === "submitted" ||
    value === "approve" ||
    value === "reject" ||
    value === "delete"
  );
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "Supabase function environment is incomplete." }, 500);
  }
  if (!authorization) {
    return jsonResponse({ error: "Authentication is required." }, 401);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser();
  if (authError || !user) {
    return jsonResponse({ error: "The session is invalid or expired." }, 401);
  }

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400);
  }
  if (
    typeof requestBody !== "object" ||
    requestBody === null ||
    !("activityId" in requestBody) ||
    typeof requestBody.activityId !== "number" ||
    !Number.isSafeInteger(requestBody.activityId)
  ) {
    return jsonResponse({ error: "A valid activityId is required." }, 400);
  }

  const action = "action" in requestBody ? requestBody.action : "submitted";
  if (!isActivityAction(action)) {
    return jsonResponse({ error: "A valid activity action is required." }, 400);
  }
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (action !== "submitted") {
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      return jsonResponse({ error: `Could not verify admin role: ${profileError.message}` }, 500);
    }
    if (profile?.role !== "admin") {
      return jsonResponse({ error: "Administrator access is required." }, 403);
    }
  }

  const { data: activity, error: activityError } = await adminClient
    .from("activities")
    .select("id,title,location,created_by,status,submitted_at")
    .eq("id", requestBody.activityId)
    .maybeSingle();

  if (activityError) {
    return jsonResponse({ error: `Could not load activity: ${activityError.message}` }, 500);
  }
  if (!activity) {
    return jsonResponse({ error: "Activity not found." }, 404);
  }

  const notificationAction = action;
  if (action === "submitted") {
    if (activity.created_by !== user.id) {
      return jsonResponse({ error: "Activity not found or not owned by this user." }, 404);
    }
    if (activity.status !== "pending") {
      return jsonResponse({ error: "Only pending activities can be submitted." }, 409);
    }
    if (activity.submitted_at) {
      return jsonResponse({ error: "This activity has already been submitted." }, 409);
    }

    const { data: submittedActivity, error: submissionError } = await adminClient
      .from("activities")
      .update({ submitted_at: new Date().toISOString() })
      .eq("id", activity.id)
      .eq("created_by", user.id)
      .eq("status", "pending")
      .is("submitted_at", null)
      .select("id")
      .maybeSingle();

    if (submissionError) {
      return jsonResponse({ error: `Could not mark activity as submitted: ${submissionError.message}` }, 500);
    }
    if (!submittedActivity) {
      return jsonResponse({ error: "This activity has already been submitted." }, 409);
    }
  } else {
    const nextStatus =
      action === "approve" ? "approved" : action === "reject" ? "rejected" : "deleted";
    let updateQuery = adminClient
      .from("activities")
      .update({ status: nextStatus, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq("id", activity.id);

    updateQuery = action === "delete"
      ? updateQuery.neq("status", "deleted")
      : updateQuery.eq("status", "pending");

    const { data: updatedActivity, error: updateError } = await updateQuery
      .select("id")
      .maybeSingle();

    if (updateError) {
      return jsonResponse({ error: `Could not update activity: ${updateError.message}` }, 500);
    }
    if (!updatedActivity) {
      return jsonResponse({ error: "The activity has already been processed." }, 409);
    }
  }

  let targetUserIds: string[] = [];
  if (notificationAction === "submitted" || notificationAction === "approved") {
    const role = notificationAction === "submitted" ? "admin" : "user";
    const { data: profiles, error: profilesError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("role", role);
    if (profilesError) {
      return jsonResponse({ error: `Could not load notification recipients: ${profilesError.message}` }, 500);
    }
    targetUserIds = (profiles ?? []).map((profile) => profile.id);
  } else if (activity.created_by) {
    targetUserIds = [activity.created_by];
  }

  if (targetUserIds.length === 0) {
    return jsonResponse({ status: notificationAction, sent: 0, failed: 0 });
  }

  const { data: registeredDevices, error: tokensError } = await adminClient
    .from("push_tokens")
    .select("expo_push_token")
    .in("user_id", targetUserIds)
    .order("created_at", { ascending: true })
    .limit(5000);
  if (tokensError) {
    return jsonResponse({ error: `Could not load registered devices: ${tokensError.message}` }, 500);
  }

  const tokens = [...new Set((registeredDevices ?? []).map((device) => device.expo_push_token))];
  if (tokens.length === 0) {
    return jsonResponse({ status: notificationAction, sent: 0, failed: 0 });
  }

  const notification = {
    submitted: {
      title: "Pengajuan aktivitas baru",
      body: `${activity.title} — ${activity.location}`,
      screen: "/admin",
    },
    approved: {
      title: "Aktivitas baru disetujui",
      body: `${activity.title} — ${activity.location}`,
      screen: `/activity/${activity.id}`,
    },
    reject: {
      title: "Pengajuan aktivitas ditolak",
      body: activity.title,
      screen: "/",
    },
    delete: {
      title: "Aktivitas dihapus",
      body: activity.title,
      screen: "/",
    },
  }[notificationAction];

  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let index = 0; index < tokens.length; index += 100) {
    const messages = tokens.slice(index, index + 100).map((token) => ({
      to: token,
      sound: "default",
      title: notification.title,
      body: notification.body,
      data: {
        activityId: activity.id,
        screen: notification.screen,
      },
    }));

    let response: Response;
    try {
      response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(messages),
      });
    } catch (error) {
      failed += messages.length;
      errors.push(error instanceof Error ? error.message : "Expo Push Service was unreachable.");
      continue;
    }

    let result: unknown;
    try {
      result = await response.json();
    } catch {
      failed += messages.length;
      errors.push(`Expo Push Service returned invalid JSON (HTTP ${response.status}).`);
      continue;
    }

    if (
      !response.ok ||
      typeof result !== "object" ||
      result === null ||
      !("data" in result) ||
      !Array.isArray(result.data)
    ) {
      failed += messages.length;
      errors.push(`Expo Push Service rejected the batch (HTTP ${response.status}).`);
      continue;
    }

    for (const ticket of result.data) {
      if (
        typeof ticket === "object" &&
        ticket !== null &&
        "status" in ticket &&
        ticket.status === "ok"
      ) {
        sent += 1;
      } else {
        failed += 1;
        if (
          typeof ticket === "object" &&
          ticket !== null &&
          "message" in ticket &&
          typeof ticket.message === "string"
        ) {
          errors.push(ticket.message);
        }
      }
    }
  }

  if (failed > 0) {
    return jsonResponse(
      { status: notificationAction, sent, failed, errors: errors.slice(0, 5) },
    );
  }
  return jsonResponse({ status: notificationAction, sent, failed });
});
