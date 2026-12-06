import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy } from "lucide-react";
import type { DemoAccount } from "../../hooks/useAppConfig.js";
import { ROLE_ICONS } from "../../utils/admin.js";
import { ROW_BUTTON_SECONDARY } from "../common/buttonStyles.js";
import { FOCUS_RING } from "../form/cardFormStyles.js";

interface DemoAccountsCardProps {
  accounts: DemoAccount[];
  password: string;
  // Fills the login form with the account and submits it (the normal login flow).
  onLogin: (email: string, password: string) => void;
}

// How long the white "Kopirano" bubble stays after copying the password.
const COPIED_MS = 2000;

// The public demo site's accounts under the login form (only when the server says demo mode): one
// row per role with its icon, name, what to try and the email, and a "Prijavi se" pill; under them
// the shared password with a copy button. On phones the pill goes full width under the text.
function DemoAccountsCard({ accounts, password, onLogin }: DemoAccountsCardProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      // No clipboard access (e.g. an insecure page): the password is on screen to type.
    }
  };

  return (
    <section aria-labelledby="demo-accounts-title" className="mt-6">
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-[#EEEDEB]" />
        <span className="text-[13px] font-semibold text-neutral-600">{t("demo.card.divider")}</span>
        <span className="h-px flex-1 bg-[#EEEDEB]" />
      </div>

      <div className="mt-4 rounded-[20px] border border-[#EEEDEB] bg-white p-4 shadow-[0_6px_20px_rgba(28,25,23,0.06)] sm:p-5">
        <h2 id="demo-accounts-title" className="text-base font-extrabold text-neutral-900">
          {t("demo.card.title")}
        </h2>
        <p className="mt-0.5 text-[13px] text-neutral-600">{t("demo.card.subtitle")}</p>

        <ul className="mt-4 flex flex-col divide-y divide-[#EEEDEB]">
          {accounts.map((account) => {
            const Icon = ROLE_ICONS[account.role];
            const role = t(`demo.card.roles.${account.role}.name`);
            return (
              <li
                key={account.email}
                className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-neutral-900">{role}</p>
                    <p className="text-[13px] text-neutral-600">{t(`demo.card.roles.${account.role}.description`)}</p>
                    <p className="text-[13px] break-all text-neutral-700">{account.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onLogin(account.email, password)}
                  aria-label={t("demo.card.loginAs", { role })}
                  className={`${ROW_BUTTON_SECONDARY} w-full sm:w-auto`}
                >
                  {t("demo.card.login")}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#EEEDEB] pt-4 text-[13px] text-neutral-700">
          <span>{t("demo.card.password")}</span>
          <code className="font-mono text-sm font-bold text-neutral-900">{password}</code>
          <span className="relative inline-flex">
            <button
              type="button"
              onClick={copyPassword}
              aria-label={t("demo.card.copy")}
              className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-neutral-700 transition-colors hover:bg-brand-50 hover:text-brand-800 ${FOCUS_RING}`}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              role="status"
              className={`pointer-events-none absolute top-[calc(100%+4px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#EEEDEB] bg-white px-3 py-1.5 text-[13px] font-semibold text-neutral-900 shadow-[0_14px_40px_rgba(28,25,23,0.14)] ${
                copied ? "block" : "sr-only"
              }`}
            >
              {copied ? t("demo.card.copied") : ""}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

export default DemoAccountsCard;
