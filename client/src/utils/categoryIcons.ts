import {
  Apple,
  Beef,
  Carrot,
  Croissant,
  CupSoda,
  Fish,
  Milk,
  Package,
  Snowflake,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Meat: Beef,
  Fish: Fish,
  Dairy: Milk,
  Vegetables: Carrot,
  Fruits: Apple,
  Bakery: Croissant,
  Drinks: CupSoda,
  'Frozen Food': Snowflake,
  Other: Package,
};

export const getCategoryIcon = (category: string): LucideIcon =>
  CATEGORY_ICONS[category] ?? Package;

// The tint of the image area of a product without its own image, per category (palette tokens).
export const CATEGORY_TINTS: Record<string, string> = {
  Meat: 'bg-danger-100 text-danger-700',
  Fish: 'bg-info-100 text-info-700',
  Dairy: 'bg-warning-100 text-warning-800',
  Vegetables: 'bg-brand-100 text-brand-800',
  Fruits: 'bg-accent-100 text-accent-700',
  Bakery: 'bg-accent-50 text-warning-800',
  Drinks: 'bg-info-100 text-info-700',
  'Frozen Food': 'bg-info-50 text-info-700',
  Other: 'bg-neutral-100 text-neutral-700',
};

export const getCategoryTint = (category: string): string =>
  CATEGORY_TINTS[category] ?? CATEGORY_TINTS.Other!;
