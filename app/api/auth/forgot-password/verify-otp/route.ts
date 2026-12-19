import { NextResponse } from "next/server";
import { forgotPasswordOtpSchema } from "@/lib/validations/auth";
import { prisma } from "@/lib/prisma";
import {
  recordFailedOtpAttempt,
  resetOtpAttempts,
  verifyPendingResetToken,
} from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";

export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req);
    if (!body) {
      return NextResponse.json({ error: "Invalid request format" }, { status: 400 });
    }

    const validation = forgotPasswordOtpSchema.safeParse(body);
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
    const otp = validation.data.otp.trim();
    const { resetToken } = validation.data;

    // Verify pending reset session token (issued by /api/auth/forgot-password)
    const payload = await verifyPendingResetToken(resetToken);
    if (!payload || payload.email !== email) {
      return NextResponse.json(
        {
          error: "INVALID_SESSION",
          message: "This reset session has expired or is invalid. Please start over.",
          code: "INVALID_SESSION",
        },
        { status: 401 },
      );
    }

    const tokenRecord = await prisma.verificationToken.findFirst({
      where: { email },
      orderBy: { createdAt: "desc" },
      select: { id: true, otp: true, expiresAt: true },
    });

    if (!tokenRecord) {
      return NextResponse.json(
        {
          error: "INCORRECT_OTP",
          message: "🚫 That OTP missed the target! Check the code and try again.",
          code: "INCORRECT_OTP",
        },
        { status: 400 },
      );
    }

    // SECTION 3.C: Expired OTP
    if (new Date() > tokenRecord.expiresAt) {
      await prisma.verificationToken.deleteMany({ where: { email } });
      resetOtpAttempts(email);
      return NextResponse.json(
        {
          error: "EXPIRED_OTP",
          message: "⏰ This OTP has expired. Request a fresh one and try again.",
          code: "EXPIRED_OTP",
        },
        { status: 400 },
      );
    }

    // SECTION 3.B: Incorrect OTP
    if (tokenRecord.otp !== otp) {
      const { locked } = recordFailedOtpAttempt(email);
      if (locked) {
        await prisma.verificationToken.deleteMany({ where: { email } });
        resetOtpAttempts(email);
        return NextResponse.json(
          {
            error: "TOO_MANY_ATTEMPTS",
            message: "Too many incorrect attempts. Please request a fresh verification code.",
            code: "TOO_MANY_ATTEMPTS",
          },
          { status: 429 },
        );
      }
      return NextResponse.json(
        {
          error: "INCORRECT_OTP",
          message: "🚫 That OTP missed the target! Check the code and try again.",
          code: "INCORRECT_OTP",
        },
        { status: 400 },
      );
    }

    // Consume all single-use OTPs for this email
    await prisma.verificationToken.deleteMany({ where: { email } });
    resetOtpAttempts(email);

    // SECTION 2 STEP 4: Only update user password AFTER successful OTP verification
    if (payload.pendingPasswordHash) {
      await prisma.user.update({
        where: { email },
        data: { password: payload.pendingPasswordHash },
      });
    }

    // SECTION 2 STEP 5: Success Response
    return NextResponse.json(
      {
        success: true,
        message:
          "Password changed successfully! 🎉 Your account has a fresh new password.",
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error("Verify Reset OTP Error:", error);
    return NextResponse.json(
      { error: "Internal server error during verification." },
      { status: 500 },
    );
  }
}
