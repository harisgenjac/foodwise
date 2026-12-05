import pool from "../config/db.js";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { CARD_PAGE_SIZE, listPage, parsePage } from "../utils/pagination.js";
import { parseCityFilter } from "../utils/cities.js";
import { HttpError, sendError } from "../utils/httpError.js";
import {
  ACTIVE_PRODUCTS,
  BRANCH_NOT_FOUND,
  BRANCH_STATUS,
  BRANCH_STATUSES,
  PENDING_ORDERS,
  createBranch,
  deactivateBranch,
  findCompanyBranch,
  type BranchRow,
  getBranchProfile,
  getBranchStats,
  reactivateBranch,
  resendBranchInvitation,
  setBranchPassword,
  updateBranch,
} from "../services/branches.js";
import { listStoreProducts } from "./products.controller.js";
import { BALANCE_SQL, balanceJoins } from "../services/creditService.js";
import { creditMonth } from "../utils/creditTime.js";
import { listStoreOrders } from "../services/orders/queries.js";

// The headquarters (COMPANY) manages its company's branches. Every branch route answers 404 for a
// branch of another company, so their existence is not revealed. The headquarters only reads a
// branch's products and orders; the branch itself handles them.

// The caller's company (a COMPANY user always has one, see the users_company_matches_role CHECK).
export const callerCompanyId = async (req: Request): Promise<number> => {
  const result = await pool.query<{ company_id: number }>("SELECT users.company_id FROM users WHERE users.id = $1", [
    req.user!.id,
  ]);
  return result.rows[0]!.company_id;
};

// Answers the HttpError a branch function threw, otherwise logs and answers 500.
// Runs `work` in a transaction on the caller's branch (locked), or answers 404. The answer is sent
// after the commit, so a following request already sees the change.
export const withBranch = async (
  req: Request,
  res: Response,
  work: (client: PoolClient, branch: BranchRow) => Promise<Record<string, unknown>>,
  message: string,
  status = 200,
) => {
  let client;
  try {
    const companyId = await callerCompanyId(req);
    client = await pool.connect();
    await client.query("BEGIN");
    const branch = await findCompanyBranch(client, companyId, req.params.id, { lock: true });
    if (!branch) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: BRANCH_NOT_FOUND });
    }
    const body = await work(client, branch);
    await client.query("COMMIT");
    return res.status(status).json(body);
  } catch (error) {
    if (client) await client.query("ROLLBACK");
    return sendError(res, error, message);
  } finally {
    if (client) client.release();
  }
};

// GET /company/branches: the company's branches by name (search, status and city filters, paged), each
// with its active offers, pending orders and this credit month's plan and credits (used / total).
export const getBranches = async (req: Request, res: Response) => {
  const { q, status, city_id } = req.query;
  const page = parsePage(req.query, CARD_PAGE_SIZE);
  if (!page || (status && (typeof status !== "string" || !BRANCH_STATUSES.includes(status)))) {
    return res.status(400).json({ error: "Invalid filter." });
  }
  try {
    const companyId = await callerCompanyId(req);
    let from = `FROM users ${balanceJoins("$2")} LEFT JOIN cities ON cities.id = users.city_id
      WHERE users.company_id = $1 AND users.role = 'STORE'`;
    const values: (string | number)[] = [companyId, creditMonth(new Date())];
    if (q) {
      values.push(`%${q}%`);
      from += ` AND users.business_name ILIKE $${values.length}`;
    }
    if (status) {
      values.push(status as string);
      from += ` AND ${BRANCH_STATUS} = $${values.length}`;
    }
    const cityFilter = await parseCityFilter(pool, city_id);
    if ("invalid" in cityFilter) {
      return res.status(400).json({ error: "Invalid filter." });
    }
    if (cityFilter.cityId !== null) {
      values.push(cityFilter.cityId);
      from += ` AND users.city_id = $${values.length}`;
    }
    const { rows, total } = await listPage(
      `users.id, users.business_name, cities.name AS city, users.address, users.email,
       ${BRANCH_STATUS} AS status, ${ACTIVE_PRODUCTS}, ${PENDING_ORDERS}, users.created_at,
       ${BALANCE_SQL.planName} AS plan_name, ${BALANCE_SQL.total} AS credits_total, ${BALANCE_SQL.used} AS credits_used`,
      from,
      "users.business_name ASC, users.id DESC",
      values,
      page,
    );
    const branches = rows.map((row) => ({
      ...row,
      active_products: Number(row.active_products),
      pending_orders: Number(row.pending_orders),
    }));
    return res.status(200).json({ message: "Branches fetched successfully.", branches, total });
  } catch (error) {
    return sendError(res, error, "An error occurred while fetching branches.");
  }
};

