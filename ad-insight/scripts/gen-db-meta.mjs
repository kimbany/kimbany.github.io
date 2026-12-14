// prisma/schema.prisma → src/lib/db/meta.ts (Firestore 저장 계층이 쓰는 모델 정보)
// 실행: node scripts/gen-db-meta.mjs
import { readFileSync, writeFileSync } from "node:fs";

const src = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
const SCALARS = new Set(["String", "Int", "Float", "Boolean", "DateTime", "Decimal", "BigInt", "Json"]);
const enums = new Set([...src.matchAll(/^enum (\w+) \{/gm)].map((m) => m[1]));
const modelNames = new Set([...src.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]));
const models = {};

for (const m of src.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  const [, name, body] = m;
  const fields = {};
  const uniques = [];
  let idField = null;
  for (const raw of body.split("\n")) {
    const line = raw.replace(/\/\/.*$/, "").trim();
    if (!line) continue;
    const u = line.match(/^@@unique\(\[([^\]]+)\]/);
    if (u) {
      uniques.push(u[1].split(",").map((s) => s.trim()));
      continue;
    }
    if (line.startsWith("@@")) continue;
    const f = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/);
    if (!f) continue;
    const [, fname, type, list, opt, attrs] = f;
    const meta = { type, list: !!list, optional: !!opt };
    if (SCALARS.has(type)) meta.kind = "scalar";
    else if (enums.has(type)) meta.kind = "enum";
    else if (modelNames.has(type)) meta.kind = "relation";
    else throw new Error(`${name}.${fname}: 알 수 없는 타입 ${type}`);
    if (/@id\b/.test(attrs)) idField = fname;
    if (/@unique\b/.test(attrs)) uniques.push([fname]);
    if (/@updatedAt\b/.test(attrs)) meta.updatedAt = true;
    const dec = attrs.match(/@db\.Decimal\(\s*\d+\s*,\s*(\d+)\s*\)/);
    if (dec) meta.scale = Number(dec[1]);
    if (/@db\.Date\b/.test(attrs)) meta.dateOnly = true;
    const d = attrs.match(/@default\(((?:[^()]|\([^()]*\))*)\)/);
    if (d) {
      const v = d[1].trim();
      if (v === "cuid()" || v === "uuid()") meta.default = { fn: "cuid" };
      else if (v === "now()") meta.default = { fn: "now" };
      else if (v === "true" || v === "false") meta.default = { value: v === "true" };
      else if (/^-?\d+(\.\d+)?$/.test(v)) meta.default = { value: type === "Decimal" ? v : Number(v) };
      else if (/^".*"$/.test(v)) meta.default = { value: type === "Json" ? JSON.parse(JSON.parse(v)) : JSON.parse(v) };
      else if (/^\[.*\]$/.test(v)) meta.default = { value: JSON.parse(v) };
      else if (enums.has(type)) meta.default = { value: v };
      else throw new Error(`${name}.${fname}: 처리 못 하는 기본값 ${v}`);
    }
    const r = attrs.match(/@relation\(([^)]*)\)/);
    if (r) {
      const flds = r[1].match(/fields:\s*\[([^\]]+)\]/);
      const refs = r[1].match(/references:\s*\[([^\]]+)\]/);
      if (flds) meta.fields = flds[1].split(",").map((s) => s.trim());
      if (refs) meta.references = refs[1].split(",").map((s) => s.trim());
    }
    fields[fname] = meta;
  }
  if (!idField) throw new Error(`${name}: @id 없음`);
  models[name] = { name, idField, fields, uniques };
}

const out = `// 자동 생성 파일 — 직접 고치지 마세요. 원본: prisma/schema.prisma, 생성: node scripts/gen-db-meta.mjs
export interface FieldMeta {
  kind: "scalar" | "enum" | "relation";
  type: string;
  list: boolean;
  optional: boolean;
  updatedAt?: boolean;
  /** Decimal 소수 자리수 (@db.Decimal(p, s)) */
  scale?: number;
  /** @db.Date — 날짜만 (UTC 자정) */
  dateOnly?: boolean;
  default?: { fn?: "cuid" | "now"; value?: unknown };
  fields?: string[];
  references?: string[];
}
export interface ModelMeta {
  name: string;
  idField: string;
  fields: Record<string, FieldMeta>;
  uniques: string[][];
}
export const MODELS: Record<string, ModelMeta> = ${JSON.stringify(models, null, 2)};
`;
writeFileSync(new URL("../src/lib/db/meta.ts", import.meta.url), out);
console.log(`모델 ${Object.keys(models).length}개`);
