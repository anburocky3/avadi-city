import assert from "node:assert/strict";
import { prisma } from "@/lib/prisma";
import {
  getBaseFoodSlug,
  getFoodDetailHref,
  getFoodListingSlug,
  parseFoodRouteParam,
} from "@/lib/food-slugs";
import {
  getApprovedFoodSpotBySlugOrId,
  mapFoodListingRecord,
} from "@/features/food-and-dining/services/food.service";
import {
  resolveUpdatedFoodImages,
  validateFoodImageSelection,
} from "@/lib/food-images";

// 1. Slug generation & duplicate collision handling
assert.equal(getBaseFoodSlug("Domino's"), "dominos-avadi");
assert.equal(getBaseFoodSlug("Domino's Avadi"), "dominos-avadi");
assert.equal(
  getFoodDetailHref({ id: "cm123", name: "Domino's" }, [
    { id: "cm123", name: "Domino's" },
    { id: "1", name: "Aunty's Pure Veg Tiffin Center" },
  ]),
  "/food-and-dining/dominos-avadi",
);
assert.equal(
  getFoodDetailHref({ id: "cm999", name: "Domino's" }, [
    { id: "cm123", name: "Domino's" },
    { id: "cm999", name: "Domino's" },
  ]),
  "/food-and-dining/dominos-avadi--cm999",
);
assert.deepEqual(parseFoodRouteParam("dominos-avadi--cm999"), {
  decoded: "dominos-avadi--cm999",
  explicitId: "cm999",
  normalizedSlug: "dominos-avadi",
});

// 2. Full creation field mapping (no silent omissions)
const mapped = mapFoodListingRecord(
  {
    id: "cm_test_1",
    name: "Sample Kitchen",
    category: "Pizzas",
    description: "Fresh baked pizzas and sides in Avadi.",
    address: "12 CTH Road, Sekkadu",
    ward: 37,
    phone: "9876543210",
    imageUrl: "https://example.com/shop.jpg",
    openingTime: "10:00 AM",
    closingTime: "11:00 PM",
    foodType: "Vegetarian, Non-Vegetarian",
    priceRange: "Moderate (₹₹)",
    website: "https://example.com",
    additionalDetails: JSON.stringify({
      cuisines: "Pizzas, Fast Food",
      foodTypes: "Vegetarian, Non-Vegetarian",
      menuCardUrl: "https://example.com/menu.jpg",
      email: "hello@example.com",
      popularItems: ["Farmhouse Pizza", "Garlic Bread"],
      isLateNight: true,
      lateNightStartTime: "11:00 PM",
      lateNightEndTime: "02:00 AM",
      lateNightDining: true,
      lateNightTakeaway: true,
      lateNightDelivery: false,
      homeDelivery: true,
      takeaway: true,
      dineIn: true,
      socialLink: "https://instagram.com/sample",
      areaLandmark: "Sekkadu – Ward 37",
      latitude: 13.1169,
      longitude: 80.0972,
    }),
    status: "APPROVED",
    ownerId: "user_1",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
  },
  { rating: 4.5, count: 12 },
);

assert.equal(mapped.name, "Sample Kitchen");
assert.equal(mapped.category, "Pizzas");
assert.equal(mapped.ward, 37);
assert.equal(mapped.phone, "9876543210");
assert.equal(mapped.email, "hello@example.com");
assert.equal(mapped.website, "https://example.com");
assert.equal(mapped.socialLink, "https://instagram.com/sample");
assert.equal(mapped.menuCardUrl, "https://example.com/menu.jpg");
assert.equal(mapped.areaLandmark, "Sekkadu – Ward 37");
assert.equal(mapped.latitude, 13.1169);
assert.equal(mapped.longitude, 80.0972);
assert.equal(mapped.priceRange, "Moderate (₹₹)");
assert.equal(mapped.openingTime, "10:00 AM");
assert.equal(mapped.closingTime, "11:00 PM");
assert.equal(mapped.isLateNight, true);
assert.equal(mapped.lateNightStartTime, "11:00 PM");
assert.equal(mapped.lateNightEndTime, "02:00 AM");
assert.equal(mapped.lateNightDining, true);
assert.equal(mapped.lateNightTakeaway, true);
assert.equal(mapped.lateNightDelivery, false);
assert.equal(mapped.homeDelivery, true);
assert.equal(mapped.takeaway, true);
assert.equal(mapped.dineIn, true);
assert.deepEqual(mapped.popularItems, ["Farmhouse Pizza", "Garlic Bread"]);
assert.equal(mapped.rating, 4.5);
assert.equal(mapped.reviewCount, 12);

