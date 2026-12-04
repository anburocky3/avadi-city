export interface FoodImageValidationResult {
  valid: boolean;
  reason?: string;
}

const DUPLICATE_IMAGE_MESSAGE =
  "Menu card image cannot be the same as the shop photo. Please upload a separate menu image or leave it optional.";

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Checks whether two uploaded image files represent the same image asset,
 * comparing file metadata and SHA-256 content digest when available.
 */
export async function areImageFilesIdentical(
  shopFile: File,
  menuFile: File,
): Promise<boolean> {
  if (
    shopFile.size === menuFile.size &&
    shopFile.name === menuFile.name &&
    shopFile.lastModified === menuFile.lastModified
  ) {
    return true;
  }

  if (shopFile.size !== menuFile.size) {
    return false;
  }

  try {
    const [bufA, bufB] = await Promise.all([
      shopFile.arrayBuffer(),
      menuFile.arrayBuffer(),
    ]);

    if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
      const [hashA, hashB] = await Promise.all([
        globalThis.crypto.subtle.digest("SHA-256", bufA),
        globalThis.crypto.subtle.digest("SHA-256", bufB),
      ]);
      return bufferToHex(hashA) === bufferToHex(hashB);
    }

    const bytesA = new Uint8Array(bufA);
    const bytesB = new Uint8Array(bufB);
    for (let i = 0; i < bytesA.length; i++) {
      if (bytesA[i] !== bytesB[i]) return false;
    }
    return true;
  } catch {
    return (
      shopFile.size === menuFile.size &&
      shopFile.name === menuFile.name
    );
  }
}

/**
 * Validates that the shop photo is present and the optional menu card photo
 * (if provided) is not identical to the shop photo.
 */
export async function validateFoodImageSelection(
  shopFile: File | null,
  menuFile: File | null,
): Promise<FoodImageValidationResult> {
  if (!shopFile || shopFile.size === 0) {
    return { valid: false, reason: "Shop Image is mandatory." };
  }

  if (!menuFile || menuFile.size === 0) {
    return { valid: true };
  }

  if (await areImageFilesIdentical(shopFile, menuFile)) {
    return { valid: false, reason: DUPLICATE_IMAGE_MESSAGE };
  }

  return { valid: true };
}

/**
 * Safely resolves updated shop & menu card image URLs when creating or editing a listing,
 * preserving existing optional menu images unless explicitly replaced or removed.
 */
export function resolveUpdatedFoodImages(params: {
  existingShopImageUrl?: string | null;
  existingMenuCardUrl?: string | null;
  newShopImageUrl?: string | null;
  newMenuCardUrl?: string | null;
  removeMenuCard?: boolean;
}): {
  imageUrl: string | null;
  menuCardUrl: string | null;
  isDuplicateUrl: boolean;
} {
  const imageUrl =
    params.newShopImageUrl !== undefined
      ? params.newShopImageUrl
      : (params.existingShopImageUrl ?? null);

  let menuCardUrl: string | null;
  if (params.removeMenuCard) {
    menuCardUrl = null;
  } else if (params.newMenuCardUrl !== undefined) {
    menuCardUrl = params.newMenuCardUrl;
  } else {
    menuCardUrl = params.existingMenuCardUrl ?? null;
  }

  const normalizedMenu = menuCardUrl?.trim() || null;
  const normalizedShop = imageUrl?.trim() || null;
  const isDuplicateUrl = Boolean(
    normalizedMenu && normalizedShop && normalizedMenu === normalizedShop,
  );

  return {
    imageUrl: normalizedShop,
    menuCardUrl: isDuplicateUrl ? null : normalizedMenu,
    isDuplicateUrl,
  };
}
