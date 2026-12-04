import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedSession, parseJsonBody } from "@/lib/api-utils";

// POST /api/donations/[id]/report
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await parseJsonBody<{
      reason?: unknown;
      details?: unknown;
    }>(request);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    const details = typeof body?.details === "string" ? body.details.trim() : null;

    if (!reason) {
      return NextResponse.json(
        { error: "A report reason is required." },
        { status: 400 },
      );
    }

    const existing = await prisma.donationRequest.findFirst({
      where: {
        OR: [{ id }, { displayId: id }],
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Donation request not found" },
        { status: 404 },
      );
    }

    const report = await prisma.donationReport.create({
      data: {
        donationId: existing.id,
        reason,
        details: details || null,
        reportedBy: session.userId,
      },
    });

    return NextResponse.json(report, { status: 201 });
  } catch (error: unknown) {
    console.error("POST /api/donations/[id]/report error:", error);
    return NextResponse.json(
      { error: "Failed to submit donation report" },
      { status: 500 },
    );
  }
}
