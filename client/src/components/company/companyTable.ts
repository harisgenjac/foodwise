// The redesigned company tables (design/company/): DataTable inside a white card, with a light header
// row in upper case and roomier cells. Spread into <DataTable embedded {...COMPANY_TABLE} />.
export const COMPANY_TABLE = {
  theadClassName: "bg-[#FAFAF7] text-xs font-bold uppercase tracking-[0.04em] whitespace-nowrap text-neutral-600",
  headCellClassName: "px-4 py-3",
  bodyCellClassName: "px-4 py-3.5",
  tbodyClassName: "divide-y divide-neutral-100",
} as const;

