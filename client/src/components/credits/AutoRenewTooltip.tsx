import { useTranslation } from "react-i18next";
import HintTip from "../common/HintTip.js";

// Explains when auto-renew sends the next request, in the app's white tooltip (HintTip).
function AutoRenewTooltip() {
  const { t } = useTranslation();
  const text = t("credits.profile.autoRenewTooltip");
  return <HintTip label={text} text={text} />;
}

export default AutoRenewTooltip;
