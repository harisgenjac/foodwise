import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import UnitChips from "./UnitChips.js";
import { CARD } from "../form/cardFormStyles.js";

// The icon tile's colours: the status colours keep their fixed meaning, accent is for discounts.
type StatTone = "brand" | "accent" | "success" | "warning" | "danger" | "neutral";

const TONE_STYLES: Record<StatTone, string> = {
  brand: "bg-brand-50 text-brand-800",
  accent: "bg-accent-100 text-accent-700",
  success: "bg-success-100 text-success-800",
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  neutral: "bg-neutral-100 text-neutral-600",
};

// The redesigned pages' tones (design/company/): soft green, orange for orders, amber for waiting.
const KPI_TONE_STYLES: Record<StatTone, string> = {
  brand: "bg-brand-100 text-brand-800",
  accent: "bg-accent-50 text-accent-700",
  success: "bg-brand-100 text-brand-800",
  warning: "bg-warning-100 text-warning-700",
  danger: "bg-danger-100 text-danger-700",
  neutral: "bg-neutral-100 text-neutral-600",
};

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  // Optional other units of the same total, shown as chips under the value.
  units?: string[];
  tone?: StatTone;
  // "kpi": the redesigned card (design/company/), the icon tile left of the label, a large value.
  variant?: "default" | "kpi";
  // Extra content under the value (a detail line or a usage bar).
  children?: ReactNode;
}

function StatCard({ icon: Icon, label, value, units = [], tone = "brand", variant = "default", children }: StatCardProps) {
  if (variant === "kpi") {
    return (
      <div className={`${CARD} flex items-start gap-3.5 px-5 py-5 sm:px-[22px]`}>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${KPI_TONE_STYLES[tone]}`}>
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p data-testid="stat-label" className="text-[13px] leading-snug font-semibold break-words text-neutral-600">
            {label}
          </p>
          <p className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-neutral-900">{value}</p>
          <UnitChips units={units} />
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start justify-between gap-2 rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:p-5 transition-shadow hover:shadow-md">
      <div className="min-w-0 flex-1">
        <p data-testid="stat-label" className="break-words text-sm font-medium leading-snug text-neutral-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{value}</p>
        <UnitChips units={units} />
        {children}
      </div>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${TONE_STYLES[tone]}`}>
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
    </div>
  );
}

export default StatCard;
