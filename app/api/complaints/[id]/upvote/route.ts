import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedSession } from "@/lib/api-utils";
import { checkComplaintVoteRateLimit } from "@/lib/complaint-vote-rate-limit";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// Serialize back-to-back vote operations for the same (userId, complaintId)
const inFlightVoteChains = new Map<string, Promise<unknown>>();

async function withVoteLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = inFlightVoteChains.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const tracked = next.finally(() => {
    if (inFlightVoteChains.get(key) === tracked) {
      inFlightVoteChains.delete(key);
    }
  });
  inFlightVoteChains.set(key, tracked);
  return next;
}

function parseVoteValue(raw: unknown): 1 | -1 | null {
  if (raw === undefined || raw === null || raw === 1 || raw === "1" || raw === "up") {
    return 1;
  }
  if (raw === -1 || raw === "-1" || raw === "down") {
    return -1;
  }
  return null;
}

async function applyComplaintVote(
  complaintIdOrIssueId: string,
  userId: string,
  requestedVote: 1 | -1,
) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const targetComplaint = await prisma.complaint.findFirst({
      where: {
        OR: [{ id: complaintIdOrIssueId }, { issueId: complaintIdOrIssueId }],
      },
      select: {
        id: true,
        upvotes: true,
        downvotes: true,
        upvotesList: {
          where: { userId },
          select: { id: true, value: true },
          take: 1,
        },
      },
    });

    if (!targetComplaint) {
      return null;
    }

    const existingVote = targetComplaint.upvotesList[0] ?? null;

    try {
      if (!existingVote) {
        const [, updatedRow] = await prisma.$transaction([
          prisma.complaintUpvote.create({
            data: {
              complaintId: targetComplaint.id,
              userId,
              value: requestedVote,
            },
          }),
          prisma.complaint.update({
            where: { id: targetComplaint.id },
            data:
              requestedVote === 1
                ? { upvotes: { increment: 1 } }
                : { downvotes: { increment: 1 } },
            select: { upvotes: true, downvotes: true },
          }),
        ]);
        return {
          action: "added" as const,
          userVote: requestedVote,
          upvotes: updatedRow.upvotes,
          downvotes: updatedRow.downvotes,
          netScore: updatedRow.upvotes - updatedRow.downvotes,
        };
      }

      if (existingVote.value === requestedVote) {
        const [, updatedRow] = await prisma.$transaction([
          prisma.complaintUpvote.delete({
            where: { id: existingVote.id },
          }),
          prisma.complaint.update({
            where: { id: targetComplaint.id },
            data:
              requestedVote === 1
                ? { upvotes: Math.max(0, targetComplaint.upvotes - 1) }
                : { downvotes: Math.max(0, targetComplaint.downvotes - 1) },
            select: { upvotes: true, downvotes: true },
          }),
        ]);
        return {
          action: "removed" as const,
          userVote: 0 as const,
          upvotes: updatedRow.upvotes,
          downvotes: updatedRow.downvotes,
          netScore: updatedRow.upvotes - updatedRow.downvotes,
        };
      }

      const [, updatedRow] = await prisma.$transaction([
        prisma.complaintUpvote.update({
          where: { id: existingVote.id },
          data: { value: requestedVote },
        }),
        prisma.complaint.update({
          where: { id: targetComplaint.id },
          data:
            requestedVote === 1
              ? {
                  upvotes: { increment: 1 },
                  downvotes: Math.max(0, targetComplaint.downvotes - 1),
                }
              : {
                  upvotes: Math.max(0, targetComplaint.upvotes - 1),
                  downvotes: { increment: 1 },
                },
          select: { upvotes: true, downvotes: true },
        }),
      ]);
      return {
        action: "switched" as const,
        userVote: requestedVote,
        upvotes: updatedRow.upvotes,
        downvotes: updatedRow.downvotes,
        netScore: updatedRow.upvotes - updatedRow.downvotes,
      };
    } catch (err: any) {
      if ((err?.code === "P2002" || err?.code === "P2025") && attempt === 0) {
        continue;
      }
      throw err;
    }
  }

  throw new Error("Failed to resolve concurrent vote after retry");
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;

    const session = await getAuthenticatedSession();
    const userId = session?.userId;
    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized", message: "Please sign in to vote on complaints." },
        { status: 401 },
      );
    }

    // Parse optional vote direction from body; default to 1 (upvote) for backward compatibility
    const contentLength = request.headers.get("content-length");
    let requestedVote: 1 | -1 | null = 1;
    if (contentLength !== "0") {
      const text = await request.text().catch(() => "");
      if (text.trim()) {
        try {
          const parsed = JSON.parse(text) as { vote?: unknown };
          requestedVote = parseVoteValue(parsed?.vote);
        } catch {
          return NextResponse.json(
            { error: "Invalid request body" },
            { status: 400 },
          );
        }
      }
    }

    if (requestedVote === null) {
      return NextResponse.json(
        { error: "Invalid vote value. Expected 1 (up) or -1 (down)." },
        { status: 400 },
      );
    }

    if (checkComplaintVoteRateLimit(userId)) {
      console.warn(
        `[AUDIT] Rate limit exceeded for complaint voting by user ${userId} on complaint ${id}`,
      );
      return NextResponse.json(
        {
          error: "Too many votes",
          message: "You are voting too quickly. Please wait a moment before trying again.",
        },
        { status: 429 },
      );
    }

    const result = await withVoteLock(`${userId}:${id}`, () =>
      applyComplaintVote(id, userId, requestedVote),
    );

    if (!result) {
      return NextResponse.json(
        { error: "Complaint not found", message: "Complaint not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    console.error("Complaint Vote Error:", error);
    if (error?.code === "P2003") {
      return NextResponse.json(
        {
          error: "Unauthorized",
          message: "Please sign in again before voting.",
        },
        { status: 401 },
      );
    }
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
