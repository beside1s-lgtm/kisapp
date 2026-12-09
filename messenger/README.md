# KIS 메신저 (데스크탑, 초안)

웹앱과 같은 Firebase(Firestore)를 직접 쓰는 Electron 교직원 메신저.

## 실행 / 설치 파일 만들기
```
cd messenger
npm install
npm start          # 개발 실행
npm run dist       # dist/ 에 Windows 설치 파일(NSIS) 생성
npm run release    # 버전 +1 → 빌드 → Firebase Storage 업로드 (자동 업데이트 배포)
```

## 자동 업데이트
- 설치된 메신저는 시작 15초 후와 4시간마다 `https://app.cjwave.kr/api/messenger/update/latest.yml`을 확인한다.
- 새 버전이 있으면 백그라운드로 받은 뒤 [지금 다시 시작 / 나중에]를 묻는다. 나중에를 고르면 종료할 때 설치된다.
- 트레이 메뉴에 현재 버전과 [업데이트 확인]이 있다.
- 배포: `npm run release` (패치), `npm run release -- minor`, `npm run release -- 0.3.0`, 재업로드만 `npm run release -- --upload-only`.
  루트 `.env`의 `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY`로 `messenger-updates/`에 올린다 (latest.yml은 마지막).
- 웹앱의 `/api/messenger/update/[file]` 라우트가 배포되어 있어야 동작한다.
웹앱 주소는 로그인 화면 하단 [웹앱 주소 설정]에서 바꿀 수 있다 (기본 `http://localhost:9002`).

## 로그인 흐름
1. 메신저가 PC의 `127.0.0.1:임의포트`에서 대기하고, 브라우저로 `웹앱/messenger-link?port=&state=` 를 연다.
2. 교직원이 웹앱에 로그인 후 [메신저 연결] → `/api/messenger/token` 이 커스텀 토큰 발급 (교직원만).
3. 브라우저가 토큰을 루프백으로 넘기고, 메신저가 `signInWithCustomToken` 으로 로그인. 이후엔 로그인 유지.

## 데이터 (Firestore)
| 컬렉션 | 용도 |
|---|---|
| `settings/orgStructure`, `users` | 웹앱 조직도·교직원 (읽기 전용, 실시간 반영) |
| `messenger_rooms/{id}` (+`messages`) | 1:1·그룹 대화방, `lastRead` 로 안읽음 수 표시 |
| `messenger_inbox/{email}/items` | 개인 알림함 → 데스크탑 팝업 (`popped` 로 중복 방지) |
| `messenger_notes/{id}` | 보낸 쪽지·전체 공지 원본, 읽음 확인 |
| `messenger_surveys/{id}` (+`responses/{email}`) | 설문·의견 수합 |

## 웹앱에서 팝업 보내기
```ts
import { sendMessengerPopup } from '@/lib/services/messengerService';
await sendMessengerPopup(['a@kshcm.net'], { title: '제목', body: '내용', link: '/teacher/handover' });
```
현재 연결된 곳: 인수인계 작성 요청 팝업(`triggerHandoverNotice`).
