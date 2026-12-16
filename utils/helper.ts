export function timeAgo(dateString: string | Date | number): string {
  const date = new Date(dateString);
  const now = new Date();

  // Calculate seconds difference
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  // Handle future dates or edge cases
  if (seconds < 0) return "just now";

  let interval = Math.floor(seconds / 31536000);
  if (interval >= 1)
    return `${interval} ${interval === 1 ? "year" : "years"} ago`;

  interval = Math.floor(seconds / 2592000);
  if (interval >= 1)
    return `${interval} ${interval === 1 ? "month" : "months"} ago`;

  interval = Math.floor(seconds / 86400);
  if (interval >= 1)
    return `${interval} ${interval === 1 ? "day" : "days"} ago`;

  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return `${interval} ${interval === 1 ? "hr" : "hrs"} ago`;

  interval = Math.floor(seconds / 60);
  if (interval >= 1)
    return `${interval} ${interval === 1 ? "min" : "mins"} ago`;

  return "just now";
}

export const format12Hour = (time24: string): string => {
  if (!time24 || !time24.includes(":")) return time24;
  const [hoursStr, minutesStr] = time24.split(":");
  let hours = parseInt(hoursStr, 10);
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutesStr} ${ampm}`;
};

export const getChennaiClockTime = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const getPart = (type: "hour" | "minute" | "second") =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    hours: getPart("hour"),
    minutes: getPart("minute"),
    seconds: getPart("second"),
  };
};

export const trainFormatChennaiTime = (date: Date) => {
  const { hours, minutes } = getChennaiClockTime(date);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

export const trainFormatRelativeTime = (totalMins: number): string => {
  if (totalMins <= 0) return "Departing now";
  if (totalMins < 60) return `in ${totalMins} min${totalMins === 1 ? "" : "s"}`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
};

const GENERIC_SEGMENT_RE =
  /^(?:india|tamil\s*nadu|tn|chennai|avadi\s+corporation|selected\s+location\.*|location\s+unavailable|ward\s*\d+|near\s+avadi)(?:\s*[-–,]?\s*\d{6})?$/i;
const PLUS_CODE_RE = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4}$/i;
const DOOR_ONLY_RE = /^(?:no\.?\s*)?\d+(?:[/-][a-z0-9-]+)?$/i;

function parseAddressSegments(raw: string): {
  segments: string[];
  sawAvadi: boolean;
} {
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\(\s*Ward\s*\d+\s*\)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return { segments: [], sawAvadi: false };
  }

  const sawAvadi = /\bavadi\b/i.test(cleaned);
  const rawSegments = cleaned
    .split(",")
    .map((part) =>
      part
        .replace(/^[:;\-–\s]+/, "")
        .replace(/\s*[-–]?\s*\b6\d{5}\b\s*$/g, "")
        .replace(/\bWard\s*\d+\b/gi, "")
        .replace(/^[:;\-–\s]+|[:;\-–\s]+$/g, "")
        .trim(),
    )
    .filter((part) => {
      if (!part) return false;
      if (/^\d{5,6}$/.test(part)) return false;
      if (PLUS_CODE_RE.test(part)) return false;
      if (GENERIC_SEGMENT_RE.test(part)) return false;
      return true;
    });

  // Deduplicate adjacent or repeated segments (case-insensitive) preserving order
  const deduped: string[] = [];
  for (const seg of rawSegments) {
    if (
      !deduped.some((existing) => existing.toLowerCase() === seg.toLowerCase())
    ) {
      deduped.push(seg);
    }
  }

  return { segments: deduped, sawAvadi };
}

export const formatCardLocality = (
  ...inputs: Array<string | null | undefined>
): string => {
  let sawAvadi = false;

  for (const raw of inputs) {
    if (typeof raw !== "string") continue;
    const { segments, sawAvadi: rawSawAvadi } = parseAddressSegments(raw);
    if (rawSawAvadi) sawAvadi = true;

    const trimmed = [...segments];
    while (
      trimmed.length > 1 &&
      /^(?:avadi|avadi\s+corporation)$/i.test(trimmed[trimmed.length - 1])
    ) {
      trimmed.pop();
    }

    const last = trimmed[trimmed.length - 1];
    if (last) {
      if (/^avadi$/i.test(last)) {
        sawAvadi = true;
        continue;
      }
      return last;
    }
  }

  return sawAvadi ? "Avadi" : "Location unavailable";
};

/**
 * Formats a concise, clearly readable street + locality stub (e.g. "TNHB Rd, Avadi"
 * or "Nazar Main Road, JB Estate") by stripping URLs, pincodes, plus codes, and
 * generic country/state tails while keeping street and locality context intact.
 */
export const formatCardStreetStub = (
  ...inputs: Array<string | null | undefined>
): string => {
  let sawAvadi = false;

  for (const raw of inputs) {
    if (typeof raw !== "string") continue;
    const { segments, sawAvadi: rawSawAvadi } = parseAddressSegments(raw);
    if (rawSawAvadi) sawAvadi = true;

    const withoutDoorNoise = segments.filter((seg) => !DOOR_ONLY_RE.test(seg));
    const list = withoutDoorNoise.length > 0 ? withoutDoorNoise : segments;

    while (
      list.length > 2 &&
      /^(?:avadi|avadi\s+corporation)$/i.test(list[list.length - 1])
    ) {
      list.pop();
    }

    if (list.length >= 2) {
      return `${list[list.length - 2]}, ${list[list.length - 1]}`;
    }

    if (list.length === 1 && !/^avadi$/i.test(list[0])) {
      return sawAvadi ? `${list[0]}, Avadi` : list[0];
    }
  }

  return sawAvadi ? "Avadi" : "Location unavailable";
};
