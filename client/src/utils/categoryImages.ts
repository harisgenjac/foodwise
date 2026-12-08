import meat from "../assets/categories/meat.webp";
import fish from "../assets/categories/fish.webp";
import dairy from "../assets/categories/dairy.webp";
import vegetables from "../assets/categories/vegetables.webp";
import fruits from "../assets/categories/fruits.webp";
import bakery from "../assets/categories/bakery.webp";
import drinks from "../assets/categories/drinks.webp";
import frozen from "../assets/categories/frozen.webp";
import other from "../assets/categories/other.webp";

// One photo per category, bundled with the app (800×600 WebP; sources in public/demo/CREDITS.md).
// The suggested product images use them (utils/productImages.ts).
export const CATEGORY_IMAGES: Record<string, string> = {
  Meat: meat,
  Fish: fish,
  Dairy: dairy,
  Vegetables: vegetables,
  Fruits: fruits,
  Bakery: bakery,
  Drinks: drinks,
  'Frozen Food': frozen,
  Other: other,
};
