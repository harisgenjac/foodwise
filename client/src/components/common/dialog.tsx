import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ModalHeader } from "../product/Modal.js";

// The one look of every confirm and decision dialog (design/my-product-details/): a 52 px icon tile,
// a large left-aligned title, the text, and pill buttons on the right: Cancel ("Odustani") as a grey
// outline, then the action: green for a positive one, a red outline for a destructive one.
// Build a dialog as <Modal><DialogHeading/><ModalBody className={DIALOG_BODY}/><ModalFooter
// className={DIALOG_FOOTER}>cancel, action</ModalFooter></Modal>; ConfirmModal does exactly that.

export type DialogTone = "success" | "danger" | "warning" | "info";

const ICON_TONES: Record<DialogTone, string> = {
  success: "bg-brand-50 text-brand-800",
  danger: "bg-danger-50 text-danger-700",
  warning: "bg-warning-50 text-warning-700",
  info: "bg-info-50 text-info-700",
};

export const DIALOG_TITLE = "text-[22px] leading-tight font-extrabold break-words text-neutral-900";
export const DIALOG_TEXT = "text-[15px] leading-normal text-neutral-600";
export const DIALOG_BODY = "pt-2 sm:px-7";
export const DIALOG_FOOTER = "flex-wrap justify-end pt-5 sm:px-7 sm:pb-7";

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
const PILL = `inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS}`;

// "Odustani": always first.
export const DIALOG_CANCEL = `${PILL} border border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50`;
// A positive action (accept, hand over, pause, send).
export const DIALOG_PRIMARY = `${PILL} bg-brand-800 text-white hover:bg-brand-900`;
// A destructive action (delete, cancel, reject): a red outline, never a red fill.
export const DIALOG_DANGER = `${PILL} border border-danger-300 bg-white text-danger-700 hover:border-danger-400 hover:bg-danger-50`;

// A selectable card for a choice inside a dialog (a radio or a checkbox inside a <label>): white
// with our border, the chosen one green-tinted with a green border.
export const choiceCard = (selected: boolean) =>
  `flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2.5 text-[15px] transition-colors has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-300 ${
    selected
      ? "border-brand-800 bg-brand-50 font-bold text-brand-900"
      : "border-neutral-200 bg-white font-semibold text-neutral-800 hover:border-brand-200 hover:bg-[#F0FDF4]"
  }`;

// The radio inside a choiceCard, in brand green.
export const CHOICE_RADIO = "h-[18px] w-[18px] shrink-0 cursor-pointer accent-brand-800";

// A checkbox in the app's look (brand green, 18 px).
export const CHECKBOX = "h-[18px] w-[18px] shrink-0 cursor-pointer rounded accent-brand-800";

// One button of a segmented choice (Prihvati sve / Prihvati manje / Odbij): 44 px, a pill.
export const segmentButton = (selected: boolean, tone: "success" | "danger" = "success") =>
  `inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors ${FOCUS} ${
    selected
      ? tone === "danger"
        ? "border-danger-300 bg-danger-50 text-danger-700"
        : "border-brand-800 bg-brand-50 text-brand-900"
      : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
  }`;

interface DialogHeadingProps {
  id: string;
  title: ReactNode;
  icon: LucideIcon;
  tone: DialogTone;
  // A line under the title (e.g. a plan's credits and price).
  subtitle?: ReactNode;
  // More under the title (e.g. the answer deadline of an order).
  children?: ReactNode;
  className?: string;
}

// The dialog's title row: the icon tile and the title (named by `id`, the Modal's labelledBy).
export function DialogHeading({ id, title, icon: Icon, tone, subtitle, children, className = "" }: DialogHeadingProps) {
  return (
    <ModalHeader className={`flex flex-col items-start sm:px-7 sm:pt-7 ${className}`}>
      <span className={`mb-4 flex h-[52px] w-[52px] items-center justify-center rounded-2xl ${ICON_TONES[tone]}`}>
        <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h3 id={id} className={DIALOG_TITLE}>
        {title}
      </h3>
      {subtitle && <p className="mt-1 text-[15px] text-neutral-600">{subtitle}</p>}
      {children}
    </ModalHeader>
  );
}
