/**
 * 업로드 표 파싱 · 검증 (순수 함수). 숫자는 문자열 그대로 넘겨 Decimal 로 저장한다.
 * 잘못된 행은 버리지 않고 errors 로 돌려준다 (어느 행이 왜 안 됐는지 보여 주기 위해).
 */
import { type FieldDef, type ReportTypeDef } from "./report-types";

export type Row = Record<string, string>;
export interface ParsedRow {
  rowNo: number;
  values: Record<string, string>;
}
export interface ParseResult {
  rows: ParsedRow[];
  errors: { rowNo: number; message: string }[];
  periodStart: string | null;
  periodEnd: string | null;
  /** 합계 · 소계 행 등 건너뛴 행 */
  skipped: number;
}

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 칸 이름 자동 연결. 별칭 순서가 우선순위 (예: '구매완료 전환'이 '총 전환'보다 먼저). 완전 일치 → 포함 순 */
export function autoMap(headers: string[], def: ReportTypeDef): Record<string, string> {
  const map: Record<string, string> = {};
  const used = () => Object.values(map);
  for (const f of def.fields) {
    let hit: string | undefined;
    for (const a of f.aliases) {
      hit = headers.find((h) => norm(a) === norm(h) && !used().includes(h));
      if (hit) break;
    }
    if (!hit) {
      for (const a of f.aliases) {
        hit = headers.find((h) => norm(h).includes(norm(a)) && !used().includes(h));
        if (hit) break;
      }
    }
    if (hit) map[f.key] = hit;
  }
  return map;
}

/** 2026.12.07 · 2026-12-07 · 20261207 · 2026/12/07(월) · 엑셀 날짜 숫자 */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Math.floor(Number(s));
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400_000);
    return d.toISOString().slice(0, 10);
  }
  const m = s.match(/^(\d{4})[.\-/년\s]*(\d{1,2})[.\-/월\s]*(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** "1,234원" · "12.5%" · "-" → 숫자 문자열. 비었으면 "" */
export function parseNumber(raw: string): string | null {
  const s = raw.trim().replace(/[,원₩\s]/g, "").replace(/%$/, "");
  if (s === "" || s === "-") return "";
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null;
}

/** "2026-11-18" → "2026-11-18", "2026-11-18~2026-12-17" → "2026-11-18~2026-12-17" (시작 ≤ 끝) */
export function parsePeriod(raw: string): string | null {
  const parts = raw.split("~").map((x) => x.trim());
  if (parts.length > 2) return null;
  const ds = parts.map(parseDate);
  if (ds.some((d) => !d)) return null;
  if (ds.length === 1 || ds[0] === ds[1]) return ds[0];
  return ds[0]! <= ds[1]! ? `${ds[0]}~${ds[1]}` : null;
}

function convert(f: FieldDef, raw: string): { ok: true; v: string } | { ok: false; msg: string } {
  if (f.type === "period") {
    const d = parsePeriod(raw);
    return d ? { ok: true, v: d } : { ok: false, msg: `${f.label} '${raw}'을(를) 날짜나 기간으로 읽을 수 없어요` };
  }
  if (f.type === "date") {
    const d = parseDate(raw);
    return d ? { ok: true, v: d } : { ok: false, msg: `${f.label} '${raw}'을(를) 날짜로 읽을 수 없어요` };
  }
  if (f.type === "text") return { ok: true, v: raw.trim() };
  const n = parseNumber(raw);
  if (n === null) return { ok: false, msg: `${f.label} '${raw}'은(는) 숫자가 아니에요` };
  if (n !== "" && (f.type === "int" || f.type === "money") && Number(n) < 0 && f.key !== "refundAmount") return { ok: false, msg: `${f.label}이(가) 음수예요` };
  if (n !== "" && f.type === "int" && !/^-?\d+$/.test(n)) return { ok: false, msg: `${f.label}은(는) 정수여야 해요` };
  return { ok: true, v: n };
}

const TOTAL_ROW = /^(합계|총계|소계|total|전체)$/i;

export function parseRows(rows: Row[], def: ReportTypeDef, mapping: Record<string, string>): ParseResult {
  const out: ParsedRow[] = [];
  const errors: ParseResult["errors"] = [];
  let skipped = 0;
  for (const f of def.fields) if (f.required && !mapping[f.key]) errors.push({ rowNo: 0, message: `필수 칸 '${f.label}'이(가) 연결되지 않았어요` });
  if (!def.fields.some((f) => f.key !== "date" && f.key !== "campaign" && mapping[f.key]))
    errors.push({ rowNo: 0, message: "날짜 말고 숫자 칸을 하나 이상 연결해 주세요" });
  if (errors.length) return { rows: [], errors, periodStart: null, periodEnd: null, skipped };

  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const rowNo = i + 2; // 1행은 제목줄
    const cells = Object.values(r).map((v) => String(v ?? "").trim());
    if (cells.every((c) => c === "")) return;
    if (!def.keepTotalRows && cells.some((c) => TOTAL_ROW.test(c))) {
      skipped++;
      return;
    }
    const values: Record<string, string> = {};
    for (const f of def.fields) {
      const col = mapping[f.key];
      if (!col) continue;
      const raw = String(r[col] ?? "").trim();
      if (raw === "") {
        if (f.required) {
          errors.push({ rowNo, message: `${f.label}이(가) 비어 있어요` });
          return;
        }
        continue;
      }
      const c = convert(f, raw);
      if (!c.ok) {
        errors.push({ rowNo, message: c.msg });
        return;
      }
      if (c.v !== "") values[f.key] = c.v;
    }
    const keyFields = def.keyFields ?? ["date", "campaign"];
    const key = keyFields.map((k) => values[k] ?? "").join("|");
    if (seen.has(key)) {
      const what = def.keyFields ? "날짜 · 경로" : `날짜${values.campaign ? " · 캠페인" : ""}`;
      errors.push({ rowNo, message: `같은 ${what} 행이 두 번 있어요 (${key.split("|").filter(Boolean).join(" ")})` });
      return;
    }
    seen.add(key);
    out.push({ rowNo, values });
  });
  const dates = out.flatMap((r) => r.values.date.split("~")).sort();
  return { rows: out, errors, periodStart: dates[0] ?? null, periodEnd: dates.at(-1) ?? null, skipped };
}

