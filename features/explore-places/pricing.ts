export type PaidPricingType = "FIXED" | "VARIABLE" | "CONTACT_FOR_PRICING";
export type PricingType = "FREE" | PaidPricingType;

export interface PaidPricingOptionMeta {
  value: PaidPricingType;
  title: string;
  description: string;
}

export const PAID_PRICING_OPTIONS: readonly PaidPricingOptionMeta[] = [
  {
    value: "FIXED",
    title: "Fixed Price",
    description: "I know the exact entry price.",
  },
  {
    value: "VARIABLE",
    title: "Price Varies",
    description:
      "The price differs depending on ticket type or visitor category.",
  },
  {
    value: "CONTACT_FOR_PRICING",
    title: "Contact for Pricing",
    description: "I know entry is paid, but I don't know the exact price.",
  },
];

export interface PlacePricingFields {
  entryFeeType?: string | null;
  pricingType?: string | null;
  entryFeeAmount?: number | null;
  minimumPrice?: number | null;
  maximumPrice?: number | null;
  pricingDetails?: string | null;
  pricingContact?: string | null;
}

export interface ResolvedPlacePricing {
  isFree: boolean;
  pricingType: PricingType;
  label: string;
  details: string | null;
  contact: string | null;
}

export interface PricingValidationInput {
  entryFeeType?: string | null;
  pricingType?: string | null;
  entryFeeAmount?: string | number | null;
  minimumPrice?: string | number | null;
  maximumPrice?: string | number | null;
  pricingDetails?: string | null;
  pricingContact?: string | null;
}

export interface NormalizedPlacePricing {
  entryFeeType: "Free Entry" | "Paid Entry";
  pricingType: PricingType;
  entryFeeAmount: number | null;
  minimumPrice: number | null;
  maximumPrice: number | null;
  pricingDetails: string | null;
  pricingContact: string | null;
}

export type PricingValidationResult =
  | { valid: true; data: NormalizedPlacePricing }
  | { valid: false; message: string; errors: Record<string, string> };

