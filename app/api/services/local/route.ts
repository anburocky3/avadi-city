import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { r2Client, BUCKET_NAME, PUBLIC_R2_DOMAIN } from "@/lib/r2";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import {
  getAuthenticatedSession,
  parseJsonBody,
  parseSafeBase64RasterImage,
  parseWardParam,
} from "@/lib/api-utils";

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required to register a service profile." },
        { status: 401 },
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true },
    });
    if (!existingUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = existingUser.id;

    const body = await parseJsonBody<Record<string, unknown>>(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const {
      fullName,
      category,
      phone,
      servingWard,
      address,
      streetName,
      experience,
      startTime,
      endTime,
      visitingCharge,
      description,
      services,
      profilePhoto,
    } = body;

    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      typeof category !== "string" ||
      !category.trim() ||
      typeof phone !== "string" ||
      !phone.trim()
    ) {
      return NextResponse.json(
        { error: "Full Name, Category, and Phone are required." },
        { status: 400 },
      );
    }

    const parsedWard = parseWardParam(servingWard) ?? 14;
    const cleanStreet = typeof streetName === "string" ? streetName.trim() : "";
    const cleanAddress = typeof address === "string" ? address.trim() : "";
    const fullAddress =
      cleanAddress ||
      (cleanStreet
        ? `${cleanStreet}, Ward ${parsedWard}`
        : `Ward ${parsedWard}`);
    const hours =
      typeof startTime === "string" && typeof endTime === "string" && startTime && endTime
        ? `${startTime} - ${endTime}`
        : undefined;
    const specialty = Array.isArray(services)
      ? services.map((s) => String(s)).join(", ")
      : undefined;
    const rate = visitingCharge ? String(visitingCharge) : undefined;

    const fullDescription = [
      typeof description === "string" ? description.trim() : "",
      fullAddress ? `Address: ${fullAddress}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    let finalImageUrl: string | null = null;
    if (profilePhoto && typeof profilePhoto === "string") {
      if (profilePhoto.startsWith("https://")) {
        finalImageUrl = profilePhoto;
      } else if (profilePhoto.startsWith("data:")) {
        const parsedImg = parseSafeBase64RasterImage(profilePhoto);
        if (!parsedImg) {
          return NextResponse.json(
            { error: "Profile photo must be a valid JPG, PNG, WebP, or AVIF image (<= 5MB)." },
            { status: 400 },
          );
        }
        try {
          const fileKey = `services/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${parsedImg.ext}`;
          await r2Client.send(
            new PutObjectCommand({
              Bucket: BUCKET_NAME,
              Key: fileKey,
              Body: parsedImg.buffer,
              ContentType: parsedImg.mimeType,
            }),
          );
          finalImageUrl = `${PUBLIC_R2_DOMAIN}/${fileKey}`;
        } catch (uploadErr) {
          console.error("Failed to upload profilePhoto to R2:", uploadErr);
        }
      }
    }

    // Save into the MySQL service_profiles table
    const serviceWorker = await prisma.localServiceProfile.create({
      data: {
        name: fullName.trim(),
        category: category.trim(),
        phone: phone.trim(),
        ward: parsedWard,
        experience: experience ? String(experience) : undefined,
        hours,
        specialty,
        rate,
        description: fullDescription || undefined,
        imageUrl: finalImageUrl,
        status: "PENDING",
        submittedById: userId,
      },
    });

    return NextResponse.json({ success: true, serviceWorker }, { status: 201 });
  } catch (error: unknown) {
    console.error("Error creating service worker:", error);
    return NextResponse.json(
      { error: "Failed to register service worker" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ward = searchParams.get("ward");
    const category = searchParams.get("category");

    const where: { status: "APPROVED"; ward?: number; category?: string } = {
      status: "APPROVED",
    };
    const wardNum = parseWardParam(ward);
    if (wardNum !== null) {
      where.ward = wardNum;
    }
    if (category && category !== "All") {
      where.category = category;
    }

    const workers = await prisma.localServiceProfile.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(workers, { status: 200 });
  } catch (error: any) {
    console.error("Error fetching service workers:", error);
    return NextResponse.json(
      { error: "Failed to fetch service workers." },
      { status: 500 },
    );
  }
}
