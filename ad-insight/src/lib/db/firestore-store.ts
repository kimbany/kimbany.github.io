import "server-only";
import { getApps, initializeApp } from "firebase-admin/app";
import { type Firestore, Timestamp, getFirestore } from "firebase-admin/firestore";
import { type Doc, IndexNeededError, type PushFilter, type Store } from "./store";

/**
 * Firestore 저장소. 서버에서만 (firebase-admin) 접근한다 — 브라우저는 Firestore 에 직접 접근하지 않는다.
 * - App Hosting 에서는 기본 인증(서비스 계정)으로 자동 연결
 * - 로컬 개발 · 테스트는 FIRESTORE_EMULATOR_HOST 로 에뮬레이터에 연결
 */
let db: Firestore | null = null;
export function firestore(): Firestore {
  if (db) return db;
  const app = getApps()[0] ?? initializeApp(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : undefined);
  db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

const fromFs = (d: Record<string, unknown>): Doc =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof Timestamp ? v.toDate() : v]));

const warned = new Set<string>();

export class FirestoreStore implements Store {
  async get(coll: string, id: string) {
    const s = await firestore().collection(coll).doc(id).get();
    return s.exists ? fromFs(s.data()!) : null;
  }
  async query(coll: string, filters: PushFilter[]) {
    let q: FirebaseFirestore.Query = firestore().collection(coll);
    for (const f of filters) q = q.where(f.field, f.op, f.value);
    try {
      const s = await q.get();
      return s.docs.map((d) => fromFs(d.data()));
    } catch (e) {
      // 9 = FAILED_PRECONDITION (복합 색인 필요)
      if ((e as { code?: number }).code === 9) {
        const key = `${coll}:${filters.map((f) => `${f.field}${f.op}`).join(",")}`;
        if (!warned.has(key)) {
          warned.add(key);
          console.warn(`[firestore] 복합 색인이 없어 넓게 읽습니다: ${key}. firestore.indexes.json 에 추가하면 읽기 횟수가 줄어요.`);
        }
        throw new IndexNeededError((e as Error).message);
      }
      throw e;
    }
  }
  async set(coll: string, id: string, doc: Doc) {
    await firestore().collection(coll).doc(id).set(doc);
  }
  async delete(coll: string, id: string) {
    await firestore().collection(coll).doc(id).delete();
  }
  async compareAndSet(coll: string, id: string, check: (d: Doc) => boolean, patch: Doc) {
    const ref = firestore().collection(coll).doc(id);
    return firestore().runTransaction(async (t) => {
      const s = await t.get(ref);
      if (!s.exists || !check(fromFs(s.data()!))) return false;
      t.update(ref, patch);
      return true;
    });
  }
}
