import { processBatch, type Job } from "./worker.ts";

async function rpc(name: string, body: object) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  if (!key || !url) throw new Error("Missing server configuration");
  const response = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("RPC failed");
  if (name === "claim_community_push") return await response.json() as Job[];
  await response.body?.cancel();
}

// pg_net temporarily stores request headers. Sign the invocation rather than
// copying a reusable Vault secret into the HTTP queue.
async function authorized(request: Request) {
  const secret = Deno.env.get("COMMUNITY_WORKER_SECRET");
  const timestamp = request.headers.get("x-activin-time") ?? "";
  const signature = request.headers.get("x-activin-signature") ?? "";
  if (!secret || secret.length < 32 || !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 90 || !/^[a-f0-9]{64}$/.test(signature)) {
    return false;
  }
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", utf8.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/../g)!, pair => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", key, bytes, utf8.encode("dispatch-community-push:" + timestamp));
}

Deno.serve(async request => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!(await authorized(request))) {
    return new Response(null, { status: 401 });
  }
  // Only the database selects recipients. Never accept a destination or message from a request.
  const counts: Record<string, number> = {};
  try {
    for (const receipts of [true, false]) {
      const jobs = await rpc("claim_community_push", { p_receipts: receipts });
      if (!jobs?.length) continue;
      const results = await processBatch(jobs, receipts, Deno.env.get("EXPO_ACCESS_TOKEN"));
      await rpc("finish_community_push", { p_results: results });
      for (const row of results) {
        const key = row.code ?? row.outcome;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    if (Object.keys(counts).length) console.info("Community push", counts);
    return Response.json(counts);
  } catch {
    return Response.json({ error: "Community push processing failed" }, { status: 503 });
  }
});
