import { Fragment } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SortableHeader from "../admin/SortableHeader.js";
import SortField from "../filters/SortField.js";
import { FOCUS_RING } from "../form/cardFormStyles.js";
import type { SortDir } from "../../hooks/useAdminPage.js";

// Where a column goes in the phone card: the title (top left), the status (a pill top right), a
// label/value row, the action buttons at the bottom, or nowhere.
export type CardRole = "title" | "status" | "field" | "actions" | "none";

export interface DataColumn<T> {
  id: string;
  // The column title; also the label of the card row.
  header: string;
  // The table cell's content.
  cell: (row: T) => ReactNode;
  // Extra classes for the th and the td (alignment, `hidden lg:table-cell`); `px-4 py-3` is added.
  className?: string;
  // Extra classes for the th only.
  headerClassName?: string;
  // Extra classes for the td only.
  cellClassName?: string;
  // Sortable by the server under this key (the header button and the phone "Sort by" select).
  sortKey?: string;
  // Default "field".
  card?: CardRole;
  // The card's content when it differs from the cell (shorter, a pill only, full-width buttons).
  // A field whose content is null, false or "" is left out of that card.
  cardCell?: (row: T) => ReactNode;
  // Not a column of the table, only part of the card.
  cardOnly?: boolean;
  // A field whose value needs the card's width (a usage bar, a list): the label above the value.
  cardStacked?: boolean;
  // The table header is only for screen readers (an action column).
  srOnlyHeader?: boolean;
  // Shown after the table header's title, e.g. an ⓘ tooltip explaining the column (not on the cards).
  headerExtra?: ReactNode;
}

export interface DataTableSort {
  sort: string;
  dir: SortDir | "";
  onSort: (key: string) => void;
  setSort: (key: string, dir: SortDir) => void;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string | number;
  // useAdminSort's result, when a column is sortable.
  sort?: DataTableSort;
  // Opens the row's page: a click on the table row, and the card's title as a link covering the card.
  rowHref?: (row: T) => string;
  // Extra classes for each tr (e.g. `align-top`, the hover colour of a linked row).
  rowClassName?: string;
  // Names the table and the card list for screen readers and tests.
  label: string;
  // Classes of the outer element (e.g. its margin).
  className?: string;
  // Inside a white section card (company pages, UserCreditsPanel): the table has no frame of its own,
  // and the phone cards are lighter (no shadow). The table classes below then follow the page.
  embedded?: boolean;
  // The table's classes, when the page's table differs from the admin lists.
  tableWrapperClassName?: string;
  theadClassName?: string;
  tbodyClassName?: string;
  headCellClassName?: string;
  bodyCellClassName?: string;
  // data-testid of each table row and card (the row's own id, for tests).
  rowTestId?: (row: T) => string;
  // The look of each phone card (border, radius, shadow); `p-4` and the layout are added.
  cardClassName?: string;
}

const isEmpty = (content: ReactNode) => content === null || content === undefined || content === false || content === "";

