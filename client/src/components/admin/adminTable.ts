import { COMPANY_TABLE } from "../company/companyTable.js";
import { CARD } from "../form/cardFormStyles.js";

// The admin lists' DataTable (as the company tables): the table in our white card (radius 20, the
// #EEEDEB border and the soft shadow), the light upper-case header row, roomier cells and a row
// hover; the phone cards in the same card. Spread into <DataTable {...ADMIN_TABLE} />; a page that
// needs more row classes (align-top) passes rowClassName={`${ADMIN_TABLE.rowClassName} align-top`}.
export const ADMIN_TABLE = {
  ...COMPANY_TABLE,
  tableWrapperClassName: CARD,
  cardClassName: CARD,
  rowClassName: "transition-colors hover:bg-neutral-50",
} as const;
