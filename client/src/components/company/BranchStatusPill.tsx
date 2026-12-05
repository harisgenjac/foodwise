import { useTranslation } from "react-i18next";
import { BRANCH_STATUS_STYLES } from "../../utils/branches.js";
import type { BranchStatus } from "../../types/index.js";

// A branch's status (Aktivna, Deaktivirana, Blokirana) as the redesigned pages' pill.
function BranchStatusPill({ status, className = "" }: { status: BranchStatus; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      data-testid="branch-status"
      className={`inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold ${BRANCH_STATUS_STYLES[status]} ${className}`}
    >
      {t(`company.branchStatus.${status}`)}
    </span>
  );
}

export default BranchStatusPill;
