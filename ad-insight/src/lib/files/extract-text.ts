import "server-only";
import iconv from "iconv-lite";
import { parse } from "node-html-parser";
import * as XLSX from "xlsx";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** UTF-8 로 읽어 깨지면 CP949(EUC-KR)로 다시 읽는다 */
export function decodeText(buf: Buffer): { text: string; encoding: "utf-8" | "cp949" } {
  const utf = buf.toString("utf8");
  if (!utf.includes("�")) return { text: utf.replace(/^﻿/, ""), encoding: "utf-8" };
  return { text: iconv.decode(buf, "cp949"), encoding: "cp949" };
}

/**
 * HTML 에서 텍스트와 표만 뽑는다. script · style · iframe 등은 버리고 아무것도 실행하지 않는다.
 */
export function htmlToText(html: string): string {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  root.querySelectorAll("script,style,noscript,iframe,object,embed,link,meta").forEach((n) => n.remove());
  const tables = root.querySelectorAll("table").map((t) =>
    t
      .querySelectorAll("tr")
      .map((tr) => tr.querySelectorAll("th,td").map((c) => c.text.trim().replace(/\s+/g, " ")).join(" | "))
      .join("\n"),
  );
  root.querySelectorAll("table").forEach((n) => n.remove());
  const text = root.text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return [text, ...tables.map((t, i) => `[표 ${i + 1}]\n${t}`)].join("\n\n");
}

export function sheetToText(buf: Buffer): string {
  const wb = XLSX.read(buf, { type: "buffer", cellFormula: false, cellHTML: false });
  return wb.SheetNames.map((n) => `[시트: ${n}]\n${XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: " | " })}`).join("\n\n");
}

export type ExtractResult = { ok: true; text: string; inputType: string } | { ok: false; error: string };

/** 대행사 보고서 파일 → 텍스트 */
export function extractReportText(fileName: string, buf: Buffer): ExtractResult {
  if (buf.length > MAX_UPLOAD_BYTES) return { ok: false, error: "파일이 10MB 를 넘어요." };
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (ext === "txt" || ext === "md") return { ok: true, text: decodeText(buf).text, inputType: "TEXT" };
  if (ext === "html" || ext === "htm") return { ok: true, text: htmlToText(decodeText(buf).text), inputType: "HTML" };
  if (ext === "csv") return { ok: true, text: decodeText(buf).text, inputType: "CSV" };
  if (ext === "xlsx" || ext === "xls") return { ok: true, text: sheetToText(buf), inputType: "XLSX" };
  if (ext === "pdf" || ["png", "jpg", "jpeg", "webp"].includes(ext))
    return {
      ok: false,
      error: "PDF · 이미지는 아직 글자를 자동으로 읽지 못해요. 보고서 내용을 복사해서 '텍스트 붙여넣기' 칸에 넣어 주세요. (AI 키를 연결하면 이미지 읽기를 추가할 예정이에요)",
    };
  return { ok: false, error: "지원하지 않는 파일 형식이에요. (txt, html, csv, xlsx)" };
}
