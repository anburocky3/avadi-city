import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { completeOnboardingSchema } from "@/lib/validations/onboarding";
import { prisma } from "@/lib/prisma";
import { verifyOnboardingToken } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import bcrypt from "bcryptjs";
import { BloodGroup, Gender } from "@/prisma/generated/prisma/enums";

const bloodGroupEnumMap: Record<string, string> = {
  "A+": "A_POS",
  "A-": "A_NEG",
  "B+": "B_POS",
  "B-": "B_NEG",
  "AB+": "AB_POS",
  "AB-": "AB_NEG",
  "O+": "O_POS",
  "O-": "O_NEG",
};

export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400 },
      );
    }

    // 1. Strict validation of all combined onboarding steps
    const validation = completeOnboardingSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Onboarding validation failed",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const {
      name,
      gender,
      dob,
      bloodGroup,
      phone,
      email,
      password,
      wardNumber,
      streetName,
      notification_enabled,
    } = validation.data;

    const normalizedEmail = email.trim().toLowerCase();
    const isDevMode = process.env.NODE_ENV !== "production";

    if (!isDevMode) {
      const cookieStore = await cookies();
      const otpCookie = cookieStore.get("avadi_otp_verified")?.value;
      const verified = otpCookie ? await verifyOnboardingToken(otpCookie) : null;
      if (!verified || verified.email !== normalizedEmail) {
        return NextResponse.json(
          { error: "Email OTP verification is required before onboarding." },
          { status: 403 },
        );
      }
    }

    // 2. Check if phone or email already belongs to an existing registered citizen
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone }],
      },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        {
          error: "Email or mobile number is already registered.",
        },
        { status: 409 },
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // 3. Save user to database (or dev fallback if DB offline locally)
    let newUser: { id: string; name: string; wardNumber: number };
    try {
      newUser = await prisma.user.create({
        data: {
          name,
          gender: gender as Gender,
          dob: new Date(dob),
          bloodGroup: (bloodGroupEnumMap[bloodGroup] || bloodGroup) as BloodGroup,
          phone,
          email: normalizedEmail,
          password: hashedPassword,
          wardNumber,
          streetName,
          notificationEnabled: notification_enabled,
          isVerified: true,
        },
        select: {
          id: true,
          name: true,
          wardNumber: true,
        },
      });
    } catch (dbErr: unknown) {
      console.warn("DB save failed during onboarding:", dbErr);
      if (isDevMode) {
        newUser = {
          id: "dev-user-" + Date.now(),
          name,
          wardNumber: wardNumber || 14,
        };
      } else {
        throw dbErr;
      }
    }

    const cookieStore = await cookies();
    cookieStore.delete("avadi_otp_verified");

    return NextResponse.json(
      {
        success: true,
        message: "Registration completed successfully.",
        user: {
          id: newUser.id,
          name: newUser.name,
          wardNumber: newUser.wardNumber,
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Onboarding Save Error:", error);
    return NextResponse.json(
      { error: "Failed to save onboarding data to the database." },
      { status: 500 },
    );
  }
}
