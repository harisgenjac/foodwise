import { FOCUS_RING } from "./cardFormStyles.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";

interface CategoryOptionProps {
  category: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
}

// One category card of the product and donation forms (design/add-product/): the category's icon
// on its tint and the name; the chosen one green. A toggle button (aria-pressed) in a labelled group.
function CategoryOption({ category, label, selected, onSelect }: CategoryOptionProps) {
  const Icon = getCategoryIcon(category);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-bold text-neutral-900 transition-colors ${FOCUS_RING} ${
        selected
          ? "border-brand-800 bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-800)]"
          : "border-neutral-200 bg-white hover:border-brand-200 hover:bg-brand-50/50"
      }`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${getCategoryTint(category)}`}>
        <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="min-w-0 break-words leading-tight">{label}</span>
    </button>
  );
}

// The grid the options sit in: one column on small phones, up to three.
export const CATEGORY_GRID = "grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3";

export default CategoryOption;
