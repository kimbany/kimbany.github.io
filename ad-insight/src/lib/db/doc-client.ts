/**
 * Prisma 와 같은 모양으로 쓰는 문서 저장소 클라이언트.
 *
 * 앱 코드는 원래 Prisma(PostgreSQL)로 쓰였고, 무료로 운영하기 위해 저장소를 Firestore 로 바꿨다.
 * 앱 코드를 그대로 두기 위해 이 앱이 쓰는 Prisma 기능만 같은 모양으로 구현한다:
 *   findMany · findFirst · findUnique · count · aggregate · create · update · updateMany · upsert · delete · deleteMany,
 *   where(같음 · in · notIn · not · 크기 비교 · contains · startsWith · AND/OR/NOT · 관계 조건), orderBy, take, skip, select, include.
 * 지원하지 않는 기능을 쓰면 조용히 틀리지 않고 오류를 낸다.
 *
 * 저장 형태: Decimal → 문자열(정확한 값, 스키마 소수 자리로 반올림), BigInt → 숫자, Json → JSON 문자열, 날짜 → Date.
 * 주의: $transaction 은 원자적이지 않다 (각 쓰기를 순서대로 실행).
 */
import { randomBytes } from "node:crypto";
import Decimal from "decimal.js";
import { type FieldMeta, MODELS, type ModelMeta } from "./meta";
import { type Doc, IndexNeededError, type PushFilter, type Store } from "./store";

type Row = Record<string, unknown>;
type Args = Record<string, unknown>;

export class DbError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

let counter = 0;
/** cuid 와 비슷한 짧은 고유 id (소문자 · 숫자) */
export function newId() {
  counter = (counter + 1) % 1679616;
  return `c${Date.now().toString(36)}${counter.toString(36).padStart(4, "0")}${randomBytes(8).toString("hex").slice(0, 12)}`;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !(v instanceof Date) && !Array.isArray(v) && !Decimal.isDecimal(v) && Object.getPrototypeOf(v) === Object.prototype;

const FILTER_KEYS = new Set(["equals", "in", "notIn", "not", "lt", "lte", "gt", "gte", "contains", "startsWith", "endsWith", "mode", "has", "hasSome", "hasEvery", "isEmpty"]);
const isFilter = (v: unknown): v is Record<string, unknown> => isPlainObject(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => FILTER_KEYS.has(k));

const PUSHABLE = new Set(["String", "Int", "Float", "Boolean", "DateTime"]);

// ───────── 값 변환 ─────────

function toDecimalString(v: unknown, f: FieldMeta): string {
  const d = new Decimal(Decimal.isDecimal(v) ? (v as Decimal).toString() : String(v));
  return f.scale !== undefined ? d.toDecimalPlaces(f.scale, Decimal.ROUND_HALF_UP).toString() : d.toString();
}

function toDate(v: unknown, f: FieldMeta): Date {
  const d = v instanceof Date ? new Date(v.getTime()) : new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new DbError(`잘못된 날짜: ${String(v)}`, "INVALID_DATE");
  return f.dateOnly ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) : d;
}

/** 앱 값 → 저장 값 */
export function encodeValue(v: unknown, f: FieldMeta): unknown {
  if (v === null || v === undefined) return null;
  if (f.list) return (v as unknown[]).map((x) => encodeValue(x, { ...f, list: false }));
  switch (f.type) {
    case "Decimal":
      return toDecimalString(v, f);
    case "BigInt":
      return Number(typeof v === "bigint" ? v : BigInt(String(v)));
    case "Int":
      return Math.trunc(Number(v));
    case "Float":
      return Number(v);
    case "DateTime":
      return toDate(v, f);
    case "Json":
      return JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : Decimal.isDecimal(x) ? x.toString() : x));
    case "Boolean":
      return Boolean(v);
    default:
      return v;
  }
}

