import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyAuthToken } from "@/lib/auth";
import { getSafeRedirectPath, isProtectedAppRoute } from "@/lib/guest-access";

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get("avadi_session")?.value;

  // 1. Skip system files, Next.js internals, static assets, and API routes to avoid loops
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const session = token ? await verifyAuthToken(token) : null;
  const isAuthenticated = Boolean(session?.userId);

  // 2. Prevent logged-in users from visiting guest-only pages (/login or /get-started or /forgot-password)
  const isAuthRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/get-started") ||
    pathname.startsWith("/forgot-password");
  if (isAuthenticated && isAuthRoute) {
    const redirectParam = req.nextUrl.searchParams.get("redirect");
    const target = getSafeRedirectPath(redirectParam, "/dashboard");
    return NextResponse.redirect(new URL(target, req.url));
  }

  // 3. Protect private routes from unauthenticated users (public routes stay accessible in Guest Mode)
  if (!isAuthenticated && isProtectedAppRoute(pathname)) {
    const loginUrl = new URL("/login", req.url);
    const fullTarget = `${pathname}${search || ""}`;
    loginUrl.searchParams.set("redirect", getSafeRedirectPath(fullTarget));
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Config matcher ensures it only runs on page routes, skipping asset overhead
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
