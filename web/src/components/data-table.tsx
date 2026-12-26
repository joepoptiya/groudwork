"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  createPaginatedRowModel, createSortedRowModel, rowPaginationFeature, rowSortingFeature,
  sortFn_basic, sortFn_text, tableFeatures, useTable,
  type ColumnDef, type RowData, type SortingState,
} from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const features = tableFeatures({
  rowPaginationFeature,
  rowSortingFeature,
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic, text: sortFn_text },
});

export type DataTableColumn<TData extends RowData> = ColumnDef<typeof features, TData>;

type Props<TData extends RowData> = {
  columns: DataTableColumn<TData>[];
  data: TData[];
  getRowId: (row: TData) => string;
  onRowClick?: (row: TData) => void;
  pageSize?: number;
};

export function DataTable<TData extends RowData>({ columns, data, getRowId, onRowClick, pageSize = 20 }: Props<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });
  const [rowCount, setRowCount] = useState(data.length);
  const firstPage = () => setPagination(current => ({ ...current, pageIndex: 0 }));
  // Searching, filtering, adding, or deleting returns to page 1. Editing a row keeps your page.
  if (rowCount !== data.length) { setRowCount(data.length); firstPage(); }
  const table = useTable({
    features, columns, data, getRowId,
    //initialState: { pagination: { pageIndex: 0, pageSize } },
    autoResetPageIndex: false,
    onPaginationChange: setPagination,
    onSortingChange: updater => { setSorting(updater); firstPage(); },
    state: { sorting, pagination },
  });
  const rows = table.getRowModel().rows;

  return <>
    <Table>
      <TableHeader className="bg-muted/50">
        {table.getHeaderGroups().map(group => <TableRow key={group.id} className="hover:bg-transparent">
          {group.headers.map(header => {
            const sorted = header.column.getIsSorted();
            const SortIcon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
            return <TableHead key={header.id} className="px-4" aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}>
              {header.column.getCanSort()
                ? <Button variant="ghost" size="sm" className="-ml-2.5" onClick={header.column.getToggleSortingHandler()}>
                  <table.FlexRender header={header} />
                  <SortIcon data-icon="inline-end" className={sorted ? "" : "opacity-40"} />
                </Button>
                : <table.FlexRender header={header} />}
            </TableHead>;
          })}
        </TableRow>)}
      </TableHeader>

      <TableBody>
        {rows.map(row => <TableRow key={row.id} className={onRowClick ? "cursor-pointer" : ""}
          onClick={onRowClick && (event => {
            // Links, buttons, and dropdowns inside a row handle their own clicks.
            if (!(event.target as HTMLElement).closest("a, button, select")) onRowClick(row.original);
          })}>
          {row.getAllCells().map(cell => {
            // Called as a plain function so a dropdown keeps keyboard focus after it saves.
            const content = cell.column.columnDef.cell;
            return <TableCell key={cell.id} className="px-4 py-3">{typeof content === "function" ? content(cell.getContext()) : content}</TableCell>;
          })}
        </TableRow>)}
      </TableBody>
    </Table>
    {table.getPageCount() > 1 && <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
      <span className="text-sm text-muted-foreground">Page {pagination.pageIndex + 1} of {table.getPageCount()}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</Button>
        <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</Button>
      </div>
    </div>}
  </>;
}
