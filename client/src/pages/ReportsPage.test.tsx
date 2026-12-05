import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import ReportsPage from "./ReportsPage.js";
import { apiMock, axiosError, makeUser, renderWithProviders, t } from "../test/utils.js";
import { formatPeriod, presetPeriod } from "../utils/reportPeriods.js";
import { REPORT_POLL_MS } from "../utils/reportRequests.js";
import type { LiveEvent } from "../context/LiveEventsContext.js";
import type { ReportRequest, User } from "../types/index.js";

// The page's live event listener, to play the server's events.
let liveListener: ((event: LiveEvent) => void) | null = null;
vi.mock("../context/LiveEventsContext.js", () => ({
  useLiveEvents: (listener: (event: LiveEvent) => void) => {
    liveListener = listener;
  },
}));

const makeRequest = (overrides: Partial<ReportRequest> = {}): ReportRequest => ({
  id: 1,
  type: "sales",
  branch_id: null,
  branch_name: null,
  from: "2026-10-01",
  to: "2026-10-31",
  language: "bs",
  status: "READY",
  progress: 100,
  estimated_seconds: null,
  row_count: 12,
  file_name: "kupovine-2026-10-01-2026-10-31.csv",
  requested_at: "2026-11-20T10:00:00.000Z",
  finished_at: "2026-11-20T10:00:02.000Z",
  expires_at: "2026-11-27T10:00:02.000Z",
  ...overrides,
});

// `requests` is the list, or a function giving it on each load (to change it between loads).
const renderPage = (
  role: User["role"] = "RESTAURANT",
  requests: ReportRequest[] | (() => ReportRequest[] | Error) = [],
  extra: Record<string, unknown> = {},
) =>
  renderWithProviders(<ReportsPage />, {
    route: "/reports",
    path: "/reports",
    user: makeUser({ role }),
    get: {
      "/reports/requests": () => {
        const list = typeof requests === "function" ? requests() : requests;
        if (list instanceof Error) throw list;
        return { requests: list };
      },
      ...extra,
    },
  });

const listLoads = () => apiMock.get.mock.calls.filter(([url]) => url === "/reports/requests").length;
const requestedRow = (id: number) => screen.getByTestId(`requested-report-${id}`);

