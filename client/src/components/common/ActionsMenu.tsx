import { Fragment, useEffect, useId, useRef, type KeyboardEvent } from "react";
import { ChevronDown, MoreHorizontal, type LucideIcon } from "lucide-react";

export interface ActionsMenuItem {
  key: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  // Red, for a destructive action ("Obriši"); it gets a separator above it.
  danger?: boolean;
  // A second, smaller line under the label ("A4, s kvadratićima").
  description?: string;
}

interface ActionsMenuProps {
  // The trigger's accessible name ("Više akcija: Pastrmka") and the menu's ("Akcije: Pastrmka").
  label: string;
  menuLabel: string;
  items: ActionsMenuItem[];
  // Controlled by the page, so only one menu is open at a time.
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // A pill with this text, an icon and a chevron ("Štampaj ▾") instead of the round "⋯" button;
  // `label` still names it when given.
  trigger?: { text: string; icon: LucideIcon };
  // Where the menu opens: above the button (the default, for cards) or below it.
  placement?: "above" | "below";
}

// The "⋯" button of a card and its dropdown menu (design/my-products/my-products-actions-menu.html):
// it opens above the button, aligned right, over the card (the card does not clip it). It follows the
// menu button pattern: the first item gets focus (the last with ArrowUp on the button), ArrowUp /
// ArrowDown / Home / End move between the items, Escape and Tab close it with focus back on the button,
// and a click outside closes it. Choosing an item closes the menu, puts focus on the button, then runs
// the item, so a dialog it opens gives focus back to the button.
function ActionsMenu({ label, menuLabel, items, open, onOpenChange, trigger, placement = "above" }: ActionsMenuProps) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Which item gets focus when the menu opens: the first, or the last (ArrowUp on the button).
  const focusLast = useRef(false);
  // The latest callback, so a new function from the page does not re-run the open effect (and move focus).
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  const menuItems = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    const all = menuItems();
    (focusLast.current ? all.at(-1) : all[0])?.focus();
    focusLast.current = false;

    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) onOpenChangeRef.current(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [open]);

  const close = () => {
    onOpenChange(false);
    triggerRef.current?.focus();
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusLast.current = event.key === "ArrowUp";
      if (open) {
        const all = menuItems();
        (focusLast.current ? all.at(-1) : all[0])?.focus();
        focusLast.current = false;
      } else {
        onOpenChange(true);
      }
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = menuItems();
    const index = all.indexOf(document.activeElement as HTMLElement);
    const focusAt = (next: number) => all[(next + all.length) % all.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(all.length - 1);
        break;
      case "Escape":
      case "Tab":
        event.preventDefault();
        close();
        break;
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={trigger ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => onOpenChange(!open)}
        onKeyDown={onTriggerKeyDown}
        className={`flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300 ${
          trigger ? "gap-2 px-4 text-sm font-bold whitespace-nowrap text-neutral-900" : "w-11 text-neutral-700"
        } ${open ? "border-brand-300 bg-brand-50" : "border-neutral-200 bg-white hover:bg-neutral-100"}`}
      >
        {trigger ? (
          <>
            <trigger.icon className="h-[18px] w-[18px]" aria-hidden="true" />
            {trigger.text}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </>
        ) : (
          <MoreHorizontal className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        )}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={menuLabel}
          onKeyDown={onMenuKeyDown}
          className={`absolute z-30 flex min-w-[210px] ${placement === "above" ? "right-0 bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)] left-0 w-60"} flex-col gap-0.5 rounded-[14px] border border-[#EEEDEB] bg-white p-1.5 shadow-[0_12px_32px_rgba(28,25,23,0.16)]`}
        >
          {items.map((item) => (
            <Fragment key={item.key}>
              {item.danger && <div role="separator" className="mx-1.5 my-1 h-px bg-[#EEEDEB]" />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
                className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-left text-sm outline-none ${
                  item.description ? "min-h-11 py-2.5 font-bold" : "h-10 font-semibold whitespace-nowrap"
                } focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-brand-300 ${
                  item.danger ? "text-danger-700 hover:bg-danger-50 focus:bg-danger-50" : "text-neutral-900 hover:bg-neutral-100 focus:bg-neutral-100"
                }`}
              >
                <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                {item.description ? (
                  <span>
                    <span className="block">{item.label}</span>
                    <span className="block text-xs font-medium text-neutral-600">{item.description}</span>
                  </span>
                ) : (
                  item.label
                )}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </>
  );
}

export default ActionsMenu;