// A list defined once by its columns: a table from md up, and below md one card per row
// (the title, a status pill top right, label/value rows and full-width action buttons), so no column
// hides off-screen on a phone. A sortable table sorts from its header buttons; the page puts a
// DataTableSortField ("Sortiraj po") under its FilterBar for every screen size. Pagination stays the
// page's own, under this.
function DataTable<T>({
  rows,
  columns,
  rowKey,
  sort,
  rowHref,
  rowClassName = "",
  label,
  className = "",
  embedded = false,
  theadClassName = embedded
    ? "border-b border-neutral-100 text-xs font-semibold uppercase tracking-wider text-neutral-500"
    : "border-b border-neutral-100 bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-500",
  headCellClassName = embedded ? "px-3 py-2" : "px-4 py-3",
  bodyCellClassName = embedded ? "px-3 py-3" : "px-4 py-3",
  rowTestId,
  tableWrapperClassName = embedded ? "" : "rounded-2xl border border-neutral-100 bg-white shadow-sm",
  tbodyClassName = "divide-y divide-neutral-100",
  cardClassName = `rounded-2xl border border-neutral-100 bg-white ${embedded ? "" : "shadow-sm"}`,
}: DataTableProps<T>) {
  const navigate = useNavigate();
  const tableColumns = columns.filter((column) => !column.cardOnly);
  const role = (column: DataColumn<T>): CardRole => column.card ?? "field";
  const cardContent = (column: DataColumn<T>, row: T) => (column.cardCell ?? column.cell)(row);

  return (
    <div className={className}>
      {/* From md up: the table, scrolling sideways inside its card; the scroll area is focusable so
          the keyboard can scroll it too. */}
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className={`relative hidden overflow-x-auto md:block ${FOCUS_RING} ${tableWrapperClassName}`}
      >
        <table aria-label={label} className="w-full text-left text-sm">
          <thead className={theadClassName}>
            <tr>
              {tableColumns.map((column) =>
                column.sortKey && sort ? (
                  <SortableHeader
                    key={column.id}
                    label={column.header}
                    sortKey={column.sortKey}
                    sort={sort.sort}
                    dir={sort.dir}
                    onSort={sort.onSort}
                    className={`${headCellClassName} ${column.className ?? ""} ${column.headerClassName ?? ""}`}
                  />
                ) : (
                  <th key={column.id} className={`${headCellClassName} ${column.className ?? ""} ${column.headerClassName ?? ""}`}>
                    {column.srOnlyHeader ? (
                      <span className="sr-only">{column.header}</span>
                    ) : column.headerExtra ? (
                      <span className="inline-flex items-center gap-1.5">
                        {column.header}
                        {column.headerExtra}
                      </span>
                    ) : (
                      column.header
                    )}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className={tbodyClassName}>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                data-testid={rowTestId?.(row)}
                onClick={rowHref ? () => navigate(rowHref(row)) : undefined}
                className={`${rowHref ? "cursor-pointer transition-colors" : ""} ${rowClassName}`}
              >
                {tableColumns.map((column) => (
                  <td key={column.id} className={`${bodyCellClassName} ${column.className ?? ""} ${column.cellClassName ?? ""}`}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Below md: one card per row. */}
      <div className="md:hidden">
        <ul aria-label={label} className="space-y-3">
          {rows.map((row) => {
            const title = columns.find((column) => role(column) === "title");
            const status = columns.find((column) => role(column) === "status");
            const fields = columns
              .filter((column) => role(column) === "field")
              .map((column) => ({ column, content: cardContent(column, row) }))
              .filter(({ content }) => !isEmpty(content));
            const actions = columns
              .filter((column) => role(column) === "actions")
              .map((column) => ({ column, content: cardContent(column, row) }))
              .filter(({ content }) => !isEmpty(content));
            const href = rowHref?.(row);
            const statusContent = status ? cardContent(status, row) : null;
            return (
              <li
                key={rowKey(row)}
                data-testid="data-card"
                className={`relative p-4 ${cardClassName} ${href ? "transition-colors hover:bg-neutral-50" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 text-sm">
                    {title &&
                      (href ? (
                        // The title's link covers the whole card (after:inset-0); other links and buttons sit above it.
                        <Link to={href} className="block after:absolute after:inset-0 after:rounded-2xl after:content-['']">
                          {cardContent(title, row)}
                        </Link>
                      ) : (
                        cardContent(title, row)
                      ))}
                  </div>
                  {!isEmpty(statusContent) && <div className="relative shrink-0">{statusContent}</div>}
                </div>
                {fields.length > 0 && (
                  <dl className="mt-3 space-y-1.5 border-t border-neutral-100 pt-3 text-sm">
                    {fields.map(({ column, content }) =>
                      column.cardStacked ? (
                        <div key={column.id}>
                          <dt className="text-neutral-500">{column.header}</dt>
                          <dd className="relative mt-1 text-neutral-800">{content}</dd>
                        </div>
                      ) : (
                        <div key={column.id} className="flex items-baseline justify-between gap-3">
                          <dt className="shrink-0 text-neutral-500">{column.header}</dt>
                          <dd className="relative min-w-0 text-right text-neutral-800">{content}</dd>
                        </div>
                      ),
                    )}
                  </dl>
                )}
                {actions.length > 0 && (
                  <div className="relative mt-4 flex gap-2 *:flex-1">
                    {actions.map(({ column, content }) => (
                      <Fragment key={column.id}>{content}</Fragment>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

interface DataTableSortFieldProps<T> {
  id: string;
  // The table's columns: each one with a sortKey gives "<column>: lowest first" and "highest first".
  columns: DataColumn<T>[];
  sort: DataTableSort;
}

// "Sortiraj po" under a sortable table's FilterBar (SortField): "Default order" and the sortable
// columns in both directions, with the same URL params as the header buttons (useAdminSort).
export function DataTableSortField<T>({ id, columns, sort }: DataTableSortFieldProps<T>) {
  const { t } = useTranslation();
  const options = [
    { value: "", label: t("table.sortDefault") },
    ...columns
      .filter((column) => column.sortKey)
      .flatMap((column) => [
        { value: `${column.sortKey}:asc`, label: t("table.sortAscending", { column: column.header }) },
        { value: `${column.sortKey}:desc`, label: t("table.sortDescending", { column: column.header }) },
      ]),
  ];
  return (
    <SortField
      id={id}
      translated
      value={sort.sort ? `${sort.sort}:${sort.dir || "asc"}` : ""}
      onChange={(value) => {
        const [key = "", dir] = value.split(":");
        sort.setSort(key, dir === "desc" ? "desc" : "asc");
      }}
      options={options}
    />
  );
}

export default DataTable;
