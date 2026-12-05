import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CompanyReportsPage from "./CompanyReportsPage.js";
import { apiMock, makeUser, renderWithProviders, t } from "../../test/utils.js";
import { presetPeriod } from "../../utils/reportPeriods.js";
import type { ReportRequest } from "../../types/index.js";

// The headquarters' reports ("Izvještaji"): the store and restaurant Reports page (ReportsPage.test
// covers the shared view) on /company/reports, with the branch in the request dialog.

vi.mock("../../context/LiveEventsContext.js", () => ({ useLiveEvents: () => undefined }));

const hq = makeUser({ id: 9, role: "COMPANY", company_id: 3, company_name: "Zornik d.o.o." });

const CREDITS = {
  periodStart: "2030-01-01",
  periodEnd: "2030-01-31",
  totals: { total: 0, used: 0, available: 0, branches: 2, withPlan: 0 },
  branches: [
    { id: 21, business_name: "Zornik Visoko", status: "active", open_requests: [] },
    { id: 24, business_name: "Zornik Zatvoreno", status: "deactivated", open_requests: [] },
  ],
};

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
  file_name: "prodaja-firma-2026-10-01-2026-10-31.csv",
  requested_at: "2026-11-20T10:00:00.000Z",
  finished_at: "2026-11-20T10:00:02.000Z",
  expires_at: "2026-11-27T10:00:02.000Z",
  ...overrides,
});

const renderPage = (requests: ReportRequest[] = []) =>
  renderWithProviders(<CompanyReportsPage />, {
    route: "/company/reports",
    path: "/company/reports",
    user: hq,
    get: { "/company/credits": CREDITS, "/company/reports/requests": { requests } },
  });

const requestButton = (report: string) =>
  screen.findByRole("button", { name: `${t("reports.available.requestButton")}: ${t(`company.reports.items.${report}.title`)}` });

describe("CompanyReportsPage", () => {
  it("lists the three company reports and names a requested one with its branch", async () => {
    renderPage([
      makeRequest({ id: 1 }),
      makeRequest({ id: 2, type: "impact", branch_id: 21, branch_name: "Zornik Visoko" }),
    ]);
    const table = await screen.findByRole("table", { name: t("reports.available.title") });
    expect(within(table).getByText(t("company.reports.items.sales.title"))).toBeInTheDocument();
    expect(within(table).getByText(t("company.reports.items.impact.title"))).toBeInTheDocument();
    expect(within(table).getByText(t("company.reports.items.branches.title"))).toBeInTheDocument();

    expect(await screen.findByTestId("requested-report-1")).toHaveTextContent(
      t("company.reports.requestTitle", { report: t("company.reports.items.sales.title"), branch: t("company.reports.allBranches") }),
    );
    expect(screen.getByTestId("requested-report-2")).toHaveTextContent(
      t("company.reports.requestTitle", { report: t("company.reports.items.impact.title"), branch: "Zornik Visoko" }),
    );
    expect(apiMock.get).toHaveBeenCalledWith("/company/reports/requests");
  });

  it("requests a report for every branch, or for the branch chosen in the dialog", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Report requested.", request: makeRequest({ id: 7, status: "QUEUED" }) } });
    renderPage();
    const last = presetPeriod("lastMonth");

    await userEvent.click(await requestButton("branches"));
    let dialog = within(screen.getByRole("dialog", { name: t("reports.dialog.title") }));
    const select = dialog.getByLabelText(t("company.reports.branch"));
    expect(select).toHaveValue("");
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual([
      t("company.reports.allBranches"),
      "Zornik Visoko",
      `Zornik Zatvoreno (${t("company.branchStatus.deactivated")})`,
    ]);
    await userEvent.click(dialog.getByRole("button", { name: t("reports.dialog.submit") }));
    await waitFor(() =>
      expect(apiMock.post).toHaveBeenCalledWith("/company/reports/requests", {
        type: "branches",
        from: last.from,
        to: last.to,
        lang: "bs",
      }),
    );

    await userEvent.click(await requestButton("sales"));
    dialog = within(screen.getByRole("dialog", { name: t("reports.dialog.title") }));
    await userEvent.selectOptions(dialog.getByLabelText(t("company.reports.branch")), "21");
    await userEvent.click(dialog.getByRole("button", { name: t("reports.dialog.submit") }));
    await waitFor(() =>
      expect(apiMock.post).toHaveBeenLastCalledWith("/company/reports/requests", {
        type: "sales",
        from: last.from,
        to: last.to,
        lang: "bs",
        branch_id: 21,
      }),
    );
  });

  it("downloads a ready report from the company's requests", async () => {
    URL.createObjectURL = vi.fn(() => "blob:report") as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    renderWithProviders(<CompanyReportsPage />, {
      route: "/company/reports",
      path: "/company/reports",
      user: hq,
      get: {
        "/company/credits": CREDITS,
        "/company/reports/requests": { requests: [makeRequest({ id: 3 })] },
        "/company/reports/requests/3/download": new Blob(["csv"]),
      },
    });
    const row = await screen.findByTestId("requested-report-3");
    await userEvent.click(within(row).getByRole("button", { name: new RegExp(`^${t("reports.requested.downloadButton")}`) }));
    await waitFor(() =>
      expect(apiMock.get).toHaveBeenCalledWith("/company/reports/requests/3/download", { responseType: "blob" }),
    );
  });
});
