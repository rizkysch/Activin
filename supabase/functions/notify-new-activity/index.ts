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

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: activity, error: activityError } = await adminClient
    .from("activities")
    .select("id,title,location,created_by")
    .eq("id", requestBody.activityId)
    .maybeSingle();

  if (activityError) {
    return jsonResponse({ error: `Could not load activity: ${activityError.message}` }, 500);
  }
  if (!activity || activity.created_by !== user.id) {
    return jsonResponse({ error: "Activity not found or not owned by this user." }, 404);
  }

  const { data: registeredDevices, error: tokensError } = await adminClient
    .from("push_tokens")
    .select("expo_push_token")
    .order("created_at", { ascending: true })
    .limit(5000);
  if (tokensError) {
    return jsonResponse({ error: `Could not load registered devices: ${tokensError.message}` }, 500);
  }

  const tokens = [...new Set((registeredDevices ?? []).map((device) => device.expo_push_token))];
  if (tokens.length === 0) {
    return jsonResponse({ sent: 0, failed: 0 });
  }

  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let index = 0; index < tokens.length; index += 100) {
    const messages = tokens.slice(index, index + 100).map((token) => ({
      to: token,
      sound: "default",
      title: "Aktivitas baru di Activin",
      body: `${activity.title} — ${activity.location}`,
      data: {
        activityId: activity.id,
        screen: `/activity/${activity.id}`,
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
    return jsonResponse({ sent, failed, errors: errors.slice(0, 5) }, 502);
  }
  return jsonResponse({ sent, failed });
});
