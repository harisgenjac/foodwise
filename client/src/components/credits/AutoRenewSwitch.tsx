import { useTranslation } from "react-i18next";
import { Switch } from "../businessProfile/ui.js";
import AutoRenewTooltip from "./AutoRenewTooltip.js";

interface AutoRenewSwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  // Accessible name when the visible label is left out (a table row names its branch).
  label?: string;
  hideLabel?: boolean;
  // Leaves out the ⓘ (a table shows it once, in the column header).
  hideTooltip?: boolean;
}

// The auto-renew switch (the app's Switch, role="switch") with its tooltip, for a headquarters
// switching it for a branch.
function AutoRenewSwitch({ checked, disabled = false, onChange, label, hideLabel = false, hideTooltip = false }: AutoRenewSwitchProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1.5">
      <Switch
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        label={label ?? t("credits.profile.autoRenew")}
        showLabel={!hideLabel}
      />
      {!hideTooltip && <AutoRenewTooltip />}
    </div>
  );
}

export default AutoRenewSwitch;
