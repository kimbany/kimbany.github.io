"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Columns3 } from "lucide-react";
import {
  type ColumnDef,
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import * as XLSX from "xlsx";
import { excelSafe } from "@/lib/security/sanitize";
import { Badge, Input } from "@/components/ui/primitives";
import { percent, won } from "@/lib/format";

const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
  filterFns: { includesString: filterFn_includesString },
});

export type Row = Record<string, string | number | null>;
export type ColKind = "text" | "won" | "pct" | "pct0" | "num" | "roas" | "status" | "verdict";
export interface Col {
  key: string;
  label: string;
  kind?: ColKind;
  hidden?: boolean;
}

function render(kind: ColKind | undefined, v: string | number | null, row: Row): React.ReactNode {
  if (v === null || v === undefined || v === "") return <span className="text-muted">-</span>;
  const n = Number(v);
  switch (kind) {
    case "won":
      return won(n);
    case "pct":
      return percent(n, 1);
    case "pct0":
      return percent(n, 0);
    case "num":
      return n.toLocaleString("ko-KR");
    case "roas": {
      const be = Number(row.breakEvenRoas ?? 0);
      const tone = n < 100 ? "bad" : be && n < be ? "warn" : "good";
      return <Badge tone={tone}>{percent(n, 0)}</Badge>;
    }
    case "status":
      return <Badge tone={v === "ON" ? "good" : "neutral"}>{String(v)}</Badge>;
    case "verdict":
      return <span className="text-[12px]">{String(v)}</span>;
    default:
      return String(v);
  }
}

/** 정렬 · 검색 · 컬럼 표시/숨김 · 엑셀 다운로드. 상태는 브라우저에 저장 (tableId 별) */
export function DataTable({ tableId, columns, rows, fileName }: { tableId: string; columns: Col[]; rows: Row[]; fileName: string }) {
  const storeKey = `adi-table-${tableId}`;
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => Object.fromEntries(columns.filter((c) => c.hidden).map((c) => [c.key, false])));
  const [globalFilter, setGlobalFilter] = useState("");
  const [showCols, setShowCols] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(storeKey) ?? "{}");
      /* eslint-disable react-hooks/set-state-in-effect -- 저장된 표 상태 복원 */
      if (s.sorting) setSorting(s.sorting);
      if (s.visibility) setVisibility(s.visibility);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    localStorage.setItem(storeKey, JSON.stringify({ sorting, visibility }));
  }, [storeKey, sorting, visibility]);

  const defs = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        accessorFn: (r: Row) => r[c.key],
        header: c.label,
        sortFn: "alphanumeric",
        cell: (info: { getValue: () => unknown; row: { original: Row } }) => render(c.kind, info.getValue() as string | number | null, info.row.original),
      })),
    [columns],
  );

  const table = useTable({
    features,
    columns: defs,
    data: rows,
    state: { sorting, columnVisibility: visibility, globalFilter },
    onSortingChange: (u) => setSorting((prev) => (typeof u === "function" ? u(prev) : u)),
    onColumnVisibilityChange: (u) => setVisibility((prev) => (typeof u === "function" ? u(prev) : u)),
    onGlobalFilterChange: (u) => setGlobalFilter((prev) => (typeof u === "function" ? u(prev) : u) ?? ""),
    globalFilterFn: "includesString",
  });

  function download() {
    const vis = columns.filter((c) => visibility[c.key] !== false);
    const data = table.getRowModel().rows.map((r) => Object.fromEntries(vis.map((c) => [c.label, excelSafe(r.original[c.key])])));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "data");
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  }

  const colAlign = (key: string) => {
    const k = columns.find((c) => c.key === key)?.kind;
    return k && k !== "text" && k !== "status" && k !== "verdict" ? "right" : "left";
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Input placeholder="검색" value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} className="h-8 w-56 text-[12px]" aria-label="표 검색" />
        <div className="relative">
          <button className="flex h-8 items-center gap-1 rounded-md border border-line px-2 text-[12px]" onClick={() => setShowCols(!showCols)}>
            <Columns3 className="h-3.5 w-3.5" /> 컬럼
          </button>
          {showCols ? (
            <div className="absolute left-0 top-9 z-20 w-48 rounded-md border border-line bg-card p-2 shadow-lg">
              {columns.map((c) => (
                <label key={c.key} className="flex items-center gap-2 py-0.5 text-[12px]">
                  <input type="checkbox" checked={visibility[c.key] !== false} onChange={(e) => setVisibility({ ...visibility, [c.key]: e.target.checked })} />
                  {c.label}
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <button className="ml-auto flex h-8 items-center gap-1 rounded-md border border-line px-2 text-[12px]" onClick={download}>
          <Download className="h-3.5 w-3.5" /> 엑셀 다운로드
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="text-[12px] text-muted">
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id} className="border-b border-line">
                {g.headers.map((h) => {
                  const s = sorting.find((x) => x.id === h.column.id);
                  return (
                    <th key={h.id} className={`whitespace-nowrap px-3 py-2 font-medium ${colAlign(h.column.id) === "right" ? "text-right" : "text-left"}`}>
                      <button className="inline-flex items-center gap-0.5" onClick={h.column.getToggleSortingHandler()}>
                        <table.FlexRender header={h} />
                        {s ? s.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : null}
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                {r.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={`whitespace-nowrap px-3 py-2 ${colAlign(cell.column.id) === "right" ? "text-right" : ""}`}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-6 text-center text-muted">
                  표시할 데이터가 없어요.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