describe("ReportsPage", () => {
  beforeEach(() => {
    liveListener = null;
    URL.createObjectURL = vi.fn(() => "blob:report") as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
  });

  describe("available reports", () => {
    it("lists a restaurant's reports with the CSV chip and Zatraži", async () => {
      renderPage("RESTAURANT");
      const table = await screen.findByRole("table", { name: t("reports.available.title") });
      const rows = within(table).getAllByRole("row");
      expect(rows).toHaveLength(3);
      expect(within(rows[0]!).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
        t("reports.available.name"),
        t("reports.available.format"),
        t("reports.available.request"),
      ]);
      expect(within(rows[1]!).getByText(t("reports.items.sales.restaurant.title"))).toBeInTheDocument();
      expect(within(rows[1]!).getByText("CSV")).toBeInTheDocument();
      expect(
        within(rows[1]!).getByRole("button", { name: `${t("reports.available.requestButton")}: ${t("reports.items.sales.restaurant.title")}` }),
      ).toHaveAttribute("aria-haspopup", "dialog");
      expect(within(rows[2]!).getByText(t("reports.items.impact.restaurant.title"))).toBeInTheDocument();
    });

    it("names a store's sales report as sales", async () => {
      renderPage("STORE");
      expect(await screen.findByText(t("reports.items.sales.store.title"))).toBeInTheDocument();
      expect(screen.queryByText(t("reports.items.sales.restaurant.title"))).not.toBeInTheDocument();
    });

    it("shows the description and the columns in a tooltip on hover and on focus", async () => {
      renderPage("RESTAURANT");
      const info = await screen.findByRole("button", {
        name: t("reports.available.info", { report: t("reports.items.sales.restaurant.title") }),
      });
      const tooltip = document.getElementById(info.getAttribute("aria-describedby")!)!;
      expect(tooltip).toHaveAttribute("role", "tooltip");
      expect(tooltip).toHaveAttribute("data-open", "false");
      expect(tooltip).toHaveTextContent(t("reports.items.sales.restaurant.description"));
      expect(within(tooltip).getByText(t("reports.available.columns"))).toBeInTheDocument();
      expect(tooltip).toHaveTextContent(t("reports.items.sales.restaurant.columns"));

      await userEvent.hover(info);
      expect(tooltip).toHaveAttribute("data-open", "true");
      await userEvent.unhover(info);
      expect(tooltip).toHaveAttribute("data-open", "false");

      await userEvent.tab();
      expect(info).toHaveFocus();
      expect(tooltip).toHaveAttribute("data-open", "true");
      await userEvent.keyboard("{Escape}");
      expect(tooltip).toHaveAttribute("data-open", "false");
    });
  });

  describe("the request dialog", () => {
    const openDialog = async () => {
      await userEvent.click(
        await screen.findByRole("button", { name: `${t("reports.available.requestButton")}: ${t("reports.items.sales.restaurant.title")}` }),
      );
      return screen.getByRole("dialog", { name: t("reports.dialog.title") });
    };

    it("starts on last month, shows the dates only for Prilagođeno and checks the period", async () => {
      renderPage("RESTAURANT");
      const dialog = within(await openDialog());
      expect(dialog.getByText(t("reports.items.sales.restaurant.title"))).toBeInTheDocument();
      expect(dialog.getByRole("button", { name: t("reports.presets.lastMonth") })).toHaveAttribute("aria-pressed", "true");
      expect(dialog.getByRole("button", { name: t("reports.presets.thisMonth") })).toHaveAttribute("aria-pressed", "false");
      expect(dialog.queryByLabelText(t("reports.from"))).not.toBeInTheDocument();
      const last = presetPeriod("lastMonth");
      expect(dialog.getByTestId("report-period-summary")).toHaveTextContent(formatPeriod(last.from, last.to));

      await userEvent.click(dialog.getByRole("button", { name: t("reports.presets.thisYear") }));
      const year = presetPeriod("thisYear");
      expect(dialog.getByTestId("report-period-summary")).toHaveTextContent(formatPeriod(year.from, year.to));

      await userEvent.click(dialog.getByRole("button", { name: t("reports.presets.custom") }));
      const from = dialog.getByLabelText(t("reports.from"));
      const to = dialog.getByLabelText(t("reports.to"));
      await userEvent.clear(to);
      await userEvent.type(to, "01/01/2020");
      await userEvent.tab();
      expect(dialog.getByText(t("reports.invalidPeriod"))).toBeInTheDocument();
      expect(dialog.getByRole("button", { name: t("reports.dialog.submit") })).toBeDisabled();

      // More than a year is refused too.
      await userEvent.clear(from);
      await userEvent.type(from, "01/01/2019");
      await userEvent.tab();
      await userEvent.clear(to);
      await userEvent.type(to, "15/01/2020");
      await userEvent.tab();
      expect(dialog.getByRole("button", { name: t("reports.dialog.submit") })).toBeDisabled();

      await userEvent.clear(to);
      await userEvent.type(to, "31/12/2019");
      await userEvent.tab();
      expect(dialog.queryByText(t("reports.invalidPeriod"))).not.toBeInTheDocument();
      expect(dialog.getByTestId("report-period-summary")).toHaveTextContent("01.01. – 31.12.2019.");
    });

    it("sends the request, closes and puts the new row on top as generating", async () => {
      const last = presetPeriod("lastMonth");
      apiMock.post.mockResolvedValueOnce({
        data: {
          message: "Report requested.",
          request: makeRequest({ id: 9, ...last, status: "QUEUED", progress: 0, finished_at: null, expires_at: null }),
        },
      });
      renderPage("RESTAURANT", [makeRequest({ id: 1 })]);
      await screen.findByTestId("requested-report-1");
      const dialog = await openDialog();
      await userEvent.click(within(dialog).getByRole("button", { name: t("reports.dialog.submit") }));

      expect(apiMock.post).toHaveBeenCalledWith("/reports/requests", { type: "sales", from: last.from, to: last.to, lang: "bs" });
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const rows = within(screen.getByRole("table", { name: t("reports.requested.title") })).getAllByRole("row");
      expect(rows[1]).toHaveAttribute("data-testid", "requested-report-9");
      expect(within(rows[1]!).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
      expect(rows[2]).toHaveAttribute("data-testid", "requested-report-1");
    });

    it("keeps a server error in the dialog", async () => {
      apiMock.post.mockRejectedValueOnce(axiosError(409, "Previše izvještaja se upravo izrađuje."));
      renderPage("RESTAURANT");
      const dialog = await openDialog();
      await userEvent.click(within(dialog).getByRole("button", { name: t("reports.dialog.submit") }));
      expect(await within(dialog).findByRole("alert")).toHaveTextContent("Previše izvještaja se upravo izrađuje.");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("closes on Escape and gives the focus back to Zatraži", async () => {
      renderPage("RESTAURANT");
      await openDialog();
      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `${t("reports.available.requestButton")}: ${t("reports.items.sales.restaurant.title")}` }),
      ).toHaveFocus();
    });
  });

  describe("requested reports", () => {
    it("shows each status with its button", async () => {
      renderPage("RESTAURANT", [
        makeRequest({ id: 4, status: "RUNNING", progress: 64, estimated_seconds: 20, finished_at: null, expires_at: null }),
        makeRequest({ id: 3, type: "impact", status: "READY" }),
        makeRequest({ id: 2, status: "FAILED", expires_at: null }),
        makeRequest({ id: 1, type: "impact", status: "EXPIRED" }),
      ]);
      const purchases = t("reports.items.sales.restaurant.title");
      const impact = t("reports.items.impact.restaurant.title");
      const period = formatPeriod("2026-10-01", "2026-10-31");

      const running = within(await screen.findByTestId("requested-report-4"));
      const bar = running.getByRole("progressbar", { name: t("reports.requested.progressLabel", { report: purchases }) });
      expect(bar).toHaveAttribute("aria-valuenow", "64");
      expect(running.getByText("64%")).toBeInTheDocument();
      expect(running.getByText("~ 20 s")).toBeInTheDocument();
      expect(running.getByRole("button", { name: `${t("reports.requested.downloadButton")}: ${purchases}, ${period}` })).toBeDisabled();

      const ready = within(requestedRow(3));
      expect(ready.getByText(t("reports.requested.statuses.READY"))).toBeInTheDocument();
      expect(ready.getByText(period)).toBeInTheDocument();
      expect(ready.getByRole("button", { name: `${t("reports.requested.downloadButton")}: ${impact}, ${period}` })).toBeEnabled();
      expect(ready.getByText(t("reports.requested.noTimeLeft"))).toBeInTheDocument();

      const failed = within(requestedRow(2));
      expect(failed.getByText(t("reports.requested.statuses.FAILED"))).toBeInTheDocument();
      expect(failed.getByRole("button", { name: `${t("reports.requested.retry")}: ${purchases}, ${period}` })).toBeEnabled();

      const expired = within(requestedRow(1));
      expect(expired.getByText(t("reports.requested.statuses.EXPIRED"))).toBeInTheDocument();
      expect(expired.getByRole("button", { name: `${t("reports.requested.downloadButton")}: ${impact}, ${period}` })).toBeDisabled();
    });

    it("downloads a ready report under its file name", async () => {
      const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("kupovine-2026-10-01-2026-10-31.csv");
      });
      renderPage("RESTAURANT", [makeRequest({ id: 3 })], { "/reports/requests/3/download": new Blob(["csv"]) });
      await userEvent.click(within(await screen.findByTestId("requested-report-3")).getByRole("button"));
      await waitFor(() => expect(click).toHaveBeenCalled());
      expect(apiMock.get).toHaveBeenCalledWith("/reports/requests/3/download", { responseType: "blob" });
    });

    it("shows a download error as a toast", async () => {
      const toastError = vi.spyOn(toast, "error");
      renderPage("RESTAURANT", [makeRequest({ id: 3 })], { "/reports/requests/3/download": new Error("Network") });
      await userEvent.click(within(await screen.findByTestId("requested-report-3")).getByRole("button"));
      await waitFor(() => expect(toastError).toHaveBeenCalledWith(t("reports.downloadError")));
    });

    it("requests a failed report again and puts it on top", async () => {
      apiMock.post.mockResolvedValueOnce({
        data: { message: "Report requested.", request: makeRequest({ id: 7, status: "QUEUED", progress: 0 }) },
      });
      renderPage("RESTAURANT", [makeRequest({ id: 2, status: "FAILED" })]);
      await userEvent.click(within(await screen.findByTestId("requested-report-2")).getByRole("button"));
      expect(apiMock.post).toHaveBeenCalledWith("/reports/requests/2/retry");
      const table = screen.getByRole("table", { name: t("reports.requested.title") });
      await waitFor(() => expect(within(table).getAllByRole("row")[1]).toHaveAttribute("data-testid", "requested-report-7"));
    });

    it("updates the row on the live event when the report is ready", async () => {
      let status: ReportRequest["status"] = "RUNNING";
      renderPage("RESTAURANT", () => [makeRequest({ id: 5, status, progress: status === "READY" ? 100 : 40 })]);
      expect(within(await screen.findByTestId("requested-report-5")).getByRole("progressbar")).toBeInTheDocument();

      status = "READY";
      act(() => liveListener!({ kind: "report", report_id: 5 }));
      expect(await within(requestedRow(5)).findByText(t("reports.requested.statuses.READY"))).toBeInTheDocument();
      expect(within(requestedRow(5)).queryByRole("progressbar")).not.toBeInTheDocument();
    });

    it("polls while a report is generated and stops when none is", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        let progress = 20;
        renderPage("RESTAURANT", () => [
          makeRequest({ id: 6, status: progress < 100 ? "RUNNING" : "READY", progress }),
        ]);
        await screen.findByTestId("requested-report-6");
        const before = listLoads();

        progress = 70;
        await act(async () => {
          await vi.advanceTimersByTimeAsync(REPORT_POLL_MS);
        });
        await waitFor(() => expect(within(requestedRow(6)).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "70"));
        expect(listLoads()).toBe(before + 1);

        progress = 100;
        await act(async () => {
          await vi.advanceTimersByTimeAsync(REPORT_POLL_MS);
        });
        await waitFor(() => expect(within(requestedRow(6)).getByText(t("reports.requested.statuses.READY"))).toBeInTheDocument());
        const afterReady = listLoads();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(REPORT_POLL_MS * 3);
        });
        expect(listLoads()).toBe(afterReady);
      } finally {
        vi.useRealTimers();
      }
    });

    it("shows the empty state without requests", async () => {
      renderPage("RESTAURANT", []);
      expect(await screen.findByTestId("requested-reports-empty")).toHaveTextContent(t("reports.requested.empty"));
      expect(screen.queryByRole("table", { name: t("reports.requested.title") })).not.toBeInTheDocument();
    });

    it("shows a load error when the list cannot be loaded", async () => {
      renderPage("RESTAURANT", () => new Error("Network"));
      expect(await screen.findByTestId("requested-reports-error")).toBeInTheDocument();
    });
  });
});