export const createCompanyBranch = async (req: Request, res: Response) => {
  let client;
  try {
    const companyId = await callerCompanyId(req);
    client = await pool.connect();
    await client.query("BEGIN");
    const { id, invited } = await createBranch(client, companyId, req.user!.id, req.body);
    const branch = await getBranchProfile(client, id);
    await client.query("COMMIT");
    return res
      .status(201)
      .json({ message: invited ? "Branch created and invitation sent." : "Branch created successfully.", branch });
  } catch (error) {
    if (client) await client.query("ROLLBACK");
    return sendError(res, error, "An error occurred while creating the branch.");
  } finally {
    if (client) client.release();
  }
};

export const getBranchDetails = async (req: Request, res: Response) => {
  try {
    const branch = await findCompanyBranch(pool, await callerCompanyId(req), req.params.id);
    if (!branch) {
      return res.status(404).json({ error: BRANCH_NOT_FOUND });
    }
    return res.status(200).json({
      message: "Branch fetched successfully.",
      branch: await getBranchProfile(pool, branch.id),
      stats: await getBranchStats(pool, branch.id),
    });
  } catch (error) {
    return sendError(res, error, "An error occurred while fetching the branch.");
  }
};

export const getBranchProducts = async (req: Request, res: Response) => {
  try {
    const branch = await findCompanyBranch(pool, await callerCompanyId(req), req.params.id);
    if (!branch) {
      return res.status(404).json({ error: BRANCH_NOT_FOUND });
    }
    const result = await listStoreProducts(branch.id, req.query);
    if (!result) {
      return res.status(400).json({ error: "Invalid filter." });
    }
    return res.status(200).json(result);
  } catch (error) {
    return sendError(res, error, "An error occurred while fetching products.");
  }
};

// The branch's orders, read-only: the same list and filters as the branch's own Orders page.
export const getBranchOrders = async (req: Request, res: Response) => {
  try {
    const branch = await findCompanyBranch(pool, await callerCompanyId(req), req.params.id);
    if (!branch) {
      return res.status(404).json({ error: BRANCH_NOT_FOUND });
    }
    const result = await listStoreOrders(branch.id, req.query);
    if (!result) {
      return res.status(400).json({ error: "Invalid filter." });
    }
    return res.status(200).json({ message: "Orders fetched successfully.", ...result });
  } catch (error) {
    return sendError(res, error, "An error occurred while fetching orders.");
  }
};

export const updateCompanyBranch = (req: Request, res: Response) =>
  withBranch(
    req,
    res,
    async (client, branch) => {
      await updateBranch(client, branch.id, req.body);
      return { message: "Branch updated.", branch: await getBranchProfile(client, branch.id) };
    },
    "An error occurred while updating the branch.",
  );

export const setCompanyBranchPassword = (req: Request, res: Response) =>
  withBranch(
    req,
    res,
    async (client, branch) => {
      await setBranchPassword(client, branch.id, req.body.password);
      return { message: "Password changed successfully." };
    },
    "An error occurred while changing the password.",
  );

// POST /branches/:id/invitation: a new invitation email while the branch login never logged in.
export const resendCompanyBranchInvitation = (req: Request, res: Response) =>
  withBranch(
    req,
    res,
    async (client, branch) => {
      await resendBranchInvitation(client, branch.id, req.user!.id);
      return { message: "Invitation sent." };
    },
    "An error occurred while sending the link.",
  );

export const deactivateCompanyBranch = (req: Request, res: Response) =>
  withBranch(
    req,
    res,
    async (client, branch) => {
      const closed = await deactivateBranch(client, branch, req.user!.id);
      return { message: "Branch deactivated.", ...closed };
    },
    "An error occurred while deactivating the branch.",
  );

export const reactivateCompanyBranch = (req: Request, res: Response) =>
  withBranch(
    req,
    res,
    async (client, branch) => {
      await reactivateBranch(client, branch);
      return { message: "Branch reactivated." };
    },
    "An error occurred while reactivating the branch.",
  );
