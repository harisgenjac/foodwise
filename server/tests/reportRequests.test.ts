import fs from "fs";
import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { cleanupReportRequests, STALE_REPORT_MINUTES } from "../src/jobs/reportRequests.js";
import { parseLiveEvent } from "../src/live/listener.js";
import {
  estimateSecondsLeft,
  MAX_OPEN_REPORTS,
  progressAfter,
  REPORT_LIST_SIZE,
  runReportRequest,
  waitForReportJobs,
} from "../src/services/reportRequests.js";
import { reportFilePath } from "../src/services/storage.js";
import { cleanupUsers, createProduct, futureDate, insertOrderItem, registerAndLogin, userId, type Agent } from "./helpers.js";

const STORE = "report-requests-store@test.com";
const RESTAURANT = "report-requests-restaurant@test.com";
const OTHER_RESTAURANT = "report-requests-other@test.com";
const ADMIN = "report-requests-admin@test.com";
const EMAILS = [STORE, RESTAURANT, OTHER_RESTAURANT, ADMIN];

let store: Agent;
let restaurant: Agent;
let other: Agent;

const lastMonth = () => ({ from: futureDate(-30), to: futureDate(0) });

const parse = (text: string) =>
  text
    .replace(/^﻿/, "")
    .split("\r\n")
    .filter(Boolean)
    .map((line) => line.split(";"));

// A picked-up order item `daysAgo` days ago (the API cannot backdate a pickup).
const insertPickup = async (productId: number, daysAgo = 2, quantity = 2, unitPrice = 5) =>
  insertOrderItem({
    productId,
    restaurantId: await userId(RESTAURANT),
    quantity,
    unitPrice,
    status: "Completed",
    pickupAt: `(CURRENT_DATE - ${daysAgo}) + time '10:00'`,
    pickedUpAt: `(CURRENT_DATE - ${daysAgo}) + time '12:00'`,
  });