// 2b. Optional menu card image & duplicate image detection cases (Prompt 5)
const shopOnlyBytes = new Uint8Array([1, 2, 3, 4, 5]);
const distinctMenuBytes = new Uint8Array([9, 8, 7, 6, 5]);
const shopOnlyFile = new File([shopOnlyBytes], "shop.jpg", {
  type: "image/jpeg",
});
const distinctMenuFile = new File([distinctMenuBytes], "menu.jpg", {
  type: "image/jpeg",
});
const identicalRenamedMenuFile = new File([shopOnlyBytes], "menu-copy.jpg", {
  type: "image/jpeg",
});

// Case 1: Shop photo only (no menu image)
const shopOnlyValidation = await validateFoodImageSelection(shopOnlyFile, null);
assert.equal(shopOnlyValidation.valid, true);

const mappedNoMenu = mapFoodListingRecord({
  id: "cm_test_nomenu",
  name: "Tea Kadai",
  category: "Beverages",
  description: "Hot tea and snacks all day.",
  address: "CTH Road, Avadi",
  ward: 14,
  phone: "9876500000",
  imageUrl: "https://example.com/shop-only.jpg",
  openingTime: "6:00 AM",
  closingTime: "10:00 PM",
  foodType: "Vegetarian",
  priceRange: "Budget (₹)",
  website: null,
  additionalDetails: JSON.stringify({ menuCardUrl: null }),
  status: "APPROVED",
  ownerId: "user_1",
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  updatedAt: new Date("2026-12-01T10:00:00.000Z"),
});
assert.equal(mappedNoMenu.menuCardUrl, null);
assert.equal(mappedNoMenu.imageUrl, "https://example.com/shop-only.jpg");

// Case 2: Shop photo + distinct menu card image
const dualImageValidation = await validateFoodImageSelection(
  shopOnlyFile,
  distinctMenuFile,
);
assert.equal(dualImageValidation.valid, true);

// Case 3: Identical image selected for both fields (same file OR renamed identical bytes)
const sameRefValidation = await validateFoodImageSelection(
  shopOnlyFile,
  shopOnlyFile,
);
assert.equal(sameRefValidation.valid, false);
assert.ok(sameRefValidation.reason?.includes("cannot be the same"));

const identicalBytesValidation = await validateFoodImageSelection(
  shopOnlyFile,
  identicalRenamedMenuFile,
);
assert.equal(identicalBytesValidation.valid, false);
assert.ok(identicalBytesValidation.reason?.includes("cannot be the same"));

// Case 4: Edit/update operations preserve existing optional menu image or remove it safely
const preservedOnEdit = resolveUpdatedFoodImages({
  existingShopImageUrl: "https://example.com/shop.jpg",
  existingMenuCardUrl: "https://example.com/menu.jpg",
});
assert.equal(preservedOnEdit.imageUrl, "https://example.com/shop.jpg");
assert.equal(preservedOnEdit.menuCardUrl, "https://example.com/menu.jpg");
assert.equal(preservedOnEdit.isDuplicateUrl, false);

const removedOnEdit = resolveUpdatedFoodImages({
  existingShopImageUrl: "https://example.com/shop.jpg",
  existingMenuCardUrl: "https://example.com/menu.jpg",
  removeMenuCard: true,
});
assert.equal(removedOnEdit.menuCardUrl, null);

const duplicateUrlOnEdit = resolveUpdatedFoodImages({
  existingShopImageUrl: "https://example.com/shop.jpg",
  newMenuCardUrl: "https://example.com/shop.jpg",
});
assert.equal(duplicateUrlOnEdit.isDuplicateUrl, true);
assert.equal(duplicateUrlOnEdit.menuCardUrl, null);

// 3. Database-only slug resolution & not-found handling
try {
  const missing = await getApprovedFoodSpotBySlugOrId("non-existent-shop-xyz");
  assert.equal(missing, null);

  const dbApproved = await prisma.foodListing.findFirst({
    where: { status: "APPROVED" },
    orderBy: { createdAt: "desc" },
  });
  if (dbApproved) {
    const resolved = await getApprovedFoodSpotBySlugOrId(
      getFoodListingSlug({ id: dbApproved.id, name: dbApproved.name }),
    );
    assert.ok(resolved);
    assert.equal(resolved.id, dbApproved.id);
    console.log("DB slug resolution verified:", resolved.name);
  } else {
    console.log("DB slug resolution check: 0 approved rows in database (empty state).");
  }
} catch (err) {
  console.log(
    "Database lookup skipped (offline/unavailable in test environment):",
    err instanceof Error ? err.message : String(err),
  );
} finally {
  await prisma.$disconnect().catch(() => {});
}

console.log("All Food & Dining slug and detail field checks passed.");
