import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  // A count pill under the subtitle ("120 proizvoda"), as on Poslovnice.
  count?: string;
  countTestId?: string;
  // Next to the title block, e.g. the page's buttons.
  children?: ReactNode;
  className?: string;
}

// A page's header (design/add-product/): the icon in a 52 px light green tile, the title (h1) and
// a subtitle, and optionally a count pill under it.
function PageHeader({ icon: Icon, title, subtitle, count, countTestId, children, className = "mb-6" }: PageHeaderProps) {
  return (
    <header className={`flex items-start gap-4 ${className}`}>
      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
        <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-neutral-900 sm:text-[30px]">{title}</h1>
        {subtitle && <div className="mt-1 text-[15px] text-neutral-600">{subtitle}</div>}
        {count && (
          <span
            data-testid={countTestId}
            className="mt-2 inline-flex h-[26px] items-center rounded-full bg-brand-100 px-2.5 text-xs font-extrabold text-brand-800"
          >
            {count}
          </span>
        )}
      </div>
      {children}
    </header>
  );
}

export default PageHeader;
