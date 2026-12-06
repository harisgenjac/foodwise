import { useEffect, useState } from "react";
import api from "../api/axios.js";
import type { Role } from "../types/index.js";

// What the server says about this deployment (GET /api/config, public). Outside demo mode only
// { demoMode: false }; on the public demo site also the demo card's accounts, their shared password
// and the emails of every seeded demo account, whose login and access the server keeps as they are.
// Nothing about the demo is built into the client.
export interface DemoAccount {
  role: Role;
  email: string;
}

export interface AppConfig {
  demoMode: boolean;
  demo?: {
    accounts: DemoAccount[];
    password: string;
    protectedEmails: string[];
  };
}

const NO_DEMO: AppConfig = { demoMode: false };

// Fetched once per session and shared. A failed request counts as no demo (the app works as
// usual) and is forgotten, so the next mount tries again.
let configRequest: Promise<AppConfig> | null = null;
let loadedConfig: AppConfig | null = null;

const loadConfig = () => {
  configRequest ??= api.get<{ config: AppConfig }>("/config").then(
    (response) => {
      loadedConfig = response.data.config ?? NO_DEMO;
      return loadedConfig;
    },
    () => {
      configRequest = null;
      return NO_DEMO;
    },
  );
  return configRequest;
};

// For tests: every test starts without a cached config.
export const resetAppConfigCache = () => {
  configRequest = null;
  loadedConfig = null;
};

// No demo until the server said otherwise.
export function useAppConfig(): AppConfig {
  const [config, setConfig] = useState<AppConfig>(loadedConfig ?? NO_DEMO);
  useEffect(() => {
    let active = true;
    void loadConfig().then((loaded) => {
      // Outside demo mode nothing changes, so the page does not render again.
      if (active && (loaded.demoMode || config.demoMode)) setConfig(loaded);
    });
    return () => {
      active = false;
    };
    // Once per mount; `config` is only the starting value.
  }, []);
  return config;
}

// Whether an account is one of the seeded demo accounts in demo mode: the server refuses changes to
// its login and access (password, emailed links, blocking, deactivation), so the UI disables them.
export const isProtectedDemoAccount = (config: AppConfig, email: string | null | undefined) =>
  config.demoMode && !!email && !!config.demo?.protectedEmails.includes(email.trim().toLowerCase());
