import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Coins, Inbox, SlidersHorizontal } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Pagination from "./Pagination.js";
import CreditRequestDecisionModal, { CreditRequestDecisionButtons, type CreditRequestAction } from "./CreditRequestDecisionModal.js";
import AdjustCreditsModal from "./AdjustCreditsModal.js";
import DataTable, { type DataColumn } from "../common/DataTable.js";
import { COMPANY_TABLE } from "../company/companyTable.js";
import { CARD } from "../form/cardFormStyles.js";
import { ROW_BUTTON_SECONDARY, STATUS_PILL } from "../common/buttonStyles.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import { describeCreditRequest, formatCreditMonth } from "../../utils/credits.js";
import type { AdminCreditRequest, CreditSubscription, CreditTransaction } from "../../types/index.js";
import { formatPrice } from "../../utils/format.js";

interface Balance {
  periodStart: string;
  periodEnd: string;
  subscription: CreditSubscription | null;
  total: number;
  used: number;
  available: number;
}

// The admin's user page for stores and restaurants: this month's balance, the user's pending
// credit requests to approve or reject, a manual +/− adjustment with a required reason, and
// the user's credit ledger.
function UserCreditsPanel({ userId }: { userId: number }) {
  const { t } = useTranslation();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [adjusting, setAdjusting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<AdminCreditRequest[]>([]);
  const [decision, setDecision] = useState<{ request: AdminCreditRequest; action: CreditRequestAction } | null>(null);
  const types = t("admin.userCredits.types", { returnObjects: true }) as Record<string, string>;
  const requestTypes = t("credits.requestTypes", { returnObjects: true }) as Record<string, string>;
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/admin/credits/users/${userId}/ledger`, {
        params: { limit: ADMIN_PAGE_SIZE, offset },
      });
      setBalance(response.data.balance);
      setTransactions(response.data.transactions);
      setTotal(response.data.total);
    } catch (err) {
      console.error("Error loading the credit ledger:", err);
    }
  }, [userId, offset]);

  const loadPending = useCallback(async () => {
    try {
      const response = await api.get("/admin/credits/requests", { params: { user_id: userId, status: "PENDING" } });
      setPending(response.data.requests);
    } catch (err) {
      console.error("Error loading pending credit requests:", err);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  // An approval adds a plan or credits, so the balance and the ledger change too.
  const afterDecision = () => {
    loadPending();
    setOffset(0);
    load();
  };

  const adjust = async (amount: number, reason: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post(`/admin/credits/users/${userId}/adjust`, { amount, reason });
      toast.success(t("admin.userCredits.adjusted"));
      setAdjusting(false);
      setOffset(0);
      await load();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  if (!balance) return null;

  const details = (transaction: CreditTransaction) =>
    [
      transaction.reason,
      transaction.category && (categories[transaction.category] || transaction.category),
      transaction.related_entity_id && transaction.related_entity_type !== "credit_request" && `#${transaction.related_entity_id}`,
      transaction.created_by_email,
    ]
      .filter(Boolean)
      .join(" · ");
  // Phone cards: the type with the amount top right, the date, the month and the details.
  const ledgerColumns: DataColumn<CreditTransaction>[] = [
    {
      id: "date",
      header: t("admin.userCredits.columnDate"),
      className: "pr-3",
      cellClassName: "whitespace-nowrap text-neutral-600",
      cell: (transaction) => formatDateTime(transaction.created_at),
    },
    {
      id: "type",
      header: t("admin.userCredits.columnType"),
      className: "pr-3",
      cellClassName: "text-neutral-800",
      card: "title",
      cell: (transaction) => types[transaction.type] || transaction.type,
      cardCell: (transaction) => <p className="font-bold text-neutral-900">{types[transaction.type] || transaction.type}</p>,
    },
    {
      id: "amount",
      header: t("admin.userCredits.columnAmount"),
      className: "pr-3 text-right",
      card: "status",
      cell: (transaction) => (
        <span className={`font-bold tabular-nums ${transaction.amount > 0 ? "text-brand-800" : "text-danger-700"}`}>
          {transaction.amount > 0 ? `+${transaction.amount}` : transaction.amount}
        </span>
      ),
    },
    {
      id: "month",
      header: t("admin.userCredits.columnMonth"),
      className: "hidden pr-3 md:table-cell",
      cellClassName: "whitespace-nowrap text-neutral-600",
      cell: (transaction) => formatCreditMonth(transaction.period_month, monthNames),
    },
    {
      id: "details",
      header: t("admin.userCredits.columnDetails"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600",
      cardStacked: true,
      cell: details,
    },
  ];

  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-neutral-900">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800">
            <Coins className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.userCredits.title")}
        </h2>
        <button type="button" onClick={() => setAdjusting(true)} className={ROW_BUTTON_SECONDARY}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {t("admin.userCredits.adjust")}
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [t("admin.userCredits.plan"), balance.subscription?.plan_name ?? t("admin.credits.noPlan")],
          [t("credits.page.period"), `${formatDisplayDate(balance.periodStart)} – ${formatDisplayDate(balance.periodEnd)}`],
          [t("credits.page.used"), `${balance.used} / ${balance.total}`],
          [t("credits.page.available"), String(balance.available)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[14px] bg-[#FAFAF7] px-3.5 py-3">
            <dt className="text-[13px] font-semibold text-neutral-600">{label}</dt>
            <dd className="mt-0.5 font-extrabold tabular-nums text-neutral-900">{value}</dd>
          </div>
        ))}
      </dl>

      {pending.length > 0 && (
        <div className="mt-6 rounded-2xl border border-warning-200 bg-warning-50 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-warning-800">
            <Inbox className="h-4 w-4" aria-hidden="true" />
            {t("admin.userCredits.pendingTitle")}
          </h3>
          <ul className="mt-2 divide-y divide-warning-100">
            {pending.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-sm font-semibold text-neutral-800">
                    {requestTypes[request.request_type]} · {describeCreditRequest(request, t)} · {formatPrice(request.price)}
                  </p>
                  <p className="text-xs text-neutral-600">
                    {formatCreditMonth(request.period_month, monthNames)} · {formatDateTime(request.created_at)}
                  </p>
                  {(request.auto_renew || request.source === "AUTO_RENEW") && (
                    <span className={`${STATUS_PILL} mt-1 bg-info-50 text-info-700`}>
                      {t(request.source === "AUTO_RENEW" ? "admin.creditRequests.renewal" : "admin.creditRequests.autoRenew")}
                    </span>
                  )}
                </div>
                <CreditRequestDecisionButtons onDecide={(action) => setDecision({ request, action })} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="mb-2 mt-6 text-base font-extrabold text-neutral-900">{t("admin.userCredits.ledgerTitle")}</h3>
      {transactions.length === 0 ? (
        <p className="text-sm text-neutral-600">{t("admin.userCredits.empty")}</p>
      ) : (
        <>
          <DataTable
            embedded
            {...COMPANY_TABLE}
            tableWrapperClassName="overflow-hidden rounded-2xl border border-[#EEEDEB]"
            rowClassName="transition-colors hover:bg-neutral-50"
            className="mb-4"
            label={t("admin.userCredits.ledgerTitle")}
            rows={transactions}
            rowKey={(transaction) => transaction.id}
            columns={ledgerColumns}
          />
          <Pagination total={total} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={setOffset} />
        </>
      )}

      {adjusting && <AdjustCreditsModal busy={busy} onConfirm={adjust} onClose={() => setAdjusting(false)} />}

      {decision && (
        <CreditRequestDecisionModal
          request={decision.request}
          action={decision.action}
          onClose={() => setDecision(null)}
          onDone={afterDecision}
        />
      )}
    </section>
  );
}

export default UserCreditsPanel;
