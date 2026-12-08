# SESSION HANDOVER

작성 일시: 2026-12-07 저녁 갱신 (KIS 교직원 메신저(데스크탑) + 웹앱 업무요청 연동 — 대부분 `d929a0d`로 커밋됨, **의견 수합→웹앱 업무 전환만 미커밋**, 새 Firestore 규칙 **미배포**)

> 같은 PC(`C:\myapp\kisapp`)에서 이어가는 전제. 새 세션은 이 문서 → `messenger/README.md` → `GEMINI.md` 16절 순으로 읽을 것.

---

## 0. 목표 (사용자 요구, 누적)
- 웹앱과 연동되는 **데스크탑 설치형 교직원 메신저**(쿨메신저 대체). 웹앱 조직도를 그대로·실시간 사용.
- 쪽지(파일 첨부), 대화방, 전체 공지, 설문·의견 수합.
- **웹앱에서 교직원·강사에게 요청하는 모든 업무 → 메신저 팝업**, 팝업에서 바로 처리하거나 [바로가기]로 해당 화면을 메신저 창에서 열기.
- **신규 업무 기능도 반드시 이 방식 적용** (GEMINI.md 16절, 메모리 `messenger-popup-for-every-request`).
- "초안을 만들어 조금씩 수정" 방식으로 진행 중. 사용자가 실제로 실행하며 피드백 주는 단계.

---

## 1. 현재 상태 (2026-12-07 종료 시점)
- **커밋됨**: `d929a0d feat(messenger): KIS 메신저 데스크톱 앱 및 업무 요청 팝업 연동` (12-07 16:47, 사용자 커밋). 메신저 전체 + `firestore.rules`(멤버 제한 규칙 포함)까지 들어감. **푸시 여부는 내일 `git status`로 확인**.
- **미커밋(메신저 쪽 유일)**: `messenger/renderer/app.js` — 의견 수합 → 웹앱 업무 요청(`department_tasks`) 전환(+88/−18줄). `node --check`만 통과, **화면 테스트 안 함**.
- **Firestore 규칙**: 12-05에 배포한 구버전이 운영 중. 12-07에 강화한 규칙(대화방·쪽지·설문 멤버 제한, 방 없애기, 익명 설문)은 커밋만 됐고 **배포 안 함**. 에뮬레이터 테스트 65건 통과.
  - 배포: `firebase deploy --only firestore:rules --project studio-9153973571-7837c` (사용자가 "배포해" 할 때만)
  - ⚠️ 새 기능 중 **방 없애기·익명 설문**은 새 규칙이 배포돼야 운영 DB에서 정상 동작.
- **사용자가 dev 메신저(`npm start`)로 직접 확인 완료**: 로그인, 쪽지 보내기, 나에게 쪽지, 알림함 삭제, 대화방.
- **아직 화면 확인 안 함**: 방 없애기, 설문/의견 수합 차별화(익명 설문, 결과 화면), **의견 수합→웹앱 업무**, 바로가기 자동 로그인, Drive 파일 첨부.
- 설치파일 `messenger/dist/KIS 메신저 Setup 0.1.0.exe`(12-07 13:17)는 **구버전** → 배포 전 `npm run dist` 다시.
- ⚠️ 작업 트리의 다른 수정 파일(`GEMINI.md`, `src/components/pe/*`, `src/lib/pe/paps.ts`, 루트 `CLAUDE.md`)은 **사용자 동시 작업** → 메신저 커밋에 넣지 말 것.

---

## 2. 파일 목록 (메신저 관련만)
- 신규: `messenger/**`(node_modules는 gitignore), `src/app/api/messenger/token/route.ts`, `src/app/api/messenger/files/route.ts`, `src/app/messenger-link/page.tsx`, `src/app/messenger-auth/page.tsx`, `src/lib/services/messengerService.ts`
- 수정: `firestore.rules`, `GEMINI.md`(16절), `src/lib/services/{documentService,handoverService,notificationService,departmentTaskService,settingsService,peService,customDutyService}.ts`, `src/lib/afterschool/evidenceApproval.ts`, `src/components/tasks/create-department-task-dialog.tsx`, `src/components/safety/inspection/UninspectedStatusCard.tsx`, `src/components/settings-modal.tsx`
  - 위 수정 파일 중 일부(UninspectedStatusCard, settings-modal, handoverService 등)는 사용자 동시 작업 변경도 섞여 있을 수 있음 → `git diff`로 확인 후 커밋.

