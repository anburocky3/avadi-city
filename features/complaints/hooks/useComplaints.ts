"use client";

import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createComplaint,
  getComplaints,
  upvoteComplaint,
  type ComplaintVoteResponse,
} from "@/features/complaints/services/complaint.service";
import type { AddComplaintInput, Complaint, Feed } from "@/features/ward/types";
import { toast } from "@/utils/toast";

export const COMPLAINTS_QUERY_KEY = ["complaints"] as const;

function applyOptimisticVote(
  upvotes: number,
  downvotes: number,
  currentVote: 1 | -1 | 0,
  targetVote: 1 | -1,
) {
  if (currentVote === targetVote) {
    return {
      upvotes: targetVote === 1 ? Math.max(0, upvotes - 1) : upvotes,
      downvotes: targetVote === -1 ? Math.max(0, downvotes - 1) : downvotes,
      userVote: 0 as const,
    };
  }
  if (currentVote === 0) {
    return {
      upvotes: targetVote === 1 ? upvotes + 1 : upvotes,
      downvotes: targetVote === -1 ? downvotes + 1 : downvotes,
      userVote: targetVote,
    };
  }
  return {
    upvotes: targetVote === 1 ? upvotes + 1 : Math.max(0, upvotes - 1),
    downvotes: targetVote === -1 ? downvotes + 1 : Math.max(0, downvotes - 1),
    userVote: targetVote,
  };
}

function matchesComplaintTarget(
  targetId: string | number,
  candidate: { id?: string | number; issueId?: string | null },
) {
  const key = String(targetId);
  return (
    (candidate.id !== undefined && String(candidate.id) === key) ||
    (candidate.issueId !== undefined &&
      candidate.issueId !== null &&
      String(candidate.issueId) === key)
  );
}

