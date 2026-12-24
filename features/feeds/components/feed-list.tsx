"use client";

import React, { useState, useMemo, useRef, ChangeEvent, SubmitEvent } from "react";
import Image from "next/image";
import {
  Heart,
  MessageSquare,
  Plus,
  Image as ImageIcon,
  Send,
  MapPin,
  Globe,
  Share2,
  Compass,
  AlertCircle,
  Newspaper,
  X,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  MessageCircle,
  Check,
  MoreVertical,
  Edit3,
  Trash2,
  Lock,
  Zap,
  Phone,
  ChevronRight,
  TrendingUp,
  Clock,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import useToast from "@/hooks/useToast";

import { Card, Modal, EmptyState } from "@/components/shared-components";
import ComplaintFeedCard from "@/features/complaints/components/complaint-feed-card";
import { Feed } from "@/features/feeds/types";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useWard } from "@/features/ward";
import { useFeeds } from "../hooks/useFeeds";
import { useComplaints } from "@/features/complaints/hooks/useComplaints";
import { formatCardLocality } from "@/utils/helper";

export interface Complaint {
  id: number | string;
  title: string;
  description: string;
  category: string;
  ward: string | number;
  status: "Resolved" | "In Progress" | "Acknowledged" | string;
  imageUrl?: string;
  upvotes: number;
  author?: string;
}

export type FeedMode =
  | "all-avadi"
  | "general"
  | "news"
  | "complaints"
  | "blood-feed"
  | "outages"
  | "my-ward";

export type FeedVisibility = "within-ward" | "entire-avadi";
export type FeedCategory =
  | "General"
  | "News"
  | "Complaint"
  | "Blood Request"
  | "Current Outage"
  | "Announcement";

const QUICK_UPDATE_MAX_WORDS = 100;

const countWords = (value: string) =>
  value.trim() ? value.trim().split(/\s+/).length : 0;

const limitWords = (value: string, limit: number) => {
  const words = value.trim().split(/\s+/).filter(Boolean);
  return words.length > limit ? words.slice(0, limit).join(" ") : value;
};

const validateAndCompressImage = async (
  file: File,
  maxWidth = 1200,
  quality = 0.75,
): Promise<string> => {
  const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ];
  const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (
    !ALLOWED_MIME_TYPES.includes(file.type) ||
    !ALLOWED_EXTENSIONS.includes(ext)
  ) {
    throw new Error(
      "Security Alert: Only standard image formats (JPG, PNG, WebP) are allowed.",
    );
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error("File is too large. Please upload an image under 15MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new window.Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Failed to initialize image processor."));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/webp", quality));
      };
      img.onerror = () => reject(new Error("Corrupted image file."));
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
  });
};

