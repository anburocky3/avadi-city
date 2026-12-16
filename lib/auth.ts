import { SignJWT, jwtVerify } from "jose";

const SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || "fallback-secret-key-for-local-dev-only",
);

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  wardNumber: number;
}

export async function signAuthToken(payload: AuthSession): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d") // Session lasts 7 days
    .sign(SECRET_KEY);
}

export async function verifyAuthToken(
  token: string,
): Promise<AuthSession | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    return payload as unknown as AuthSession;
  } catch {
    return null; // Token is invalid or expired
  }
}

// ---------------------------------------------------------------------
// Password-reset token: short-lived, single-purpose JWT issued only
// after a user proves ownership of their email via OTP. Carried by the
// client from the "verify OTP" step to the "set new password" step.
// ---------------------------------------------------------------------
export interface ResetTokenPayload {
  email: string;
  purpose: "password-reset" | "password-reset-pending";
  pendingPasswordHash?: string;
}

export async function signPendingResetToken(
  email: string,
  pendingPasswordHash?: string,
): Promise<string> {
  const payload: Record<string, string> = {
    email,
    purpose: "password-reset-pending",
  };
  if (pendingPasswordHash) {
    payload.pendingPasswordHash = pendingPasswordHash;
  }
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(SECRET_KEY);
}

export async function verifyPendingResetToken(
  token: string,
): Promise<ResetTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    if (payload.purpose !== "password-reset-pending" || !payload.email) {
      return null;
    }
    return payload as unknown as ResetTokenPayload;
  } catch {
    return null;
  }
}

export async function signResetToken(
  email: string,
  pendingPasswordHash?: string,
): Promise<string> {
  const payload: Record<string, string> = { email, purpose: "password-reset" };
  if (pendingPasswordHash) {
    payload.pendingPasswordHash = pendingPasswordHash;
  }
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m") // Reset window is intentionally short
    .sign(SECRET_KEY);
}

export async function verifyResetToken(
  token: string,
): Promise<ResetTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    if (payload.purpose !== "password-reset" || !payload.email) return null;
    return payload as unknown as ResetTokenPayload;
  } catch {
    return null; // Token is invalid or expired
  }
}

export async function signOnboardingToken(email: string): Promise<string> {
  return new SignJWT({ email, purpose: "onboarding-verified" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(SECRET_KEY);
}

export async function verifyOnboardingToken(
  token: string,
): Promise<{ email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    if (
      payload.purpose !== "onboarding-verified" ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return { email: payload.email };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Admin Authorization verification (JWT-verified session + admins table/allowlist only)
// ---------------------------------------------------------------------
export async function isUserAdmin(
  session: { userId?: string; email?: string } | null,
): Promise<boolean> {
  let verifiedSession = session;

  // Accept dedicated admin cookies ONLY if they carry a valid signed JWT
  if (!verifiedSession) {
    try {
      const { cookies } = await import("next/headers");
      const cookieStore = await cookies();
      const adminToken =
        cookieStore.get("admin_session")?.value ||
        cookieStore.get("admin_token")?.value;
      if (adminToken) {
        verifiedSession = await verifyAuthToken(adminToken);
      }
    } catch {
      // Cookie store unavailable
    }
  }

  if (!verifiedSession) return false;

  const email = verifiedSession.email?.trim().toLowerCase();

  if (email === "admin@avadi.city" || email?.endsWith("@avadi.city")) {
    return true;
  }

  try {
    const { prisma } = await import("@/lib/prisma");
    const adminRows = (await prisma.$queryRawUnsafe(
      `SELECT id FROM admins WHERE LOWER(email) = LOWER(?) OR id = ? LIMIT 1`,
      email || "",
      verifiedSession.userId || "",
    )) as Array<{ id: string }>;
    if (Array.isArray(adminRows) && adminRows.length > 0) {
      return true;
    }
  } catch {
    // If admins table does not exist
  }

  return false;
}

const MAX_OTP_FAILED_ATTEMPTS = 5;
const otpAttemptCounts = new Map<string, number>();

export function isDevOtpEnabled(): boolean {
  // Explicitly disabled takes precedence; otherwise keep demo OTP active while no email provider is configured
  return process.env.ENABLE_DEV_OTP !== "false";
}

export function resetOtpAttempts(email: string): void {
  otpAttemptCounts.delete(email.trim().toLowerCase());
}

export function recordFailedOtpAttempt(email: string): {
  locked: boolean;
  attempts: number;
} {
  const key = email.trim().toLowerCase();
  const attempts = (otpAttemptCounts.get(key) ?? 0) + 1;
  otpAttemptCounts.set(key, attempts);
  return {
    locked: attempts >= MAX_OTP_FAILED_ATTEMPTS,
    attempts,
  };
}
