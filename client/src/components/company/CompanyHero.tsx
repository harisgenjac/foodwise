import type { ReactNode } from "react";

interface CompanyHeroProps {
  // The logo or initials tile, left of the text.
  avatar: ReactNode;
  // Above the title, e.g. today's date or the status pills.
  eyebrow?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  // Right of the text block, e.g. "Nova poslovnica" or the deactivate button.
  aside?: ReactNode;
  // Under the whole row, e.g. the branch's action buttons.
  children?: ReactNode;
  testId?: string;
}

// The headquarters' dark green hero (design/company/company-overview.html, company-branch-details.html):
// brand-900 with white text, the avatar tile, a light green eyebrow, the title (h1) and a subtitle,
// an optional aside on the right and a row under it. It wraps on narrow screens.
function CompanyHero({ avatar, eyebrow, title, subtitle, aside, children, testId }: CompanyHeroProps) {
  return (
    <section data-testid={testId} className="flex flex-col gap-5 rounded-[28px] bg-brand-900 p-6 text-white sm:px-8 sm:py-[30px]">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_320px] items-center gap-[18px]">
          {avatar}
          <div className="min-w-0">
            {eyebrow}
            <h1 className="my-1 text-[28px] leading-tight font-extrabold tracking-[-0.02em] break-words sm:text-4xl">{title}</h1>
            {subtitle && <div className="text-[15px] text-brand-100">{subtitle}</div>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default CompanyHero;
