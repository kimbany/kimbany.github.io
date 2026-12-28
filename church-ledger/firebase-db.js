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

  const makeDb = (fs) => {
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
  return { doc, collection };
  };
  const { doc, collection } = makeDb(fs);

  // Firebase 비밀번호는 6자 이상이어야 해서, 핀번호 앞에 'church' 를 붙여 비밀번호로 씁니다.
  // (예: 핀번호 1234 → Firebase 비밀번호 church1234). 보안을 더해 주지는 않고 길이만 맞춥니다.
  const toPassword = (pin) => 'church' + String(pin).trim();
  const LEDGER = window.LEDGER_EMAIL || 'ledger@church-ledger.app';

  // 구글 계정으로 들어온 사람이 설정 잠금을 풀거나 핀번호를 바꿀 때, 지금 로그인을 바꾸지 않도록 따로 확인용 연결을 씁니다.
  let pinAuth = null;
  const pinCheck = async (pin) => {
    if (!pinAuth) pinAuth = A.getAuth(initializeApp(config, 'pin-check'));
    await A.signInWithEmailAndPassword(pinAuth, LEDGER, toPassword(pin));
    return true;
  };
  const signInGoogle = async () => {
    const p = new A.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try { return await A.signInWithPopup(auth, p); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return A.signInWithRedirect(auth, p);
      throw e;
    }
  };
  A.getRedirectResult(auth).catch(() => {});

  // 핀번호로 들어온 화면에서 관리자가 '권한 관리'를 쓸 때: 지금 로그인(핀번호 계정)은 그대로 두고,
  // 따로 만든 확인용 연결에 관리자 구글 계정으로 로그인해서 그 연결로만 권한 목록을 읽고 씁니다.
  // (Firestore 규칙은 그대로 — 권한 목록은 관리자 구글 계정만 읽고 쓸 수 있습니다.)
  let ownApp = null;
  const own = () => (ownApp = ownApp || initializeApp(config, 'owner-check'));
  const ownerDb = () => makeDb(F.getFirestore(own()));
  const ownerCheck = async () => {
    const p = new A.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    const r = await A.signInWithPopup(A.getAuth(own()), p);
    return { user: r.user, db: ownerDb() };
  };
  const ownerRestore = () => new Promise((res) => {
    const un = A.onAuthStateChanged(A.getAuth(own()), (u) => { un(); res(u ? { user: u, db: ownerDb() } : null); });
  });
  const ownerOut = () => (ownApp ? A.signOut(A.getAuth(ownApp)) : Promise.resolve());

  return {
    db: { doc, collection },
    onAuth: (cb) => A.onAuthStateChanged(auth, cb),
    signIn: (pin) => A.signInWithEmailAndPassword(auth, LEDGER, toPassword(pin)),
    signInGoogle,
    pinCheck,
    ownerCheck,
    ownerRestore,
    ownerOut,
    isPinUser: (u) => !!u && u.email === LEDGER,
    // 핀번호 계정으로 들어왔으면 그 계정, 구글로 들어왔으면 설정 잠금을 풀 때 확인한 핀번호 계정의 비밀번호를 바꿉니다.
    changePin: (pin) => {
      const u = auth.currentUser && auth.currentUser.email === LEDGER ? auth.currentUser : pinAuth && pinAuth.currentUser;
      if (!u) return Promise.reject({ code: 'auth/requires-recent-login' });
      return A.updatePassword(u, toPassword(pin));
    },
    signOut: () => A.signOut(auth),
    // 회원 탈퇴: 지금 구글 계정의 로그인 정보를 지웁니다. 오래전에 로그인했으면 구글 확인을 한 번 더 받습니다.
    deleteMe: async () => {
      const u = auth.currentUser;
      if (!u || u.email === LEDGER) return;
      try { await A.deleteUser(u); }
      catch (e) {
        if (!e || e.code !== 'auth/requires-recent-login') throw e;
        await A.reauthenticateWithPopup(u, new A.GoogleAuthProvider());
        await A.deleteUser(u);
      }
    },
  };
};
