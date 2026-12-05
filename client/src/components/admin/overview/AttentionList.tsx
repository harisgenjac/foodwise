import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface AttentionItem {
  icon: LucideIcon;
  text: string;
  to: string;
}

// What waits for the admin, as links to the matching list. The page shows the panel only
// while something waits, so there is no empty state.
function AttentionList({ items }: { items: AttentionItem[] }) {
  return (
    <ul className="-mx-2 space-y-1">
      {items.map(({ icon: Icon, text, to }) => (
        <li key={to + text}>
          <Link
            to={to}
            className="flex min-h-11 items-center gap-3 rounded-2xl px-2 py-2 text-sm font-semibold text-neutral-800 transition-colors hover:bg-neutral-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-warning-100 text-warning-700">
              <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="flex-1">{text}</span>
            <ChevronRight className="h-4 w-4 text-neutral-600" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default AttentionList;
