import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface DetailItemProps {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  valueClassName?: string;
  // Extra classes on the item, e.g. a grid span (`sm:col-span-2`).
  className?: string;
}

// One icon + label/value entry; place inside a <dl> grid on a bg-neutral-50 panel. The item holds only
// its <dt> and <dd> (valid <dl> markup); the icon tile sits inside the <dt>, placed on the left.
function DetailItem({ icon: Icon, label, value, valueClassName = "text-neutral-900", className = "" }: DetailItemProps) {
  return (
    <div className={`relative min-h-9 min-w-0 pl-12 ${className}`}>
      <dt className="text-xs text-neutral-500">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-800 shadow-sm"
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </span>
        {label}
      </dt>
      <dd className={`font-semibold ${valueClassName}`}>{value}</dd>
    </div>
  );
}

export default DetailItem;