/** 저장 값 → 앱 값 (Prisma 가 돌려주는 모양) */
export function decodeValue(v: unknown, f: FieldMeta): unknown {
  if (v === null || v === undefined) return f.list ? [] : null;
  if (f.list) return (v as unknown[]).map((x) => decodeValue(x, { ...f, list: false }));
  switch (f.type) {
    case "Decimal":
      return new Decimal(String(v));
    case "BigInt":
      return BigInt(Math.trunc(Number(v)));
    case "DateTime":
      return v instanceof Date ? v : new Date(String(v));
    case "Json":
      return typeof v === "string" ? JSON.parse(v) : v;
    default:
      return v;
  }
}

/** 비교용 값 (Date → ms, Decimal → Decimal, BigInt → Decimal) */
function cmpVal(v: unknown): unknown {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "bigint") return new Decimal(v.toString());
  return v;
}
function compare(a: unknown, b: unknown): number {
  const x = cmpVal(a);
  const y = cmpVal(b);
  if (Decimal.isDecimal(x) || Decimal.isDecimal(y)) {
    const dx = new Decimal(String(x));
    return dx.comparedTo(new Decimal(String(y)));
  }
  if (typeof x === "string" && typeof y === "string") return x < y ? -1 : x > y ? 1 : 0;
  return (x as number) < (y as number) ? -1 : (x as number) > (y as number) ? 1 : 0;
}
function equals(a: unknown, b: unknown): boolean {
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (a instanceof Date || b instanceof Date || Decimal.isDecimal(a) || Decimal.isDecimal(b) || typeof a === "bigint" || typeof b === "bigint") {
    try {
      return compare(a, b) === 0;
    } catch {
      return false;
    }
  }
  return a === b;
}

// ───────── 클라이언트 ─────────

export class DocClient {
  readonly models = MODELS;
  constructor(public store: Store) {
    return new Proxy(this, {
      get(target, prop, recv) {
        if (typeof prop === "string" && !(prop in target)) {
          const name = prop.charAt(0).toUpperCase() + prop.slice(1);
          if (MODELS[name]) return target.delegate(name);
        }
        return Reflect.get(target, prop, recv);
      },
    });
  }

  private delegates = new Map<string, Delegate>();
  delegate(name: string) {
    if (!this.delegates.has(name)) this.delegates.set(name, new Delegate(this, MODELS[name]));
    return this.delegates.get(name)!;
  }

  async $transaction(arg: unknown) {
    if (Array.isArray(arg)) {
      const out = [];
      for (const p of arg) out.push(await p);
      return out;
    }
    if (typeof arg === "function") return arg(this);
    throw new DbError("지원하지 않는 $transaction 사용", "UNSUPPORTED");
  }
  async $disconnect() {}
  async $connect() {}
  $queryRaw(): never {
    throw new DbError("$queryRaw 는 Firestore 에서 지원하지 않아요", "UNSUPPORTED");
  }
  $executeRaw(): never {
    throw new DbError("$executeRaw 는 Firestore 에서 지원하지 않아요", "UNSUPPORTED");
  }
}

class Delegate {
  constructor(
    private client: DocClient,
    private m: ModelMeta,
  ) {}

  private get store() {
    return this.client.store;
  }
  private field(name: string): FieldMeta {
    const f = this.m.fields[name];
    if (!f) throw new DbError(`${this.m.name} 에 ${name} 칸이 없어요`, "UNKNOWN_FIELD");
    return f;
  }

  // ── 읽기 ──

  decode(doc: Doc): Row {
    const row: Row = {};
    for (const [k, f] of Object.entries(this.m.fields)) if (f.kind !== "relation") row[k] = decodeValue(doc[k], f);
    return row;
  }

