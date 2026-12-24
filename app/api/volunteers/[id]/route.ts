import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { isUserAdmin, verifyAuthToken } from "@/lib/auth";
import {
  mapPrismaVolunteerToVolunteer,
  redactVolunteerForGuest,
} from "@/lib/volunteer-db";

async function getAuthorizedVolunteerActor() {
  const cookieStore = await cookies();
  const token = cookieStore.get("avadi_session")?.value;
  const session = token ? await verifyAuthToken(token) : null;
  const isAdmin = await isUserAdmin(session);
  if (!session?.userId && !isAdmin) return null;
  return { userId: session?.userId || null, isAdmin };
}

function canMutateVolunteer(
  existing: { userId: string | null },
  actor: { userId: string | null; isAdmin: boolean },
): boolean {
  if (actor.isAdmin) return true;
  return Boolean(existing.userId && actor.userId && existing.userId === actor.userId);
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/volunteers/[id]
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const volunteer = await prisma.volunteer.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
      include: {
        user: {
          select: {
            avatar: true,
          },
        },
      },
    });

    if (!volunteer) {
      return NextResponse.json(
        { error: "Volunteer not found" },
        { status: 404 },
      );
    }

    const actor = await getAuthorizedVolunteerActor();
    const mapped = mapPrismaVolunteerToVolunteer(volunteer);
    if (!actor && mapped.status !== "approved") {
      return NextResponse.json(
        { error: "Volunteer not found" },
        { status: 404 },
      );
    }

    return NextResponse.json(
      actor ? mapped : redactVolunteerForGuest(mapped),
      {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error: unknown) {
    console.error("GET /api/volunteers/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch volunteer" }, { status: 500 });
  }
}

// PUT /api/volunteers/[id]
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await getAuthorizedVolunteerActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.volunteer.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Volunteer not found" },
        { status: 404 },
      );
    }

    if (!canMutateVolunteer(existing, actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Only admins may elevate status to active/approved
    const allowedSelfStatuses = new Set(["paused", "active", "left"]);
    const requestedStatus =
      typeof body.status === "string" ? body.status.trim().toLowerCase() : "";
    const safeStatus =
      body.status !== undefined &&
      (actor.isAdmin ||
        (allowedSelfStatuses.has(requestedStatus) &&
          (existing.status.toLowerCase() === "active" ||
            existing.status.toLowerCase() === "approved" ||
            existing.status.toLowerCase() === "paused")))
        ? body.status
        : undefined;

    const updated = await prisma.volunteer.update({
      where: { id: existing.id },
      data: {
        ...(body.fullName && { fullName: body.fullName }),
        ...(body.ward && { ward: Number(body.ward) }),
        ...(body.gender && { gender: body.gender }),
        ...(body.age && { age: Number(body.age) }),
        ...(safeStatus !== undefined && { status: safeStatus }),
        ...(body.bio !== undefined && { bio: body.bio }),
        ...(body.skills && { skills: body.skills }),
        ...(body.interests && { interests: body.interests }),
        ...(body.availability && { availability: body.availability }),
        ...(body.health && {
          bloodGroup: body.health.bloodGroup,
          willDonateBlood: body.health.willDonateBlood,
          fitness: body.health.fitness,
        }),
      },
      include: {
        user: {
          select: {
            avatar: true,
          },
        },
      },
    });

    return NextResponse.json(mapPrismaVolunteerToVolunteer(updated), {
      status: 200,
    });
  } catch (error: unknown) {
    console.error("PUT /api/volunteers/[id] error:", error);
    return NextResponse.json({ error: "Failed to update volunteer" }, { status: 500 });
  }
}

// DELETE /api/volunteers/[id]
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await getAuthorizedVolunteerActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const existing = await prisma.volunteer.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Volunteer not found" },
        { status: 404 },
      );
    }

    if (!canMutateVolunteer(existing, actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.volunteer.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: unknown) {
    console.error("DELETE /api/volunteers/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete volunteer" }, { status: 500 });
  }
}
