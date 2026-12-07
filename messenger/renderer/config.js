// 웹앱과 같은 Firebase 프로젝트를 사용한다 (src/lib/firebase.ts 와 동일 값).
export const firebaseConfig = {
  apiKey: 'AIzaSyDIG0l-il8rggQEBWK6rUFwFs0oFcNGkrg',
  authDomain: 'studio-9153973571-7837c.firebaseapp.com',
  projectId: 'studio-9153973571-7837c',
  storageBucket: 'studio-9153973571-7837c.appspot.com',
  messagingSenderId: '450357468060',
  appId: '1:450357468060:web:9987ff7b76682415ed8659',
};

// 등교지도 근무표가 저장된 스쿨버스 프로젝트 (src/lib/kisbus/firebase.ts 와 동일 값)
export const kisbusConfig = {
  apiKey: 'AIzaSyD98EXwu0qawhpLkL8fMe1erS5aBpXzv8w',
  authDomain: 'studio-8176556433-7698a.firebaseapp.com',
  projectId: 'studio-8176556433-7698a',
  storageBucket: 'studio-8176556433-7698a.firebasestorage.app',
  messagingSenderId: '89517826209',
  appId: '1:89517826209:web:37c6d9f5cb30a03e1850e0',
};

// 로그인 연동에 쓰는 웹앱 주소 (설정 화면에서 바꿀 수 있음)
// 설치본(npm run dist)은 운영 주소, 개발 실행(npm start)은 로컬 dev 서버를 기본값으로 쓴다.
export const PROD_APP_URL = 'https://app.cjwave.kr';
export const DEV_APP_URL = 'http://localhost:9002';
export const DEFAULT_APP_URL = window.kis?.isPackaged ? PROD_APP_URL : DEV_APP_URL;

export const FIREBASE_VER = '10.14.1';
