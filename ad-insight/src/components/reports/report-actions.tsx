"use client";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/primitives";
import { excelSafe } from "@/lib/security/sanitize";

/** 인쇄(PDF 저장) · 엑셀 · HTML 내려받기. 외부로 보내지 않는다. */
export function ReportActions({ title, rows }: { title: string; rows: (string | number)[][] }) {
  function excel() {
    const ws = XLSX.utils.aoa_to_sheet(rows.map((r) => r.map((c) => excelSafe(c) as string | number)));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "보고서");
    XLSX.writeFile(wb, `${title}.xlsx`);
  }
  function html() {
    const el = document.getElementById("report");
    if (!el) return;
    const css = `body{font-family:Pretendard,system-ui,sans-serif;max-width:900px;margin:24px auto;color:#17191c;font-size:14px;line-height:1.6}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e8eaed;padding:6px 8px;text-align:left}.num{text-align:right;font-variant-numeric:tabular-nums}button,form{display:none}`;
    const doc = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, "")}</title><style>${css}</style></head><body>${el.innerHTML}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    a.download = `${title}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className="flex gap-2 print:hidden">
      <Button size="sm" onClick={() => window.print()}>인쇄 · PDF</Button>
      <Button size="sm" onClick={excel}>엑셀</Button>
      <Button size="sm" onClick={html}>HTML</Button>
    </div>
  );
}