### 2-1. (완료·참고용) 커밋 범위 점검 결과 — `d929a0d`로 커밋됨
- **파일 통째로 커밋해도 되는 것(메신저 변경만 있음)**: `messenger/**`(node_modules·dist 제외), `src/app/api/messenger/**`, `src/app/messenger-link/page.tsx`, `src/app/messenger-auth/page.tsx`, `src/lib/services/messengerService.ts`, `firestore.rules`, `src/lib/services/{documentService,notificationService,departmentTaskService,settingsService,customDutyService}.ts`, `src/lib/afterschool/evidenceApproval.ts`, `src/components/tasks/create-department-task-dialog.tsx`(주석 1줄), `src/components/safety/inspection/UninspectedStatusCard.tsx`, `src/components/settings-modal.tsx`
- **메신저 외 변경이 섞인 파일 → `git add -p`로 메신저 부분만**:
  - `GEMINI.md`: 16절은 메신저, **17절(프로젝트 구조)은 사용자 작업**
  - `src/lib/services/handoverService.ts`: 메신저 알림 6곳은 메신저, **A4 인쇄 색 `#2471B2→#0E6EB8` 2줄은 사용자 작업**
  - `src/lib/services/peService.ts`: import·`suggestPeEventToDepartment` 알림은 메신저, **`addPeItem`/`updatePeItem`의 `stripUndefined` 적용은 사용자 작업**
  - `SESSION_HANDOVER.md`: 이 문서(메신저 인수인계)
- 나머지 수정 파일 약 60개(홈룸·좌석·아이콘·favicon·globals.css·sidebar·인쇄·인수인계 UI 등)는 메신저와 무관 → 메신저 커밋에 넣지 말 것.

### 2-2. 12-07 추가 작업 내역
- `firestore.rules`(커밋됨·**미배포**): 대화방·메시지는 참여자만 / 방 삭제는 1:1이면 참여자, 그룹이면 만든 사람 / 쪽지 원본은 보낸 사람·받는 사람만(받는 사람은 `readBy`만 수정) / 설문은 만든 사람·대상자만 / 응답은 본인+작성자만 읽기 / 익명 설문은 `responses/{email}`에 답 없이 제출 표시만, 답은 `anon_answers/{자동ID}`(작성자만 읽기, 1인 1회: `!exists && existsAfter`).
  - 규칙 테스트: `C:\Users\KOREAN\AppData\Local\Temp\claude\s\637134577245\scratchpad\rulestest\test.mjs` (65건). 임시 폴더라 지워질 수 있음. 실행: 에뮬레이터 jar 직접 실행(`java -Duser.language=en -Duser.country=US -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-v1.19.8.jar --host 127.0.0.1 --port 8080`, PC Java 17이라 firebase emulators 명령 불가) 후 `node test.mjs C:/myapp/kisapp/firestore.rules`.
- 메신저 기능(커밋됨): 내 이름 우클릭 "✉️ 나에게 쪽지" / 알림함 🗑 개별 삭제·[읽은 알림 삭제]·상세창 [삭제] / 대화방 [방 없애기](메시지 400개씩 일괄 삭제 후 방 삭제, 열려 있던 방은 자동 닫힘) / 설문(투표형·익명 옵션·막대 결과·CSV) vs 의견 수합(사람별 카드·첨부·[의견 전체 복사]) 차별화.
- **의견 수합 → 웹앱 업무(미커밋, `app.js`)**: 메신저에서 의견 수합 보내면 `department_tasks/dept_task_{시각}_{랜덤}`에 웹앱 `createDepartmentTask`와 같은 형식으로 저장(targetType `custom`, taskType `text_response`=의견 작성 / `file_submission`=파일 제출, 마감 기본 7일 뒤, status `active`). 대상자에게 `[업무 요청]` 팝업(link `/inbox?task={id}`, source `department_task`). 의견 작성은 팝업 [바로 처리], 파일은 [바로가기]→웹앱. 업무 탭 "응답할 것/내가 만든 것"에 웹앱 업무도 표시(`업무` 라벨, 클릭 시 `/inbox?task=`). `S.me.dept` 추가. 설문조사는 메신저 내부 그대로, 예전 메신저 의견 수합 문서도 계속 열람 가능.
- 메신저 기본 웹앱 주소: 설치본(`app.isPackaged`)은 `https://app.cjwave.kr`, `npm start`는 `http://localhost:9002` (`main.js` additionalArguments → `preload.js` `isPackaged` → `config.js`). 설정 화면에서 저장한 주소(localStorage)가 있으면 그것이 우선.

