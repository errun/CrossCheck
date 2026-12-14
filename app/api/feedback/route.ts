import { NextRequest, NextResponse } from "next/server";
import { feedbackMessageLimit, isFeedbackCategory, type FeedbackDraft } from "@/lib/feedback";
import { feedbackStorageConfig, saveFeedback } from "@/lib/feedback-store";

export const runtime = "nodejs";
const maxBodyBytes = 8192;

function reply(status: number, code: string) {
  return NextResponse.json({ code }, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request: NextRequest) {
  if (Number(request.headers.get("content-length")) > maxBodyBytes || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let body = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(body + decoder.decode()) as unknown;
}

function validate(body: unknown): FeedbackDraft | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const value = body as Record<string, unknown>;
  const message = typeof value.message === "string" ? value.message.trim() : "";
  if (message.length < 3 || message.length > feedbackMessageLimit ||
    !isFeedbackCategory(value.category) ||
    (value.language !== "zh" && value.language !== "en") ||
    typeof value.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.id) ||
    typeof value.page !== "string" || value.page.length > 160 ||
    !/^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*$/i.test(value.page) ||
    /^\/(?:admin|api)(?:\/|$)/i.test(value.page)) return null;
  return { id: value.id.toLowerCase(), category: value.category, language: value.language, message, page: value.page };
}

export async function POST(request: NextRequest) {
  if (!feedbackStorageConfig()) return reply(503, "unavailable");
  // Next may normalize its internal URL independently of the incoming host.
  const host = request.headers.get("host");
  const protocol = process.env.NODE_ENV === "production" ? "https:" : request.nextUrl.protocol;
  if (!host || request.headers.get("origin") !== protocol + "//" + host) return reply(403, "forbidden");
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return reply(415, "invalid");
  }

  let body: unknown;
  try {
    body = await readBody(request);
  } catch {
    return reply(400, "invalid");
  }
  if (body && typeof body === "object" && "website" in body && body.website) {
    return reply(201, "received");
  }
  const draft = validate(body);
  if (!draft) return reply(400, "invalid");

  const forwarded = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    : undefined;
  const address = forwarded || request.ip || "unknown";
  try {
    const result = await saveFeedback({ ...draft, createdAt: new Date().toISOString() }, address);
    if (result === "limited") return reply(429, "limited");
    return reply(result === "saved" ? 201 : 200, "received");
  } catch {
    return reply(503, "unavailable");
  }
}
