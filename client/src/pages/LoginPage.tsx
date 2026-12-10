import { useState } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext.js";
import { Trans, useTranslation } from "react-i18next";
import { CircleCheck, Info, Lock, Mail } from "lucide-react";
import AuthLayout from "../components/AuthLayout.js";
import FormField, { inputStyle } from "../components/form/FormField.js";
import RequiredHint from "../components/form/RequiredHint.js";
import { useFormValidation } from "../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../utils/validation.js";
import { BUTTON_PRIMARY } from "../components/common/buttonStyles.js";
import DemoAccountsCard from "../components/login/DemoAccountsCard.js";
import { useAppConfig } from "../hooks/useAppConfig.js";
import { FOOTER_LEGAL_LINKS, stayHere } from "../components/Footer.js";

// A legal page of the footer as a link in a sentence (the same address; one that does not exist yet
// stays on the page).
function LegalLink({ linkKey, children }: { linkKey: string; children?: React.ReactNode }) {
  const href = FOOTER_LEGAL_LINKS.find(({ key }) => key === linkKey)?.href;
  return (
    <a href={href ?? "#"} onClick={stayHere(href)} className="font-medium text-brand-800 underline hover:text-brand-900">
      {children}
    </a>
  );
}

// What another page can pass to the login page in the navigation state.
export interface LoginState {
  // Someone opened /register, which is closed for store and restaurant accounts.
  registrationClosed?: boolean;
  // The password was just set with an emailed link.
  passwordReset?: boolean;
}

function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { formRef, errorFor, blur, validate } = useFormValidation({
    email: isBlank(email) ? REQUIRED : undefined,
    password: password ? undefined : REQUIRED,
  });
  const state = (location.state as LoginState | null) ?? {};
  const config = useAppConfig();

  // A demo card row: fill in the form and submit it, so it goes through the same validation, login
  // and redirect as typing it in.
  const loginAsDemo = (demoEmail: string, demoPassword: string) => {
    flushSync(() => {
      setEmail(demoEmail);
      setPassword(demoPassword);
    });
    formRef.current?.requestSubmit();
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      // A blocked account gets the server's message with the admin's reason, and too many failed
      // attempts (429) the server's "try again later".
      const response = axios.isAxiosError(err) ? err.response : undefined;
      if (response?.status === 403) setError(response.data?.error || t("auth.accountBlocked"));
      else if (response?.status === 429) setError(response.data?.error || t("auth.loginError"));
      else setError(t("auth.loginError"));
    }
  };

  return (
    <AuthLayout title={t("auth.welcomeBack")} subtitle={t("auth.loginSubtitle")}>
      {state.registrationClosed && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          {t("auth.registrationClosed")}
        </p>
      )}

      {state.passwordReset && !error && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-success-200 bg-success-100 px-3 py-2 text-sm text-success-800">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
          {t("auth.reset.done")}
        </p>
      )}

      {error && (
        <p className="mb-4 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
          {error}
        </p>
      )}

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <FormField label={t("auth.email")} icon={Mail} required error={errorFor("email")}>
          <input
            id="email"
            type="email"
            name="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={blur("email")}
            className={inputStyle}
          />
        </FormField>
        <div>
          <FormField label={t("auth.password")} icon={Lock} required error={errorFor("password")}>
            <input
              id="password"
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={blur("password")}
              className={inputStyle}
            />
          </FormField>
          <div className="mt-1 flex justify-end">
            {/* 44 px high on phones, so it is easy to tap. */}
            <Link
              to="/forgot-password"
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand-800 hover:text-brand-900 hover:underline md:min-h-0"
            >
              {t("auth.forgot.link")}
            </Link>
          </div>
        </div>
        <button
          type="submit"
          className={`${BUTTON_PRIMARY} mt-2 w-full`}
        >
          {t("auth.loginButton")}
        </button>
        {/* Phones only (the footer's legal bar is hidden there): signing in accepts the terms. */}
        <p data-testid="login-consent" className="-mt-2 text-center text-xs leading-relaxed text-neutral-500 sm:hidden">
          <Trans
            i18nKey="auth.consent"
            components={{ terms: <LegalLink linkKey="terms" />, privacy: <LegalLink linkKey="privacy" /> }}
          />
        </p>
        <RequiredHint className="text-center" />
      </form>

      {config.demoMode && config.demo && (
        <DemoAccountsCard accounts={config.demo.accounts} password={config.demo.password} onLogin={loginAsDemo} />
      )}

      <p className="text-sm text-neutral-500 text-center mt-6">{t("auth.accountByAdmin")}</p>
    </AuthLayout>
  );
}

export default LoginPage;
