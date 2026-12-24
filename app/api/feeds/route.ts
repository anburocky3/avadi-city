import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuthToken } from "@/lib/auth";
import { cookies } from "next/headers";
import { BUCKET_NAME, PUBLIC_R2_DOMAIN, r2Client } from "@/lib/r2";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  getAuthenticatedSession,
  parseSafeBase64RasterImage,
  parseWardParam,
} from "@/lib/api-utils";

// GET /api/feeds
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ward = searchParams.get("ward");
    const category = searchParams.get("category");

    // 🟢 1. Get current logged-in user ID (null in Guest Mode)
    const session = await getAuthenticatedSession();
    const currentUserId = session?.userId ?? null;

    const wardNum = parseWardParam(ward);
    const isGuest = !currentUserId;
    const guestRestrictions = isGuest
      ? {
          isEmergency: false,
          complaintId: null,
          NOT: {
            category: {
              in: ["Blood Request", "blood request", "Complaint", "complaint", "Emergency", "emergency"],
            },
          },
        }
      : {};

    const feeds = await prisma.feed.findMany({
      where: {
        ...(wardNum !== null ? { ward: wardNum } : {}),
        ...(category ? { category: { equals: category } } : {}),
        ...guestRestrictions,
      },
      include: {
        author: {
          select: {
            name: true,
            avatar: true,
            wardNumber: true,
            streetName: true,
            isVerified: true,
          },
        },
        complaint: currentUserId
          ? {
              include: {
                upvotesList: {
                  where: { userId: currentUserId },
                  select: { value: true },
                },
              },
            }
          : true,
        comments: {
          include: {
            user: {
              select: { name: true, avatar: true },
            },
          },
          orderBy: { timestamp: "asc" },
        },
        likes: currentUserId
          ? {
              where: { userId: currentUserId },
              select: { id: true },
            }
          : undefined,
      },
      orderBy: { timestamp: "desc" },
    });

    if (feeds && feeds.length > 0) {
      // Deduplicate multiple feed posts pointing to the same complaint
      const complaintFeedMap = new Map<string, (typeof feeds)[0]>();

      for (const feed of feeds) {
        if (feed.complaintId) {
          const existing = complaintFeedMap.get(feed.complaintId);
          if (!existing) {
            complaintFeedMap.set(feed.complaintId, feed);
          } else {
            // Prefer the feed that contains actual text and details over SYSTEM_GENERATED_COMPLAINT_POINTER
            if (
              existing.text === "SYSTEM_GENERATED_COMPLAINT_POINTER" &&
              feed.text !== "SYSTEM_GENERATED_COMPLAINT_POINTER"
            ) {
              complaintFeedMap.set(feed.complaintId, feed);
            }
          }
        }
      }

      const seenComplaintIds = new Set<string>();
      const deduplicatedFeeds: typeof feeds = [];

      for (const feed of feeds) {
        if (feed.complaintId) {
          if (seenComplaintIds.has(feed.complaintId)) continue;
          seenComplaintIds.add(feed.complaintId);
          deduplicatedFeeds.push(
            complaintFeedMap.get(feed.complaintId) || feed,
          );
        } else {
          deduplicatedFeeds.push(feed);
        }
      }

      // Format response so frontend receives expected property names
      const formattedFeeds = deduplicatedFeeds.map((feed) => {
        const effectiveWard =
          feed.ward >= 1 && feed.ward <= 48
            ? feed.ward
            : feed.author?.wardNumber &&
                feed.author.wardNumber >= 1 &&
                feed.author.wardNumber <= 48
              ? feed.author.wardNumber
              : 1;

        return {
          ...feed,
          authorId: isGuest ? "" : feed.authorId,
          ward: effectiveWard,
          authorName: feed.author?.name || "Avadi Resident",
          authorAvatar: feed.author?.avatar || "/default-avatar.png",
          authorWard: feed.author?.wardNumber,
          authorStreet: isGuest ? undefined : feed.author?.streetName,
          isAuthorVerified: feed.author?.isVerified || false,
          likes: feed.likesCount,
          // If feed.likes returned an array with at least 1 item, YOU liked this post!
          likedByMe: Array.isArray(feed.likes) && feed.likes.length > 0,
          complaint:
            isGuest || !feed.complaint
              ? null
              : (() => {
                  const { upvotesList, ...complaintRest } =
                    feed.complaint as typeof feed.complaint & {
                      upvotesList?: Array<{ value: number }>;
                    };
                  const rawVote = upvotesList?.[0]?.value;
                  const userVote: 1 | -1 | 0 =
                    rawVote === 1 ? 1 : rawVote === -1 ? -1 : 0;

                  return {
                    ...complaintRest,
                    downvotes: complaintRest.downvotes ?? 0,
                    userVote,
                    address:
                      complaintRest.address &&
                      complaintRest.address.trim() !== "" &&
                      complaintRest.address !== "Selected Location"
                        ? complaintRest.address
                        : `Ward ${complaintRest.incidentWard || feed.ward}, Avadi`,
                    description: complaintRest.description
                      ? complaintRest.description.replace(
                          /Location:\s*Selected Location\.?/gi,
                          `Location: ${complaintRest.address && complaintRest.address !== "Selected Location" ? complaintRest.address : `Ward ${complaintRest.incidentWard || feed.ward}, Avadi`}.`,
                        )
                      : complaintRest.description,
                    title: complaintRest.title
                      ? complaintRest.title.replace(
                          /Selected Location/g,
                          complaintRest.address &&
                            complaintRest.address !== "Selected Location"
                            ? complaintRest.address
                            : `Ward ${complaintRest.incidentWard || feed.ward}, Avadi`,
                        )
                      : complaintRest.title,
                  };
                })(),
          comments: feed.comments.map((c: any) => ({
            ...c,
            author: c.user?.name || c.author || "Resident",
            authorAvatar:
              c.user?.avatar || c.authorAvatar || "/default-avatar.png",
          })),
        };
      });

      return NextResponse.json(formattedFeeds, { status: 200 });
    }

    return NextResponse.json([], { status: 200 });
  } catch (error: any) {
    console.error("GET /api/feeds error:", error);
    return NextResponse.json(
      { error: "Failed to load community feeds from database" },
      { status: 500 },
    );
  }
}

