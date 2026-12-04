import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signAuthToken } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody<{ email?: unknown; password?: unknown }>(
      request,
    );
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password are required" },
        { status: 400 },
      );
    }

    const isDevMode = process.env.NODE_ENV !== "production";

    let dbOffline = false;
    let dbUser: {
      id: string;
      name: string;
      dob: Date | null;
      email: string;
      phone: string;
      gender: string;
      avatar: string | null;
      bloodGroup: string;
      wardNumber: number;
      streetName: string;
      isVerified: boolean;
      password: string | null;
    } | null = null;

    try {
      dbUser = await prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          dob: true,
          email: true,
          phone: true,
          gender: true,
          avatar: true,
          bloodGroup: true,
          wardNumber: true,
          streetName: true,
          isVerified: true,
          password: true,
        },
      });
    } catch (dbErr) {
      dbOffline = true;
      console.warn("DB offline during login:", dbErr);
    }

    let safeUser: Omit<NonNullable<typeof dbUser>, "password">;

    if (dbUser && dbUser.password) {
      const isValidPassword = await bcrypt.compare(password, dbUser.password);
      if (!isValidPassword) {
        return NextResponse.json(
          { message: "Invalid password", code: "INVALID_PASSWORD" },
          { status: 401 },
        );
      }
      const { password: _omittedPassword, ...rest } = dbUser;
      safeUser = rest;
    } else if (dbOffline && isDevMode) {
      safeUser = {
        id: "dev-user-" + Date.now(),
        email,
        name: email.split("@")[0] || "Avadi Resident",
        dob: null,
        phone: "",
        gender: "OTHER",
        avatar: null,
        bloodGroup: "O_POS",
        wardNumber: 14,
        streetName: "Main Road",
        isVerified: true,
      };
    } else {
      return NextResponse.json(
        { message: "Invalid email or password" },
        { status: 401 },
      );
    }

    const token = await signAuthToken({
      userId: safeUser.id,
      email: safeUser.email,
      name: safeUser.name,
      wardNumber: safeUser.wardNumber,
    });

    const cookieStore = await cookies();
    cookieStore.set("avadi_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return NextResponse.json({ success: true, user: safeUser }, { status: 200 });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
