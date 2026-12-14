import { createHmac } from "node:crypto";
import { feedbackAdminPassword } from "@/lib/feedback-access";
import { type FeedbackCategory, type FeedbackEntry, isFeedbackCategory } from "@/lib/feedback";

const key = process.env.VERCEL_ENV === "preview"
  ? "{rfpai-feedback-preview}:"
  : "{rfpai-feedback}:";
const maximumPerHour = 5;
const maximumSitePerHour = 60;
const anonymousLifetime = 3600;
const seenLifetime = 86400;
export const feedbackPageSize = 20;

export function feedbackStorageConfig() {
  const token = process.env.RFPAI_FEEDBACK_KV_REST_API_TOKEN?.trim()
    || process.env.RFPAI_FEEDBACK_REST_TOKEN?.trim();
  const address = process.env.RFPAI_FEEDBACK_KV_REST_API_URL?.trim()
    || process.env.RFPAI_FEEDBACK_REST_URL?.trim();
  const password = feedbackAdminPassword();
  if (!token || !address || !password) return null;
  try {
    const url = new URL(address);
    const localDevelopment = process.env.NODE_ENV === "development" &&
      url.protocol === "http:" && url.hostname === "127.0.0.1";
    if ((!localDevelopment && url.protocol !== "https:") ||
      url.username || url.password || url.search || url.hash) return null;
    return { url: url.toString(), token, password };
  } catch {
    return null;
  }
}

// Check retry and rate limit keys and write both inbox lists in one Redis operation.
const submitScript = [
  "if redis.call('EXISTS', KEYS[1]) == 1 then return 'duplicate' end",
  "local count = tonumber(redis.call('GET', KEYS[2]) or '0')",
  "local site = tonumber(redis.call('GET', KEYS[3]) or '0')",
  "if count >= tonumber(ARGV[1]) or site >= tonumber(ARGV[2]) then return 'limited' end",
  "redis.call('LPUSH', KEYS[4], ARGV[3])",
  "redis.call('LPUSH', KEYS[5], ARGV[3])",
  "redis.call('SET', KEYS[1], '1', 'EX', ARGV[5])",
  "if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], ARGV[4]) end",
  "if redis.call('INCR', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], ARGV[4]) end",
  "return 'saved'",
].join("\n");

async function redis(args: (string | number)[]) {
  const config = feedbackStorageConfig();
  if (!config) throw new Error("feedback_not_configured");
  const response = await fetch(config.url, {
    method: "POST",
    headers: { Authorization: "Bearer " + config.token, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("feedback_storage_unavailable");
  const data: { result?: unknown; error?: unknown } = await response.json();
  if (data.error || data.result === undefined) throw new Error("feedback_storage_unavailable");
  return data.result;
}

export async function saveFeedback(entry: FeedbackEntry, clientAddress: string) {
  const config = feedbackStorageConfig();
  if (!config) throw new Error("feedback_not_configured");
  const hour = entry.createdAt.slice(0, 13);
  // Address counters are keyed by an hourly digest. Raw addresses are never stored.
  const viewer = createHmac("sha256", config.password).update(hour + "\0" + clientAddress).digest("hex");
  const result = await redis([
    "EVAL", submitScript, 5, key + "seen:" + entry.id, key + "viewer:" + viewer,
    key + "volume:" + hour, key + "all", key + "category:" + entry.category,
    maximumPerHour, maximumSitePerHour, JSON.stringify(entry), anonymousLifetime, seenLifetime,
  ]);
  if (result === "saved" || result === "duplicate" || result === "limited") return result;
  throw new Error("feedback_storage_unavailable");
}

export async function getFeedback(category: FeedbackCategory | null, page: number) {
  const list = category ? key + "category:" + category : key + "all";
  const first = (page - 1) * feedbackPageSize;
  const rows = await redis(["LRANGE", list, first, first + feedbackPageSize]);
  if (!Array.isArray(rows)) throw new Error("feedback_storage_unavailable");

  const entries = rows.slice(0, feedbackPageSize).map((row): FeedbackEntry => {
    const entry: FeedbackEntry = JSON.parse(row);
    if (!isFeedbackCategory(entry.category) || typeof entry.message !== "string" ||
      typeof entry.page !== "string" || !Number.isFinite(Date.parse(entry.createdAt))) {
      throw new Error("feedback_record_invalid");
    }
    return entry;
  });
  return { entries, hasMore: rows.length > feedbackPageSize };
}
