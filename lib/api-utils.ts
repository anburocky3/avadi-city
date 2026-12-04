import { cookies } from "next/headers";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { verifyAuthToken, type AuthSession } from "@/lib/auth";
import { r2Client, BUCKET_NAME, PUBLIC_R2_DOMAIN } from "@/lib/r2";

export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_RASTER_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/**
 * Parses an integer query/body parameter, returning `null` for empty, `"all"`,
 * negative, non-finite, or malformed inputs instead of `NaN`.
 */
export function parsePositiveIntParam(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.toLowerCase() === "all") return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Parses an Avadi ward number strictly in the 1–48 range.
 */
export function parseWardParam(raw: unknown): number | null {
  const num = parsePositiveIntParam(raw);
  return num !== null && num >= 1 && num <= 48 ? num : null;
}

/**
 * Reads and verifies the `avadi_session` cookie on the server.
 */
export async function getAuthenticatedSession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("avadi_session")?.value;
    if (!token) return null;
    const payload = await verifyAuthToken(token);
    return payload?.userId ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Safely reads a JSON request body, returning `null` on invalid JSON.
 */
export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request,
): Promise<T | null> {
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as T;
  } catch {
    return null;
  }
}

export function isR2Configured(): boolean {
  return Boolean(
    BUCKET_NAME &&
      PUBLIC_R2_DOMAIN &&
      process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
  );
}

/**
 * Validates that a multipart uploaded value is a non-empty raster image
 * (explicitly rejecting SVG/HTML uploads to avoid stored XSS).
 */
export function validateImageFile(
  file: unknown,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES,
): { ok: true; file: File; mimeType: string; ext: string } | { ok: false; error: string } {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Empty or invalid image file." };
  }
  const mimeType = (file.type || "").toLowerCase();
  if (!ALLOWED_RASTER_IMAGE_TYPES.has(mimeType)) {
    return {
      ok: false,
      error: "Only JPG, PNG, WebP, or AVIF image files are allowed.",
    };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `Image file exceeds the ${maxMb}MB size limit.`,
    };
  }
  return {
    ok: true,
    file,
    mimeType,
    ext: MIME_TO_EXTENSION[mimeType] || "jpg",
  };
}

/**
 * Validates a base64 raster image data URL (rejecting `image/svg+xml`).
 */
export function parseSafeBase64RasterImage(
  dataUri: string,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES,
): { mimeType: string; ext: string; buffer: Buffer } | null {
  const match = dataUri.match(
    /^data:(image\/(?:jpeg|jpg|png|webp|avif));base64,([A-Za-z0-9+/=]+)$/i,
  );
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_RASTER_IMAGE_TYPES.has(mimeType)) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  return {
    mimeType,
    ext: MIME_TO_EXTENSION[mimeType] || "webp",
    buffer,
  };
}

/**
 * Uploads an optional validated raster image File to Cloudflare R2 (or data URI fallback when R2 is unconfigured).
 */
export async function uploadPublicImageFile(
  file: unknown,
  folder: string,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES,
): Promise<{ url: string | null; error?: string }> {
  if (!file || (file instanceof File && file.size === 0)) {
    return { url: null };
  }
  const validation = validateImageFile(file, maxBytes);
  if (!validation.ok) {
    return { url: null, error: validation.error };
  }

  const buffer = Buffer.from(await validation.file.arrayBuffer());

  if (isR2Configured()) {
    try {
      const fileKey = `${folder}/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${validation.ext}`;
      await r2Client.send(
        new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: fileKey,
          Body: buffer,
          ContentType: validation.mimeType,
        }),
      );
      return { url: `${PUBLIC_R2_DOMAIN}/${fileKey}` };
    } catch (uploadErr) {
      console.error(`R2 upload failed for folder "${folder}":`, uploadErr);
    }
  }

  return {
    url: `data:${validation.mimeType};base64,${buffer.toString("base64")}`,
  };
}

/**
 * Checks whether an HTTP/HTTPS URL is safe to fetch server-side (blocks SSRF to private/loopback IPs)
 * and prefers configured R2 storage or public HTTPS URLs.
 */
export function isSafeRemoteStorageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    if (PUBLIC_R2_DOMAIN && rawUrl.startsWith(PUBLIC_R2_DOMAIN)) {
      return true;
    }
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
