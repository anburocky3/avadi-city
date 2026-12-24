import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isUserAdmin } from "@/lib/auth";
import { getAuthenticatedSession, parseJsonBody, parseWardParam } from "@/lib/api-utils";
import {
  getDbDonations,
  mapPrismaDonationToDonation,
  redactDonationForGuest,
} from "@/lib/donation-db";
import { DonationFormData } from "@/types/donation";

// GET /api/donations
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ward = searchParams.get("ward");
    const userId = searchParams.get("userId");
    const type = searchParams.get("type");
    const urgency = searchParams.get("urgency");

    const session = await getAuthenticatedSession();
    const isAuthenticated = Boolean(session?.userId);
    const donations = await getDbDonations();

    let filtered = donations;
    if (!isAuthenticated) {
      filtered = filtered
        .filter((d) => d.status === "approved" || d.status === "fulfilled")
        .map(redactDonationForGuest);
    }
    if (ward && ward !== "all" && ward !== "All") {
      filtered = filtered.filter((d) => String(d.ward) === String(ward));
    }
    if (userId && isAuthenticated) {
      filtered = filtered.filter((d) => d.createdBy === userId);
    }
    if (type && type !== "All") {
      filtered = filtered.filter((d) => d.type === type);
    }
    if (urgency && urgency !== "All") {
      filtered = filtered.filter((d) => d.urgency === urgency);
    }

    return NextResponse.json(filtered, { status: 200 });
  } catch (error: any) {
    console.error("GET /api/donations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch donations" },
      { status: 500 },
    );
  }
}

// POST /api/donations (Create donation request)
export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody<DonationFormData>(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const isAdmin = await isUserAdmin(session);
    const userExists = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true },
    });
    if (!userExists) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsedWard = parseWardParam(body.ward) ?? 1;
    const authorName =
      userExists.name || session.name || body.contact?.name || "Avadi Citizen";
    const safeStatus =
      isAdmin && typeof body.status === "string" ? body.status : "approved";

    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.donationRequest.findMany({
        select: { displayId: true },
      });
      let maxNum = 0;
      for (const item of existing) {
        const match = item.displayId?.match(/AVC-DON-(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
      const displayId = `AVC-DON-${String(maxNum + 1).padStart(4, "0")}`;

      return tx.donationRequest.create({
        data: {
          displayId,
          userId: userExists.id,
          createdByName: authorName,
          type: body.type || "Charity Need",
          urgency: body.urgency || "Normal",
          title:
            typeof body.title === "string" && body.title.trim()
              ? body.title.trim()
              : "Community Assistance Request",
          description: body.description || null,
          ward: parsedWard,
          address: body.address || "Avadi, Chennai",
          lat: body.lat ? Number(body.lat) : null,
          lng: body.lng ? Number(body.lng) : null,
          beneficiary: body.beneficiary || "Individual",
          items: (body.items as any) || [],
          target: (body.target as any) || null,
          requiredBy: body.requiredBy || null,
          contactName: body.contact?.name || authorName,
          contactPhone: body.contact?.phone || "",
          contactWhatsapp: body.contact?.whatsapp || body.contact?.phone || "",
          images: (body.images as any) || [],
          organisation: (body.organisation as any) || null,
          supportingProof: body.supportingProof || null,
          status: safeStatus,
        },
        include: {
          reports: true,
        },
      });
    });

    return NextResponse.json(mapPrismaDonationToDonation(created), {
      status: 201,
    });
  } catch (error: unknown) {
    console.error("POST /api/donations error:", error);
    return NextResponse.json(
      { error: "Failed to create donation request" },
      { status: 500 },
    );
  }
}