// A request row as the job would leave it, without running a job.
const insertRequest = async (
  email: string,
  { status = "QUEUED", type = "sales", requestedAt = "NOW()", expiresAt = "NULL", filePath = null as string | null } = {},
) => {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO report_requests (user_id, report_type, period_from, period_to, status, requested_at, expires_at, file_path)
     VALUES ($1, $2, CURRENT_DATE - 30, CURRENT_DATE, $3, ${requestedAt}, ${expiresAt}, $4)
     RETURNING id`,
    [await userId(email), type, status, filePath],
  );
  return result.rows[0]!.id;
};

const requestRow = async (id: number) =>
  (await pool.query("SELECT * FROM report_requests WHERE id = $1", [id])).rows[0];

const requestReport = (agent: Agent, body: Record<string, unknown>) => agent.post("/api/reports/requests").send(body);

describe("Report requests", () => {
  beforeEach(async () => {
    store = await registerAndLogin(STORE, "STORE");
    restaurant = await registerAndLogin(RESTAURANT, "RESTAURANT");
    other = await registerAndLogin(OTHER_RESTAURANT, "RESTAURANT");
    await pool.query("UPDATE users SET business_name = 'Market R' WHERE email = $1", [STORE]);
  });

  afterEach(async () => {
    await waitForReportJobs();
    vi.restoreAllMocks();
    await cleanupUsers(EMAILS);
  });

  describe("POST /requests", () => {
    it("refuses an unknown report type, a bad period and other roles", async () => {
      const period = lastMonth();
      expect((await requestReport(restaurant, { type: "branches", ...period })).body).toEqual({ error: "Report type is not valid." });
      expect((await requestReport(restaurant, { ...period })).status).toBe(400);
      expect((await requestReport(restaurant, { type: "sales" })).body).toEqual({ error: "Invalid period." });
      const reversed = await requestReport(restaurant, { type: "sales", from: futureDate(0), to: futureDate(-1) });
      expect(reversed.body).toEqual({ error: "Invalid period." });
      const tooLong = await requestReport(store, { type: "impact", from: futureDate(-400), to: futureDate(0) });
      expect(tooLong.status).toBe(400);
      const yearInclusive = await requestReport(store, { type: "impact", from: futureDate(-365), to: futureDate(0) });
      expect(yearInclusive.status).toBe(201);

      const admin = await registerAndLogin(ADMIN, "ADMIN");
      expect((await requestReport(admin, { type: "sales", ...period })).status).toBe(403);
    });

    it("stores a QUEUED request and the job makes it READY with the CSV, the row count and a notification", async () => {
      const product = await createProduct(store, { name: "Jogurt", unit: "kom", original_price: 8, discounted_price: 5 });
      await insertPickup(product.id, 2, 2, 5);
      await insertPickup(product.id, 1, 3, 5);
      await pool.query("DELETE FROM email_queue WHERE user_id = $1", [await userId(RESTAURANT)]);

      const period = lastMonth();
      const response = await requestReport(restaurant, { type: "sales", ...period, lang: "bs" });
      expect(response.status).toBe(201);
      expect(response.body.message).toBe("Report requested.");
      expect(response.body.request).toMatchObject({
        type: "sales",
        from: period.from,
        to: period.to,
        language: "bs",
        status: "QUEUED",
        progress: 0,
        file_name: `kupovine-${period.from}-${period.to}.csv`,
      });
      expect(response.body.request).not.toHaveProperty("file_path");

      await waitForReportJobs();
      const row = await requestRow(response.body.request.id);
      expect(row).toMatchObject({ status: "READY", progress: 100, estimated_seconds: null, row_count: 2 });
      expect(row.expires_at.getTime() - row.finished_at.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
      expect(fs.existsSync(reportFilePath(row.file_path)!)).toBe(true);

      const notifications = await pool.query(
        "SELECT type, message FROM notifications WHERE user_id = $1",
        [await userId(RESTAURANT)],
      );
      expect(notifications.rows).toEqual([{ type: "REPORT_READY", message: "Your report is ready." }]);
      const emails = await pool.query("SELECT template FROM email_queue WHERE user_id = $1", [await userId(RESTAURANT)]);
      expect(emails.rows).toEqual([{ template: "REPORT_READY" }]);

      const download = await restaurant.get(`/api/reports/requests/${row.id}/download`);
      expect(download.status).toBe(200);
      expect(download.headers["content-type"]).toBe("text/csv; charset=utf-8");
      expect(download.headers["content-disposition"]).toBe(`attachment; filename="kupovine-${period.from}-${period.to}.csv"`);
      const rows = parse(download.text);
      expect(rows[0]).toEqual([
        "Datum preuzimanja",
        "Narudžba",
        "Proizvod",
        "Kategorija",
        "Prodavnica",
        "Grad",
        "Količina",
        "Jedinica",
        "Cijena po jedinici (KM)",
        "Originalna cijena (KM)",
        "Ukupno (KM)",
        "Ušteda (KM)",
      ]);
      expect(rows).toHaveLength(4);
      expect(rows[1]![2]).toBe("Jogurt");
      expect(rows[1]![4]).toBe("Market R");
      expect(rows[3]![0]).toBe("Ukupno");
      expect(rows[3]![10]).toBe("25");
    });

    it("writes a store's impact report in English", async () => {
      const product = await createProduct(store, { unit: "kg" });
      await insertPickup(product.id, 1, 4, 2);
      const period = lastMonth();
      const response = await requestReport(store, { type: "impact", ...period, lang: "en" });
      expect(response.body.request.file_name).toBe(`impact-${period.from}-${period.to}.csv`);
      await waitForReportJobs();

      const download = await store.get(`/api/reports/requests/${response.body.request.id}/download`);
      const rows = parse(download.text);
      expect(rows[0]![0]).toBe("Month");
      expect(rows[0]![2]).toBe("Restaurants");
      expect(rows.at(-1)![0]).toBe("Total");
      expect(rows.at(-1)![3]).toBe("4");
    });

    it("limits the requests that wait or run at once", async () => {
      for (let i = 0; i < MAX_OPEN_REPORTS; i += 1) await insertRequest(RESTAURANT, { status: "RUNNING" });
      const response = await requestReport(restaurant, { type: "sales", ...lastMonth() });
      expect(response.status).toBe(409);
      expect(response.body.error).toBe("You have too many reports in progress. Wait until one is ready.");
    });
  });

  describe("the job", () => {
    it("updates the progress and the estimate while it writes the rows", async () => {
      const product = await createProduct(store, { quantity: 100 });
      for (let day = 1; day <= 4; day += 1) await insertPickup(product.id, day, 1, 5);
      const id = await insertRequest(RESTAURANT);

      const updates: [number, number | null][] = [];
      await runReportRequest(id, { chunkRows: 1, onProgress: (progress, seconds) => updates.push([progress, seconds]) });

      // The query (10), then after each of the first four of five rows (4 items and the totals row).
      expect(updates.map(([progress]) => progress)).toEqual([10, 28, 46, 64, 82]);
      expect(updates[0]![1]).toBeNull();
      expect(updates.slice(1).every(([, seconds]) => typeof seconds === "number" && seconds >= 0)).toBe(true);
      expect(await requestRow(id)).toMatchObject({ status: "READY", progress: 100, row_count: 4 });
    });

    it("runs a request once", async () => {
      const id = await insertRequest(RESTAURANT);
      await Promise.all([runReportRequest(id), runReportRequest(id)]);
      const notifications = await pool.query("SELECT id FROM notifications WHERE user_id = $1", [await userId(RESTAURANT)]);
      expect(notifications.rows).toHaveLength(1);
    });

    it("marks the request FAILED, logs the error and leaves no file", async () => {
      const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(fs, "createWriteStream").mockImplementation(() => {
        throw new Error("Disk full");
      });
      const id = await insertRequest(RESTAURANT);
      await runReportRequest(id);

      const row = await requestRow(id);
      expect(row).toMatchObject({ status: "FAILED", error: "Disk full", file_path: null });
      expect(row.finished_at).not.toBeNull();
      expect(errorLog).toHaveBeenCalledWith(`Error while generating report request ${id}:`, expect.any(Error));
      const notifications = await pool.query("SELECT id FROM notifications WHERE user_id = $1", [await userId(RESTAURANT)]);
      expect(notifications.rows).toHaveLength(0);
    });

    it("estimates progress and time from the pace", () => {
      expect(progressAfter(0, 10)).toBe(10);
      expect(progressAfter(5, 10)).toBe(55);
      expect(progressAfter(10, 10)).toBe(99);
      expect(estimateSecondsLeft(1000, 0, 10)).toBeNull();
      expect(estimateSecondsLeft(2000, 5, 10)).toBe(2);
      expect(estimateSecondsLeft(100, 10, 10)).toBe(0);
    });

    it("sends the owner a live event when the status changes", () => {
      expect(parseLiveEvent(JSON.stringify({ kind: "report", report_id: 4, user_ids: [7] }))).toEqual({
        userIds: [7],
        event: { kind: "report", report_id: 4 },
      });
      expect(parseLiveEvent(JSON.stringify({ kind: "report", user_ids: [7] }))).toBeNull();
    });
  });

  describe("GET /requests", () => {
    it("lists the caller's last 25 requests, newest first, with an expired file as EXPIRED", async () => {
      for (let i = 0; i < REPORT_LIST_SIZE + 2; i += 1) {
        await insertRequest(RESTAURANT, { status: "FAILED", requestedAt: `NOW() - interval '${i + 1} hours'` });
      }
      const expired = await insertRequest(RESTAURANT, {
        status: "READY",
        filePath: "gone.csv",
        expiresAt: "NOW() - interval '1 minute'",
      });
      await insertRequest(OTHER_RESTAURANT);

      const response = await restaurant.get("/api/reports/requests");
      expect(response.status).toBe(200);
      const { requests } = response.body;
      expect(requests).toHaveLength(REPORT_LIST_SIZE);
      expect(requests[0]).toMatchObject({ id: expired, status: "EXPIRED" });
      const times = requests.map((item: { requested_at: string }) => Date.parse(item.requested_at));
      expect([...times].sort((a, b) => b - a)).toEqual(times);
    });
  });

  describe("GET /requests/:id/download", () => {
    it("only gives the owner a READY report that has not expired", async () => {
      const queued = await insertRequest(RESTAURANT, { status: "RUNNING" });
      expect((await restaurant.get(`/api/reports/requests/${queued}/download`)).body).toEqual({
        error: "This report is not ready yet.",
      });

      const response = await requestReport(restaurant, { type: "sales", ...lastMonth() });
      await waitForReportJobs();
      const id = response.body.request.id;
      expect((await other.get(`/api/reports/requests/${id}/download`)).body).toEqual({ error: "Report not found." });
      expect((await store.get(`/api/reports/requests/${id}/download`)).status).toBe(404);
      expect((await restaurant.get("/api/reports/requests/abc/download")).status).toBe(404);

      await pool.query("UPDATE report_requests SET expires_at = NOW() - interval '1 second' WHERE id = $1", [id]);
      const expired = await restaurant.get(`/api/reports/requests/${id}/download`);
      expect(expired.status).toBe(410);
      expect(expired.body).toEqual({ error: "This report has expired. Request it again." });
    });
  });

  describe("POST /requests/:id/retry", () => {
    it("requests a failed report again with the same report and period", async () => {
      const failed = await insertRequest(RESTAURANT, { status: "FAILED", type: "impact" });
      const original = await requestRow(failed);

      expect((await other.post(`/api/reports/requests/${failed}/retry`)).status).toBe(404);
      const response = await restaurant.post(`/api/reports/requests/${failed}/retry`);
      expect(response.status).toBe(201);
      expect(response.body.request).toMatchObject({ type: "impact", status: "QUEUED", from: original.period_from, to: original.period_to });
      expect(response.body.request.id).not.toBe(failed);
      await waitForReportJobs();
      expect((await requestRow(response.body.request.id)).status).toBe("READY");

      const again = await restaurant.post(`/api/reports/requests/${response.body.request.id}/retry`);
      expect(again.status).toBe(409);
      expect(again.body).toEqual({ error: "Only a failed report can be requested again." });
    });
  });

  describe("cleanup job", () => {
    it("expires files after 7 days, deletes them and fails requests a stopped job left behind", async () => {
      const response = await requestReport(restaurant, { type: "sales", ...lastMonth() });
      await waitForReportJobs();
      const id = response.body.request.id;
      const filePath = reportFilePath((await requestRow(id)).file_path)!;
      const fresh = await insertRequest(RESTAURANT, { status: "QUEUED" });
      const stale = await insertRequest(RESTAURANT, {
        status: "RUNNING",
        requestedAt: `NOW() - interval '${STALE_REPORT_MINUTES + 1} minutes'`,
      });

      // Six days later nothing has expired; eight days later the file is gone.
      const soon = await cleanupReportRequests(new Date(Date.now() + 6 * 24 * 60 * 60 * 1000));
      expect(soon.expired).toBe(0);
      expect(fs.existsSync(filePath)).toBe(true);

      const later = await cleanupReportRequests(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));
      expect(later.expired).toBe(1);
      expect(await requestRow(id)).toMatchObject({ status: "EXPIRED", file_path: null });
      expect(fs.existsSync(filePath)).toBe(false);
      expect((await requestRow(stale)).status).toBe("FAILED");
      // The fresh one is stale too by then (eight days on); measured from now it is not.
      await pool.query("UPDATE report_requests SET status = 'QUEUED', finished_at = NULL WHERE id = $1", [fresh]);
      await cleanupReportRequests();
      expect((await requestRow(fresh)).status).toBe("QUEUED");
    });
  });
});
