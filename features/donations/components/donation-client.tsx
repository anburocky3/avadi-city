"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ShieldAlert, HeartHandshake } from "lucide-react";
import { useWard } from "@/context/wardContext";

// Services & Types
import donationService from "@/services/donationService";
import { DonationRequest } from "@/types/donation";

// Components
import { EmptyState, SkeletonLoader } from "@/components/shared-components";
import { DonationFeed } from "@/components/donation/DonationFeed";
import { CreateDonationModal } from "@/components/donation/CreateDonationModal";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useGuestPromptStore } from "@/store/useGuestPromptStore";

// Re-export for page.tsx compatibility
export type DonationCause = DonationRequest;

export const DonationClient = () => {
  const router = useRouter();
  const t = useTranslations("volunteers");
  const { activeWard } = useWard();
  const { authUser, isAuthenticated } = useAuth();
  const openGuestPrompt = useGuestPromptStore((s) => s.openGuestPrompt);

  const [donationsList, setDonationsList] = useState<DonationRequest[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasLoadError, setHasLoadError] = useState<boolean>(false);

  // Donation Modal State
  const [isCreateDonationOpen, setIsCreateDonationOpen] =
    useState<boolean>(false);
  const [editingDonation, setEditingDonation] =
    useState<DonationRequest | null>(null);

  const refreshDonations = useCallback(async () => {
    setIsLoading(true);
    setHasLoadError(false);
    try {
      const data = await donationService.syncWithDb();
      setDonationsList(data);
    } catch (err) {
      console.error("Failed to load donations from database:", err);
      setHasLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sync with MySQL database on mount
  useEffect(() => {
    let active = true;
    donationService
      .syncWithDb()
      .then((data) => {
        if (!active) return;
        setDonationsList(data);
        setHasLoadError(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load donations from database:", err);
        setHasLoadError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto md:max-w-full space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-800 dark:text-white leading-none">
            {t("title") || "Donations & Relief"}
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 font-medium">
            {t("subtitle") ||
              "Contribute to local charitable needs or submit requests for community assistance in Avadi."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              openGuestPrompt("/donations/request");
              return;
            }
            router.push("/donations/request");
          }}
          className="px-4 py-2.5 bg-primary hover:bg-orange-600 text-white rounded-xl text-xs font-black shadow-md hover:shadow-lg transition flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <span>+ Request Donation</span>
        </button>
      </div>

      {/* DONATION REQUESTS FEED */}
      <div className="space-y-6">
        {isLoading ? (
          <SkeletonLoader type="card" count={2} />
        ) : hasLoadError ? (
          <EmptyState
            icon={ShieldAlert}
            title="Unable to Load Donation Requests"
            description="There was a temporary problem loading donation requests from the database. Please try again."
            actionText="Retry"
            onAction={() => {
              void refreshDonations();
            }}
          />
        ) : donationsList.length === 0 ? (
          <EmptyState
            icon={HeartHandshake}
            title="No Donation Requests Yet"
            description="Genuine community relief and charity requests from Avadi residents will appear here once submitted."
            actionText="+ Request Donation"
            onAction={() => {
              if (!isAuthenticated) {
                openGuestPrompt("/donations/request");
                return;
              }
              router.push("/donations/request");
            }}
          />
        ) : (
          <DonationFeed
            requests={donationsList}
            currentUserId={authUser?.id || ""}
            authUser={authUser}
            onCreateNew={() => {
              if (!isAuthenticated) {
                openGuestPrompt("/donations/request");
                return;
              }
              router.push("/donations/request");
            }}
            onEdit={(req) => {
              if (!isAuthenticated) {
                openGuestPrompt(`/donations/request?edit=${encodeURIComponent(req.id)}`);
                return;
              }
              router.push(
                `/donations/request?edit=${encodeURIComponent(req.id)}`,
              );
            }}
            onRequestUpdated={(updatedList) => {
              setDonationsList(updatedList);
            }}
          />
        )}

        {/* Create / Edit Donation Modal */}
        <CreateDonationModal
          isOpen={isCreateDonationOpen}
          onClose={() => {
            setIsCreateDonationOpen(false);
            setEditingDonation(null);
          }}
          authUser={authUser}
          activeWardId={activeWard?.id}
          editingRequest={editingDonation}
          onSuccess={(created) => {
            if (created) {
              setDonationsList((prev) => [
                created,
                ...prev.filter((r) => r.id !== created.id),
              ]);
            }
            refreshDonations();
          }}
        />
      </div>
    </div>
  );
};

export default DonationClient;
