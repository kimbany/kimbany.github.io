/**
 * 문서 저장소 인터페이스. 실제 운영은 Firestore, 단위 테스트는 메모리.
 * 문서는 '저장용 값'(Decimal → 문자열, BigInt → 숫자, Json → 문자열, 날짜 → Date)으로 주고받는다.
 */
export type Doc = Record<string, unknown>;
export type PushOp = "==" | "in" | "<" | "<=" | ">" | ">=";
export interface PushFilter {
  field: string;
  op: PushOp;
  value: unknown;
}

/** 저장소가 이 조건 조합을 바로 처리하지 못할 때 (Firestore 복합 색인 없음 등) */
export class IndexNeededError extends Error {}

export interface Store {
  get(coll: string, id: string): Promise<Doc | null>;
  /** filters 는 '좁히기용'일 뿐, 최종 조건 검사는 호출한 쪽에서 다시 한다 */
  query(coll: string, filters: PushFilter[]): Promise<Doc[]>;
  set(coll: string, id: string, doc: Doc): Promise<void>;
  delete(coll: string, id: string): Promise<void>;
  /** 문서를 읽어 check 가 참일 때만 patch 를 적용 (원자적) */
  compareAndSet(coll: string, id: string, check: (doc: Doc) => boolean, patch: Doc): Promise<boolean>;
}

const cmp = (a: unknown, b: unknown) => {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  return (x as number) < (y as number) ? -1 : (x as number) > (y as number) ? 1 : 0;
};
const eq = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);

export function matchPush(doc: Doc, f: PushFilter): boolean {
  const v = doc[f.field];
  switch (f.op) {
    case "==":
      return eq(v ?? null, f.value);
    case "in":
      return (f.value as unknown[]).some((x) => eq(v ?? null, x));
    default:
      if (v === null || v === undefined) return false;
      return f.op === "<" ? cmp(v, f.value) < 0 : f.op === "<=" ? cmp(v, f.value) <= 0 : f.op === ">" ? cmp(v, f.value) > 0 : cmp(v, f.value) >= 0;
  }
}

const clone = (d: Doc): Doc => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof Date ? new Date(v) : Array.isArray(v) ? [...v] : v]));

/** 메모리 저장소 (테스트용) */
export class MemoryStore implements Store {
  data = new Map<string, Map<string, Doc>>();
  /** 테스트에서 '복합 색인 없음'을 흉내 낼 때 사용 */
  requireIndexWhen?: (coll: string, filters: PushFilter[]) => boolean;
  reads = 0;
  private c(coll: string) {
    if (!this.data.has(coll)) this.data.set(coll, new Map());
    return this.data.get(coll)!;
  }
  async get(coll: string, id: string) {
    this.reads++;
    const d = this.c(coll).get(id);
    return d ? clone(d) : null;
  }
  async query(coll: string, filters: PushFilter[]) {
    if (this.requireIndexWhen?.(coll, filters)) throw new IndexNeededError("index");
    const out = [...this.c(coll).values()].filter((d) => filters.every((f) => matchPush(d, f))).map(clone);
    this.reads += Math.max(1, out.length);
    return out;
  }
  async set(coll: string, id: string, doc: Doc) {
    this.c(coll).set(id, clone(doc));
  }
  async delete(coll: string, id: string) {
    this.c(coll).delete(id);
  }
  async compareAndSet(coll: string, id: string, check: (d: Doc) => boolean, patch: Doc) {
    const d = this.c(coll).get(id);
    if (!d || !check(clone(d))) return false;
    this.c(coll).set(id, { ...d, ...clone(patch) });
    return true;
  }
}

/** 짧은 읽기 캐시 — 같은 화면에서 같은 조회를 반복할 때 Firestore 읽기 횟수(무료 한도)를 아낀다. 쓰기 시 해당 컬렉션 캐시를 비운다 */
export class CachedStore implements Store {
  private cache = new Map<string, { at: number; value: Doc[] | Doc | null }>();
  constructor(
    private inner: Store,
    private ttlMs = 30_000,
  ) {}
  private hit<T>(key: string): T | undefined {
    const c = this.cache.get(key);
    if (c && Date.now() - c.at < this.ttlMs) return c.value as T;
    return undefined;
  }
  private drop(coll: string) {
    for (const k of this.cache.keys()) if (k.startsWith(`${coll}|`)) this.cache.delete(k);
  }
  private static key(coll: string, rest: unknown) {
    return `${coll}|${JSON.stringify(rest, (_, v) => (v instanceof Date ? `D${v.getTime()}` : v))}`;
  }
  async get(coll: string, id: string) {
    const k = CachedStore.key(coll, ["get", id]);
    const h = this.hit<Doc | null>(k);
    if (h !== undefined) return h ? clone(h) : null;
    const v = await this.inner.get(coll, id);
    this.cache.set(k, { at: Date.now(), value: v });
    return v ? clone(v) : null;
  }
  async query(coll: string, filters: PushFilter[]) {
    const k = CachedStore.key(coll, filters);
    const h = this.hit<Doc[]>(k);
    if (h) return h.map(clone);
    const v = await this.inner.query(coll, filters);
    this.cache.set(k, { at: Date.now(), value: v });
    return v.map(clone);
  }
  async set(coll: string, id: string, doc: Doc) {
    this.drop(coll);
    await this.inner.set(coll, id, doc);
  }
  async delete(coll: string, id: string) {
    this.drop(coll);
    await this.inner.delete(coll, id);
  }
  async compareAndSet(coll: string, id: string, check: (d: Doc) => boolean, patch: Doc) {
    this.drop(coll);
    return this.inner.compareAndSet(coll, id, check, patch);
  }
}
