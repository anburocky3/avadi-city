import { Metadata } from "next";
import DashboardClient from "@/features/dashboard/components/dashboard-client";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Hyperlocal civic services, ward feeds, alerts, and schedules for Avadi residents.",
};

export default function DashboardPage() {
  return (
    <main className="bg-slate-50 dark:bg-slate-950">
      <DashboardClient />
    </main>
  );
}
