import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { stepOtpSchema } from "@/lib/validations/onboarding";
import { prisma } from "@/lib/prisma";
import { signOnboardingToken } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";

async function setVerifiedCookie(email: string) {
  const verifiedToken = await signOnboardingToken(email.trim().toLowerCase());
  const cookieStore = await cookies();
  cookieStore.set("avadi_otp_verified", verifiedToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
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
        { error: "Invalid request format" },
        { status: 400 },
      );
    }

    const validation = stepOtpSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid request format",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const email = validation.data.email.trim().toLowerCase();
    const { otp } = validation.data;

    const isDevMode = process.env.NODE_ENV !== "production";

    if (isDevMode && otp === "1234") {
      await setVerifiedCookie(email);
      return NextResponse.json(
        { success: true, message: "Email verified successfully." },
        { status: 200 },
      );
    }

    // Look up token in database
    const tokenRecord = await prisma.verificationToken.findUnique({
      where: { email_otp: { email, otp } },
    });

    if (!tokenRecord) {
      return NextResponse.json(
        { error: "Invalid verification code." },
        { status: 400 },
      );
    }

    // Check if expired
    if (new Date() > tokenRecord.expiresAt) {
      await prisma.verificationToken.delete({ where: { id: tokenRecord.id } });
      return NextResponse.json(
        { error: "Verification code has expired. Please request a new one." },
        { status: 400 },
      );
    }

    // Clean up token after successful verification
    await prisma.verificationToken.delete({ where: { id: tokenRecord.id } });
    await setVerifiedCookie(email);

    return NextResponse.json(
      { success: true, message: "Email verified successfully." },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error("Verify OTP Error:", error);
    return NextResponse.json(
      { error: "Internal server error during verification." },
      { status: 500 },
    );
  }
}
