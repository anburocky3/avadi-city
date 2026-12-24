import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import * as zod from "zod";
import sharp from "sharp";

import { prisma } from "@/lib/prisma";
import { verifyAuthToken } from "@/lib/auth";
import { r2Client, BUCKET_NAME, PUBLIC_R2_DOMAIN } from "@/lib/r2";
import { ALL_AVADI_STREETS } from "@/lib/wards";
import {
  getAuthenticatedSession,
  parseWardParam,
  validateImageFile,
} from "@/lib/api-utils";

// GET /api/complaints
export async function GET(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const ward = searchParams.get("ward");
    const wardNum = parseWardParam(ward);

    const complaints = await prisma.complaint.findMany({
      where: wardNum !== null ? { incidentWard: wardNum } : {},
      include: {
        upvotesList: {
          where: { userId: session.userId },
          select: { value: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (complaints && complaints.length > 0) {
      const sanitizedComplaints = complaints.map((c) => {
        const address =
          c.address &&
          c.address.trim() !== "" &&
          c.address !== "Selected Location"
            ? c.address
            : `Ward ${c.incidentWard || c.userWard}, Avadi`;

        let description = c.description || "";
        if (description.includes("Selected Location")) {
          description = description.replace(
            /Location:\s*Selected Location\.?/gi,
            `Location: ${address}.`,
          );
        }

        let title = c.title || "";
        if (title.includes("Selected Location")) {
          title = title.replace(/Selected Location/g, address);
        }

        const { upvotesList, ...rest } = c;
        const rawVote = upvotesList?.[0]?.value;
        const userVote: 1 | -1 | 0 =
          rawVote === 1 ? 1 : rawVote === -1 ? -1 : 0;

        return {
          ...rest,
          downvotes: c.downvotes ?? 0,
          userVote,
          ward: c.incidentWard || c.userWard,
          address,
          title,
          description,
        };
      });

      return NextResponse.json(sanitizedComplaints, { status: 200 });
    }

    return NextResponse.json([], { status: 200 });
  } catch (error: any) {
    console.error("GET /api/complaints error:", error);
    return NextResponse.json(
      { error: "Failed to load complaints from database" },
      { status: 500 },
    );
  }
}

// --- SERVER-SIDE VALIDATION SCHEMA ---
const serverComplaintSchema = zod.object({
  category: zod.string().min(1, "Category is required"),
  subCategory: zod
    .string()
    .min(3, "Sub-category must be at least 3 characters"),
  streetName: zod.string().min(3, "Street name must be at least 3 characters"),
  userWard: zod.coerce.number().min(1).max(48),
  shareOnFeed: zod.coerce.boolean().default(true),
  lat: zod
    .number({ message: "Latitude is required" })
    .min(13.01, "Location latitude is outside Avadi Corporation limits")
    .max(13.22, "Location latitude is outside Avadi Corporation limits"),
  lng: zod
    .number({ message: "Longitude is required" })
    .min(79.99, "Location longitude is outside Avadi Corporation limits")
    .max(80.2, "Location longitude is outside Avadi Corporation limits"),
  title: zod.string().min(6, "Title must be at least 6 characters long"),
  description: zod
    .string()
    .min(15, "Description must be at least 15 characters long"),
});

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.userId;
    const authorName = session.name || "Avadi Resident";

    const formData = await request.formData();

    const rawData = {
      category: formData.get("category")?.toString() || "",
      subCategory: formData.get("subCategory")?.toString() || "",
      userWard: formData.get("userWard"),
      shareOnFeed: formData.get("shareOnFeed") === "true",
      streetName: formData.get("streetName")?.toString() || "",
      lat: Number(formData.get("lat")),
      lng: Number(formData.get("lng")),
      title: formData.get("title")?.toString() || "",
      description: formData.get("description")?.toString() || "",
    };

    const validationResult = serverComplaintSchema.safeParse(rawData);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Validation failed",
          errors: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const validData = validationResult.data;

    // Resolve Incident Ward based on Street Selection
    const matchedStreet = ALL_AVADI_STREETS.find(
      (s) => s.streetName.toLowerCase() === validData.streetName.toLowerCase(),
    );
    const incidentWard = matchedStreet?.wardNo || validData.userWard;

    // Ensure street name is clean and meaningful - never "Selected Location"
    let cleanStreetName = validData.streetName.trim();
    if (cleanStreetName === "Selected Location" || cleanStreetName === "") {
      cleanStreetName = `Ward ${incidentWard}, Avadi`;
    }

    let cleanTitle = validData.title.trim();
    if (cleanTitle.includes("Selected Location")) {
      cleanTitle = cleanTitle.replace(/Selected Location/g, cleanStreetName);
    }

    let cleanDescription = validData.description.trim();
    if (cleanDescription.includes("Selected Location")) {
      cleanDescription = cleanDescription.replace(
        /Selected Location/g,
        cleanStreetName,
      );
    }

    // Process Images (strict raster MIME + 10MB limit per file, blocks SVG XSS)
    const rawFiles = formData.getAll("images").slice(0, 3);
    const imageUrls: string[] = [];

    for (const file of rawFiles) {
      if (!file || (file instanceof File && file.size === 0)) continue;
      const imgValidation = validateImageFile(file, 10 * 1024 * 1024);
      if (!imgValidation.ok) {
        return NextResponse.json(
          { success: false, message: imgValidation.error },
          { status: 400 },
        );
      }

      const inputBuffer = Buffer.from(await imgValidation.file.arrayBuffer());

      let compressedBuffer = await sharp(inputBuffer)
        .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();

      if (compressedBuffer.length > 1024 * 1024) {
        compressedBuffer = await sharp(inputBuffer)
          .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 65 })
          .toBuffer();
      }

      const fileKey = `complaints/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.webp`;

      await r2Client.send(
        new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: fileKey,
          Body: compressedBuffer,
          ContentType: "image/webp",
        }),
      );

      imageUrls.push(`${PUBLIC_R2_DOMAIN}/${fileKey}`);
    }

    // Generate unique 6-digit Issue ID to fix the NaN problem
    const uniqueNumber = Math.floor(100000 + Math.random() * 900000);
    const issueId = `AVD-${new Date().getFullYear()}-${uniqueNumber}`;

    // Server-side duplicate protection (e.g., rapid repeat clicks / duplicate submissions)
    if (userId) {
      const recentDuplicate = await prisma.complaint.findFirst({
        where: {
          userId,
          title: validData.title.trim(),
          category: validData.category,
          subCategory: validData.subCategory,
          createdAt: {
            gte: new Date(Date.now() - 15000), // Within the last 15 seconds
          },
        },
      });

      if (recentDuplicate) {
        return NextResponse.json(
          {
            success: true,
            message: "Grievance registered successfully",
            complaint: recentDuplicate,
          },
          { status: 200 },
        );
      }
    }

    // Execute Database Transaction
    const [newComplaint] = await prisma.$transaction(async (tx) => {
      // 1. Create Complaint
      const complaint = await tx.complaint.create({
        data: {
          issueId: issueId,
          category: validData.category,
          subCategory: validData.subCategory,
          incidentWard: incidentWard,
          userWard: validData.userWard,
          address: cleanStreetName,
          lat: validData.lat,
          lng: validData.lng,
          title: cleanTitle,
          description: cleanDescription,
          imageUrl: imageUrls[0] || null,
          imageUrls: imageUrls,
          author: authorName,
          userId: userId,
          shareOnFeed: validData.shareOnFeed,
          status: "Submitted",
        },
      });

      // 2. Create Community Feed Post (Linked directly to the complaint - exactly once)
      if (validData.shareOnFeed && userId) {
        const existingFeed = await tx.feed.findFirst({
          where: { complaintId: complaint.id },
        });

        if (!existingFeed) {
          await tx.feed.create({
            data: {
              authorId: userId,
              ward: incidentWard, // Ward is stored as Int in your updated schema
              text: `🚨 **Civic Issue Reported [${issueId}]**\n\n**${cleanTitle}**\n${cleanDescription}`,
              imageUrl: imageUrls[0] || null,
              category: "complaint", // Custom category for frontend filtering
              isEmergency: false,
              complaintId: complaint.id, // Direct relational link
            },
          });
        }
      }

      return [complaint];
    });

    return NextResponse.json(
      {
        success: true,
        message: "Grievance registered successfully",
        complaint: newComplaint,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Complaint Submission Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Internal server error occurred while processing grievance.",
      },
      { status: 500 },
    );
  }
}