export const FeedList: React.FC = () => {
  const router = useRouter();
  // const {
  //   authUser,
  //   isAuthenticated,
  //   isLoadingAuth,
  //   activeWard,
  //   feeds,
  //   isLoadingFeeds,
  //   addFeed,
  //   likeFeed,
  //   addCommentToFeed,
  //   complaints,
  //   upvoteComplaint,
  //   refreshFeeds,
  // } = useWard();
  const { activeWard } = useWard();

  const { authUser, isAuthenticated, isLoadingAuth } = useAuth();

  const {
    feeds,
    addFeed,
    addCommentToFeed,
    isLoadingFeeds,
    isFeedsError,
    likeFeed,
    refreshFeeds,
  } = useFeeds(authUser, isAuthenticated);

  const { addComplaint, complaints, isLoadingComplaints, upvoteComplaint } =
    useComplaints();

  const toast = useToast();

  // --- STATES ---
  const [feedMode, setFeedMode] = useState<FeedMode>("all-avadi");
  const [sortBy, setSortBy] = useState<"latest" | "popular">("latest");
  const [selectedFeed, setSelectedFeed] = useState<Feed | null>(null);

  // Create / Edit Modal State
  const [isFeedModalOpen, setIsFeedModalOpen] = useState<boolean>(false);
  const [editingFeed, setEditingFeed] = useState<Feed | null>(null);
  const [feedText, setFeedText] = useState<string>("");
  const [feedCategory, setFeedCategory] = useState<FeedCategory>("General");
  const [feedVisibility, setFeedVisibility] =
    useState<FeedVisibility>("entire-avadi");

  // Image Upload State
  const [feedImagePreview, setFeedImagePreview] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [quickUpdateText, setQuickUpdateText] = useState("");
  const [isQuickUpdateSubmitting, setIsQuickUpdateSubmitting] = useState(false);

  // Actions Dropdown & Deletion State
  const [activeMenuId, setActiveMenuId] = useState<string | number | null>(
    null,
  );
  const [isDeletingId, setIsDeletingId] = useState<string | number | null>(
    null,
  );

  // Comment State
  const [commentText, setCommentText] = useState<string>("");
  const [isCommentSubmitting, setIsCommentSubmitting] = useState<boolean>(false);
  const commentLockRef = useRef<boolean>(false);
  const [copiedFeedId, setCopiedFeedId] = useState<string | number | null>(
    null,
  );
  const [visibleCount, setVisibleCount] = useState<number>(6);

  const activeSelectedFeed = useMemo(() => {
    if (!selectedFeed) return null;
    return (
      (feeds as Feed[]).find(
        (f) => String(f.id) === String(selectedFeed.id),
      ) ?? selectedFeed
    );
  }, [selectedFeed, feeds]);

  // --- HELPERS ---
  const getRelativeTime = (timestamp?: string): string => {
    if (!timestamp) return "Just now";
    const diffMs = new Date().getTime() - new Date(timestamp).getTime();
    if (diffMs < 0) return "Just now";
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(timestamp).toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  };

  const getFeedCategory = (feed: Feed): string => {
    if (feed.category) {
      const dbCat = feed.category.trim().toLowerCase();
      if (dbCat === "general") return "General";
      if (dbCat === "news") return "News";
      if (dbCat === "complaint") return "Complaint";
      if (dbCat === "blood request" || dbCat === "emergency")
        return "Blood Request";
      if (dbCat === "current outage" || dbCat === "outage")
        return "Current Outage";
      if (dbCat === "announcement") return "Announcement";
      return feed.category;
    }
    if (feed.isEmergency) return "Blood Request";
    const text = (feed.text || "").toLowerCase();
    if (
      text.includes("outage") ||
      text.includes("power cut") ||
      text.includes("voltage") ||
      text.includes("tneb") ||
      text.includes("electricity") ||
      text.includes("⚡")
    )
      return "Current Outage";
    if (
      text.includes("blood") ||
      text.includes("donation") ||
      text.includes("🩸")
    )
      return "Blood Request";
    if (text.includes("complaint") || text.includes("complaints"))
      return "Complaint";
    if (text.includes("traffic") || text.includes("news")) return "News";
    return "General";
  };

  const getCategoryBadgeStyle = (category: string): string => {
    switch (category) {
      case "General":
        return "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200/60";
      case "News":
        return "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200/60";
      case "Blood Request":
        return "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200/60";
      case "Complaint":
        return "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/60";
      case "Current Outage":
        return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30";
      case "Announcement":
        return "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200/60";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200";
    }
  };

  // --- FILTERING ---
  const filteredFeeds = useMemo<Feed[]>(() => {
    let list = feeds as Feed[];

    // Defensive deduplication: ensure each complaint-linked post and feed ID is represented only once
    const complaintFeedMap = new Map<string, Feed>();
    for (const f of list) {
      const compId =
        f.complaintId ||
        f.complaint?.id ||
        (f.complaint?.issueId ? `issue-${f.complaint.issueId}` : null);
      if (compId) {
        const existing = complaintFeedMap.get(compId);
        if (!existing) {
          complaintFeedMap.set(compId, f);
        } else if (
          existing.text === "SYSTEM_GENERATED_COMPLAINT_POINTER" &&
          f.text !== "SYSTEM_GENERATED_COMPLAINT_POINTER"
        ) {
          complaintFeedMap.set(compId, f);
        }
      }
    }

    const seenFeedIds = new Set<string>();
    const seenComplaintIds = new Set<string>();
    const deduplicatedList: Feed[] = [];

    for (const f of list) {
      const feedIdStr = String(f.id);
      if (seenFeedIds.has(feedIdStr)) continue;

      const compId =
        f.complaintId ||
        f.complaint?.id ||
        (f.complaint?.issueId ? `issue-${f.complaint.issueId}` : null);
      if (compId) {
        if (seenComplaintIds.has(compId)) continue;
        seenComplaintIds.add(compId);
        const bestFeed = complaintFeedMap.get(compId) || f;
        seenFeedIds.add(String(bestFeed.id));
        deduplicatedList.push(bestFeed);
      } else {
        seenFeedIds.add(feedIdStr);
        deduplicatedList.push(f);
      }
    }

    list = deduplicatedList;

    if (feedMode === "my-ward") {
      list = list.filter(
        (f) =>
          parseInt(f.ward, 10) === activeWard.id ||
          f.ward === "all" ||
          f.ward === "avadi",
      );
    } else if (feedMode === "general") {
      list = list.filter((f) =>
        ["general", "announcement"].includes(getFeedCategory(f).toLowerCase()),
      );
    } else if (feedMode === "news") {
      list = list.filter(
        (f) =>
          getFeedCategory(f).toLowerCase() === "news" ||
          (f.text || "").toLowerCase().includes("news"),
      );
    } else if (feedMode === "complaints") {
      list = list.filter((f) =>
        ["complaint"].includes(getFeedCategory(f).toLowerCase()),
      );
    } else if (feedMode === "blood-feed") {
      list = list.filter(
        (f) =>
          f.isEmergency ||
          getFeedCategory(f).toLowerCase() === "blood request" ||
          (f.text || "").includes("🩸"),
      );
    } else if (feedMode === "outages") {
      list = list.filter(
        (f) =>
          ["current outage", "outage"].includes(
            getFeedCategory(f).toLowerCase(),
          ) ||
          (f.text || "").toLowerCase().includes("outage") ||
          (f.text || "").toLowerCase().includes("power cut"),
      );
    }
    return list;
  }, [feeds, feedMode, activeWard.id]);

  const getFeedWardNumber = (feed: Feed): number | null => {
    const directWard = Number(feed.ward);
    if (Number.isInteger(directWard) && directWard >= 1 && directWard <= 48) {
      return directWard;
    }
    const authorWard = Number((feed as any).authorWard);
    if (Number.isInteger(authorWard) && authorWard >= 1 && authorWard <= 48) {
      return authorWard;
    }
    return null;
  };

  const getEngagementStats = (feed: Feed) => {
    const likes = Math.max(
      0,
      Number(feed.likes) || 0,
      Number(feed.complaint?.upvotes) || 0,
    );
    const comments = Array.isArray(feed.comments) ? feed.comments.length : 0;
    const score = likes + comments * 2;
    return { likes, comments, score };
  };

  const highlightedFeedsMap = useMemo(() => {
    const map = new Map<
      string,
      { label: string; likes: number; comments: number; score: number }
    >();
    const engaged = filteredFeeds
      .map((feed) => ({
        feed,
        wardNum: getFeedWardNumber(feed),
        ...getEngagementStats(feed),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.comments !== a.comments) return b.comments - a.comments;
        if (b.likes !== a.likes) return b.likes - a.likes;
        return (
          new Date(b.feed.timestamp || 0).getTime() -
          new Date(a.feed.timestamp || 0).getTime()
        );
      });

    // Highlight top 3 engaged posts in the current view
    engaged.slice(0, 3).forEach((item, index) => {
      const label = item.wardNum
        ? index === 0
          ? `Top in Ward ${item.wardNum}`
          : `Popular in Ward ${item.wardNum}`
        : index === 0
          ? "Top Community Highlight"
          : "Popular Highlight";

      map.set(String(item.feed.id), {
        label,
        likes: item.likes,
        comments: item.comments,
        score: item.score,
      });
    });

    // Also ensure the top engaged post from the user's active ward is highlighted
    const topActiveWardItem = engaged.find(
      (item) => item.wardNum === activeWard.id,
    );
    if (
      topActiveWardItem &&
      !map.has(String(topActiveWardItem.feed.id))
    ) {
      map.set(String(topActiveWardItem.feed.id), {
        label: `Top in Ward ${activeWard.id}`,
        likes: topActiveWardItem.likes,
        comments: topActiveWardItem.comments,
        score: topActiveWardItem.score,
      });
    }

    return map;
  }, [filteredFeeds, activeWard.id]);

  const sortedFeeds = useMemo(() => {
    if (sortBy === "latest") return filteredFeeds;
    return [...filteredFeeds].sort((a, b) => {
      const engA = getEngagementStats(a);
      const engB = getEngagementStats(b);
      if (engB.score !== engA.score) return engB.score - engA.score;
      if (engB.comments !== engA.comments) return engB.comments - engA.comments;
      if (engB.likes !== engA.likes) return engB.likes - engA.likes;
      return (
        new Date(b.timestamp || 0).getTime() -
        new Date(a.timestamp || 0).getTime()
      );
    });
  }, [filteredFeeds, sortBy]);

  const paginatedFeeds = useMemo(
    () => sortedFeeds.slice(0, visibleCount),
    [sortedFeeds, visibleCount],
  );

  const openEditModal = (feed: Feed) => {
    setEditingFeed(feed);
    setFeedText(feed.text || "");
    setFeedCategory((getFeedCategory(feed) as FeedCategory) || "General");
    setFeedVisibility(
      feed.ward === "all" || feed.ward === "avadi"
        ? "entire-avadi"
        : "within-ward",
    );
    setFeedImagePreview(feed.imageUrl || null);
    setUploadError(null);
    setActiveMenuId(null);
    setIsFeedModalOpen(true);
  };

  const handleDeleteFeed = async (feedId: string | number) => {
    if (
      !confirm(
        "Are you sure you want to delete this post and its image permanently?",
      )
    )
      return;
    setIsDeletingId(feedId);
    setActiveMenuId(null);
    try {
      const res = await fetch(`/api/feeds/${feedId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete feed");
      await refreshFeeds();
      toast.success("Post deleted");
    } catch (err) {
      console.error(err);
      toast.error("Could not delete post. Please try again.");
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    setUploadError(null);
    try {
      const compressedDataUrl = await validateAndCompressImage(file);
      setFeedImagePreview(compressedDataUrl);
    } catch (error: any) {
      setUploadError(error.message || "Failed to process image.");
      setFeedImagePreview(null);
    } finally {
      setIsCompressing(false);
    }
  };

  const handleFormSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!feedText.trim() && !feedImagePreview) return;
    if (isCompressing || uploadError || isSubmitting) return;

    setIsSubmitting(true);
    try {
      if (editingFeed) {
        // UPDATE MODE: Strictly ignore imageUrl changes
        const res = await fetch(`/api/feeds/${editingFeed.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: feedText,
            category: feedCategory,
            ward:
              feedVisibility === "entire-avadi"
                ? "all"
                : activeWard.id.toString(),
            isEmergency: feedCategory === "Blood Request",
          }),
        });
        if (!res.ok) throw new Error("Failed to update post");
        await refreshFeeds();
        toast.success("Post updated");
      } else {
        // CREATE MODE
        await addFeed({
          authorId: authUser?.id,
          authorName: authUser?.name || "Avadi Resident",
          authorAvatar: authUser?.avatar || "/default-avatar.png",
          ward:
            feedVisibility === "entire-avadi"
              ? "all"
              : activeWard.id.toString(),
          text: feedText,
          imageUrl: feedImagePreview,
          category: feedCategory,
          isEmergency: feedCategory === "Blood Request",
          likes: 0,
          likedByMe: false,
          comments: [],
        });
        toast.success("Posted to feed");
      }
      setIsFeedModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickUpdateSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = quickUpdateText.trim();
    if (
      !text ||
      countWords(text) > QUICK_UPDATE_MAX_WORDS ||
      isQuickUpdateSubmitting ||
      isLoadingAuth
    )
      return;

    if (!isAuthenticated || !authUser) {
      router.push("/login?redirect=/feed");
      return;
    }

    setIsQuickUpdateSubmitting(true);
    try {
      await addFeed({
        authorId: authUser.id,
        authorName: authUser.name || "Avadi Resident",
        authorAvatar: authUser.avatar || "/default-avatar.png",
        ward: "all",
        text,
        category: "General",
        isEmergency: false,
        likes: 0,
        likedByMe: false,
        comments: [],
      });
      setQuickUpdateText("");
      toast.success("Update posted to the community feed");
    } catch (error) {
      console.error("Quick feed update failed:", error);
      toast.error("Could not post your update. Please try again.");
    } finally {
      setIsQuickUpdateSubmitting(false);
    }
  };

  const handleShare = async (feed: Feed) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const shareUrl = `${origin}/feed/${feed.id}`;
    const shareTitle = `Avadi City • Ward ${feed.ward} Update by ${feed.authorName}`;
    const shareText =
      feed.text.length > 120 ? `${feed.text.substring(0, 120)}...` : feed.text;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: `${shareText}\n\nRead more:`,
          url: shareUrl,
        });
      } catch (err) {
        if ((err as Error).name !== "AbortError")
          console.error("Share error:", err);
      }
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(
          `${shareTitle}\n\n"${shareText}"\n\n🔗 ${shareUrl}`,
        );
        setCopiedFeedId(feed.id);
        setTimeout(() => setCopiedFeedId(null), 2500);
      } catch (err) {
        console.error("Clipboard failed:", err);
      }
    }
  };

  // Helper to render inline markdown bold (**bold**) cleanly as bold text
  const renderFormattedText = (raw: string) => {
    if (!raw) return null;
    const clean = raw.replace(/^---$/gm, "").trim();
    if (!clean) return null;
    const parts = clean.split(/(\b\*\*[^*]+\*\*|\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={i} className="font-bold text-slate-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  // Helper to parse and render feed body with high-contrast readable styling & rich emojis
  const renderFeedBody = (feed: Feed, isBloodRequest: boolean) => {
    const text = feed.text || "";

    // 1. BLOOD REQUEST SOS CARD
    if (isBloodRequest) {
      const bgMatch = text.match(
        /(?:🩸s*)?(?:\*\*)?Blood Group(?: Needed)?:(?:\*\*)?\s*([^\n\r]+)/i,
      );
      const urgencyMatch = text.match(
        /(?:🚨s*)?(?:\*\*)?Urgency:(?:\*\*)?\s*([^\n\r]+)/i,
      );
      const hospitalMatch = text.match(
        /(?:🏥s*)?(?:\*\*)?Hospital(?: \/ Location)?:(?:\*\*)?\s*([^\n\r]+)/i,
      );
      const unitsMatch = text.match(
        /(?:📦s*)?(?:\*\*)?Units(?: Needed)?:(?:\*\*)?\s*([^\n\r]+)/i,
      );
      const dateMatch = text.match(
        /(?:📅s*)?(?:\*\*)?Required By:(?:\*\*)?\s*([^\n\r]+)/i,
      );
      const phoneMatch = text.match(
        /(?:📞s*)?(?:\*\*)?(?:Emergency )?Contact:(?:\*\*)?\s*([^\n\r]+)/i,
      );

      const descriptionPart = text
        .split(/---|\n(?=🩸|\*\*Blood|Blood Group)/)[0]
        .replace(/\*\*/g, "")
        .trim();

      if (bgMatch || hospitalMatch || phoneMatch) {
        const bloodGroup = bgMatch
          ? bgMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const urgency = urgencyMatch
          ? urgencyMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const hospital = hospitalMatch
          ? hospitalMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const units = unitsMatch
          ? unitsMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const requiredDate = dateMatch
          ? dateMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const phone = phoneMatch
          ? phoneMatch[1].replace(/\*\*/g, "").trim()
          : null;
        const cleanPhone = phone ? phone.replace(/[^0-9+]/g, "") : null;

        return (
          <div className="mt-3 space-y-3">
            {descriptionPart && (
              <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line font-medium">
                {renderFormattedText(descriptionPart)}
              </p>
            )}

            <div className="p-4 rounded-2xl bg-rose-500/10 dark:bg-rose-950/30 border border-rose-500/30 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                {bloodGroup && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                      Group:
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-rose-600 text-white font-black text-sm tracking-wide shadow-xs">
                      {bloodGroup}
                    </span>
                  </div>
                )}
                {urgency && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-700 dark:text-rose-300 font-bold text-xs">
                    🚨 {urgency}
                  </span>
                )}
                {units && (
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    📦 {units}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-rose-500/20 text-xs">
                {hospital && (
                  <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                    <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      🏥 Hospital:
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {hospital}
                    </span>
                  </div>
                )}
                {requiredDate && (
                  <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                    <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      📅 Required By:
                    </span>
                    <span className="font-semibold">{requiredDate}</span>
                  </div>
                )}
              </div>

              {phone && (
                <div className="pt-2 border-t border-rose-500/20 flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Attendant:{" "}
                    <strong className="text-slate-900 dark:text-white font-extrabold">
                      {phone}
                    </strong>
                  </span>
                  {cleanPhone && (
                    <a
                      href={`tel:${cleanPhone}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-xs transition active:scale-95 cursor-pointer"
                    >
                      <Phone size={13} />
                      <span>Call Now</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      }
    }

    // 2. CIVIC COMPLAINT CARD
    const complaintIssueMatch = text.match(
      /(?:⚠️|🚧|💡|🗑️|🚰|🌊|🐕|🌳|🚫)?s*(?:\*\*)?Civic Issue(?: Type)?:(?:\*\*)?\s*([^\n\r]+)/i,
    );
    const complaintAreaMatch = text.match(
      /(?:📍s*)?(?:\*\*)?Affected (?:Area|Locality|Street):(?:\*\*)?\s*([^\n\r]+)/i,
    );
    const complaintStatusMatch = text.match(
      /(?:📢s*)?(?:\*\*)?Status:(?:\*\*)?\s*([^\n\r]+)/i,
    );

    if (complaintIssueMatch || getFeedCategory(feed) === "Complaint") {
      const issueType = complaintIssueMatch
        ? complaintIssueMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const affectedArea = complaintAreaMatch
        ? complaintAreaMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const status = complaintStatusMatch
        ? complaintStatusMatch[1].replace(/\*\*/g, "").trim()
        : "Community Grievance Submitted";

      const userMessage = text
        .split(
          /---|\n(?=⚠️|🚧|💡|🗑️|🚰|🌊|🐕|🌳|🚫|📍|📢|\*\*Civic|Civic Issue)/,
        )[0]
        .replace(/\*\*/g, "")
        .trim();

      const getIssueEmoji = (type: string) => {
        if (/road|pothole/i.test(type)) return "🚧";
        if (/street|light|dark/i.test(type)) return "💡";
        if (/garbage|waste/i.test(type)) return "🗑️";
        if (/water|leak/i.test(type)) return "🚰";
        if (/drain|sew/i.test(type)) return "🌊";
        if (/animal|dog/i.test(type)) return "🐕";
        if (/park|play/i.test(type)) return "🌳";
        if (/encroach/i.test(type)) return "🚫";
        return "⚠️";
      };

      return (
        <div className="mt-3 space-y-3">
          {userMessage && (
            <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line font-medium">
              {renderFormattedText(userMessage)}
            </p>
          )}

          {/* Structured Civic Grievance Details Box (No markdown syntax) */}
          <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/25 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-lg">{getIssueEmoji(issueType)}</span>
                <span className="text-xs font-black text-amber-700 dark:text-amber-400 uppercase tracking-wide">
                  Civic Grievance Details
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[11px] flex items-center gap-1">
                📢 {status}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-amber-500/20 text-xs">
              {issueType && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    Issue:
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1">
                    <span>{getIssueEmoji(issueType)}</span>
                    <span>{issueType}</span>
                  </span>
                </div>
              )}
              {affectedArea && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    📍 Area:
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {affectedArea}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 3. CURRENT OUTAGE CARD
    const outageTypeMatch =
      text.match(
        /(?:⚡s*)?(?:\*\*)?Interruption Type:(?:\*\*)?\s*([^\n\r]+)/i,
      ) || text.match(/(?:⚡s*)?(?:\*\*)?Outage Type:(?:\*\*)?\s*([^\n\r]+)/i);
    const outageAreaMatch =
      text.match(
        /(?:📍s*)?(?:\*\*)?Affected Locality:(?:\*\*)?\s*([^\n\r]+)/i,
      ) || text.match(/(?:📍s*)?(?:\*\*)?Locality:(?:\*\*)?\s*([^\n\r]+)/i);
    const outageStartedMatch = text.match(
      /(?:🕒s*)?(?:\*\*)?(?:Interruption )?Started:(?:\*\*)?\s*([^\n\r]+)/i,
    );
    const outageScopeMatch = text.match(
      /(?:📐s*)?(?:\*\*)?(?:Outage )?Scope:(?:\*\*)?\s*([^\n\r]+)/i,
    );
    const outageNotesMatch = text.match(
      /(?:ℹ️s*)?(?:\*\*)?(?:Resident )?Notes:(?:\*\*)?\s*([^\n\r]+)/i,
    );

    if (outageTypeMatch || getFeedCategory(feed) === "Current Outage") {
      const interruptionType = outageTypeMatch
        ? outageTypeMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const affectedArea = outageAreaMatch
        ? outageAreaMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const started = outageStartedMatch
        ? outageStartedMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const scope = outageScopeMatch
        ? outageScopeMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const notes = outageNotesMatch
        ? outageNotesMatch[1].replace(/\*\*/g, "").trim()
        : "";

      const userMessage = text
        .split(/---|\n(?=⚡|📍|🕒|📐|📋|ℹ️|⚠️|\*\*Interruption|\*\*Outage)/)[0]
        .replace(/\*\*/g, "")
        .trim();

      return (
        <div className="mt-3 space-y-3">
          {userMessage && (
            <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line font-medium">
              {renderFormattedText(userMessage)}
            </p>
          )}

          {/* Structured Outage Details Box */}
          <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-yellow-950/20 border border-amber-500/25 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 font-black text-xs text-amber-600 dark:text-yellow-400 uppercase tracking-wide">
                <span>⚡</span>
                <span>Power Interruption Report</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[11px]">
                📋 Community Reported
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-amber-500/20 text-xs">
              {interruptionType && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    ⚡ Type:
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {interruptionType}
                  </span>
                </div>
              )}
              {affectedArea && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    📍 Locality:
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {affectedArea}
                  </span>
                </div>
              )}
              {started && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    🕒 Started:
                  </span>
                  <span className="font-semibold">{started}</span>
                </div>
              )}
              {scope && (
                <div className="flex items-start gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    📐 Scope:
                  </span>
                  <span className="font-semibold">{scope}</span>
                </div>
              )}
            </div>

            {notes && (
              <p className="text-xs text-slate-600 dark:text-slate-400 pt-1.5 border-t border-amber-500/10 italic">
                ℹ️ {notes}
              </p>
            )}
          </div>
        </div>
      );
    }

    // 4. NEWS CARD
    const newsLocationMatch = text.match(
      /(?:📍s*)?(?:\*\*)?News Location:(?:\*\*)?\s*([^\n\r]+)/i,
    );
    const newsSourceMatch = text.match(
      /(?:🔗s*)?(?:\*\*)?Source(?: \/ Reference)?:(?:\*\*)?\s*([^\n\r]+)/i,
    );

    if (
      newsLocationMatch ||
      newsSourceMatch ||
      getFeedCategory(feed) === "News"
    ) {
      const newsLocation = newsLocationMatch
        ? newsLocationMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const newsSource = newsSourceMatch
        ? newsSourceMatch[1].replace(/\*\*/g, "").trim()
        : "";
      const userMessage = text
        .split(/---|\n(?=📍|🔗|\*\*News|\*\*Source)/)[0]
        .replace(/\*\*/g, "")
        .trim();

      return (
        <div className="mt-3 space-y-3">
          {userMessage && (
            <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line font-medium">
              {renderFormattedText(userMessage)}
            </p>
          )}

          {(newsLocation || newsSource) && (
            <div className="p-3 rounded-2xl bg-indigo-500/10 dark:bg-indigo-950/20 border border-indigo-500/25 space-y-2 text-xs">
              {newsLocation && (
                <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    📍 Location:
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {newsLocation}
                  </span>
                </div>
              )}
              {newsSource && (
                <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    🔗 Source:
                  </span>
                  <a
                    href={
                      newsSource.startsWith("http")
                        ? newsSource
                        : `https://${newsSource}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-indigo-500 hover:underline truncate"
                  >
                    {newsSource}
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // 5. STANDARD FALLBACK POST (Stripping any raw markdown --- and ** tokens)
    const cleanText = text
      .split("\n")
      .filter((line) => line.trim() !== "---")
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!cleanText) return null;

    return (
      <p className="mt-3 text-sm sm:text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line font-normal wrap-break-word">
        {renderFormattedText(cleanText)}
      </p>
    );
  };

  const tabs = [
    {
      id: "all-avadi",
      label: "All Avadi",
      icon: Globe,
      color: "text-teal-500",
    },
    {
      id: "general",
      label: "General",
      icon: MessageCircle,
      color: "text-teal-600 dark:text-teal-400",
    },
    { id: "news", label: "News", icon: Newspaper, color: "text-indigo-500" },
    {
      id: "complaints",
      label: "Complaints",
      icon: AlertCircle,
      color: "text-amber-500",
    },
    {
      id: "blood-feed",
      label: "SOS Blood",
      icon: Heart,
      color: "text-rose-600 fill-rose-600",
    },
    {
      id: "outages",
      label: "Outages",
      icon: Zap,
      color: "text-amber-500 fill-amber-500",
    },
    {
      id: "my-ward",
      label: `Ward ${activeWard.id}`,
      icon: MapPin,
      color: "text-orange-500",
    },
  ];

  const categoryConfigs: { id: FeedCategory; label: string; icon: string }[] = [
    { id: "General", label: "General", icon: "💬" },
    { id: "News", label: "News", icon: "📰" },
    { id: "Complaint", label: "Complaint", icon: "⚠️" },
    { id: "Blood Request", label: "Blood Request", icon: "🩸" },
    { id: "Current Outage", label: "Current Outage", icon: "⚡" },
  ];

  return (
    <div className="p-4 md:p-6 max-w-2xl md:max-w-3xl mx-auto space-y-5 pb-24 sm:pb-12 relative">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-none">
            Neighborhood Feed
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 font-medium">
            Share local updates, see civic news, and connect with people in your
            ward.
          </p>
        </div>
        <button
          onClick={() => router.push("/feed/create")}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-md transition cursor-pointer shrink-0 active:scale-95"
        >
          <Plus size={16} />
          <span>New Feed</span>
        </button>
      </div>

      {/* 2. Quick Feed Update */}
      <form
        onSubmit={handleQuickUpdateSubmit}
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-orange-500/10 text-sm font-black text-orange-600 dark:text-orange-400">
            {isLoadingAuth ? (
              <span className="h-5 w-5 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
            ) : (
              <Image
                src={authUser?.avatar || "/default-avatar.png"}
                alt="Author Avatar"
                fill
                sizes="48px"
                className="object-cover"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <textarea
              value={quickUpdateText}
              onChange={(event) =>
                setQuickUpdateText(
                  limitWords(event.target.value, QUICK_UPDATE_MAX_WORDS),
                )
              }
              disabled={isLoadingAuth || isQuickUpdateSubmitting}
              rows={2}
              maxLength={1000}
              placeholder={
                isLoadingAuth
                  ? "Loading your account..."
                  : "Share a quick update with Avadi..."
              }
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20 disabled:cursor-wait disabled:opacity-70 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-45 flex-1">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="text-slate-400">
                    Quick updates are posted to the community feed.
                  </span>
                  <span
                    className={`ml-2 tabular-nums ${
                      countWords(quickUpdateText) >= QUICK_UPDATE_MAX_WORDS
                        ? "font-bold text-orange-600 dark:text-orange-400"
                        : "text-slate-400"
                    }`}
                    aria-live="polite"
                  >
                    {countWords(quickUpdateText)}/{QUICK_UPDATE_MAX_WORDS} words
                  </span>
                </div>
                <div
                  className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full transition-[width,background-color] ${
                      countWords(quickUpdateText) >= QUICK_UPDATE_MAX_WORDS
                        ? "bg-orange-500"
                        : "bg-teal-500"
                    }`}
                    style={{
                      width: `${Math.min(
                        (countWords(quickUpdateText) / QUICK_UPDATE_MAX_WORDS) *
                          100,
                        100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push("/feed/create")}
                  className="rounded-lg px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Detailed update
                </button>
                <button
                  type="submit"
                  disabled={
                    isLoadingAuth ||
                    isQuickUpdateSubmitting ||
                    !quickUpdateText.trim()
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-xs font-black text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isQuickUpdateSubmitting && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  Post update
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* 3. Filter Tabs */}
      <div className="flex bg-slate-100 dark:bg-slate-900/80 p-1.5 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-x-auto scrollbar-none max-w-full gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = feedMode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFeedMode(tab.id as FeedMode)}
              className={`relative flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? "text-slate-900 dark:text-white font-extrabold"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="feedTabIndicator"
                  className="absolute inset-0 bg-white dark:bg-slate-800 rounded-xl shadow-xs border border-slate-200/60 dark:border-slate-700/60 -z-10"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                />
              )}
              <Icon size={14} className={tab.color} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Feed Display Area */}
      {!isLoadingFeeds && !isFeedsError && filteredFeeds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">
              {filteredFeeds.length}{" "}
              {filteredFeeds.length === 1 ? "post" : "posts"}
            </span>
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
            <button
              type="button"
              onClick={() => setSortBy("latest")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sortBy === "latest"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Clock size={12} />
              <span>Latest</span>
            </button>
            <button
              type="button"
              onClick={() => setSortBy("popular")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sortBy === "popular"
                  ? "bg-amber-500 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <TrendingUp size={12} />
              <span>Spotlights</span>
            </button>
          </div>
        </div>
      )}

      {isLoadingFeeds ? (
        <div className="p-8 text-center">
          <Loader2 size={24} className="animate-spin text-orange-500 mx-auto" />
        </div>
      ) : isFeedsError ? (
        <EmptyState
          icon={ShieldAlert}
          title="Unable to Load Community Feeds"
          description="There was a temporary problem loading feeds from the database. Please try again."
          actionText="Retry"
          onAction={() => {
            void refreshFeeds();
          }}
        />
      ) : paginatedFeeds.length > 0 ? (
        <div className="space-y-4 mb-10">
          <AnimatePresence>
            {paginatedFeeds.map((feed) => {
              const highlightBadge = highlightedFeedsMap.get(String(feed.id)) || null;

              if (feed.category === "complaint" || feed.complaint) {
                const formattedFeedProps = {
                  id: String(feed.id),
                  text: feed.text,
                  imageUrl: feed.imageUrl,
                  timestamp: feed.timestamp || new Date().toISOString(),
                  likesCount: feed.likes,
                  author: {
                    name: feed.authorName,
                    avatar: feed.authorAvatar,
                  },
                  complaint: feed.complaint || null,
                };

                return (
                  <ComplaintFeedCard
                    key={feed.id}
                    feed={formattedFeedProps}
                    highlightBadge={highlightBadge}
                    onUpvote={(feedId, complaintIssueId) => {
                      const targetId =
                        (feed.complaint as any)?.id ||
                        feed.complaintId ||
                        complaintIssueId ||
                        feedId;
                      upvoteComplaint(targetId);
                    }}
                    onComment={(feedId) => {}}
                    // onComment={(feedId) => setSelectedFeed(feed)}
                    onShare={(feedId) => handleShare(feed)}
                  />
                );
              }

              const isAuthor =
                authUser?.id === feed.authorId ||
                authUser?.name === feed.authorName;

              const isBloodRequest =
                Boolean(feed.isEmergency) ||
                getFeedCategory(feed) === "Blood Request";

              // Dynamic SEO descriptive alt tags
              const resolvedWard =
                Number(feed.ward) >= 1 && Number(feed.ward) <= 48
                  ? Number(feed.ward)
                  : (feed as any).authorWard &&
                      Number((feed as any).authorWard) >= 1 &&
                      Number((feed as any).authorWard) <= 48
                    ? Number((feed as any).authorWard)
                    : activeWard?.id &&
                        activeWard.id >= 1 &&
                        activeWard.id <= 48
                      ? activeWard.id
                      : 1;

              // Dynamic SEO descriptive alt tags
              const avatarAlt = `Profile photo of Avadi Ward ${resolvedWard} resident ${feed.authorName}`;
              const imageAlt = `${getFeedCategory(feed)} update in Avadi Ward ${resolvedWard} by ${feed.authorName}: ${feed.text ? feed.text.slice(0, 50).replace(/\n/g, " ") : "attachment"}...`;

              const feedWardNum = getFeedWardNumber(feed);

              return (
                <div key={feed.id}>
                  <Card
                    className={`p-4 sm:p-5 shadow-none hover:shadow-none transition-colors relative rounded-2xl bg-white dark:bg-slate-900 ${
                      isBloodRequest
                        ? "border border-rose-300 dark:border-rose-800/80"
                        : highlightBadge
                          ? "border border-amber-300 dark:border-amber-700/80"
                          : "border border-slate-200 dark:border-slate-800 hover:border-slate-300/90 dark:hover:border-slate-700"
                    }`}
                  >
                    {/* Emergency Badge (Highlighted for Blood Requests) */}
                    {isBloodRequest && (
                      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-semibold text-xs mb-3.5">
                        <div className="flex items-center gap-2">
                          <Heart
                            size={14}
                            className="fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400 shrink-0"
                          />
                          <span className="uppercase tracking-wide font-bold">
                            Urgent Blood Request
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold bg-rose-600 text-white px-2 py-0.5 rounded-md uppercase tracking-wide">
                          Live Alert
                        </span>
                      </div>
                    )}

                    {/* 1. Post Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {/* Profile Picture */}
                        <div className="relative w-10 h-10 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800">
                          <Image
                            src={feed.authorAvatar || "/default-avatar.png"}
                            alt={avatarAlt}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>

                        {/* Author Identity & Secondary Metadata */}
                        <div className="flex-1 min-w-0">
                          {/* Row 1: Name, Verification Badge, Post Time */}
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 leading-snug truncate">
                              {feed.authorName}
                            </span>

                            {(feed as any).isAuthorVerified && (
                              <CheckCircle2
                                size={14}
                                className="text-emerald-500 shrink-0"
                                aria-label="Verified resident"
                              />
                            )}

                            <span
                              className="text-slate-300 dark:text-slate-600 select-none shrink-0"
                              aria-hidden="true"
                            >
                              ·
                            </span>

                            <span className="text-xs text-slate-500 dark:text-slate-400 font-normal shrink-0 whitespace-nowrap">
                              {getRelativeTime(feed.timestamp)}
                            </span>
                          </div>

                          {/* Row 2: Location & Category */}
                          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {feedWardNum && (
                              <>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  Ward {feedWardNum}
                                </span>
                                <span
                                  className="text-slate-300 dark:text-slate-600"
                                  aria-hidden="true"
                                >
                                  ·
                                </span>
                              </>
                            )}
                            <span
                              title={(feed as any).authorStreet || undefined}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium max-w-[200px] sm:max-w-xs"
                            >
                              <MapPin
                                size={12}
                                className="text-slate-400 dark:text-slate-500 shrink-0"
                              />
                              <span className="truncate">
                                {formatCardLocality(
                                  (feed as any).authorStreet,
                                  (feed as any).location,
                                  (feed as any).address,
                                )}
                              </span>
                            </span>

                            {(feed as any).authorStreet && (
                              <>
                                <span
                                  className="text-slate-300 dark:text-slate-600"
                                  aria-hidden="true"
                                >
                                  ·
                                </span>
                                <span className="truncate max-w-[180px] sm:max-w-xs text-slate-400 dark:text-slate-500">
                                  {(feed as any).authorStreet}
                                </span>
                              </>
                            )}

                            <span
                              className="text-slate-300 dark:text-slate-600"
                              aria-hidden="true"
                            >
                              ·
                            </span>

                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${getCategoryBadgeStyle(
                                getFeedCategory(feed),
                              )}`}
                            >
                              #{getFeedCategory(feed)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Author Actions Menu (Edit/Delete) */}
                      {isAuthor && (
                        <div className="relative shrink-0">
                          <button
                            onClick={() =>
                              setActiveMenuId(
                                activeMenuId === feed.id ? null : feed.id,
                              )
                            }
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            aria-label="Feed actions"
                          >
                            {isDeletingId === feed.id ? (
                              <Loader2
                                size={16}
                                className="animate-spin text-rose-500"
                              />
                            ) : (
                              <MoreVertical size={16} />
                            )}
                          </button>

                          {activeMenuId === feed.id && (
                            <>
                              {/* Backdrop Overlay */}
                              <div
                                className="fixed inset-0 z-10 cursor-default"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMenuId(null);
                                }}
                              />

                              {/* Dropdown Menu */}
                              <div className="absolute right-0 mt-1 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-20 py-1 text-xs font-medium">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    openEditModal(feed);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors text-left cursor-pointer"
                                >
                                  <Edit3
                                    size={14}
                                    className="text-indigo-500"
                                  />
                                  <span>Edit Post</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    handleDeleteFeed(feed.id);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition-colors text-left cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2. Post Content */}
                    {renderFeedBody(feed, isBloodRequest)}

                    {feed.imageUrl && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                        <Image
                          src={feed.imageUrl}
                          alt={imageAlt}
                          width={1200}
                          height={900}
                          sizes="(max-width: 768px) 100vw, 720px"
                          className="w-full h-auto max-h-[520px] object-contain mx-auto"
                        />
                      </div>
                    )}

                    {/* 3. Post Actions */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 mt-3.5 pt-2.5">
                      <div className="flex items-center gap-1 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated && !authUser) {
                              toast.error("Please log in to like posts");
                              router.push("/login?redirect=/feed");
                              return;
                            }
                            likeFeed(feed.id);
                            if (feed.likedByMe) toast.info("Removed like");
                            else toast.success("Liked post");
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium select-none cursor-pointer transition-colors ${
                            feed.likedByMe
                              ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 font-semibold"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                          }`}
                        >
                          <Heart
                            size={16}
                            fill={feed.likedByMe ? "currentColor" : "none"}
                            className={
                              feed.likedByMe
                                ? "text-rose-600 dark:text-rose-400 shrink-0"
                                : "shrink-0"
                            }
                          />
                          <span className="tabular-nums">{feed.likes}</span>
                          <span>{feed.likes === 1 ? "Like" : "Likes"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedFeed(feed)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                        >
                          <MessageSquare size={16} className="shrink-0" />
                          <span className="tabular-nums">
                            {feed.comments.length}
                          </span>
                          <span>
                            {feed.comments.length === 1
                              ? "Comment"
                              : "Comments"}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleShare(feed)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                        title="Share post"
                      >
                        {copiedFeedId === feed.id ? (
                          <>
                            <Check
                              size={16}
                              className="text-emerald-500 shrink-0"
                            />
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Copied
                            </span>
                          </>
                        ) : (
                          <>
                            <Share2 size={16} className="shrink-0" />
                            <span>Share</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* 4. Comments Section */}
                    {feed.comments && feed.comments.length > 0 && (
                      <div
                        className={`mt-3 pt-3 border-t space-y-2 ${
                          isBloodRequest
                            ? "border-rose-100 dark:border-rose-900/40"
                            : "border-slate-100 dark:border-slate-800"
                        }`}
                      >
                        {/* Shows up to 3 most recent comments */}
                        {feed.comments
                          .slice(-3)
                          .sort(
                            (a, b) =>
                              new Date(b.timestamp).getTime() -
                              new Date(a.timestamp).getTime(),
                          )
                          .map((comment: any) => (
                            <div
                              key={comment.id}
                              className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border ${
                                isBloodRequest
                                  ? "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200/60 dark:border-rose-900/40"
                                  : "bg-slate-100/80 dark:bg-slate-800/60 border-slate-200/60 dark:border-slate-700/50"
                              }`}
                            >
                              {/* Commenter Profile Picture */}
                              <div className="relative w-6 h-6 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700 shrink-0 mt-0.5">
                                <Image
                                  src={
                                    comment.authorAvatar ||
                                    "/default-avatar.png"
                                  }
                                  alt={comment.author}
                                  fill
                                  sizes="24px"
                                  className="object-cover"
                                />
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {comment.author}
                                  </span>
                                  <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                                    {getRelativeTime(comment.timestamp)}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-snug wrap-break-word mt-0.5">
                                  {comment.text}
                                </p>
                              </div>
                            </div>
                          ))}

                        {/* 5. View All Comments */}
                        {feed.comments.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setSelectedFeed(feed)}
                            className={`inline-flex items-center gap-1 mt-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isBloodRequest
                                ? "text-rose-700 dark:text-rose-300 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/60"
                                : "text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80"
                            }`}
                          >
                            <span>
                              View all {feed.comments.length} comments
                            </span>
                            <ChevronRight size={14} className="shrink-0" />
                          </button>
                        )}
                      </div>
                    )}
                  </Card>
                </div>
              );
            })}
          </AnimatePresence>

          {filteredFeeds.length > visibleCount && (
            <button
              onClick={() => setVisibleCount((prev) => prev + 6)}
              className="w-full py-3.5 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 transition cursor-pointer text-center shadow-xs"
            >
              Load More Feeds
            </button>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Compass}
          title={`No feeds in Ward ${activeWard.id} yet`}
          description="Be the first one to share updates or ask queries!"
          actionText="Create First Feed"
          onAction={() => router.push("/feed/create")}
        />
      )}

      {/* 5. CREATE & EDIT FEED MODAL */}
      <Modal
        isOpen={isFeedModalOpen}
        onClose={() => setIsFeedModalOpen(false)}
        title={editingFeed ? "Edit Feed Post" : "Create Community Feed"}
      >
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col min-h-[60dvh] max-h-[90dvh] space-y-5"
        >
          <div className="flex items-start space-x-3.5 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <div className="w-11 h-11 rounded-full bg-orange-500/10 text-orange-600 flex items-center justify-center font-black text-sm shrink-0">
              {feedVisibility === "entire-avadi" ? "🌐" : `W${activeWard.id}`}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <span className="text-sm font-black text-slate-900 dark:text-white block truncate">
                {feedVisibility === "entire-avadi"
                  ? "Broadcasting to All Avadi"
                  : `Posting in ${activeWard.name}`}
              </span>
              <select
                value={feedVisibility}
                onChange={(e) => setFeedVisibility(e.target.value as any)}
                className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-[11px] py-1 pl-2.5 pr-6 rounded-lg cursor-pointer border border-slate-200/60"
              >
                <option value="within-ward">📍 Ward-Exclusive Feed</option>
                <option value="entire-avadi">🌐 All Avadi Broadcast</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 pr-1 py-1">
            {/* Category Picker */}
            <div className="space-y-2">
              <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest block">
                Select Category:
              </label>
              <div className="flex flex-wrap gap-2">
                {categoryConfigs.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFeedCategory(cat.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                      feedCategory === cat.id
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-extrabold"
                        : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea */}
            <textarea
              value={feedText}
              onChange={(e) => setFeedText(e.target.value)}
              rows={5}
              required={!feedImagePreview}
              placeholder="What's happening in your neighborhood?"
              className="w-full p-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-orange-500/50 text-slate-900 dark:text-white placeholder-slate-400 resize-none min-h-35"
            />

            {/* ERROR / COMPRESSION FEEDBACK */}
            {uploadError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
                <ShieldAlert size={16} />
                <span>{uploadError}</span>
              </div>
            )}
            {isCompressing && (
              <div className="flex items-center justify-center gap-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-600 text-xs font-bold">
                <Loader2 size={16} className="animate-spin text-orange-500" />
                <span>Sanitizing & compressing photo...</span>
              </div>
            )}

            {/* IMAGE PREVIEW & STRICT EDIT LOCK UX */}
            {feedImagePreview && !isCompressing && (
              <div className="space-y-2">
                {editingFeed ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                    <Lock
                      size={16}
                      className="shrink-0 mt-0.5 text-amber-600"
                    />
                    <span>
                      Photos cannot be replaced during edits. To change the
                      photo, please delete this post and publish a new one.
                    </span>
                  </div>
                ) : null}

                <div className="relative rounded-2xl overflow-hidden max-h-56 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <img
                    src={feedImagePreview}
                    alt="Upload preview"
                    className="w-full h-full object-cover"
                  />
                  {!editingFeed && (
                    <button
                      type="button"
                      onClick={() => setFeedImagePreview(null)}
                      className="absolute top-3 right-3 p-2 rounded-full bg-slate-950/70 text-white hover:bg-slate-950 transition cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            {editingFeed ? (
              <span className="text-xs font-extrabold text-slate-400 flex items-center gap-1.5">
                <Lock size={14} />
                <span>Image editing locked</span>
              </span>
            ) : (
              <label className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer transition">
                <ImageIcon size={18} className="text-teal-600" />
                <span>
                  {feedImagePreview ? "Change Photo" : "Attach Photo"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/jpg"
                  onChange={handleImageChange}
                  disabled={isCompressing || !!editingFeed}
                  className="sr-only"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={
                (!feedText.trim() && !feedImagePreview) ||
                isCompressing ||
                !!uploadError ||
                isSubmitting
              }
              className="px-6 py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs sm:text-sm font-black rounded-xl shadow-lg transition cursor-pointer flex items-center gap-2"
            >
              {isSubmitting && <Loader2 size={16} className="animate-spin" />}
              <span>{editingFeed ? "Save Changes" : "Post Now"}</span>
            </button>
          </div>
        </form>
      </Modal>
      {/* 🟢 MODERNIZED FEED DISCUSSION & COMMENTS MODAL */}
      {activeSelectedFeed && (
        <Modal
          isOpen={!!activeSelectedFeed}
          onClose={() => {
            if (!isCommentSubmitting) {
              setSelectedFeed(null);
            }
          }}
          title="Feed Discussion"
        >
          <div className="space-y-5">
            {/* Emergency Alert Banner */}
            {activeSelectedFeed.isEmergency && (
              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-rose-100/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-extrabold text-[10px] uppercase tracking-wider select-none">
                <div className="flex items-center space-x-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600 dark:bg-rose-500"></span>
                  </span>
                  <span>🩸 Urgent Blood Request</span>
                </div>
                <span className="text-[9px] font-black bg-rose-600 text-white px-2 py-0.5 rounded-md uppercase tracking-widest">
                  Live Alert
                </span>
              </div>
            )}

            {/* 1. MAIN POST REPLICATION */}
            <div className="space-y-3">
              <div className="flex items-start space-x-3">
                <div className="relative w-10 h-10 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xs shrink-0 bg-slate-100 dark:bg-slate-800">
                  <Image
                    src={activeSelectedFeed.authorAvatar || "/default-avatar.png"}
                    alt={activeSelectedFeed.authorName}
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white leading-tight truncate">
                      {activeSelectedFeed.authorName}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700 font-bold">
                      ·
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">
                      {getRelativeTime(activeSelectedFeed.timestamp)}
                    </span>
                  </div>

                  <div className="flex items-center flex-wrap gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                      <>
                        <MapPin
                          size={11}
                          className="text-orange-500 shrink-0"
                        />
                        <span>
                          Ward{" "}
                          {Number(activeSelectedFeed.ward) >= 1 &&
                          Number(activeSelectedFeed.ward) <= 48
                            ? Number(activeSelectedFeed.ward)
                            : (activeSelectedFeed as any).authorWard &&
                                Number((activeSelectedFeed as any).authorWard) >= 1 &&
                                Number((activeSelectedFeed as any).authorWard) <= 48
                              ? Number((activeSelectedFeed as any).authorWard)
                              : activeWard?.id || 1}
                        </span>
                      </>
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className="text-primary dark:text-orange-400 font-semibold">
                      #{getFeedCategory(activeSelectedFeed)}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line font-normal pl-1">
                {activeSelectedFeed.text}
              </p>

              {/* Modal Image Attachment */}
              {activeSelectedFeed.imageUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 mt-2">
                  <Image
                    src={activeSelectedFeed.imageUrl}
                    alt="Feed media"
                    width={1200}
                    height={900}
                    sizes="(max-width: 640px) 100vw, 500px"
                    className="w-full h-auto max-h-[420px] object-contain mx-auto"
                  />
                </div>
              )}

              {/* Stats & Share Divider */}
              <div className="border-t border-b border-slate-100 dark:border-slate-800/80 py-2.5 flex items-center justify-between text-xs text-slate-500 font-bold">
                <div className="flex items-center space-x-4">
                  <span>❤️ {activeSelectedFeed.likes} Likes</span>
                  <span>💬 {activeSelectedFeed.comments.length} Comments</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleShare(activeSelectedFeed)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer active:scale-95"
                >
                  {copiedFeedId === activeSelectedFeed.id ? (
                    <>
                      <Check size={14} className="text-emerald-500" />
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        Copied Link!
                      </span>
                    </>
                  ) : (
                    <>
                      <Share2 size={14} />
                      <span>Share Feed</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 2. COMMENTS THREAD (Sorted Newest First & Compact Horizontal Layout) */}
            <div className="space-y-3 max-h-[44vh] sm:max-h-80 overflow-y-auto pr-1.5 scrollbar-thin py-0.5">
              {activeSelectedFeed.comments &&
              activeSelectedFeed.comments.length > 0 ? (
                /* 👇 Sort descending: Newest comments jump to the top */
                [...activeSelectedFeed.comments]
                  .sort(
                    (a, b) =>
                      new Date(b.timestamp).getTime() -
                      new Date(a.timestamp).getTime(),
                  )
                  .map((comment: any) => (
                    <div
                      key={comment.id}
                      className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 transition hover:border-slate-300 dark:hover:border-slate-700"
                    >
                      {/* Left Column: Avatar */}
                      <div className="relative w-8 h-8 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 mt-0.5 border border-slate-200 dark:border-slate-700">
                        <Image
                          src={comment.authorAvatar || "/default-avatar.png"}
                          alt={comment.author}
                          fill
                          sizes="32px"
                          className="object-cover"
                        />
                      </div>

                      {/* Right Column: Name, Time, and Text */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                            {comment.author}
                          </span>
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                            {getRelativeTime(comment.timestamp)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-normal mt-1 wrap-break-word">
                          {comment.text}
                        </p>
                      </div>
                    </div>
                  ))
              ) : (
                <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs font-medium">
                  No comments yet. Be the first to start the conversation! 👇
                </div>
              )}
            </div>

            {/* 3. STICKY COMMENT SUBMISSION FORM */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = commentText.trim();
                if (
                  !trimmed ||
                  !activeSelectedFeed ||
                  isCommentSubmitting ||
                  commentLockRef.current
                ) {
                  return;
                }

                if (!isAuthenticated && !authUser) {
                  toast.error("Please log in to comment");
                  router.push("/login?redirect=/feed");
                  return;
                }

                commentLockRef.current = true;
                setIsCommentSubmitting(true);
                try {
                  await addCommentToFeed(activeSelectedFeed.id, trimmed);
                  setCommentText("");
                  toast.success("Comment posted");
                } catch (err) {
                  console.error("Failed to post comment:", err);
                  toast.error("Could not post comment. Please try again.");
                } finally {
                  commentLockRef.current = false;
                  setIsCommentSubmitting(false);
                }
              }}
              className="flex items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/80"
            >
              {/* User Avatar next to Input */}
              <div className="relative w-8 h-8 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700 hidden sm:block">
                <Image
                  src={authUser?.avatar || "/default-avatar.png"}
                  alt="My Avatar"
                  fill
                  sizes="32px"
                  className="object-cover"
                />
              </div>

              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                disabled={isCommentSubmitting}
                required
                placeholder="Write a comment..."
                className="flex-1 px-4 py-2.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-slate-900 dark:text-white placeholder-slate-400 transition disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={isCommentSubmitting || !commentText.trim()}
                className="p-2.5 rounded-xl bg-primary hover:bg-orange-600 text-white disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition active:scale-95 flex items-center justify-center cursor-pointer shrink-0"
                title={isCommentSubmitting ? "Posting comment..." : "Send comment"}
                aria-label={isCommentSubmitting ? "Posting comment" : "Send comment"}
              >
                {isCommentSubmitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Send size={16} />
                )}
              </button>
            </form>
          </div>
        </Modal>
      )}

      {/* Mobile Floating Action Button (Single Clean FAB) */}
      <button
        onClick={() => router.push("/feed/create")}
        className="md:hidden fixed bottom-20 right-4 z-40 w-14 h-14 rounded-full bg-linear-to-tr from-orange-600 via-orange-500 to-amber-500 text-white shadow-xl shadow-orange-500/35 border-2 border-white/30 dark:border-slate-900/40 flex items-center justify-center active:scale-95 hover:scale-105 transition-all duration-200 cursor-pointer"
        aria-label="New Feed Post"
      >
        <Plus size={28} className="stroke-[2.5]" />
      </button>
    </div>
  );
};

export default FeedList;
