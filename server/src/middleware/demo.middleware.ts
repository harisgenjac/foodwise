import type { NextFunction, Request, RequestHandler, Response } from "express";
import pool from "../config/db.js";
import { findValidToken } from "../services/authTokens.js";
import { parseCreateMethod } from "../utils/accounts.js";
import { DEMO_EMAILS, DEMO_NOT_AVAILABLE, isDemoEmail, isDemoMode } from "../utils/demo.js";
import { parseId } from "../utils/params.js";

// The public demo site (DEMO_MODE=true) shares its seeded accounts with every visitor, so nobody
// may change how they log in or whether they can: their password, the emailed links, blocking and
// deactivation, or moving a store into a company. These guards answer 403 DEMO_NOT_AVAILABLE before
// the controller runs; without demo mode they only call next(), so the app behaves exactly as
// without them. Accounts visitors create themselves are not protected.

const notAvailable = (res: Response) => res.status(403).json({ error: DEMO_NOT_AVAILABLE });

// Runs `isProtected` only in demo mode. An id that matches nothing is left to the controller (its
// own 404).
const demoGuard =
  (isProtected: (req: Request) => Promise<boolean> | boolean): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    if (!isDemoMode()) return next();
    try {
      if (await isProtected(req)) return notAvailable(res);
      return next();
    } catch (error) {
      return next(error);
    }
  };

const userIsSeeded = async (value: unknown) => {
  const id = parseId(value);
  if (id === null) return false;
  const result = await pool.query<{ email: string }>("SELECT users.email FROM users WHERE users.id = $1", [id]);
  return isDemoEmail(result.rows[0]?.email);
};

// A route param or body field that holds a user id (a user, a branch).
export const protectDemoUserParam = (param: string) => demoGuard((req) => userIsSeeded(req.params[param]));
export const protectDemoUserField = (field: string) => demoGuard((req) => userIsSeeded(req.body?.[field]));

// The caller's own account (behind authenticate).
export const protectDemoSelf = demoGuard((req) => userIsSeeded(req.user?.id));

// A request without a session that names an account by its email (forgot password).
export const protectDemoEmailField = demoGuard((req) => isDemoEmail(req.body?.email));

// An emailed one-time link (reset password, invitation) that belongs to a seeded account.
export const protectDemoToken = demoGuard(async (req) => {
  const token = await findValidToken(pool, req.body?.token);
  return isDemoEmail(token?.email);
});

// A company that has a seeded account (the demo chain): blocking it would lock its logins out.
export const protectDemoCompanyParam = (param: string) =>
  demoGuard(async (req) => {
    const id = parseId(req.params[param]);
    if (id === null) return false;
    const result = await pool.query(
      "SELECT 1 FROM users WHERE users.company_id = $1 AND LOWER(users.email) = ANY($2) LIMIT 1",
      [id, DEMO_EMAILS],
    );
    return result.rows.length > 0;
  });

// Creating an account with an emailed invitation: no email leaves the demo site, so the invited
// user could never log in. A temporary password still works.
export const noInvitationInDemo = demoGuard((req) => parseCreateMethod(req.body ?? {}) === "INVITE");
