export interface Job {
  job: string;
  claim: string;
  destination: string;
  activity: number | null;
  title: string;
  category: string | null;
  custom_body?: string | null;
  receipt: string | null;
}

type Reply = { status?: string; id?: string; details?: { error?: string } };
type Outcome = "accepted" | "delivered" | "failed" | "retry" | "unknown";
const ticketPattern = /^[a-zA-Z0-9_-]{1,128}$/;
const tokenPattern = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/;

function result(row: Job, outcome: Outcome, code?: string, ticket?: string) {
  return { job: row.job, claim: row.claim, outcome, code, ticket };
}

function interpret(row: Job, reply: Reply | undefined, receipts: boolean) {
  if (reply?.status === "ok") {
    if (receipts) return result(row, "delivered");
    if (typeof reply.id === "string" && ticketPattern.test(reply.id)) {
      return result(row, "accepted", undefined, reply.id);
    }
  }
  if (reply?.status === "error") {
    const error = reply.details?.error;
    const code = typeof error === "string" && /^[A-Za-z0-9_]{1,64}$/.test(error) ? error : "ExpoError";
    return result(row, !receipts && code === "MessageRateExceeded" ? "retry" : "failed", code);
  }
  return result(row, receipts ? "retry" : "unknown", receipts ? "ReceiptPending" : "MissingTicket");
}

export async function processBatch(rows: Job[], receipts: boolean, accessToken?: string) {
  const valid: Job[] = [];
  const results: ReturnType<typeof result>[] = [];
  for (const row of rows) {
    const validMessage = row.custom_body != null
      ? row.activity === null && typeof row.custom_body === "string" && !!row.custom_body.trim()
        && Array.from(row.custom_body).length <= 400 && typeof row.title === "string" && Array.from(row.title).length <= 80
      : typeof row.activity === "number" && Number.isSafeInteger(row.activity) && row.activity > 0
        && ["Movie", "Sport", "Game", "Workshop"].includes(row.category ?? "");
    const ok = receipts ? !!row.receipt && ticketPattern.test(row.receipt)
      : tokenPattern.test(row.destination) && validMessage && typeof row.title === "string" && !!row.title.trim();
    if (ok) valid.push(row);
    else results.push(result(row, "failed", "InvalidJob"));
  }
  if (!valid.length) return results;
  const payload = receipts ? { ids: valid.map(row => row.receipt) } : valid.map(row => ({
    to: row.destination,
    title: row.custom_body ? row.title.trim() : `Aktivitas ${row.category} baru`,
    body: row.custom_body?.trim() ?? row.title.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160),
    sound: "default",
    channelId: "default",
    data: row.custom_body ? { screen: "home", kind: "admin_announcement" }
      : { screen: "activity", activityId: row.activity, kind: "new_activity" },
  }));
  try {
    const response = await fetch("https://exp.host/--/api/v2/push/" + (receipts ? "getReceipts" : "send"), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const retry = response.status === 429 || response.status >= 500;
      return results.concat(valid.map(row => result(row, retry ? "retry" : "failed", "HTTP_" + response.status)));
    }
    const { data } = await response.json();
    return results.concat(valid.map((row, index) =>
      interpret(row, receipts ? data?.[row.receipt!] : Array.isArray(data) ? data[index] : undefined, receipts)
    ));
  } catch {
    // A timeout after dispatch does not imply Expo rejected the message.
    return results.concat(valid.map(row => result(row, receipts ? "retry" : "unknown", "TransportError")));
  }
}