function trimToNull(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Parses a positive finite price from a number or numeric string.
 * Rejects empty strings, zero, negative numbers, NaN, and non-numeric suffixes.
 */
export function parsePositivePrice(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatPriceValue(amount: number): string {
  if (Number.isInteger(amount)) return String(amount);
  return String(Number(amount.toFixed(2)));
}

/**
 * Validates and normalizes entry fee and paid pricing options on both client and server,
 * clearing irrelevant fields so stale values are never persisted.
 */
export function validateAndNormalizePricing(
  input: PricingValidationInput,
): PricingValidationResult {
  const rawEntry = (input.entryFeeType ?? "Free Entry").trim();
  const upperEntry = rawEntry.toUpperCase();

  if (rawEntry === "Free Entry" || upperEntry === "FREE") {
    return {
      valid: true,
      data: {
        entryFeeType: "Free Entry",
        pricingType: "FREE",
        entryFeeAmount: null,
        minimumPrice: null,
        maximumPrice: null,
        pricingDetails: null,
        pricingContact: null,
      },
    };
  }

  if (rawEntry !== "Paid Entry" && upperEntry !== "PAID") {
    return {
      valid: false,
      message: "Please select a valid entry type.",
      errors: { entryFeeType: "Entry type must be Free Entry or Paid Entry." },
    };
  }

  const rawPricingType = (input.pricingType ?? "").trim().toUpperCase();

  if (rawPricingType === "FIXED") {
    const amount = parsePositivePrice(input.entryFeeAmount);
    if (amount === null) {
      return {
        valid: false,
        message: "Please enter a valid positive admission fee amount.",
        errors: {
          entryFeeAmount:
            "Please enter a valid admission fee amount (greater than 0).",
        },
      };
    }

    return {
      valid: true,
      data: {
        entryFeeType: "Paid Entry",
        pricingType: "FIXED",
        entryFeeAmount: amount,
        minimumPrice: null,
        maximumPrice: null,
        pricingDetails: null,
        pricingContact: null,
      },
    };
  }

  if (rawPricingType === "VARIABLE") {
    const min = parsePositivePrice(input.minimumPrice);
    const max = parsePositivePrice(input.maximumPrice);
    const details = trimToNull(input.pricingDetails);
    const errors: Record<string, string> = {};

    if (min === null) {
      errors.minimumPrice =
        "Please enter a valid minimum price (greater than 0).";
    }
    if (max === null) {
      errors.maximumPrice =
        "Please enter a valid maximum price (greater than 0).";
    }
    if (min !== null && max !== null && max < min) {
      errors.maximumPrice =
        "Maximum price must be greater than or equal to minimum price.";
    }
    if (details && details.length > 1000) {
      errors.pricingDetails =
        "Additional pricing details must be 1000 characters or less.";
    }

    if (Object.keys(errors).length > 0) {
      return {
        valid: false,
        message: Object.values(errors)[0],
        errors,
      };
    }

    return {
      valid: true,
      data: {
        entryFeeType: "Paid Entry",
        pricingType: "VARIABLE",
        entryFeeAmount: null,
        minimumPrice: min,
        maximumPrice: max,
        pricingDetails: details,
        pricingContact: null,
      },
    };
  }

  if (rawPricingType === "CONTACT_FOR_PRICING") {
    const contact = trimToNull(input.pricingContact);
    if (contact && contact.length > 500) {
      return {
        valid: false,
        message: "Contact details must be 500 characters or less.",
        errors: {
          pricingContact: "Contact details must be 500 characters or less.",
        },
      };
    }

    return {
      valid: true,
      data: {
        entryFeeType: "Paid Entry",
        pricingType: "CONTACT_FOR_PRICING",
        entryFeeAmount: null,
        minimumPrice: null,
        maximumPrice: null,
        pricingDetails: null,
        pricingContact: contact,
      },
    };
  }

  return {
    valid: false,
    message: "Please select how the entry charge is priced.",
    errors: {
      pricingType:
        "Please select Fixed Price, Price Varies, or Contact for Pricing.",
    },
  };
}

/**
 * Resolves display pricing from both new and legacy ExplorePlace records without
 * ever fabricating a ₹0 price.
 */
export function resolvePlacePricing(
  place: PlacePricingFields,
): ResolvedPlacePricing {
  const rawEntry = (place.entryFeeType ?? "").trim();
  const rawPricingType = (place.pricingType ?? "").trim().toUpperCase();

  if (
    rawPricingType === "FREE" ||
    (!rawPricingType &&
      (rawEntry === "" ||
        rawEntry === "Free Entry" ||
        rawEntry.toUpperCase() === "FREE"))
  ) {
    return {
      isFree: true,
      pricingType: "FREE",
      label: "Free Entry",
      details: null,
      contact: null,
    };
  }

  if (rawPricingType === "VARIABLE") {
    const min = parsePositivePrice(place.minimumPrice);
    const max = parsePositivePrice(place.maximumPrice);
    const details = trimToNull(place.pricingDetails);

    if (min !== null && max !== null && max >= min) {
      return {
        isFree: false,
        pricingType: "VARIABLE",
        label: `Entry: ₹${formatPriceValue(min)} – ₹${formatPriceValue(max)}`,
        details,
        contact: null,
      };
    }

    return {
      isFree: false,
      pricingType: "CONTACT_FOR_PRICING",
      label: "Paid Entry – Contact for Pricing",
      details,
      contact: trimToNull(place.pricingContact),
    };
  }

  if (
    rawPricingType === "FIXED" ||
    (!rawPricingType &&
      typeof place.entryFeeAmount === "number" &&
      place.entryFeeAmount > 0)
  ) {
    const amount = parsePositivePrice(place.entryFeeAmount);
    if (amount !== null) {
      return {
        isFree: false,
        pricingType: "FIXED",
        label: `Entry: ₹${formatPriceValue(amount)}`,
        details: null,
        contact: null,
      };
    }
  }

  return {
    isFree: false,
    pricingType: "CONTACT_FOR_PRICING",
    label: "Paid Entry – Contact for Pricing",
    details: null,
    contact: trimToNull(place.pricingContact),
  };
}
