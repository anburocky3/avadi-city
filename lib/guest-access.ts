const PUBLIC_STATIC_ROUTES = [
  "/",
  "/login",
  "/get-started",
  "/forgot-password",
  "/credits",
  "/contact",
];

const PUBLIC_APP_ROUTES = [
  "/dashboard",
  "/feed",
  "/explore-places",
  "/food-and-dining",
  "/healthcare",
  "/jobs",
  "/local-services",
  "/rentals",
  "/transport",
  "/donations",
  "/volunteers",
  "/govt-services",
  "/notifications",
  "/complaints",
  "/sos",
];

const PROTECTED_APP_PREFIXES = [
  "/profile",
  "/support",
  "/complaints/active",
  "/complaints/report",
  "/feed/create",
  "/explore-places/create",
  "/food-and-dining/create",
  "/healthcare/create",
  "/jobs/create",
  "/jobs/my-applications",
  "/local-services/register",
  "/rentals/post",
  "/donations/request",
  "/lost-and-found",
  "/admin",
];

const PROTECTED_JOB_SUBROUTE_RE = /^\/jobs\/[^/]+\/(apply|applicants)(\/|$)/;

const AUTH_ONLY_PATHS = ["/login", "/get-started", "/forgot-password"];

function matchesPrefix(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedAppRoute(pathname: string): boolean {
  if (!pathname) return false;
  if (PROTECTED_JOB_SUBROUTE_RE.test(pathname)) return true;
  return PROTECTED_APP_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

export function isPublicAppRoute(pathname: string): boolean {
  if (!pathname) return true;
  if (isProtectedAppRoute(pathname)) return false;
  if (PUBLIC_STATIC_ROUTES.some((route) => matchesPrefix(pathname, route))) {
    return true;
  }
  return PUBLIC_APP_ROUTES.some((route) => matchesPrefix(pathname, route));
}

export function getSafeRedirectPath(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  const pathOnly = trimmed.split("?")[0]?.split("#")[0] || "/";
  if (AUTH_ONLY_PATHS.some((authPath) => matchesPrefix(pathOnly, authPath))) {
    return fallback;
  }
  return trimmed;
}