  /** where 최상위의 단순 조건을 저장소 질의로 넘겨 읽는 양을 줄인다 */
  private pushdown(where: Args | undefined): PushFilter[] | "EMPTY" {
    const out: PushFilter[] = [];
    if (!where) return out;
    let inUsed = false;
    let rangeField: string | null = null;
    for (const [k, cond] of Object.entries(where)) {
      const f = this.m.fields[k];
      if (!f || f.kind === "relation" || f.list || cond === undefined) continue;
      if (f.kind !== "enum" && !PUSHABLE.has(f.type)) continue;
      const enc = (v: unknown) => encodeValue(v, f);
      if (cond === null || !isPlainObject(cond)) {
        out.push({ field: k, op: "==", value: enc(cond) });
        continue;
      }
      if (!isFilter(cond)) continue;
      if (cond.equals !== undefined) out.push({ field: k, op: "==", value: enc(cond.equals) });
      if (Array.isArray(cond.in)) {
        if (cond.in.length === 0) return "EMPTY";
        if (!inUsed && cond.in.length <= 30) {
          inUsed = true;
          out.push({ field: k, op: "in", value: cond.in.map(enc) });
        }
      }
      for (const [op, fsOp] of [
        ["gt", ">"],
        ["gte", ">="],
        ["lt", "<"],
        ["lte", "<="],
      ] as const) {
        if (cond[op] !== undefined && cond[op] !== null && (rangeField === null || rangeField === k)) {
          rangeField = k;
          out.push({ field: k, op: fsOp, value: enc(cond[op]) });
        }
      }
    }
    return out;
  }

  private async load(where: Args | undefined): Promise<Row[]> {
    const idCond = where?.[this.m.idField];
    if (typeof idCond === "string") {
      const d = await this.store.get(this.m.name, idCond);
      return d ? [this.decode(d)] : [];
    }
    const push = this.pushdown(where);
    if (push === "EMPTY") return [];
    let docs: Doc[];
    try {
      docs = await this.store.query(this.m.name, push);
    } catch (e) {
      if (!(e instanceof IndexNeededError)) throw e;
      // 색인이 없으면 같음 조건만으로 다시, 그래도 안 되면 전체를 읽는다 (결과는 아래에서 다시 거른다)
      const eqOnly = push.filter((p) => p.op === "==");
      try {
        docs = await this.store.query(this.m.name, eqOnly);
      } catch (e2) {
        if (!(e2 instanceof IndexNeededError)) throw e2;
        docs = await this.store.query(this.m.name, []);
      }
    }
    return docs.map((d) => this.decode(d));
  }

