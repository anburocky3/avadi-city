import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { isUserAdmin, verifyAuthToken } from "@/lib/auth";
import {
  mapPrismaDonationToDonation,
  redactDonationForGuest,
} from "@/lib/donation-db";

const ALLOWED_DONATION_STATUSES = new Set([
  "pending",
  "approved",
  "fulfilled",
  "rejected",
  "expired",
]);

async function getAuthorizedDonationActor() {
  const cookieStore = await cookies();
  const token = cookieStore.get("avadi_session")?.value;
  const session = token ? await verifyAuthToken(token) : null;
  const isAdmin = await isUserAdmin(session);
  if (!session?.userId && !isAdmin) return null;
  return { userId: session?.userId || null, isAdmin };
}

function canMutateDonation(
  existing: { userId: string | null },
  actor: { userId: string | null; isAdmin: boolean },
): boolean {
  if (actor.isAdmin) return true;
  return Boolean(existing.userId && actor.userId && existing.userId === actor.userId);
}

// GET /api/donations/[id]
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const donation = await prisma.donationRequest.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
      include: { reports: true },
    });

    if (!donation) {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    const actor = await getAuthorizedDonationActor();
    const mapped = mapPrismaDonationToDonation(donation);
    if (!actor && mapped.status !== "approved" && mapped.status !== "fulfilled") {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    return NextResponse.json(
      actor ? mapped : redactDonationForGuest(mapped),
      {
        status: 200,
      },
    );
  } catch (error: unknown) {
    console.error("GET /api/donations/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch donation request" }, { status: 500 });
  }
}

// PATCH /api/donations/[id] (Update status e.g. fulfilled, approved)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await getAuthorizedDonationActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const status = typeof body?.status === "string" ? body.status.trim() : "";
    if (!ALLOWED_DONATION_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Invalid donation status" },
        { status: 400 },
      );
    }

    const existing = await prisma.donationRequest.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    if (!canMutateDonation(existing, actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.donationRequest.update({
      where: { id: existing.id },
      data: { status },
      include: { reports: true },
    });

    return NextResponse.json(mapPrismaDonationToDonation(updated), {
      status: 200,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/donations/[id] error:", error);
    return NextResponse.json({ error: "Failed to update donation status" }, { status: 500 });
  }
}

// PUT /api/donations/[id] (Full update)
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await getAuthorizedDonationActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.donationRequest.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    if (!canMutateDonation(existing, actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.donationRequest.update({
      where: { id: existing.id },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.type && { type: body.type }),
        ...(body.urgency && { urgency: body.urgency }),
        ...(body.ward && { ward: Number(body.ward) }),
        ...(body.address && { address: body.address }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.items !== undefined && { items: body.items }),
        ...(body.contact && {
          contactName: body.contact.name,
          contactPhone: body.contact.phone,
          contactWhatsapp: body.contact.whatsapp,
        }),
      },
      include: { reports: true },
    });

    return NextResponse.json(mapPrismaDonationToDonation(updated), {
      status: 200,
    });
  } catch (error: unknown) {
    console.error("PUT /api/donations/[id] error:", error);
    return NextResponse.json({ error: "Failed to update donation request" }, { status: 500 });
  }
}

// DELETE /api/donations/[id]
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await getAuthorizedDonationActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.donationRequest.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    if (!canMutateDonation(existing, actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.donationRequest.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: unknown) {
    console.error("DELETE /api/donations/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete donation request" }, { status: 500 });
  }
}
