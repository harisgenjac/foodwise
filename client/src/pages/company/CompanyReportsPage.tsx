import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChartBarBig, Leaf, Receipt } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import api from "../../api/axios.js";
import ReportsView from "../../components/reports/ReportsView.js";
import type { CompanyCredits } from "../../types/index.js";

// A new report needs its type on the server (COMPANY_REPORT_TYPES in services/companyReports.ts), an
// entry here and its i18n keys (company.reports.items.<id>).
const REPORTS: { id: "sales" | "impact" | "branches"; icon: LucideIcon }[] = [
  { id: "sales", icon: Receipt },
  { id: "impact", icon: Leaf },
  { id: "branches", icon: ChartBarBig },
];

// The headquarters' reports ("Izvještaji", design/company/company-reports.html): the store and
// restaurant Reports page (ReportsView) over all branches or one, chosen in the request dialog; a
// requested row is named "Report · Branch".
function CompanyReportsPage() {
  const { t } = useTranslation();
  const [branches, setBranches] = useState<CompanyCredits["branches"]>([]);

  // Every branch, deactivated ones too (the credits list is not paged).
  useEffect(() => {
    api
      .get("/company/credits")
      .then((response) => setBranches(response.data.branches))
      .catch((err) => console.error("Error loading branches:", err));
  }, []);

  return (
    <ReportsView
      subtitle={t("company.reports.subtitle")}
      apiBase="/company/reports"
      reports={REPORTS.map(({ id, icon }) => ({
        id,
        icon,
        title: t(`company.reports.items.${id}.title`),
        description: t(`company.reports.items.${id}.description`),
        columns: t(`company.reports.items.${id}.columns`),
      }))}
      titleOf={(request) =>
        t("company.reports.requestTitle", {
          report: t(`company.reports.items.${request.type}.title`),
          branch: request.branch_name ?? t("company.reports.allBranches"),
        })
      }
      branches={branches.map((branch) => ({
        id: branch.id,
        label:
          branch.status === "active"
            ? branch.business_name
            : `${branch.business_name} (${t(`company.branchStatus.${branch.status}`)})`,
      }))}
    />
  );
}

export default CompanyReportsPage;
