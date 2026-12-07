import type { Pool, PoolClient } from "pg";
import { removeStoredFile, storedFileExists, storedFileName } from "../services/storage.js";

// A product's, template's or donation's image (image_url) is one of:
// - null: the client shows the generic product image
// - "suggested:<key>": one of the suggested images (the client holds the pictures)
// - "/uploads/products/<userId>-<...>": a file the user uploaded (POST /api/products/images for a
//   store's product or template, POST /api/donations/images for a store's or restaurant's donation)
// - "/demo/products/<name>.webp": one of the demo seed's photos, files of the client's build
//   (client/public/demo/products/), never in uploads. Accepted from anyone, so a demo product keeps
//   its photo when it is edited; the client offers them to nobody.
// Keep the keys in sync with client/src/utils/productImages.ts.
const SUGGESTED_IMAGE_KEYS = [
  "meat",
  "fish",
  "dairy",
  "vegetables",
  "fruits",
  "bakery",
  "drinks",
  "frozen",
  "other",
];

const SUGGESTED_PREFIX = "suggested:";

// The suggested image that shows the category best. Only the seed uses it: the category never
// sets a product's image.
const CATEGORY_IMAGE_KEYS: Record<string, string> = {
  Meat: "meat",
  Fish: "fish",
  Dairy: "dairy",
  Vegetables: "vegetables",
  Fruits: "fruits",
  Bakery: "bakery",
  Drinks: "drinks",
  "Frozen Food": "frozen",
};

export const suggestedImageFor = (category: string) =>
  `${SUGGESTED_PREFIX}${CATEGORY_IMAGE_KEYS[category] ?? "other"}`;

// The demo seed's product photos (client/public/demo/products/<name>.webp).
export const DEMO_PRODUCT_IMAGES = [
  "luk-crveni", "paradajz", "krompir", "jabuke", "banane", "narandze", "jogurt", "pavlaka", "mlijeko", "sir-trapist",
  "hljeb-bijeli", "kifle", "kroasani", "pileci-file", "mljeveno-meso", "losos-file", "smrznuti-skampi",
  "smrznuto-povrce", "sok-od-narandze", "mineralna-voda", "med-livadski", "cokoladni-kolac",
] as const;
export type DemoProductImage = (typeof DEMO_PRODUCT_IMAGES)[number];

export const demoProductImage = (name: DemoProductImage) => `/demo/products/${name}.webp`;

const isDemoProductImage = (value: string) =>
  (DEMO_PRODUCT_IMAGES as readonly string[]).some((name) => value === `/demo/products/${name}.webp`);

const isSuggestedImage = (value: string) =>
  value.startsWith(SUGGESTED_PREFIX) && SUGGESTED_IMAGE_KEYS.includes(value.slice(SUGGESTED_PREFIX.length));

// Uploaded images are named after the user (store or restaurant) that uploaded them.
export const productImageNamePrefix = (userId: number) => `${userId}-`;

const isOwnUpload = (value: string, userId: number) =>
  storedFileName("products", value)?.startsWith(productImageNamePrefix(userId)) ?? false;

type ParsedImage = { value: string | null } | { error: string };

// Checks an image value a user sends with a product, template or donation. `undefined` means the field
// was not sent; the caller decides what that means (keep the old image, or none).
export const parseProductImage = async (
  value: unknown,
  userId: number,
): Promise<ParsedImage | undefined> => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return { value: null };
  if (typeof value === "string" && (isSuggestedImage(value) || isDemoProductImage(value))) return { value };
  if (typeof value === "string" && isOwnUpload(value, userId) && (await storedFileExists(value))) {
    return { value };
  }
  return { error: "Image is not valid." };
};

// Deletes an uploaded image no product, template or donation uses any more. Products and donations
// are never deleted (only marked Removed), so an image an old order still shows stays as long as
// its product.
export const releaseProductImage = async (db: Pool | PoolClient, url: string | null | undefined) => {
  if (!url || storedFileName("products", url) === null) return;
  const used = await db.query(
    `SELECT 1 FROM products WHERE products.image_url = $1
     UNION ALL
     SELECT 1 FROM product_templates WHERE product_templates.image_url = $1
     UNION ALL
     SELECT 1 FROM donation_offers WHERE donation_offers.image_url = $1
     LIMIT 1`,
    [url],
  );
  if (used.rows.length === 0) await removeStoredFile(url);
};
