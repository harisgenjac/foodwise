import { Fragment, useEffect, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import InfoTooltip from "../common/InfoTooltip.js";
import { HeroDoodles } from "./HomeIllustrations.js";
import { BRAND_NAME } from "../../utils/brand.js";
import { formatCompactStat, formatNumber, type StatUnit } from "../../utils/numbers.js";

// The speech bubble shows its next message after this long.
export const BUBBLE_INTERVAL_MS = 3000;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

// The bubble above the illustration: the messages take turns every 3 s, each fading in; with
// reduced motion the first one stays. A polite live region, so screen readers hear the new message.
function SpeechBubble({ messages }: { messages: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion() || messages.length < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % messages.length), BUBBLE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [messages.length]);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="home-bubble"
      // In the designs the bubble starts 230 px left of the column's centre; never past its left edge.
      className="absolute top-[34px] left-[max(12px,calc(50%-230px))] z-[1] h-[76px] w-[250px] rounded-[18px] bg-white text-brand-900 shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
    >
      <p
        key={index}
        className="absolute inset-0 flex items-center justify-center px-[18px] text-center text-base leading-[1.3] font-bold motion-safe:animate-bubble-message"
      >
        {messages[index % messages.length]}
      </p>
      <svg width="28" height="18" viewBox="0 0 28 18" aria-hidden="true" className="absolute right-[34px] -bottom-3.5">
        <path d="M0 0h28L22 18z" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

// One number at the bottom of the hero, with its InfoTooltip.
export interface HeroStat {
  key: string;
  icon: LucideIcon;
  label: string;
  // The tooltip's text and the info button's name.
  tip: string;
  infoLabel: string;
  // The value in `unit`, shown with `decimals` decimals (shortened on phones, see formatCompactStat);
  // null while loading (a pulse bar).
  amount: number | null;
  unit: StatUnit;
  decimals: number;
}

// A pill button of the hero: `primary` is filled lime, `outline` has a lime border. `to` makes it
// a router link, otherwise it is a button calling `onClick`. `icon` (decorative, sized by the
// caller) goes before the label, or after it with `iconAfter`.
export interface HeroAction {
  label: string;
  icon: ReactNode;
  iconAfter?: boolean;
  variant: "primary" | "outline";
  to?: string;
  onClick?: () => void;
}

// On phones the buttons fill the two equal columns of the row (centred, tighter padding and gap,
// 15 px text, one line); from sm up they keep their own width.
const ACTION_CLASSES: Record<HeroAction["variant"], string> = {
  primary:
    "inline-flex h-[50px] min-w-0 items-center justify-center gap-1.5 rounded-full bg-lime px-2 text-[15px] font-extrabold text-brand-900 transition max-sm:whitespace-nowrap hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime sm:justify-start sm:gap-2 sm:px-[26px] sm:text-base",
  outline:
    "inline-flex h-[50px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border-[1.5px] border-lime bg-transparent px-2 text-[15px] font-bold text-white transition max-sm:whitespace-nowrap hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime sm:justify-start sm:gap-2 sm:px-6 sm:text-base",
};

function HeroActionButton({ label, icon, iconAfter = false, variant, to, onClick }: HeroAction) {
  const content = iconAfter ? (
    <>
      {label}
      {icon}
    </>
  ) : (
    <>
      {icon}
      {label}
    </>
  );
  return to ? (
    <Link to={to} className={ACTION_CLASSES[variant]}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={ACTION_CLASSES[variant]}>
      {content}
    </button>
  );
}

// The numbers at the bottom of the hero, under a thin line, each with an InfoTooltip. Pulse bars
// while loading. On phones (below sm) one row of three centred columns (icon, value, label) split by
// thin lines, with the shortened value (formatCompactStat) and no info buttons; from sm up the full
// value with the label and its info button next to the icon.
function HeroStats({ stats, label }: { stats: HeroStat[]; label: string }) {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return (
    <div
      role="group"
      aria-label={label}
      aria-busy={stats.some((stat) => stat.amount === null)}
      data-testid="home-stats"
      className="relative mx-5 grid basis-full max-sm:basis-auto grid-cols-[1fr_auto_1fr_auto_1fr] border-t border-white/14 pt-5 pb-7 sm:mx-10 sm:grid-cols-3 sm:gap-4 sm:border-[#1F6B3D] sm:pt-[26px] sm:pb-[70px]"
    >
      {stats.map(({ key, icon: Icon, label: statLabel, tip, infoLabel, amount, unit, decimals }, index) => {
        const compact = amount === null ? null : formatCompactStat(amount, unit, language, decimals);
        return (
          <Fragment key={key}>
            {index > 0 && <span aria-hidden="true" className="w-px self-stretch bg-white/14 sm:hidden" />}
            <div className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center sm:flex-row sm:justify-center sm:gap-3.5 sm:px-0 sm:text-left">
              <Icon className="h-[26px] w-[26px] shrink-0 text-brand-300 sm:h-[42px] sm:w-[42px]" strokeWidth={1.6} aria-hidden="true" />
              <div className="flex min-w-0 flex-col items-center sm:block">
                <div className="order-2 flex items-center gap-1 text-xs leading-tight text-brand-100 sm:order-none sm:text-[15px] sm:leading-normal">
                  <span>{statLabel}</span>
                  <span className="hidden sm:contents">
                    <InfoTooltip icon={Icon} title={statLabel} text={tip} label={infoLabel} />
                  </span>
                </div>
                <p
                  data-testid="home-stat-compact"
                  className="order-1 mb-0.5 text-[19px] leading-tight font-extrabold whitespace-nowrap text-white sm:hidden"
                >
                  {compact ? (
                    <>
                      {compact.value}
                      <span className="text-[13px] font-bold"> {compact.unit}</span>
                    </>
                  ) : (
                    <span className="inline-block h-[1em] w-14 animate-pulse rounded bg-white/20 align-middle" aria-hidden="true" />
                  )}
                </p>
                <p data-testid="home-stat-value" className="hidden text-[32px] leading-[1.1] font-extrabold text-white sm:block">
                  {amount === null ? (
                    <span className="inline-block h-[1em] w-28 animate-pulse rounded bg-white/20 align-middle" aria-hidden="true" />
                  ) : (
                    `${formatNumber(amount, language, decimals)} ${unit}`
                  )}
                </p>
              </div>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

interface HomeHeroProps {
  // The sentence under the brand.
  text: string;
  actions: HeroAction[];
  // The drawing on the right (role="img" with a name) and the messages of its speech bubble.
  illustration: ReactNode;
  bubble: string[];
  // The numbers at the bottom and the name of their group. Left out when `statsFailed`.
  stats: HeroStat[];
  statsLabel: string;
  statsFailed?: boolean;
  // Optional control at the end of the button row (the store's "Primam narudžbe" pill).
  afterActions?: ReactNode;
}

// The top of the restaurant and store home pages (design/restaurant-home/home.dc.html,
// design/store-home/store.dc.html): a dark green band with faint food drawings, the brand as the
// page's h1 ("vrijedi" in lime), the role's text and pill buttons, its illustration with a speech
// bubble on the right, the stats at the bottom, and a soft curve into the beige section band. Phones
// (below sm) get the text, the actions in two columns and the stats in one row, with a straight edge.
function HomeHero({ text, actions, illustration, bubble, stats, statsLabel, statsFailed = false, afterActions }: HomeHeroProps) {
  const titleId = useId();
  const [firstWord, ...rest] = BRAND_NAME.split(" ");

  return (
    <section
      aria-labelledby={titleId}
      data-testid="home-hero"
      // Edge to edge across the content area, like the footer (it cancels the layout's side padding).
      // On phones at least the screen between the header (64 px) and the bottom bar (57 px and the safe
      // area), so it fills the first view: the text in the middle of it, the stats at its bottom.
      className="relative -mx-4 overflow-hidden bg-brand-900 text-white max-sm:flex max-sm:min-h-[calc(100svh-121px-env(safe-area-inset-bottom))] max-sm:flex-col sm:-mx-6"
    >
      <HeroDoodles />

      {/* The content at the sections' width; the green and the drawings reach the edges. */}
      <div className="relative mx-auto flex max-w-[1280px] flex-wrap max-sm:w-full max-sm:flex-1 max-sm:flex-col max-sm:flex-nowrap">
        <div className="relative flex flex-[1_1_460px] flex-col justify-center gap-[18px] px-5 pt-10 pb-4 max-sm:flex-1 sm:px-10 md:pt-14 md:pr-6 md:pb-[72px] md:pl-14">
          <h1 id={titleId} className="text-[40px] leading-[1.05] font-extrabold tracking-[-1.5px] sm:text-[56px]">
            {firstWord} <span className="text-lime">{rest.join(" ")}</span>
          </h1>
          <p className="max-w-[470px] text-base leading-[1.6] text-brand-100 sm:text-lg">{text}</p>
          {/* Two equal columns on phones. */}
          <div className="mt-2 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
            {actions.map((action) => (
              <HeroActionButton key={action.label} {...action} />
            ))}
            {afterActions}
          </div>
        </div>

        {/* Phones leave out the illustration and its bubble. */}
        <div className="relative hidden min-h-[300px] flex-[1_1_380px] items-end justify-center px-6 sm:flex sm:min-h-[360px] sm:px-0">
          <SpeechBubble messages={bubble} />
          {illustration}
        </div>

        {statsFailed ? <div className="basis-full pb-6 max-sm:basis-auto sm:pb-12" /> : <HeroStats stats={stats} label={statsLabel} />}
      </div>

      <svg
        viewBox="0 0 1100 48"
        preserveAspectRatio="none"
        aria-hidden="true"
        // Phones end the hero with a straight edge.
        className="pointer-events-none absolute inset-x-0 -bottom-px hidden h-12 w-full sm:block"
      >
        <path d="M0 48V26C300 -4 800 -4 1100 26V48z" className="fill-sand" />
      </svg>
    </section>
  );
}

export default HomeHero;