const PATH_COL = /^경로/;
const RANGE_DATE = /~/;

/**
 * 스마트스토어 '유입 경로별' 파일 정리. 날짜마다 '전체' 줄(모든 경로 합) 하나와 경로별 줄이 여러 개 있다.
 * 일별 매출에는 '전체' 줄만 쓴다. 경로별 줄과 기간 합계 줄(날짜에 '~')은 빈 줄로 바꿔 건너뛴다
 * (줄 번호가 원본과 같게 남도록 지우지 않는다). 경로 칸은 빼서 '전체' 글자가 합계 줄로 오해받지 않게 한다.
 * 경로 칸이 없는 파일이면 null.
 */
export function pickChannelTotals(
  headers: string[],
  rows: Row[],
): { headers: string[]; rows: Row[]; channelRows: number; rangeRows: number; dailyRows: number } | null {
  const pathCols = headers.filter((h) => PATH_COL.test(h.trim()));
  if (!pathCols.length) return null;
  const dateCol = headers.find((h) => /날짜|일자|기간/.test(h));
  let channelRows = 0;
  let rangeRows = 0;
  let dailyRows = 0;
  const out = rows.map((r) => {
    const isTotal = pathCols.every((c) => String(r[c] ?? "").trim() === "전체");
    const isRange = dateCol ? RANGE_DATE.test(String(r[dateCol] ?? "")) : false;
    if (!isTotal) {
      if (Object.values(r).some((v) => String(v ?? "").trim() !== "")) channelRows++;
      return {} as Row;
    }
    if (isRange) {
      rangeRows++;
      return {} as Row;
    }
    dailyRows++;
    return Object.fromEntries(Object.entries(r).filter(([k]) => !pathCols.includes(k)));
  });
  return { headers: headers.filter((h) => !pathCols.includes(h)), rows: out, channelRows, rangeRows, dailyRows };
}

/** 고른 보고서 종류가 파일 내용과 맞지 않아 보이면 쉬운 말로 알려 준다 (예: 광고 보고서를 매출로 올리려 할 때) */
export function typeMismatch(headers: string[], defKey: string): string | null {
  const hasCampaign = headers.some((h) => h.includes("캠페인"));
  const looksGfa = headers.some((h) => /CPM|구매완료 수|광고수익률/.test(h));
  const store = defKey === "STORE_DAILY" || defKey === "STORE_CHANNEL";
  if (defKey === "STORE_CHANNEL" && !headers.some((h) => PATH_COL.test(h.trim())))
    return "이 파일에는 '경로' 칸이 없어 유입 경로별 파일이 아닌 것 같아요. 날짜별 방문수 · 매출 파일이면 종류를 '스마트스토어 일별 매출'로 바꿔 주세요.";
  if (store && hasCampaign)
    return "이 파일에는 '캠페인' 칸이 있어 광고 보고서로 보여요. 매출로 저장하면 광고 숫자가 가게 매출로 잘못 들어가요. 종류를 '검색광고' 또는 'GFA 캠페인 일별 보고서'로 바꿔 주세요.";
  if (!store && !hasCampaign)
    return "이 파일에는 '캠페인' 칸이 없어 광고 보고서가 아닌 것 같아요. 스마트스토어 매출 파일이면 종류를 '스마트스토어 일별 매출'로 바꿔 주세요.";
  if (defKey === "SA_CAMPAIGN_DAILY" && looksGfa)
    return "이 파일은 GFA(디스플레이 · ADVoost) 리포트로 보여요. 종류를 'GFA 캠페인 일별 보고서'로 바꿔 주세요.";
  return null;
}
