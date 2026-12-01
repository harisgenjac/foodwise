import type { LucideIcon } from "lucide-react";

interface ChoiceCardProps {
  // The radio group's name and this option's value.
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  title: string;
  subtitle: string;
  // The method cards show an icon; the delivery options a radio dot.
  icon?: LucideIcon;
  testId?: string;
}

// One option of the cart's radio groups (design/cart/): a large card with a bold title and a line
// under it, green with a 2 px green border when chosen. A real radio input (visually hidden) keeps
// the arrow keys and the screen reader's "radio, 1 of 2".
function ChoiceCard({ name, value, checked, disabled = false, onChange, title, subtitle, icon: Icon, testId }: ChoiceCardProps) {
  const tone = checked
    ? "border-brand-800 bg-brand-50"
    : disabled
      ? "border-neutral-200 bg-neutral-50"
      : "border-neutral-200 bg-white hover:border-brand-200";
  return (
    <label
      data-testid={testId}
      className={`flex min-w-0 items-center gap-2.5 rounded-2xl border-2 px-3.5 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-800 ${tone} ${
        Icon ? "min-h-16" : "min-h-[60px] gap-3 rounded-[14px]"
      } ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="sr-only"
      />
      {Icon ? (
        <Icon className={`h-5 w-5 shrink-0 ${checked ? "text-brand-800" : "text-neutral-700"}`} aria-hidden="true" />
      ) : (
        <span
          aria-hidden="true"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-brand-800" : "border-neutral-300"}`}
        >
          <span className={`h-2.5 w-2.5 rounded-full ${checked ? "bg-brand-800" : "bg-neutral-300"}`} />
        </span>
      )}
      <span className="min-w-0">
        <span className={`block text-[15px] font-extrabold ${checked ? (Icon ? "text-brand-800" : "text-neutral-900") : disabled ? "text-neutral-500" : Icon ? "text-neutral-700" : "text-neutral-900"}`}>
          {title}
        </span>
        <span className={`block text-neutral-600 ${Icon ? "text-xs font-medium" : "text-[13px]"}`}>{subtitle}</span>
      </span>
    </label>
  );
}

export default ChoiceCard;
