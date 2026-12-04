import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import { isUserAdmin, verifyAuthToken } from "@/lib/auth";
import { getAuthenticatedSession, parseJsonBody } from "@/lib/api-utils";

import { getRentalListings } from "@/features/rentals/services/rental.service";

// ─── GET /api/rentals ───────────────────────────────────────────────────────
// Returns all APPROVED rental listings, newest first.
export async function GET() {
  try {
    const data = await getRentalListings();
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[GET /api/rentals]", err);
    return NextResponse.json(
      { success: false, message: "Unable to fetch rental listings." },
      { status: 500 }
    );
  }
}

// ─── POST /api/rentals ──────────────────────────────────────────────────────
// Saves a new rental listing to the database.
// Requires a valid session cookie — saves as APPROVED so it's immediately visible.
export async function POST(request: Request) {
  try {
    // 1. Require valid authenticated session
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json(
        { success: false, message: "Authentication required to post a listing." },
        { status: 401 }
      );
    }
    const userId = session.userId;

    // 2. Parse JSON body sent from the post form
    const body = await parseJsonBody<Record<string, any>>(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const {
      title,
      description,
      transactionType,
      category,
      propertyTypeTag,
      bhk,
      bathrooms,
      balconies,
      floor,
      builtUpArea,
      carpetArea,
      furnishing,
      facing,
      parking,
      preferredTenants,
      availability,
      ward,
      streetName,
      location,
      pricing,
      pgDetails,
      commercialDetails,
      plotDetails,
      localityIntel,
      amenities,
      images,
      imageUrl,
      owner,
      ownerName,
      contact,
      type,
      rent,
      advance,
      lat,
      lng,
    } = body;

    if (!title || !ward || !contact) {
      return NextResponse.json(
        { success: false, message: "Title, ward, and contact are required." },
        { status: 400 }
      );
    }

    // 3. Pack all rich fields + ownerUserId into the "features" JSON column
    const richMeta = JSON.stringify({
      ownerUserId: userId,
      transactionType,
      category,
      propertyTypeTag,
      bhk,
      bathrooms,
      balconies,
      floor,
      builtUpArea,
      carpetArea,
      furnishing,
      facing,
      parking,
      preferredTenants,
      availability,
      streetName,
      pricing,
      pgDetails,
      commercialDetails,
      plotDetails,
      localityIntel,
      amenities,
      images,
      owner,
      lat: typeof lat === "number" ? lat : (lat ? parseFloat(lat) : undefined),
      lng: typeof lng === "number" ? lng : (lng ? parseFloat(lng) : undefined),
    });

    // 4. Save to DB — status APPROVED so it's visible immediately
    const newListing = await prisma.rentalListing.create({
      data: {
        title: String(title).trim(),
        type: String(type || (transactionType === "Sale" ? "Sale" : "Residential")).trim(),
        propertyTypeTag: propertyTypeTag ? String(propertyTypeTag) : null,
        rent: Math.round(Number(rent) || 0),
        advance: Math.round(Number(advance) || 0),
        contact: String(contact).trim(),
        ownerName: ownerName ? String(ownerName).trim() : null,
        location: location ? String(location).trim() : `Ward ${ward}, Avadi`,
        ward: Number(ward) || 14,
        imageUrl: imageUrl ? String(imageUrl) : null,
        details: String(description || "").trim(),
        features: richMeta,
        status: "APPROVED",
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Property listing published successfully!",
        id: newListing.id,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/rentals]", err);
    return NextResponse.json(
      { success: false, message: "Unable to save your listing. Please try again." },
      { status: 500 }
    );
  }
}

// ─── DELETE /api/rentals ───────────────────────────────────────────────────
// Permanently removes a rental listing owned by the authenticated user (or admin).
export async function DELETE(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("avadi_session")?.value;
    const session = token ? await verifyAuthToken(token) : null;
    const admin = await isUserAdmin(session);

    if (!session?.userId && !admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");

    if (!id) {
      const body = await parseJsonBody<{ id?: unknown }>(request);
      if (typeof body?.id === "string") {
        id = body.id;
      }
    }

    if (!id || typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, message: "Listing ID is required for deletion." },
        { status: 400 }
      );
    }

    const cleanId = id.trim();
    const existing = await prisma.rentalListing.findUnique({
      where: { id: cleanId },
      select: { id: true, features: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Rental listing not found." },
        { status: 404 }
      );
    }

    let ownerUserId: string | null = null;
    if (existing.features) {
      try {
        const meta = JSON.parse(existing.features);
        if (meta && typeof meta.ownerUserId === "string") {
          ownerUserId = meta.ownerUserId;
        }
      } catch {
        // Malformed features JSON
      }
    }

    if (!admin && (!ownerUserId || ownerUserId !== session?.userId)) {
      return NextResponse.json(
        { success: false, message: "Forbidden: you can only delete your own listing." },
        { status: 403 }
      );
    }

    await prisma.rentalListing.delete({
      where: { id: cleanId },
    });

    return NextResponse.json({
      success: true,
      message: "Listing permanently deleted.",
      id: cleanId,
    });
  } catch (err) {
    console.error("[DELETE /api/rentals]", err);
    return NextResponse.json(
      { success: false, message: "Failed to delete rental listing." },
      { status: 500 }
    );
  }
}
