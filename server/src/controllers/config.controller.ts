import type { Request, Response } from "express";
import { DEMO_CARD_ACCOUNTS, DEMO_EMAILS, demoPasswordFromEnv, isDemoMode } from "../utils/demo.js";

// GET /api/config (public): what the client needs to know about this deployment before anyone logs
// in. Outside demo mode only { demoMode: false }: no demo account or password ever leaves the
// server. In demo mode also the accounts on the login page's demo card, their shared password and
// every seeded account's email (the client disables the controls the server refuses for them).
export const getConfig = (_req: Request, res: Response) => {
  if (!isDemoMode()) {
    return res.status(200).json({ message: "Config fetched successfully.", config: { demoMode: false } });
  }
  try {
    return res.status(200).json({
      message: "Config fetched successfully.",
      config: {
        demoMode: true,
        demo: {
          accounts: DEMO_CARD_ACCOUNTS,
          password: demoPasswordFromEnv(),
          protectedEmails: DEMO_EMAILS,
        },
      },
    });
  } catch (error) {
    console.error("Error while fetching the config:", error);
    return res.status(500).json({ error: "An error occurred while fetching the config." });
  }
};
