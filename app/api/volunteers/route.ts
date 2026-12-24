import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isUserAdmin } from "@/lib/auth";
import { getAuthenticatedSession, parseJsonBody, parseWardParam } from "@/lib/api-utils";
import {
  getDbVolunteers,
  mapPrismaVolunteerToVolunteer,
  redactVolunteerForGuest,
} from "@/lib/volunteer-db";
import { VolunteerFormData } from "@/types/volunteer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/volunteers
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ward = searchParams.get("ward");
    const userId = searchParams.get("userId");

    const session = await getAuthenticatedSession();
    const isAuthenticated = Boolean(session?.userId);
    const volunteers = await getDbVolunteers();

    let filtered = volunteers;
    if (!isAuthenticated) {
      filtered = filtered
        .filter((v) => v.status === "approved")
        .map(redactVolunteerForGuest);
    }
    if (ward && ward !== "all") {
      filtered = filtered.filter((v) => String(v.ward) === String(ward));
    }
    if (userId && isAuthenticated) {
      filtered = filtered.filter((v) => v.userId === userId);
    }

    return NextResponse.json(filtered, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error: any) {
    console.error("GET /api/volunteers error:", error);
    return NextResponse.json(
      { error: "Failed to fetch volunteers" },
      { status: 500 },
    );
  }
}

// POST /api/volunteers (Register or Update own volunteer profile)
export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody<
      VolunteerFormData & { id?: string; status?: unknown }
    >(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const admin = await isUserAdmin(session);
    const userExists = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true },
    });
    if (!userExists) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const validUserId = userExists.id;
    const cleanMobile = (body.contact?.mobile || "").replace(/\D/g, "");
    const wardNum = parseWardParam(body.ward) ?? 14;
    const parsedAge = Number.isFinite(Number(body.age)) ? Math.max(18, Math.round(Number(body.age))) : 18;

    // Look up the caller's own volunteer record first (never overwrite someone else's by mobile)
    const existing = await prisma.volunteer.findFirst({
      where: {
        OR: [
          { userId: validUserId },
          ...(cleanMobile ? [{ mobile: cleanMobile }] : []),
        ],
      },
    });

    if (existing) {
      if (!admin && existing.userId && existing.userId !== validUserId) {
        return NextResponse.json(
          { error: "Forbidden: a volunteer profile with these details belongs to another user." },
          { status: 403 },
        );
      }
      if (!admin && !existing.userId) {
        return NextResponse.json(
          { error: "Forbidden: cannot overwrite an unowned volunteer record." },
          { status: 403 },
        );
      }

      const safeStatus =
        admin && typeof body.status === "string"
          ? body.status
          : existing.status || "pending";

      const updated = await prisma.volunteer.update({
        where: { id: existing.id },
        data: {
          fullName: body.fullName,
          ward: wardNum,
          gender: body.gender,
          age: parsedAge,
          dob: body.dob || null,
          mobile: cleanMobile || existing.mobile,
          whatsapp:
            (body.contact?.whatsapp || "").replace(/\D/g, "") ||
            existing.whatsapp,
          area: body.contact?.area || existing.area,
          showPhonePublic: Boolean(body.contact?.showPhonePublic),
          emergencyName: body.emergencyContact?.name || existing.emergencyName,
          emergencyPhone:
            body.emergencyContact?.phone || existing.emergencyPhone,
          emergencyRelationship:
            body.emergencyContact?.relationship ||
            existing.emergencyRelationship,
          languages: body.languages || existing.languages,
          interests: body.interests || existing.interests,
          skills: body.skills || existing.skills,
          otherSkill: body.otherSkill || null,
          experience: body.experience || existing.experience,
          bio: body.bio || null,
          vehicle: body.vehicle || existing.vehicle,
          availability: (body.availability || existing.availability) as any,
          bloodGroup: body.health?.bloodGroup || existing.bloodGroup,
          willDonateBlood: Boolean(body.health?.willDonateBlood),
          lastDonation: body.health?.lastDonation || null,
          fitness: body.health?.fitness || existing.fitness,
          conditions: body.health?.conditions || null,
          guardian: (body.guardian as any) || null,
          conductConsent: Boolean(body.consents?.conduct ?? true),
          directoryConsent: Boolean(body.consents?.directory ?? true),
          truthfulConsent: Boolean(body.consents?.truthful ?? true),
          status: safeStatus,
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
    }

    if (!body.fullName || !cleanMobile) {
      return NextResponse.json(
        { error: "Full name and valid mobile number are required." },
        { status: 400 },
      );
    }

    const safeCreateStatus =
      admin && typeof body.status === "string" ? body.status : "pending";

    const created = await prisma.$transaction(async (tx) => {
      const allExisting = await tx.volunteer.findMany({
        select: { displayId: true },
      });
      let maxNum = 0;
      for (const v of allExisting) {
        const match = v.displayId?.match(/AVC-VOL-(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
      const displayId = `AVC-VOL-${String(maxNum + 1).padStart(4, "0")}`;

      return tx.volunteer.create({
        data: {
          displayId,
          userId: validUserId,
          fullName: body.fullName,
          ward: wardNum,
          gender: body.gender,
          age: parsedAge,
          dob: body.dob || null,
          mobile: cleanMobile,
          whatsapp:
            (body.contact?.whatsapp || "").replace(/\D/g, "") || cleanMobile,
          area: body.contact?.area || "",
          showPhonePublic: Boolean(body.contact?.showPhonePublic),
          emergencyName: body.emergencyContact?.name || "",
          emergencyPhone: body.emergencyContact?.phone || "",
          emergencyRelationship: body.emergencyContact?.relationship || "",
          languages: body.languages || [],
          interests: body.interests || [],
          skills: body.skills || [],
          otherSkill: body.otherSkill || null,
          experience: body.experience || "Beginner",
          bio: body.bio || null,
          vehicle: body.vehicle || "None",
          availability: (body.availability || {}) as any,
          bloodGroup: body.health?.bloodGroup || "O+",
          willDonateBlood: Boolean(body.health?.willDonateBlood),
          lastDonation: body.health?.lastDonation || null,
          fitness: body.health?.fitness || "Yes",
          conditions: body.health?.conditions || null,
          guardian: (body.guardian as any) || null,
          conductConsent: Boolean(body.consents?.conduct ?? true),
          directoryConsent: Boolean(body.consents?.directory ?? true),
          truthfulConsent: Boolean(body.consents?.truthful ?? true),
          status: safeCreateStatus,
        },
        include: {
          user: {
            select: {
              avatar: true,
            },
          },
        },
      });
    });

    return NextResponse.json(mapPrismaVolunteerToVolunteer(created), {
      status: 201,
    });
  } catch (error: unknown) {
    console.error("POST /api/volunteers error:", error);
    return NextResponse.json(
      { error: "Failed to register volunteer" },
      { status: 500 },
    );
  }
}
