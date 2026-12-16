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
      address,
      latitude,
      longitude,
      notification_enabled,
    } = validation.data;

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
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
        OR: [{ email: normalizedEmail }, { phone: normalizedPhone }],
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
    const trimmedName = name.trim();
    const trimmedStreetName = streetName.trim().slice(0, 191);
    const trimmedAddress = address.trim();
    const mappedBloodGroup = (bloodGroupEnumMap[bloodGroup] ||
      bloodGroup) as BloodGroup;

    // 3. Save new citizen record with validated residential coordinates and ward.
    // If an already-running dev server holds a stale pre-generate Prisma DMMF in memory,
    // fall back within a transaction to inserting base fields + updating location columns safely.
    let newUser: {
      id: string;
      name: string;
      wardNumber: number;
      streetName: string;
      address?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };

    try {
      newUser = await prisma.user.create({
        data: {
          name: trimmedName,
          gender: gender as Gender,
          dob: new Date(dob),
          bloodGroup: mappedBloodGroup,
          phone: normalizedPhone,
          email: normalizedEmail,
          password: hashedPassword,
          wardNumber,
          streetName: trimmedStreetName,
          address: trimmedAddress,
          latitude,
          longitude,
          notificationEnabled: notification_enabled,
          isVerified: true,
        },
        select: {
          id: true,
          name: true,
          wardNumber: true,
          streetName: true,
          address: true,
          latitude: true,
          longitude: true,
        },
      });
    } catch (createErr: any) {
      const errMsg = String(createErr?.message || "");
      const isStaleClientFieldErr =
        createErr?.name === "PrismaClientValidationError" ||
        /Unknown argument `(?:address|latitude|longitude)`/i.test(errMsg);

      if (!isStaleClientFieldErr) {
        throw createErr;
      }

      newUser = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: trimmedName,
            gender: gender as Gender,
            dob: new Date(dob),
            bloodGroup: mappedBloodGroup,
            phone: normalizedPhone,
            email: normalizedEmail,
            password: hashedPassword,
            wardNumber,
            streetName: trimmedStreetName,
            notificationEnabled: notification_enabled,
            isVerified: true,
          },
        });

        await tx.$executeRaw`
          UPDATE users
          SET address = ${trimmedAddress}, latitude = ${latitude}, longitude = ${longitude}
          WHERE id = ${created.id}
        `;

        return {
          id: created.id,
          name: created.name,
          wardNumber: created.wardNumber,
          streetName: created.streetName,
          address: trimmedAddress,
          latitude,
          longitude,
        };
      });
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
          streetName: newUser.streetName,
          address: newUser.address ?? trimmedAddress,
          latitude: newUser.latitude ?? latitude,
          longitude: newUser.longitude ?? longitude,
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Onboarding Save Error:", error);
    const errObj =
      error && typeof error === "object"
        ? (error as { code?: string; message?: string })
        : {};
    if (errObj.code === "P2002") {
      return NextResponse.json(
        { error: "Email or mobile number is already registered." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV !== "production" && errObj.message
            ? `Failed to save onboarding data: ${errObj.message}`
            : "Failed to save onboarding data to the database.",
      },
      { status: 500 },
    );
  }
}
