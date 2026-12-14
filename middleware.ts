import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { canReadFeedback, feedbackAdminPassword } from "@/lib/feedback-access";

function browserLanguage(header: string | null) {
	let preferred = "zh";
	let highestQuality = 0;
	for (const item of header?.split(",") ?? []) {
		const [tag, weight] = item.trim().toLowerCase().split(/\s*;\s*/);
		const language = tag.split("-")[0];
		if (language !== "en" && language !== "zh") continue;
		const quality = weight === undefined ? 1 : Number(weight.match(/^q=([01](?:\.\d{0,3})?)$/)?.[1]);
		if (quality > highestQuality && quality <= 1) {
			preferred = language;
			highestQuality = quality;
		}
	}
	return preferred;
}

export async function middleware(req: NextRequest) {
	const url = req.nextUrl;
	const pathname = url.pathname;
	const langParam = url.searchParams.get("lang");

  if (pathname === "/admin/feedback") {
    const privateHeaders = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
    if (!feedbackAdminPassword()) return new NextResponse(null, { status: 404, headers: privateHeaders });
    if (!await canReadFeedback(req.headers.get("authorization"))) {
      return new NextResponse("Authentication required", {
        status: 401,
        headers: { ...privateHeaders, "WWW-Authenticate": 'Basic realm="RFPAI Feedback"' },
      });
    }
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-app-lang", "zh");
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    for (const [name, value] of Object.entries(privateHeaders)) response.headers.set(name, value);
    return response;
  }

	const isApiRoute = pathname.startsWith("/api") || pathname.startsWith("/trpc");
	if (isApiRoute) {
		return NextResponse.next();
	}

	const isZhPath = pathname === "/zh" || pathname.startsWith("/zh/");
	const langCookie = req.cookies.get("lang")?.value;
	const isRootPath = pathname === "/";

	if (isZhPath) {
		const requestHeaders = new Headers(req.headers);
		requestHeaders.set("x-app-lang", "zh");
		const res = NextResponse.next({ request: { headers: requestHeaders } });
		if (langCookie !== "zh") {
			res.cookies.set("lang", "zh", { path: "/", maxAge: 60 * 60 * 24 * 365 });
		}
		return res;
	}

	// Keep language home pages stable and indexable; preserve old English entry links.
	if (isRootPath) {
		const home = url.clone();
		const selected = [langParam, langCookie].find(value => value === "en" || value === "zh");
		const language = selected ?? browserLanguage(req.headers.get("accept-language"));
		home.pathname = "/" + language;
		home.searchParams.delete("lang");
		const response = NextResponse.redirect(home);
		response.headers.set("Cache-Control", "private, no-store");
		response.headers.set("Vary", "Accept-Language, Cookie");
		return response;
	}

	const requestHeaders = new Headers(req.headers);
	requestHeaders.set("x-app-lang", "en");
	const res = NextResponse.next({ request: { headers: requestHeaders } });
	if ((pathname === "/en" || langParam === "en") && langCookie !== "en") {
		res.cookies.set("lang", "en", { path: "/", maxAge: 60 * 60 * 24 * 365 });
	}
	return res;
}

export const config = {
	matcher: [
		// Skip Next.js internals (`_next`) and static files with extensions
		"/((?!.+\\.[\\w]+$|_next).*)",
		// Always run for API/TRPC routes as well
		"/(api|trpc)(.*)",
	],
};