---

## 3. 메신저 앱 구조 (`messenger/`, Electron 33)
- `main.js`: 트레이 상주(우클릭 메뉴: 열기/윈도 시작 시 자동 실행 체크/종료), 단일 인스턴스, 자동 실행(첫 실행 시 등록, 개발 실행은 `electron.exe <앱경로> --hidden`), 우측 하단 팝업 창(높이 가변, 최대 4개), 루프백 로그인, 웹앱 창(`persist:kisweb`), 파일 업·다운로드 IPC(`dialog` 저장).
- `preload.js`: `window.kis` 브리지.
- `renderer/`: `index.html`, `styles.css`, `app.js`(Firebase 10.14.1 gstatic CDN ES 모듈), `popup.html`, `config.js`(웹앱·kisbus Firebase 설정, 기본 웹앱 주소 `http://localhost:9002`).
- `assets/`: KIS 로고로 만든 `icon.ico`/`icon.png`/`logo.png`/`tray.png`. 테마: 청 `#106EB6`·금 `#CFA323`·홍 `#C10E25`.
- 실행: `cd messenger; npm start` / 설치파일: `npm run dist`.

### 화면·기능
- 상단바: 이름 · **바로가기 아이콘**(`settings/messengerShortcuts`, 기본 🖥️웹앱/📁공유드라이브/🏫홈페이지(주소 비어 숨김)) · ⚙(시스템 관리자만: isAdmin·role admin/관리자·org.systemManagers) · 로그아웃.
- **조직도 탭**: 학교 관리자(교장·교감·행정실장) → **부장**(교무부장·부서부장·학년부장) → 부서 → 학년(+학년명과 같은 부서는 학년에 합침, 예: 유치원) → **N학년 원어민**(학년 소속 중 영어 이름) → **교과전담**(전담 그룹 통합, 과목명 태그) → 기타. 같은 사람 여러 역할은 한 줄(`학년부장 · 1-1반 담임`).
  - [편집]: 그룹 순서·기본 펼침 개인 설정 → `messenger_prefs/{email}`(PC 간 동기화). 그룹 클릭 접힘도 자동 저장.
  - 우클릭 메뉴(그룹/사람): 쪽지 · 대화방(1:1) · 설문·의견 수합. 이름 더블클릭 = 1:1 대화.
- 대화 탭: 1:1/그룹, 메시지별 안읽음 수, 나가기.
- 알림함: 쪽지/공지/웹앱 알림/설문. 쪽지 첨부파일 [저장].
- 업무 탭: 응답할 것 / 내가 만든 것(결과·CSV·재알림·마감) / 보낸 쪽지(읽음 현황).
- 자동 로그인: `initializeAuth` + indexedDB 지속. 로그인 필요 시 숨김 시작이어도 창 표시.
- 접속 표시: 2분마다 `messenger_presence/{email}` → 웹앱은 5분 내 활성 시 브라우저 알림 생략(`isMessengerActive`).
- 등교지도 사전 알림: 메신저가 kisbus 프로젝트 `config/morningGateDutyMulti`를 5분마다 확인(이름 매칭), `duty_YYYY-MM-DD` 고정 ID.

### 팝업
- [확인] / [바로가기](link 있으면 웹앱 해당 경로를 메신저 창으로) / [바로 응답·바로 처리](펼쳐서 제출).
- 팝업 내 처리 대상: 메신저 설문·의견 수합, 부서업무 `acknowledgment`/`simple_check`/`text_response`(학년별 제출·마감·제출완료 제외). 렌더러 `buildPopupItem`·`onPopupAction`·`submitWebTask`(웹앱 submitDepartmentTaskResponse와 같은 형식, 전원 제출 시 completed — 단 인수인계 타임라인 동기화는 안 함).

---

## 4. 웹앱 쪽
- 로그인 연동: `/messenger-link?port&state`(교직원 로그인 후 [메신저 연결]) → `POST /api/messenger/token`(ID 토큰 검증, `createCustomToken`, `{token,email}`) → 루프백 콜백.
- 바로가기 자동 로그인: 메신저가 토큰 받아 `/messenger-auth?next=/경로#t=토큰&e=이메일` 열기 → OTP 검증키(`mfa_verified_{email}`) 설정 후 `signInWithCustomToken` → next로 이동.
- 파일: `/api/messenger/files` POST(25MB, Drive 중앙 저장소 루트 아래 `KIS 메신저 파일` 폴더 자동 생성, id는 `settings/googleDriveConfig.messengerFolderId`) / GET `?id=`(메신저 폴더 파일만). 업로드 시 최대 1시간 1회 30일 경과 파일 휴지통 이동(`messengerCleanupAt`).
- `messengerService.ts`: `sendMessengerPopup`, `notifyMessenger`(실패 격리·발신자 제외), `getOrgRecipients(['afterschool'|'vicePrincipal'|'system'|'academicPlanning'|'handover'])`, `getCourseInstructorEmails`, `isMessengerActive`, `htmlToPlainText`.

