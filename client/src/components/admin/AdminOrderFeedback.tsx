import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessageSquareWarning, Star } from "lucide-react";
import { formatDateTime } from "../../utils/admin.js";
import { PROBLEM_STATUS_STYLES } from "../../utils/problems.js";
import { CARD } from "../form/cardFormStyles.js";
import { STATUS_PILL } from "../common/buttonStyles.js";
import type { OrderDetails } from "../../types/index.js";

// On the admin's order page: the restaurant's courier rating with its comment, and its problem
// reports with their status and the reply (handled on the admin's "Prijave problema"). Nothing
// when the order has neither.
function AdminOrderFeedback({ order }: { order: OrderDetails }) {
  const { t } = useTranslation();
  const rating = order.courier_rating ?? null;
  const problems = order.problems ?? [];
  if (!rating && problems.length === 0) return null;

  return (
    <section className={`${CARD} space-y-5 p-5 sm:p-6`} data-testid="admin-order-feedback">
      {rating && (
        <div>
          <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-neutral-900">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-warning-100 text-warning-700">
              <Star className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            {t("admin.orderFeedback.rating")}
          </h2>
          <p className="mt-2 text-lg font-bold text-neutral-900">
            {t("admin.orderFeedback.ratingValue", { rating: rating.rating })}
            {rating.courier_name && <span className="ml-2 text-sm font-semibold text-neutral-600">{rating.courier_name}</span>}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm text-neutral-700">{rating.comment ?? t("admin.orderFeedback.noComment")}</p>
          <p className="mt-1 text-xs text-neutral-600 tabular-nums">
            {formatDateTime(rating.created_at)}
            {!rating.sent_at && ` · ${t("admin.orderFeedback.ratingNotSent")}`}
          </p>
        </div>
      )}
      {problems.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-neutral-900">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-warning-100 text-warning-700">
                <MessageSquareWarning className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              {t("admin.orderFeedback.problems")}
            </h2>
            <Link
              to="/admin/problems"
              className="inline-flex min-h-11 items-center rounded-sm text-sm font-bold text-brand-800 hover:text-brand-900 hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {t("admin.orderFeedback.openProblems")}
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-neutral-100">
            {problems.map((problem) => (
              <li key={problem.id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-neutral-900">{t(`orders.problems.reasons.${problem.reason}`)}</span>
                  <span className={`${STATUS_PILL} ${PROBLEM_STATUS_STYLES[problem.status]}`}>
                    {t(`orders.problems.statuses.${problem.status}`)}
                  </span>
                  <span className="text-xs text-neutral-600 tabular-nums">{formatDateTime(problem.created_at)}</span>
                </div>
                {problem.text && <p className="mt-1 whitespace-pre-line text-neutral-700">{problem.text}</p>}
                {problem.admin_reply && (
                  <p className="mt-1 text-xs italic text-neutral-600">
                    {problem.admin_reply}
                    {problem.replied_at && ` · ${t("admin.problems.replied", { time: formatDateTime(problem.replied_at) })}`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default AdminOrderFeedback;
