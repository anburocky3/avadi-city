import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/navigation/AppShell";
import { NotificationProvider } from "@/features/notifications/context/NotificationContext";
import { AuthSessionHydrator } from "@/features/auth/components/auth-session-hydrator";
import type { AuthUser } from "@/features/auth/types";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 1. Get the session token from the incoming request cookies
  const cookieStore = await cookies();
  const token = cookieStore.get("avadi_session")?.value;

  // 2. If no token exists, immediately redirect to the login page
  if (!token) {
    redirect("/login");
  }

  // 3. Verify the token is valid and hasn't expired or been tampered with
  const payload = await verifyAuthToken(token);
  if (!payload || !payload.userId) {
    redirect("/login");
  }

  // 4. Hydrate verified user once for child providers without duplicating QueryProvider/WardProvider
  let initialUser: AuthUser | null = null;
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.userId },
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
      },
    });
    if (dbUser) {
      initialUser = {
        id: dbUser.id,
        name: dbUser.name,
        dob: dbUser.dob.toISOString(),
        email: dbUser.email,
        phone: dbUser.phone,
        gender: dbUser.gender,
        avatar: dbUser.avatar || undefined,
        bloodGroup: dbUser.bloodGroup,
        wardNumber: dbUser.wardNumber,
        streetName: dbUser.streetName,
        isVerified: dbUser.isVerified,
      };
    }
  } catch (err) {
    console.warn("SSR auth user hydration skipped:", err);
  }

  // 5. Render protected shell reusing the root QueryProvider and WardProvider
  return (
    <AuthSessionHydrator initialUser={initialUser}>
      <NotificationProvider>
        <AppShell>{children}</AppShell>
      </NotificationProvider>
    </AuthSessionHydrator>
  );
}
