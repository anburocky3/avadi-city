import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { stepOtpSchema } from "@/lib/validations/onboarding";
import { prisma } from "@/lib/prisma";
import {
  isDevOtpEnabled,
  recordFailedOtpAttempt,
  resetOtpAttempts,
  signOnboardingToken,
} from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";

async function setVerifiedCookie(email: string, req: Request) {
  const verifiedToken = await signOnboardingToken(email.trim().toLowerCase());
  const isHttps =
    req.headers.get("x-forwarded-proto") === "https" ||
    req.url.startsWith("https://");
  const cookieStore = await cookies();
  cookieStore.set("avadi_otp_verified", verifiedToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && isHttps,
    sameSite: "lax",
    maxAge: 30 * 60,
    path: "/",
  });
}

export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid request format." },
        { status: 400 },
      );
    }

    const validation = stepOtpSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid verification code. Please try again.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const email = validation.data.email.trim().toLowerCase();
    const otp = validation.data.otp.trim();
    const devOtpActive = isDevOtpEnabled();

    // Look up the latest OTP token issued for this normalized email
    let tokenRecord: {
      id: string;
      otp: string;
      expiresAt: Date;
    } | null = null;
    try {
      tokenRecord = await prisma.verificationToken.findFirst({
        where: { email },
        orderBy: { createdAt: "desc" },
        select: { id: true, otp: true, expiresAt: true },
      });
    } catch (dbErr: unknown) {
      const errObj =
        dbErr && typeof dbErr === "object"
          ? (dbErr as { code?: string; message?: string })
          : {};
      const isConnErr =
        errObj.code === "P1001" ||
        /ECONNREFUSED/i.test(String(errObj.message || ""));

      if (devOtpActive && isConnErr && otp === "1234") {
        await setVerifiedCookie(email, req);
        return NextResponse.json(
          { success: true, message: "Email verified successfully." },
          { status: 200 },
        );
      }
      throw dbErr;
    }

    if (!tokenRecord) {
      return NextResponse.json(
        { error: "Invalid verification code. Please try again." },
        { status: 400 },
      );
    }

    // Enforce expiration before validating digits
    if (new Date() > tokenRecord.expiresAt) {
      await prisma.verificationToken.deleteMany({ where: { email } });
      resetOtpAttempts(email);
      return NextResponse.json(
        { error: "This verification code has expired. Request a new code." },
        { status: 400 },
      );
    }

    if (tokenRecord.otp !== otp) {
      const { locked } = recordFailedOtpAttempt(email);
      if (locked) {
        await prisma.verificationToken.deleteMany({ where: { email } });
        resetOtpAttempts(email);
        return NextResponse.json(
          {
            error:
              "Too many incorrect attempts. Please request a new verification code.",
          },
          { status: 429 },
        );
      }
      return NextResponse.json(
        { error: "Invalid verification code. Please try again." },
        { status: 400 },
      );
    }

    // Consume all pending tokens for this email and issue verified onboarding cookie
    await prisma.verificationToken.deleteMany({ where: { email } });
    resetOtpAttempts(email);
    await setVerifiedCookie(email, req);

    return NextResponse.json(
      { success: true, message: "Email verified successfully." },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error("Verify OTP Error:", error);
    return NextResponse.json(
      { error: "Unable to verify your code right now. Please try again." },
      { status: 500 },
    );
  }
}
