import { useTranslation } from "react-i18next";
import { Leaf, Receipt } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext.js";
import ReportsView from "../components/reports/ReportsView.js";
import type { ReportRequest } from "../types/index.js";

// A new report needs its type on the server (REPORT_TYPES in services/reports.ts), an entry here and
// its i18n keys (reports.items.<id>.<store|restaurant>).
const REPORTS: { id: "sales" | "impact"; icon: LucideIcon }[] = [
  { id: "sales", icon: Receipt },
  { id: "impact", icon: Leaf },
];

// The Reports page of a store or restaurant (design/reports/), in the shared ReportsView.
function ReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const role = user?.role === "STORE" ? "store" : "restaurant";
  const titleOf = (type: ReportRequest["type"]) => t(`reports.items.${type}.${role}.title`);

  return (
    <ReportsView
      subtitle={t("reports.subtitle")}
      apiBase="/reports"
      reports={REPORTS.map(({ id, icon }) => ({
        id,
        icon,
        title: titleOf(id),
        description: t(`reports.items.${id}.${role}.description`),
        columns: t(`reports.items.${id}.${role}.columns`),
      }))}
      titleOf={(request) => titleOf(request.type)}
    />
  );
}

export default ReportsPage;
