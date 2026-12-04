import React, { Suspense } from "react";
import type { Metadata } from "next";

import { SkeletonLoader } from "@/components/shared-components";
import { HealthcareClient } from "@/features/healthcare/components/healthcare-client";
import type { HealthcareFacility } from "@/features/healthcare/types";
import { getApprovedHealthcareFacilities } from "@/features/healthcare/services/healthcare.service";

// Revalidate dynamically to reflect approved facilities
export const revalidate = 0;
export const metadata: Metadata = {
  title: "Healthcare in Avadi",
  description:
    "Find verified hospitals, clinics, pharmacies, emergency units, and healthcare services in Avadi.",
};

export default async function HealthcarePage() {
  let approvedDbFacilities: HealthcareFacility[] = [];
  let hasError = false;

  try {
    approvedDbFacilities = await getApprovedHealthcareFacilities();
  } catch (error) {
    console.error("Failed to load approved facilities from database:", error);
    hasError = true;
  }

  return (
    <Suspense
      fallback={
        <div className="p-4 md:p-6 max-w-4xl mx-auto md:max-w-full space-y-5">
          <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <SkeletonLoader type="card" count={3} />
        </div>
      }
    >
      <HealthcareClient
        initialFacilities={approvedDbFacilities}
        hasError={hasError}
      />
    </Suspense>
  );
}
