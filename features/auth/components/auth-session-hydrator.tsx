"use client";

import { useContext, useEffect } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import type { AuthUser } from "@/features/auth/types";

interface AuthSessionHydratorProps {
  initialUser: AuthUser | null;
  children: React.ReactNode;
}

export function AuthSessionHydrator({
  initialUser,
  children,
}: AuthSessionHydratorProps) {
  const queryClient = useContext(QueryClientContext);

  useEffect(() => {
    if (
      initialUser &&
      queryClient &&
      queryClient.getQueryData(["authUser"]) === undefined
    ) {
      queryClient.setQueryData(["authUser"], initialUser);
    }
  }, [initialUser, queryClient]);

  return <>{children}</>;
}