// POST /api/feeds
export async function POST(request: Request) {
  try {
    const payload = await getAuthenticatedSession();
    if (!payload || !payload.userId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    const {
      text,
      title,
      category,
      ward,
      isEmergency,
      imageUrl: base64Image,
    } = body;

    let finalContent = text?.trim() || "";
    if (title?.trim()) {
      if (!finalContent.startsWith(title.trim())) {
        finalContent = `**${title.trim()}**\n\n${finalContent}`;
      }
    }

    if (!finalContent && !base64Image) {
      return NextResponse.json(
        { message: "Feed must contain either text or an image." },
        { status: 400 },
      );
    }

    let r2ImageUrl: string | null = null;

    // Convert validated Base64 raster Data URL from client into a Buffer and upload to R2
    if (typeof base64Image === "string" && base64Image.startsWith("data:")) {
      const parsedImg = parseSafeBase64RasterImage(base64Image);
      if (!parsedImg) {
        return NextResponse.json(
          { message: "Only valid JPG, PNG, WebP, or AVIF images (<= 5MB) are allowed." },
          { status: 400 },
        );
      }
      try {
        if (BUCKET_NAME && process.env.CLOUDFLARE_R2_ACCESS_KEY_ID) {
          const fileKey = `feeds/ward-${parseWardParam(ward) || 0}/${payload.userId}-${Date.now()}.${parsedImg.ext}`;

          await r2Client.send(
            new PutObjectCommand({
              Bucket: BUCKET_NAME,
              Key: fileKey,
              Body: parsedImg.buffer,
              ContentType: parsedImg.mimeType,
            }),
          );

          r2ImageUrl = `${PUBLIC_R2_DOMAIN}/${fileKey}`;
        } else {
          r2ImageUrl = base64Image;
        }
      } catch (uploadErr) {
        console.warn("R2 upload error, falling back to data URL:", uploadErr);
        r2ImageUrl = base64Image;
      }
    } else if (typeof base64Image === "string" && base64Image.startsWith("https://")) {
      r2ImageUrl = base64Image;
    }

    // Ensure ward is a valid Avadi ward (1-48), never save 0
    let effectiveWard = Number(ward);
    if (!effectiveWard || effectiveWard < 1 || effectiveWard > 48) {
      const author = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { wardNumber: true },
      });
      effectiveWard =
        author?.wardNumber && author.wardNumber >= 1 && author.wardNumber <= 48
          ? author.wardNumber
          : 1;
    }

    const newFeed = await prisma.feed.create({
      data: {
        text: finalContent,
        category: category || "General",
        ward: effectiveWard,
        isEmergency: Boolean(isEmergency),
        imageUrl: r2ImageUrl,
        authorId: payload.userId,
      },
    });

    return NextResponse.json(newFeed, { status: 201 });
  } catch (error: any) {
    console.error("Create Feed Error:", error);
    return NextResponse.json(
      { message: error?.message || "Failed to publish feed." },
      { status: 500 },
    );
  }
}
