import type { ReportRequest } from "../types/index.js";

// While a report is queued or generated, the Reports page loads the list again this often, so
// the progress moves; the live event `report` brings the end at once.
export const REPORT_POLL_MS = 3000;

export const isGenerating = (request: Pick<ReportRequest, "status">) =>
  request.status === "QUEUED" || request.status === "RUNNING";
