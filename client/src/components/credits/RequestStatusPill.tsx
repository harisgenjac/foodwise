import { useTranslation } from "react-i18next";
import { CREDIT_REQUEST_STATUS_STYLES } from "../../utils/credits.js";
import type { CreditRequestStatus } from "../../types/index.js";

// A credit request's status (Na čekanju, Odobreno, Centrala odbila …) as the redesigned pages' pill.
function RequestStatusPill({ status }: { status: CreditRequestStatus }) {
  const { t } = useTranslation();
  const labels = t("credits.requestStatuses", { returnObjects: true }) as Record<string, string>;
  return (
    <span
      data-testid="request-status"
      className={`inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold ${CREDIT_REQUEST_STATUS_STYLES[status]}`}
    >
      {labels[status] ?? status}
    </span>
  );
}

export default RequestStatusPill;
