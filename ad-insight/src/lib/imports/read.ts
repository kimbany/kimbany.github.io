import "server-only";
import * as XLSX from "xlsx";
import { decodeText, MAX_UPLOAD_BYTES } from "@/lib/files/extract-text";
import type { Row } from "./parse";

/** CSV · XLSX → 행 목록 (첫 시트, 첫 줄은 제목). 수식은 값으로만 읽는다. */
export function readTable(fileName: string, buf: Buffer): { ok: true; headers: string[]; rows: Row[]; encoding: string } | { ok: false; error: string } {
  if (buf.length > MAX_UPLOAD_BYTES) return { ok: false, error: "파일이 너무 커요 (최대 10MB)" };
  const ext = fileName.toLowerCase().split(".").pop();
  let wb: XLSX.WorkBook;
  let encoding = "binary";
  try {
    if (ext === "csv" || ext === "tsv" || ext === "txt") {
      const d = decodeText(buf);
      encoding = d.encoding;
      wb = XLSX.read(d.text, { type: "string", FS: ext === "tsv" ? "\t" : undefined, raw: true });
    } else if (ext === "xlsx" || ext === "xls") {
      wb = XLSX.read(buf, { type: "buffer", cellFormula: false, cellHTML: false, cellDates: false });
    } else {
      return { ok: false, error: "CSV 또는 엑셀(xlsx) 파일만 올릴 수 있어요" };
    }
  } catch {
    return { ok: false, error: "파일을 읽지 못했어요. 엑셀에서 다시 저장해 올려 주세요." };
  }
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return { ok: false, error: "시트가 비어 있어요" };
  const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "" });
  // 제목 줄 찾기: 비어 있지 않은 칸이 가장 많은 처음 10줄 중 첫 줄
  const top = matrix.slice(0, 10);
  const hi = top.reduce((best, r, i) => (r.filter((c) => String(c).trim()).length > top[best].filter((c) => String(c).trim()).length ? i : best), 0);
  const headers = (matrix[hi] ?? []).map((h, i) => String(h).trim() || `칸${i + 1}`);
  const rows = matrix.slice(hi + 1).map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? "")])));
  if (!rows.length) return { ok: false, error: "내용이 없는 파일이에요" };
  return { ok: true, headers, rows, encoding };
}