  async matches(row: Row, where: Args | undefined): Promise<boolean> {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === "AND") {
        const list = Array.isArray(cond) ? cond : [cond];
        for (const w of list) if (!(await this.matches(row, w as Args))) return false;
        continue;
      }
      if (k === "OR") {
        let any = false;
        for (const w of cond as Args[]) if (await this.matches(row, w)) any = true;
        if (!any) return false;
        continue;
      }
      if (k === "NOT") {
        const list = Array.isArray(cond) ? cond : [cond];
        for (const w of list) if (await this.matches(row, w as Args)) return false;
        continue;
      }
      const f = this.field(k);
      if (f.kind === "relation") {
        if (!(await this.matchRelation(row, k, f, cond))) return false;
        continue;
      }
      if (!matchScalar(row[k], cond, f)) return false;
    }
    return true;
  }

  private async matchRelation(row: Row, name: string, f: FieldMeta, cond: unknown): Promise<boolean> {
    const other = this.client.delegate(f.type);
    if (f.list) {
      const c = cond as Args;
      const rel = (await this.related(row, name, {})) as Row[];
      if (c.some !== undefined) {
        let ok = false;
        for (const r of rel) if (await other.matches(r, c.some as Args)) ok = true;
        if (!ok) return false;
      }
      if (c.every !== undefined) for (const r of rel) if (!(await other.matches(r, c.every as Args))) return false;
      if (c.none !== undefined) for (const r of rel) if (await other.matches(r, c.none as Args)) return false;
      return true;
    }
    const rel = (await this.related(row, name, {})) as Row | null;
    if (cond === null) return rel === null;
    const c = cond as Args;
    if ("is" in c || "isNot" in c) {
      if (c.is !== undefined) {
        if (c.is === null ? rel !== null : !rel || !(await other.matches(rel, c.is as Args))) return false;
      }
      if (c.isNot !== undefined) {
        if (c.isNot === null ? rel === null : !!rel && (await other.matches(rel, c.isNot as Args))) return false;
      }
      return true;
    }
    return !!rel && other.matches(rel, c);
  }

  /** 관계 칸 불러오기 */
  async related(row: Row, name: string, args: Args): Promise<Row | Row[] | null> {
    const f = this.field(name);
    const other = this.client.delegate(f.type);
    if (f.fields && f.references) {
      // 이 모델이 외래키를 가진 쪽 (to-one)
      const where: Args = {};
      f.fields.forEach((fk, i) => (where[f.references![i]] = row[fk]));
      if (f.fields.some((fk) => row[fk] === null || row[fk] === undefined)) return null;
      const found = await other.findFirst({ where, select: args.select, include: args.include });
      return (found as Row) ?? null;
    }
    // 반대편이 외래키를 가진 쪽
    const back = Object.entries(other.m.fields).find(([, of]) => of.kind === "relation" && of.type === this.m.name && of.fields);
    if (!back) throw new DbError(`${this.m.name}.${name} 관계를 찾지 못했어요`, "RELATION");
    const [, bf] = back;
    const where: Args = {};
    bf.fields!.forEach((fk, i) => (where[fk] = row[bf.references![i]]));
    const merged = args.where ? { AND: [where, args.where] } : where;
    if (f.list) return other.findMany({ ...args, where: merged }) as Promise<Row[]>;
    return ((await other.findFirst({ where: merged, select: args.select, include: args.include })) as Row) ?? null;
  }

  private sort(rows: Row[], orderBy: unknown) {
    if (!orderBy) return rows;
    const list = (Array.isArray(orderBy) ? orderBy : [orderBy]) as Record<string, unknown>[];
    const keys = list.flatMap((o) => Object.entries(o)).map(([k, dir]) => {
      const f = this.field(k);
      if (f.kind === "relation" || typeof dir !== "string") throw new DbError(`정렬 방식 미지원: ${k}`, "UNSUPPORTED");
      return { k, desc: dir === "desc" };
    });
    return [...rows].sort((a, b) => {
      for (const { k, desc } of keys) {
        const x = a[k];
        const y = b[k];
        // PostgreSQL 기본: 오름차순은 null 이 뒤, 내림차순은 null 이 앞
        if ((x === null) !== (y === null)) return (x === null ? 1 : -1) * (desc ? -1 : 1);
        if (x === null) continue;
        const c = compare(x, y);
        if (c !== 0) return desc ? -c : c;
      }
      return 0;
    });
  }

  private async project(row: Row, args: Args): Promise<Row> {
    const select = args.select as Record<string, unknown> | undefined;
    const include = args.include as Record<string, unknown> | undefined;
    if (select && include) throw new DbError("select 와 include 를 같이 쓸 수 없어요", "UNSUPPORTED");
    const out: Row = {};
    if (select) {
      for (const [k, v] of Object.entries(select)) {
        if (!v) continue;
        if (k === "_count") throw new DbError("_count 선택 미지원", "UNSUPPORTED");
        const f = this.field(k);
        out[k] = f.kind === "relation" ? await this.related(row, k, v === true ? {} : (v as Args)) : row[k];
      }
      return out;
    }
    Object.assign(out, row);
    if (include) {
      for (const [k, v] of Object.entries(include)) {
        if (!v) continue;
        if (k === "_count") throw new DbError("_count 미지원", "UNSUPPORTED");
        out[k] = await this.related(row, k, v === true ? {} : (v as Args));
      }
    }
    return out;
  }

  private async filtered(args: Args = {}): Promise<Row[]> {
    const where = args.where as Args | undefined;
    const rows = await this.load(where);
    const kept: Row[] = [];
    for (const r of rows) if (await this.matches(r, where)) kept.push(r);
    let sorted = this.sort(kept, args.orderBy);
    if (args.distinct) throw new DbError("distinct 미지원", "UNSUPPORTED");
    const skip = (args.skip as number) ?? 0;
    const take = args.take as number | undefined;
    if (take !== undefined && take < 0) throw new DbError("음수 take 미지원", "UNSUPPORTED");
    sorted = sorted.slice(skip, take !== undefined ? skip + take : undefined);
    return sorted;
  }

  async findMany(args: Args = {}) {
    const rows = await this.filtered(args);
    return Promise.all(rows.map((r) => this.project(r, args)));
  }
  async findFirst(args: Args = {}) {
    const [r] = await this.findMany({ ...args, take: 1 });
    return r ?? null;
  }
  /** where 의 복합 고유키({a_b: {a, b}})를 평범한 조건으로 */
  private uniqueWhere(where: Args): Args {
    const out: Args = {};
    for (const [k, v] of Object.entries(where ?? {})) {
      if (this.m.fields[k] || ["AND", "OR", "NOT"].includes(k)) out[k] = v;
      else if (this.m.uniques.some((u) => u.length > 1 && u.join("_") === k) && isPlainObject(v)) Object.assign(out, v);
      else throw new DbError(`${this.m.name}: 알 수 없는 조건 ${k}`, "UNKNOWN_FIELD");
    }
    return out;
  }
  async findUnique(args: Args) {
    return this.findFirst({ ...args, where: this.uniqueWhere(args.where as Args) });
  }
  async findUniqueOrThrow(args: Args) {
    const r = await this.findUnique(args);
    if (!r) throw new DbError(`${this.m.name} 를 찾을 수 없어요`, "P2025");
    return r;
  }
  async findFirstOrThrow(args: Args) {
    const r = await this.findFirst(args);
    if (!r) throw new DbError(`${this.m.name} 를 찾을 수 없어요`, "P2025");
    return r;
  }
  async count(args: Args = {}) {
    return (await this.filtered({ where: args.where })).length;
  }
  async aggregate(args: Args) {
    const rows = await this.filtered({ where: args.where, orderBy: args.orderBy, take: args.take, skip: args.skip });
    const out: Row = {};
    if (args._count) {
      out._count = args._count === true ? rows.length : Object.fromEntries(Object.keys(args._count as Args).map((k) => [k, k === "_all" ? rows.length : rows.filter((r) => r[k] !== null).length]));
    }
    const fold = (key: string, fn: (vals: unknown[], f: FieldMeta) => unknown) => {
      const spec = args[key] as Record<string, boolean> | undefined;
      if (!spec) return;
      out[key] = Object.fromEntries(
        Object.keys(spec).map((k) => {
          const f = this.field(k);
          const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
          return [k, vals.length ? fn(vals, f) : null];
        }),
      );
    };
    const dsum = (vals: unknown[]) => vals.reduce<Decimal>((a, v) => a.plus(new Decimal(String(v))), new Decimal(0));
    fold("_sum", (vals, f) => (f.type === "Decimal" ? dsum(vals) : f.type === "BigInt" ? BigInt(dsum(vals).toFixed(0)) : dsum(vals).toNumber()));
    fold("_avg", (vals, f) => (f.type === "Decimal" ? dsum(vals).div(vals.length) : dsum(vals).div(vals.length).toNumber()));
    fold("_min", (vals) => vals.reduce((a, b) => (compare(a, b) <= 0 ? a : b)));
    fold("_max", (vals) => vals.reduce((a, b) => (compare(a, b) >= 0 ? a : b)));
    return out;
  }

  // ── 쓰기 ──

  private applyData(base: Doc, data: Args, isCreate: boolean): Doc {
    const doc: Doc = { ...base };
    const now = new Date();
    for (const [k, raw] of Object.entries(data)) {
      if (raw === undefined) continue;
      const f = this.field(k);
      if (f.kind === "relation") {
        const r = raw as Args;
        if (r && isPlainObject(r) && "connect" in r && f.fields && f.references && Object.keys(r).length === 1) {
          const c = r.connect as Args;
          f.fields.forEach((fk, i) => (doc[fk] = encodeValue(c[f.references![i]], this.field(fk))));
          continue;
        }
        throw new DbError(`${this.m.name}.${k}: 중첩 쓰기 미지원`, "UNSUPPORTED");
      }
      let v: unknown = raw;
      if (isPlainObject(v) && f.type !== "Json") {
        const ops = v;
        const cur = decodeValue(base[k], f);
        if ("set" in ops) v = ops.set;
        else if ("increment" in ops || "decrement" in ops || "multiply" in ops || "divide" in ops) {
          if (f.type === "Decimal") {
            let d = new Decimal(String(cur ?? 0));
            if (ops.increment !== undefined) d = d.plus(String(ops.increment));
            if (ops.decrement !== undefined) d = d.minus(String(ops.decrement));
            if (ops.multiply !== undefined) d = d.times(String(ops.multiply));
            if (ops.divide !== undefined) d = d.div(String(ops.divide));
            v = d;
          } else {
            let n = Number(cur ?? 0);
            if (ops.increment !== undefined) n += Number(ops.increment);
            if (ops.decrement !== undefined) n -= Number(ops.decrement);
            if (ops.multiply !== undefined) n *= Number(ops.multiply);
            if (ops.divide !== undefined) n /= Number(ops.divide);
            v = f.type === "BigInt" ? BigInt(Math.trunc(n)) : n;
          }
        } else if ("push" in ops && f.list) {
          v = [...((cur as unknown[]) ?? []), ...(Array.isArray(ops.push) ? ops.push : [ops.push])];
        } else throw new DbError(`${this.m.name}.${k}: 알 수 없는 쓰기 방식`, "UNSUPPORTED");
      }
      if (v === null && !f.optional && f.type !== "Json") throw new DbError(`${this.m.name}.${k} 은(는) 비울 수 없어요`, "NULL");
      doc[k] = encodeValue(v, f);
    }
    for (const [k, f] of Object.entries(this.m.fields)) {
      if (f.kind === "relation") continue;
      if (f.updatedAt) doc[k] = now;
      if (isCreate && (doc[k] === undefined || (doc[k] === null && f.default))) {
        if (data[k] !== undefined && data[k] !== null) continue;
        if (f.default?.fn === "cuid") doc[k] = newId();
        else if (f.default?.fn === "now") doc[k] = now;
        else if (f.default && "value" in f.default) doc[k] = encodeValue(f.default.value, f);
        else if (f.updatedAt) doc[k] = now;
        else doc[k] = f.list ? [] : null;
      }
    }
    if (isCreate) {
      for (const [k, f] of Object.entries(this.m.fields)) {
        if (f.kind !== "relation" && !f.optional && !f.list && f.type !== "Json" && (doc[k] === null || doc[k] === undefined)) {
          throw new DbError(`${this.m.name}.${k} 값이 필요해요`, "REQUIRED");
        }
      }
    }
    return doc;
  }

  async create(args: Args) {
    const data = { ...(args.data as Args) };
    // 반대편이 외래키를 가진 관계의 중첩 생성 ({ verifications: { create: {...} } }) 은 부모를 먼저 저장한 뒤 만든다
    const nested: [string, Args[]][] = [];
    for (const [k, v] of Object.entries(data)) {
      const f = this.m.fields[k];
      if (f?.kind === "relation" && !f.fields && isPlainObject(v) && Object.keys(v).length === 1 && "create" in v) {
        nested.push([k, (Array.isArray(v.create) ? v.create : [v.create]) as Args[]]);
        delete data[k];
      }
    }
    const doc = this.applyData({}, data, true);
    const id = String(doc[this.m.idField]);
    await this.store.set(this.m.name, id, doc);
    for (const [k, items] of nested) {
      const f = this.m.fields[k];
      const other = this.client.delegate(f.type);
      const back = Object.entries(other.m.fields).find(([, of]) => of.kind === "relation" && of.type === this.m.name && of.fields);
      if (!back) throw new DbError(`${this.m.name}.${k} 관계를 찾지 못했어요`, "RELATION");
      const [, bf] = back;
      for (const item of items) {
        const fk: Args = {};
        bf.fields!.forEach((x, i) => (fk[x] = doc[bf.references![i]]));
        await other.create({ data: { ...item, ...fk } });
      }
    }
    return this.project(this.decode(doc), args);
  }

  private async rawById(id: string) {
    return this.store.get(this.m.name, id);
  }

  async update(args: Args) {
    const target = (await this.findUnique({ where: args.where })) as Row | null;
    if (!target) throw new DbError(`${this.m.name}: 바꿀 대상을 찾을 수 없어요`, "P2025");
    const id = String(target[this.m.idField]);
    const base = (await this.rawById(id)) ?? {};
    const doc = this.applyData(base, args.data as Args, false);
    await this.store.set(this.m.name, id, doc);
    return this.project(this.decode(doc), args);
  }

  async updateMany(args: Args) {
    const rows = await this.filtered({ where: args.where });
    for (const r of rows) {
      const id = String(r[this.m.idField]);
      const base = (await this.rawById(id)) ?? {};
      await this.store.set(this.m.name, id, this.applyData(base, args.data as Args, false));
    }
    return { count: rows.length };
  }

  async upsert(args: Args) {
    const where = this.uniqueWhere(args.where as Args);
    const found = (await this.findFirst({ where })) as Row | null;
    if (found) return this.update({ where: { [this.m.idField]: found[this.m.idField] }, data: args.update, select: args.select, include: args.include });
    return this.create({ data: args.create, select: args.select, include: args.include });
  }

  async delete(args: Args) {
    const target = (await this.findUnique({ where: args.where })) as Row | null;
    if (!target) throw new DbError(`${this.m.name}: 지울 대상을 찾을 수 없어요`, "P2025");
    await this.store.delete(this.m.name, String(target[this.m.idField]));
    return target;
  }

  async deleteMany(args: Args = {}) {
    const rows = await this.filtered({ where: args.where });
    for (const r of rows) await this.store.delete(this.m.name, String(r[this.m.idField]));
    return { count: rows.length };
  }

  /** 문서를 읽어 조건이 맞을 때만 바꾼다 (작업 잡기 등 동시 실행 방지용) */
  async compareAndUpdate(id: string, check: (row: Row) => boolean, data: Args) {
    const base = await this.rawById(id);
    if (!base) return false;
    const patch = this.applyData(base, data, false);
    return this.store.compareAndSet(this.m.name, id, (d) => check(this.decode(d)), patch);
  }
}