export function useComplaints(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  const voteChainByKeyRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingCountByKeyRef = useRef<Map<string, number>>(new Map());

  const complaintsQuery = useQuery({
    queryKey: COMPLAINTS_QUERY_KEY,
    queryFn: getComplaints,
    enabled: options?.enabled ?? true,
  });

  const applyServerVoteToCaches = (
    complaintId: string | number,
    result: Pick<ComplaintVoteResponse, "upvotes" | "downvotes" | "userVote">,
  ) => {
    queryClient.setQueryData<Complaint[]>(
      COMPLAINTS_QUERY_KEY,
      (complaints = []) =>
        complaints.map((complaint) =>
          matchesComplaintTarget(complaintId, complaint)
            ? {
                ...complaint,
                upvotes: result.upvotes,
                downvotes: result.downvotes,
                userVote: result.userVote,
              }
            : complaint,
        ),
    );

    queryClient.setQueriesData<Feed[]>(
      { queryKey: ["feeds"] },
      (feeds) =>
        feeds?.map((feed) =>
          feed.complaint &&
          matchesComplaintTarget(complaintId, {
            id: feed.complaint.id ?? feed.complaintId ?? undefined,
            issueId: feed.complaint.issueId,
          })
            ? {
                ...feed,
                complaint: {
                  ...feed.complaint,
                  upvotes: result.upvotes,
                  downvotes: result.downvotes,
                  userVote: result.userVote,
                },
              }
            : feed,
        ),
    );
  };

  const applyOptimisticVoteToCaches = (
    complaintId: string | number,
    vote: 1 | -1,
  ) => {
    queryClient.setQueryData<Complaint[]>(
      COMPLAINTS_QUERY_KEY,
      (complaints = []) =>
        complaints.map((complaint) => {
          if (!matchesComplaintTarget(complaintId, complaint)) return complaint;
          const next = applyOptimisticVote(
            complaint.upvotes ?? 0,
            complaint.downvotes ?? 0,
            complaint.userVote ?? 0,
            vote,
          );
          return { ...complaint, ...next };
        }),
    );

    queryClient.setQueriesData<Feed[]>(
      { queryKey: ["feeds"] },
      (feeds) =>
        feeds?.map((feed) => {
          if (
            !feed.complaint ||
            !matchesComplaintTarget(complaintId, {
              id: feed.complaint.id ?? feed.complaintId ?? undefined,
              issueId: feed.complaint.issueId,
            })
          ) {
            return feed;
          }
          const next = applyOptimisticVote(
            feed.complaint.upvotes ?? 0,
            feed.complaint.downvotes ?? 0,
            feed.complaint.userVote ?? 0,
            vote,
          );
          return {
            ...feed,
            complaint: {
              ...feed.complaint,
              ...next,
            },
          };
        }),
    );
  };

  const upvoteMutation = useMutation({
    mutationFn: ({
      complaintId,
      vote,
    }: {
      complaintId: string | number;
      vote: 1 | -1;
    }) => upvoteComplaint(complaintId, vote),
  });

  return {
    complaints: complaintsQuery.data || [],
    isLoadingComplaints: complaintsQuery.isLoading,
    isComplaintsError: complaintsQuery.isError,
    refreshComplaints: async () => {
      await complaintsQuery.refetch();
    },
    addComplaint: async (data: AddComplaintInput) => {
      const complaint = await createComplaint(data);
      await queryClient.invalidateQueries({ queryKey: COMPLAINTS_QUERY_KEY });
      if (data.shareOnFeed) {
        await queryClient.invalidateQueries({ queryKey: ["feeds"] });
      }
      return complaint;
    },
    upvoteComplaint: async (id: string | number, vote: 1 | -1 = 1) => {
      const key = String(id);
      const snapshotComplaints =
        queryClient.getQueryData<Complaint[]>(COMPLAINTS_QUERY_KEY);
      const snapshotFeeds = queryClient.getQueriesData<Feed[]>({
        queryKey: ["feeds"],
      });

      // Instant synchronous UI update before any network wait
      void queryClient.cancelQueries({ queryKey: COMPLAINTS_QUERY_KEY });
      void queryClient.cancelQueries({ queryKey: ["feeds"] });
      applyOptimisticVoteToCaches(id, vote);

      const nextPending = (pendingCountByKeyRef.current.get(key) ?? 0) + 1;
      pendingCountByKeyRef.current.set(key, nextPending);

      const prevChain = voteChainByKeyRef.current.get(key) ?? Promise.resolve();
      const currentChain = prevChain
        .catch(() => undefined)
        .then(async () => {
          try {
            const result = await upvoteMutation.mutateAsync({
              complaintId: id,
              vote,
            });
            // Only sync authoritative server counts once no newer local clicks remain queued
            if ((pendingCountByKeyRef.current.get(key) ?? 0) <= 1) {
              applyServerVoteToCaches(id, result);
            }
          } catch (err: any) {
            console.warn("Complaint vote sync reverted:", err?.message || err);
            if ((pendingCountByKeyRef.current.get(key) ?? 0) <= 1) {
              if (snapshotComplaints) {
                queryClient.setQueryData(COMPLAINTS_QUERY_KEY, snapshotComplaints);
              }
              for (const [feedKey, feedData] of snapshotFeeds) {
                queryClient.setQueryData(feedKey, feedData);
              }
            }
            toast.error(err?.message || "Unable to register your vote.");
          } finally {
            const remaining = Math.max(
              0,
              (pendingCountByKeyRef.current.get(key) ?? 1) - 1,
            );
            if (remaining === 0) {
              pendingCountByKeyRef.current.delete(key);
            } else {
              pendingCountByKeyRef.current.set(key, remaining);
            }
          }
        });

      const tracked = currentChain.finally(() => {
        if (voteChainByKeyRef.current.get(key) === tracked) {
          voteChainByKeyRef.current.delete(key);
        }
      });
      voteChainByKeyRef.current.set(key, tracked);
      await tracked;
    },
  };
}
