import { NextResponse } from "next/server";
import { stepContactSchema } from "@/lib/validations/onboarding";
import { prisma } from "@/lib/prisma";
import { parseJsonBody } from "@/lib/api-utils";
import { isDevOtpEnabled, resetOtpAttempts } from "@/lib/auth";

const RESEND_COOLDOWN_MS = 25 * 1000;

export async function POST(req: Request) {
  const devOtpActive = isDevOtpEnabled();

  try {
    const body = await parseJsonBody(req);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 },
      );
    }

    // 1. Validate payload against shared schema
    const validation = stepContactSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.flatten() },
        { status: 400 },
      );
    }

    const email = validation.data.email.trim().toLowerCase();
    const phone = validation.data.phone.trim();

    // 2. CHECK FOR DUPLICATES: Block if email OR mobile already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }],
      },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "Email or mobile number is already registered." },
        { status: 409 }, // 409 Conflict
      );
    }

    // 3. Enforce resend cooldown in production (and prevent spam bursts)
    if (!devOtpActive) {
      const latestToken = await prisma.verificationToken.findFirst({
        where: { email },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });

      if (
        latestToken &&
        Date.now() - latestToken.createdAt.getTime() < RESEND_COOLDOWN_MS
      ) {
        return NextResponse.json(
          {
            error:
              "Please wait a moment before requesting another verification code.",
          },
          { status: 429 },
        );
      }
    }

    // 4. Use demo OTP "1234" only when dev OTP mode is explicitly enabled
    const otp = devOtpActive
      ? "1234"
      : Math.floor(1000 + Math.random() * 9000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // 5. Invalidate previous OTPs and save the latest code atomically
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { email } }),
      prisma.verificationToken.create({
        data: { email, otp, expiresAt },
      }),
    ]);
    resetOtpAttempts(email);

    if (process.env.NODE_ENV !== "production" && devOtpActive) {
      console.log(`[DEV ONLY] OTP for ${email} (${phone}): ${otp}`);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Verification code sent successfully.",
        ...(devOtpActive ? { demoOtp: otp } : {}),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error("Send OTP Error:", error);
    const errObj =
      error && typeof error === "object"
        ? (error as { code?: string; message?: string })
        : {};
    const msg = String(errObj.message || "");

    if (devOtpActive && (errObj.code === "P1001" || /ECONNREFUSED/i.test(msg))) {
      return NextResponse.json(
        {
          success: true,
          message: "Verification code sent successfully.",
          demoOtp: "1234",
        },
        { status: 200 },
      );
    }

    if (msg.includes("pool timeout") || errObj.code === "P2024") {
      return NextResponse.json(
        {
          error: "Database connection timed out. Please try again in a moment.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Unable to send verification code. Please try again." },
      { status: 500 },
    );
  }
}