function matchScalar(v: unknown, cond: unknown, f: FieldMeta): boolean {
  if (cond === null) return v === null || v === undefined;
  if (!isFilter(cond)) {
    if (f.list) return JSON.stringify(v) === JSON.stringify(cond);
    return equals(v, f.type === "Decimal" || f.type === "BigInt" ? new Decimal(String(cond)) : cond);
  }
  const c = cond;
  const insensitive = c.mode === "insensitive";
  const s = (x: unknown) => (insensitive ? String(x).toLowerCase() : String(x));
  if (c.equals !== undefined && !matchScalar(v, c.equals, f)) return false;
  if (c.in !== undefined && !(c.in as unknown[]).some((x) => matchScalar(v, x, f))) return false;
  if (c.notIn !== undefined && (v === null || (c.notIn as unknown[]).some((x) => matchScalar(v, x, f)))) return false;
  if (c.not !== undefined) {
    if (c.not === null) {
      if (v === null || v === undefined) return false;
    } else if (v === null || v === undefined || matchScalar(v, c.not, f)) return false;
  }
  for (const op of ["lt", "lte", "gt", "gte"] as const) {
    if (c[op] === undefined || c[op] === null) continue;
    if (v === null || v === undefined) return false;
    const r = compare(v, f.type === "Decimal" ? new Decimal(String(c[op])) : c[op]);
    if (op === "lt" && !(r < 0)) return false;
    if (op === "lte" && !(r <= 0)) return false;
    if (op === "gt" && !(r > 0)) return false;
    if (op === "gte" && !(r >= 0)) return false;
  }
  if (c.contains !== undefined && (v === null || !s(v).includes(s(c.contains)))) return false;
  if (c.startsWith !== undefined && (v === null || !s(v).startsWith(s(c.startsWith)))) return false;
  if (c.endsWith !== undefined && (v === null || !s(v).endsWith(s(c.endsWith)))) return false;
  if (c.has !== undefined && !((v as unknown[]) ?? []).includes(c.has)) return false;
  if (c.hasSome !== undefined && !(c.hasSome as unknown[]).some((x) => ((v as unknown[]) ?? []).includes(x))) return false;
  if (c.hasEvery !== undefined && !(c.hasEvery as unknown[]).every((x) => ((v as unknown[]) ?? []).includes(x))) return false;
  if (c.isEmpty !== undefined && (((v as unknown[]) ?? []).length === 0) !== c.isEmpty) return false;
  return true;
}
