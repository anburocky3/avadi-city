import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedSession, parseJsonBody } from "@/lib/api-utils";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session?.userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await parseJsonBody<{ text?: unknown }>(request);
    const text = typeof body?.text === "string" ? body.text.trim() : "";

    if (!text) {
      return NextResponse.json(
        { message: "Comment cannot be empty." },
        { status: 400 },
      );
    }

    const feedExists = await prisma.feed.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!feedExists) {
      return NextResponse.json({ message: "Feed not found." }, { status: 404 });
    }

    const newComment = await prisma.comment.create({
      data: {
        feedId: id,
        author: session.name || "Avadi Resident",
        authorId: session.userId,
        text,
      },
    });

    return NextResponse.json(newComment, { status: 201 });
  } catch (error: unknown) {
    console.error("Comment DB error:", error);
    return NextResponse.json(
      { message: "Failed to save comment." },
      { status: 500 },
    );
  }
}
