import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CARD } from "../../form/cardFormStyles.js";

interface OverviewPanelProps {
  title: string;
  icon: LucideIcon;
  subtitle?: string;
  // "View all" link to the admin list behind the numbers.
  link?: { to: string; label: string };
  className?: string;
  children: React.ReactNode;
}

// One area of the admin overview: our white card (as the company overview's sections) with a title
// row (a 36 px icon tile, the title, an optional subtitle and "View all") and its content.
function OverviewPanel({ title, icon: Icon, subtitle, link, className = "", children }: OverviewPanelProps) {
  return (
    <section className={`${CARD} flex flex-col px-5 py-5 sm:px-[22px] ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800">
            <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-neutral-900">{title}</h2>
            {subtitle && <p className="text-[13px] text-neutral-600">{subtitle}</p>}
          </div>
        </div>
        {link && (
          <Link
            to={link.to}
            className="-my-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-sm text-sm font-bold text-brand-800 hover:text-brand-900 hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            {link.label}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default OverviewPanel;
