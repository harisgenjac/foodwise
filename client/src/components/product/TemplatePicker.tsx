import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Bookmark, Check, ChevronDown, Search, Trash2, X } from "lucide-react";
import { formatKm } from "../dashboard/OfferCard.js";
import { FOCUS_RING } from "../form/cardFormStyles.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { formatNumber } from "../../utils/numbers.js";
import type { ProductTemplate } from "../../types/index.js";

interface TemplatePickerProps {
  // null while the templates load (the button is disabled meanwhile).
  templates: ProductTemplate[] | null;
  appliedId: number | null;
  // Picking the applied template again clears the form (the page decides).
  onApply: (template: ProductTemplate) => void;
  onDelete: (template: ProductTemplate) => void;
}

// Every row of the list and of the delete column is this tall, so the two line up.
const ROW = "h-14";

// "Izaberite predložak" on Add product (design/add-product/add-product-templates.html): a button
// with the number of templates that opens a panel with a search (a combobox: the arrows move
// through the list, Enter picks, Escape closes) over a listbox of the templates (the category's
// tinted icon, the name, "Kategorija · 1,90 KM · 18 pak"). The delete buttons sit in a column
// next to the listbox, not in its options, and ask first ("Obriši" / ×). Picking a template,
// Escape and a click outside close the panel; focus goes back to the button except after a click
// outside. Without templates the button is disabled and says so.
function TemplatePicker({ templates: loaded, appliedId, onApply, onDelete }: TemplatePickerProps) {
  const templates = loaded ?? [];
  const { t, i18n } = useTranslation();
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (templateId: number) => `${id}-option-${templateId}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const applied = templates.find((template) => template.id === appliedId);
  const query = search.trim().toLowerCase();
  const visible = templates.filter((template) => template.name.toLowerCase().includes(query));
  const active = visible[Math.min(activeIndex, visible.length - 1)];

  const close = (returnFocus: boolean) => {
    setOpen(false);
    setSearch("");
    setConfirmingId(null);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // A shorter list after a search or a delete starts on its first template.
  useEffect(() => setActiveIndex(0), [query, templates.length]);

  const pick = (template: ProductTemplate) => {
    onApply(template);
    close(true);
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (visible.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (Math.min(index, visible.length - 1) + step + visible.length) % visible.length);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : Math.max(visible.length - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active) pick(active);
    }
  };

  const details = (template: ProductTemplate) =>
    [
      categories[template.category] ?? template.category,
      template.discounted_price && formatKm(Number(template.discounted_price), i18n.language),
      template.quantity && `${formatNumber(Number(template.quantity), i18n.language, 3, 0)} ${template.unit}`,
    ]
      .filter(Boolean)
      .join(" · ");

  if (templates.length === 0) {
    return (
      <button
        type="button"
        disabled
        data-testid="template-picker"
        className="flex h-12 min-w-0 flex-1 basis-64 cursor-not-allowed items-center gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-left text-[15px] font-semibold text-neutral-600"
      >
        <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{loaded === null ? t("templates.choose") : t("templates.none")}</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 basis-64">
      <button
        ref={triggerRef}
        type="button"
        data-testid="template-picker"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border bg-white px-3.5 text-left text-[15px] font-semibold text-neutral-900 transition-colors ${FOCUS_RING} ${
          open ? "border-brand-800 ring-[3px] ring-brand-100" : "border-neutral-200 hover:border-brand-200"
        }`}
      >
        <Bookmark className="h-4 w-4 shrink-0 text-brand-800" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{applied ? applied.name : t("templates.choose")}</span>
        <span
          aria-hidden="true"
          className="flex h-6 min-w-6 items-center justify-center rounded-full bg-neutral-100 px-1.5 text-xs font-bold text-neutral-700"
        >
          {templates.length}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-600 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          data-testid="template-panel"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close(true);
            }
          }}
          className="absolute top-[calc(100%+8px)] right-0 left-0 z-30 rounded-2xl border border-[#EEEDEB] bg-white p-2.5 shadow-[0_14px_40px_rgba(28,25,23,0.14)]"
        >
          <div className="relative mb-1.5">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-label={t("templates.search")}
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={active ? optionId(active.id) : undefined}
              placeholder={t("templates.search")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={onSearchKeyDown}
              className="h-12 w-full rounded-xl border border-neutral-200 bg-white pr-3.5 pl-10 text-base text-neutral-900 outline-none placeholder:text-neutral-500 focus:border-brand-800 focus:ring-[3px] focus:ring-brand-100 sm:text-[15px]"
            />
          </div>

          <div className="flex max-h-[min(340px,50vh)] overflow-y-auto">
            <ul id={listId} role="listbox" aria-label={t("templates.title")} className="min-w-0 flex-1">
              {visible.map((template) => {
                const Icon = getCategoryIcon(template.category);
                const isApplied = template.id === appliedId;
                const isActive = template.id === active?.id;
                return (
                  <li
                    key={template.id}
                    id={optionId(template.id)}
                    role="option"
                    aria-selected={isApplied}
                    data-active={isActive || undefined}
                    onMouseMove={() => setActiveIndex(visible.indexOf(template))}
                    onClick={() => pick(template)}
                    className={`flex ${ROW} cursor-pointer items-center gap-3 rounded-xl px-2.5 ${isActive ? "bg-neutral-100" : ""}`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${getCategoryTint(template.category)}`}>
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[15px] font-bold text-neutral-900">
                        <span className="truncate">{template.name}</span>
                        {isApplied && <Check className="h-4 w-4 shrink-0 text-brand-800" aria-hidden="true" />}
                      </span>
                      <span className="block truncate text-[13px] text-neutral-600">{details(template)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="shrink-0">
              {visible.map((template) =>
                confirmingId === template.id ? (
                  <div key={template.id} className={`flex ${ROW} items-center gap-1 pl-1`}>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingId(null);
                        onDelete(template);
                        searchRef.current?.focus();
                      }}
                      aria-label={t("templates.deleteConfirmNamed", { name: template.name })}
                      className={`h-9 cursor-pointer rounded-full bg-danger-700 px-3 text-xs font-bold text-white hover:bg-danger-800 ${FOCUS_RING}`}
                    >
                      {t("templates.deleteConfirm")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      aria-label={t("product.cancel")}
                      className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 ${FOCUS_RING}`}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div key={template.id} className={`flex ${ROW} items-center`}>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(template.id)}
                      aria-label={t("templates.deleteNamed", { name: template.name })}
                      title={t("templates.delete")}
                      className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-danger-50 hover:text-danger-700 ${FOCUS_RING}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ),
              )}
            </div>
          </div>
          {visible.length === 0 && <p className="px-2.5 py-3 text-sm text-neutral-600">{t("templates.noResults")}</p>}

          <p className="mt-1.5 border-t border-neutral-100 px-2.5 pt-2.5 pb-1 text-xs text-neutral-600">{t("templates.footer")}</p>
        </div>
      )}
    </div>
  );
}

export default TemplatePicker;
