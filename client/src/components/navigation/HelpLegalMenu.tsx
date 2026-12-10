import { useEffect, useId, useRef, useState } from "react";
import { prefersReducedMotion } from "../../hooks/usePhoneWidth.js";
import { useTranslation } from "react-i18next";
import { ChevronDown, CircleHelp } from "lucide-react";
import { FOOTER_LEGAL_LINKS, stayHere } from "../Footer.js";

// The drawer's order: help first, then how the impact is counted, then the legal texts.
const ORDER = ["help", "impact", "terms", "privacy", "cookies"];
const LINKS = ORDER.map((key) => FOOTER_LEGAL_LINKS.find((link) => link.key === key)!);

// "Pomoć i pravno" at the end of the phone drawer's links (the phone footer has no legal bar): a row
// like the links above it (the help icon, a chevron on the right that turns while open) that shows
// and hides the footer's legal links (the same addresses), smaller, grey and indented under its
// label. Closed by default; the button says whether it is open (aria-expanded) and which list it
// controls.
function HelpLegalMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  // Opened at the bottom of a long list (a store's), the links scroll into the drawer's view.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView?.({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [open]);

  return (
    // Phones only: from sm up the footer's legal bar has these links.
    <li className="sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        className="flex h-12 w-full cursor-pointer items-center gap-3.5 rounded-[10px] px-3 text-base font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
      >
        <CircleHelp className="h-[22px] w-[22px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
        <span className="truncate">{t("sidebar.helpLegal")}</span>
        <ChevronDown
          className={`ml-auto h-5 w-5 shrink-0 text-neutral-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </button>
      <ul ref={listRef} id={listId} hidden={!open} data-testid="help-legal-links" className="pt-0.5 pl-[38px]">
        {LINKS.map(({ key, href }) => (
          <li key={key}>
            <a
              href={href ?? "#"}
              onClick={(event) => {
                stayHere(href)(event);
                if (href) onNavigate?.();
              }}
              className="flex min-h-11 items-center rounded-lg px-2.5 text-sm text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {t(`footer.${key}`)}
            </a>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default HelpLegalMenu;
