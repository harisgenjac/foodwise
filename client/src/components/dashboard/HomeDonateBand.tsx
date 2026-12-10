import { useId } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Heart, Star } from "lucide-react";

// On phones (below sm) the two buttons share one row in equal columns: centred, tighter, 15 px text
// on one line, 18 px icons.
const BUTTON =
  "inline-flex h-[52px] min-w-0 items-center justify-center gap-2 rounded-full bg-brand-800 px-2 text-[15px] font-bold whitespace-nowrap text-white transition-colors hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 sm:justify-start sm:gap-2.5 sm:px-7 sm:text-base sm:whitespace-normal [&>svg]:h-[18px] [&>svg]:w-[18px] sm:[&>svg]:h-5 sm:[&>svg]:w-5";

interface HomeDonateBandProps {
  title: string;
  text: string;
  // The first button's label ("Doniraj hranu" on both home pages).
  donateLabel: string;
}

// The warm band at the end of the home pages: the uppercase Barlow Condensed heading, the role's
// sentence and two green pills, the donate button (the donate food page) and "Become a sponsor"
// (the coming-soon sponsor page). It spans the content area edge to edge (it cancels the layout's
// side padding), and its tall bottom padding leaves room for the footer's arch, which overlaps it.
function HomeDonateBand({ title, text, donateLabel }: HomeDonateBandProps) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      data-testid="home-donate"
      className="-mx-4 flex flex-col items-center gap-3.5 bg-sand px-6 pt-14 pb-28 text-center sm:-mx-6 sm:px-8 sm:pt-[72px] sm:pb-32"
    >
      <h2
        id={titleId}
        className="max-w-[900px] font-condensed text-[34px] leading-[1.05] font-extrabold tracking-[0.5px] text-brand-900 uppercase sm:text-[44px]"
      >
        {title}
      </h2>
      <p className="max-w-[560px] text-[17px] leading-[1.6] text-neutral-700">{text}</p>
      <div className="mt-[18px] grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:gap-4">
        <Link to="/donate-food" className={BUTTON}>
          <Heart className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          {donateLabel}
        </Link>
        <Link to="/sponsor" className={BUTTON}>
          <Star className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          {t("home.donate.sponsor")}
        </Link>
      </div>
    </section>
  );
}

export default HomeDonateBand;
