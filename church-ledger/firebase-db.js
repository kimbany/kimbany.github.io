// Firebase(Firestore + 공용 핀번호 로그인) 연결.
// 핀번호는 Firebase 이메일/비밀번호 로그인의 비밀번호로 씁니다. 장부 계정 이메일은 하나(LEDGER_EMAIL)뿐입니다.
// index.html 의 장부 코드가 쓰는 작은 DB 인터페이스(doc / collection / onSnapshot)를 Firestore 위에 맞춰 줍니다.
window.connectFirebase = async (config) => {
  const B = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(B + 'firebase-app.js'),
    import(B + 'firebase-auth.js'),
    import(B + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(config);
  const auth = A.getAuth(app);
  const fs = F.getFirestore(app);

  // Firestore 오류를 장부 코드가 아는 코드로 바꿉니다. 권한 없음 → invalid_argument(읽기 전용 처리).
  const mapErr = (e) => ({ code: e && e.code === 'permission-denied' ? 'invalid_argument' : (e && e.code) || 'unavailable', message: e && e.message });
  const guard = (p) => p.catch((e) => { throw mapErr(e); });
  const snap = (s) => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: s.metadata });

  const doc = (path) => {
    const r = F.doc(fs, path);
    return {
      id: r.id,
      path,
      get: async () => snap(await guard(F.getDoc(r))),
      set: (d) => guard(F.setDoc(r, d)),
      delete: () => guard(F.deleteDoc(r)),
      onSnapshot: (next, error) => F.onSnapshot(r, (s) => next(snap(s)), (e) => error && error(mapErr(e))),
    };
  };
  const collection = (path) => ({
    path,
    doc: (id) => doc(path + '/' + id),
    onSnapshot: (next, error) =>
      F.onSnapshot(F.collection(fs, path), (s) => next({ docs: s.docs.map(snap), size: s.size, empty: s.empty, metadata: s.metadata }), (e) => error && error(mapErr(e))),
  });

  // Firebase 비밀번호는 6자 이상이어야 해서, 핀번호 앞에 'church' 를 붙여 비밀번호로 씁니다.
  // (예: 핀번호 1234 → Firebase 비밀번호 church1234). 보안을 더해 주지는 않고 길이만 맞춥니다.
  const toPassword = (pin) => 'church' + String(pin).trim();

  return {
    db: { doc, collection },
    onAuth: (cb) => A.onAuthStateChanged(auth, cb),
    signIn: (pin) => A.signInWithEmailAndPassword(auth, window.LEDGER_EMAIL || 'ledger@church-ledger.app', toPassword(pin)),
    changePin: (pin) => A.updatePassword(auth.currentUser, toPassword(pin)),
    signOut: () => A.signOut(auth),
  };
};