### 메신저 팝업 연결된 웹앱 요청 (source → 수신자 → 링크)
| 기능 | 위치 | 수신 → 링크 |
|---|---|---|
| 인수인계 작성 요청 | handoverService `triggerHandoverNotice` | 교직원 전원 → /teacher/handover |
| 인수인계 제출/인수자 서명/교감 상신/반려/수정요청 | handoverService | 인수자·교무부장·교감·작성자 → /teacher/handover |
| 결재(상신·다음 결재자·결과) | documentService `sendMailNotification` | 메일 본문 첫 링크 경로(/documents/{id} 등) |
| 부서 업무 요청(모든 생성 경로) | departmentTaskService `createDepartmentTask` | 대상 → /inbox?task={id} |
| 안전점검 독려 | UninspectedStatusCard | 미점검 교사 → /teacher/safety |
| 학사일정 공유 | settings-modal | 교직원 → / |
| 방과후 독촉/결재요청/교감상신/반려/교구신청/지출증빙 | settingsService, evidenceApproval | 강사(강좌 instructorEmails)·방과후 담당·교감 |
| 체육 교육계획 반영 제안 | peService `suggestPeEventToDepartment` | 교무기획부 부장·교무부장 → /teacher/pe |
| 업무기능 추가 요청 | customDutyService | 시스템 담당자 → /teacher/custom-duty |
- 미연결(의도): 체육 팀 편성 전달(요청 아님).

### Firestore 컬렉션
`messenger_rooms`(+messages), `messenger_inbox/{email}/items`, `messenger_notes`, `messenger_surveys`(+responses, +anon_answers), `department_tasks`(메신저 의견 수합도 여기로), `messenger_presence`, `messenger_prefs`, `settings/messengerShortcuts`.

---

## 5. Next Steps (내일 여기서 시작)
1. **실행 준비**: 웹앱 dev 서버(9002) 켜져 있는지 확인 → `cd messenger; npm start`. 설치본 메신저가 떠 있으면 단일 인스턴스 잠금 때문에 바로 꺼짐 → 사용자에게 트레이에서 종료 요청(강제 종료 명령은 자동 모드에서 거부됨). 이미 떠 있으면 `Ctrl+R`로 새 코드 반영.
2. **의견 수합→웹앱 업무 테스트**(오늘 마지막 작업, 미확인):
   - 다른 교사에게 의견 수합(의견 작성) 보내기 → 웹앱 `/inbox` 「요청한 업무」에 보이는지, 메신저 업무 → 내가 만든 것에 "제출 0/1명"인지.
   - 받는 쪽 팝업 [바로 처리] 제출 → 웹앱 제출 현황 반영되는지. 파일 제출형은 [바로가기]로 웹앱 제출 창 열리는지.
3. 남은 화면 테스트: 방 없애기, 설문(익명 포함) 응답·결과·CSV. ※ 운영 DB는 구 규칙이라 익명 설문 `anon_answers` 쓰기가 막힐 수 있음 → 막히면 규칙 배포 필요(사용자 "배포해" 후).
4. 통과 후 사용자 승인 → `messenger/renderer/app.js`만 커밋(다른 수정 파일 제외) → 푸시.
5. 배포 묶음(각각 사용자 승인): Firestore 규칙 배포 → 웹앱 배포(app.cjwave.kr) → `npm run dist`로 설치파일 재생성(winCodeSign 심볼릭 링크 오류 나면 `792681627.7z`를 `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`에 수동 압축 해제).
6. 남은 아이디어: 대화방 파일 첨부(제안했으나 답 없음), 대화방 초대, 메시지 검색, 자동 업데이트.
7. 주의: Python heredoc으로 JS에 문자열을 넣으면 `\n`이 실제 줄바꿈으로 들어가 템플릿/confirm 문자열이 깨지는 일이 반복됨 → 문자열 수정은 Edit 도구로.
