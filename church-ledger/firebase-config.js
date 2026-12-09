// Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) 의 firebaseConfig 값을 붙여넣으세요.
// 이 값들은 비밀번호가 아니라 "어느 Firebase 프로젝트인지" 알려 주는 공개 정보입니다.
// 데이터 보호는 핀번호 로그인과 firestore.rules(로그인한 장부 계정만 읽기·쓰기)가 맡습니다.
// 비워 두면(null) 장부는 이 브라우저에만 저장됩니다.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyAPvCnIMkedO5d8aS06qqfB9i1ptYbp44Y",
  authDomain: "church-ledger-8c81c.firebaseapp.com",
  projectId: "church-ledger-8c81c",
  storageBucket: "church-ledger-8c81c.firebasestorage.app",
  messagingSenderId: "44902878498",
  appId: "1:44902878498:web:880b5e12c586599644697b"
};
/* 예:
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "church-ledger-xxxx.firebaseapp.com",
  projectId: "church-ledger-xxxx",
  storageBucket: "church-ledger-xxxx.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
*/

// 공용 핀번호로 로그인하는 장부 계정의 이메일. Firebase 콘솔 Authentication 에 이 이메일로 사용자를 하나 만들고,
// 비밀번호 칸에 핀번호(숫자 6자리 이상)를 넣습니다. 바꾸면 firestore.rules 의 이메일도 같이 바꿔야 합니다.
window.LEDGER_EMAIL = "ledger@church-ledger.app";
