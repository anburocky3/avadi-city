import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseJsonBody } from "@/lib/api-utils";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody<{ email?: unknown }>(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email) {
      return NextResponse.json(
        { message: "Email is required" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    return NextResponse.json({ exists: Boolean(user) }, { status: 200 });
  } catch (error) {
    console.error("Check email error:", error);
    return NextResponse.json({ exists: false }, { status: 200 });
  }
}
