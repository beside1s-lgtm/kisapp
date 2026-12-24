# KIS 통합 관리 시스템 아키텍처 및 소스코드 파일맵 (FILEMAP.md)

> 본 문서는 프로젝트 내 모든 도메인, 라우트, 컴포넌트, 서비스 로직의 위치를 신속하게 파악하고 핀포인트로 수정하기 위한 파일 구조 지도입니다.  
> **파일이 신규 생성, 삭제, 이동, 분리될 때마다 즉시 본 문서를 동기화하여 최신 상태를 유지합니다.**

---

## 1. 디렉토리 구조 요약

```
src/
├── app/                  # Next.js App Router 기반 화면 및 API 라우트
│   ├── (app)/            # 교직원/관리자 내부 포털 (MainLayout 적용)
│   ├── (auth)/           # 인증 (로그인 등)
│   ├── parents/          # 학부모 전용 포털 (ParentLayout 적용)
│   ├── korean-school/    # 한글학교 공개 신청 화면 (수강·강사, 로그인 없음)
│   ├── teacher/          # 단독 뷰 (스쿨버스 교사용 화면 등)
│   └── api/              # 서버 API 엔드포인트 (Drive 연동 등)
├── components/           # UI 컴포넌트 (도메인별 격리)
│   ├── afterschool/      # 방과후 학교 컴포넌트 (학생/강사/스쿨버스)
│   ├── bus/              # 스쿨버스 교사용 화면 분리 컴포넌트
│   ├── dashboard/        # 대시보드 위젯
│   ├── document-form/    # 전자결재 기안 양식 및 결재선 다이얼로그
│   ├── health/           # 보건실 건강기록 관리 및 세부 탭
│   ├── inbox/            # 문서 수신함 및 통계 차트
│   ├── korean-school/    # 한글학교 담당자·담임·공개 신청 화면
│   ├── layout/           # 전역 레이아웃 (헤더, 사이드바 등)
│   ├── parents-apply/    # 학부모 신청서 모바일/데스크탑 분리 컴포넌트
│   ├── pe/               # 체육/PAPS 및 팀 밸런서 분리 컴포넌트
│   ├── settings/         # 환경설정 및 조직도 설정 탭
│   ├── tasks/            # 부서 업무/주간 계획 모달 및 폼 섹션
│   ├── teacher/          # 교원 전용 컴포넌트 (담임 학급관리 등)
│   ├── teacher-duty/     # 교원 복무/출장/연수 분리 컴포넌트
│   ├── ui/               # 공통 UI 원자 컴포넌트 (Shadcn/Radix)
│   └── volunteer/        # 봉사활동 관리 분리 컴포넌트
├── lib/                  # 비즈니스 로직, 서비스 계층, 유틸리티
│   ├── afterschool/      # 방과후 비즈니스 로직 및 모의 데이터
│   ├── kisbus/           # 스쿨버스 DB(kisbusDb) 연동 및 배정 알고리즘
│   ├── korean-school/    # 한글학교 규칙·반 배정·스쿨버스 연동·인쇄·알림
│   ├── pe/               # PAPS 평가 엔진 및 체육 보고서 생성기
│   ├── server/           # 서버 사이드 전용 로직 (Google Auth 등)
│   ├── services/         # 도메인별 Firestore 서비스 레이어
│   └── types/            # 공통 데이터 모델 및 타입 정의
├── contexts/             # 전역 React Context (다국어 등)
├── hooks/                # 커스텀 React Hooks (인증, 토스트, 모바일 등)
└── locales/              # 다국어 리소스 (ko, en, vi)
firestore.rules           # Cloud Firestore 보안 규칙
storage.rules             # Firebase Storage 보안 규칙 (결석계 증빙 최대 50MB)
firebase.json             # Firebase 호스팅, 스토리지 및 App Hosting 배포 설정
functions/                # Cloud Functions — 휴대폰 메신저 웹 푸시 (codebase `messenger-push`, asia-southeast1)
public/messenger/         # 휴대폰 메신저(PWA) 배포본 — scripts/sync-messenger-web.mjs 가 생성 (git 제외)
```

---

## 2. 라우트 및 페이지 매핑 (`src/app/`)

### 가. 교직원/관리자 포털 (`src/app/(app)/`)
* **메인 대시보드 / 수신함**
  * `src/app/(app)/inbox/page.tsx` : 메인 결재 수신함 및 통계 대시보드
* **전자결재 문서 관리**
  * `src/app/(app)/new/page.tsx` : 신규 문서 기안 작성
  * `src/app/(app)/documents/[id]/page.tsx` : 문서 상세 조회 및 결재/반려
  * `src/app/(app)/edit/[id]/page.tsx` : 기안 문서 수정
  * `src/app/(app)/pending/page.tsx` : 결재 대기 문서함
  * `src/app/(app)/sent/page.tsx` : 결재 상신 문서함
  * `src/app/(app)/recalled/page.tsx` : 회수 문서함
  * `src/app/(app)/rejected/page.tsx` : 반려 문서함
  * `src/app/(app)/registry/page.tsx` : 결재 완료 문서 등록대장
  * `src/app/(app)/circular/page.tsx` : 공람 문서함
* **관리자 기능**
  * `src/app/(app)/admin/students/page.tsx` : 마스터 학생 계정 관리 및 엑셀 일괄 등록 (`?student={id}`로 학생 상세 바로 열기)
  * `src/app/(app)/admin/students/TransferPendingBanner.tsx` : 학생 상세 창 상단 '전출 요청됨' 안내 및 [전출 되돌리기]
  * `src/app/(app)/admin/year-transition/page.tsx` : 학년도 전환 준비 (차년도 학급·담임·학생 진급·반편성·조직도 초안, 업무분장표·시설 매핑 연결, 점검표, [학년도 전환] 실행·되돌리기 — 준비 중에는 현재 학년도 데이터 읽기 전용)
  * `src/app/(app)/admin/bus/page.tsx` : 스쿨버스 노선, 배정, 운행 관리 대시보드
  * `src/app/(app)/admin/bus/components/` : 스쿨버스 관리자 세부 모달 및 컴포넌트
  * `src/app/(app)/admin/afterschool/page.tsx` : 방과후 강좌 관리 및 수강 현황
* **교무 및 학급 관리**
  * `src/app/(app)/teacher/homeroom/page.tsx` : 담임 출석부 및 학급 관리 메인
  * `src/app/(app)/teacher/duty/page.tsx` : 교원 복무(휴가, 출장, 41조 연수) 신청
  * `src/app/(app)/teacher/disease/page.tsx` : 교직원 건강/질병 신고 및 본인 내역 조회
  * `src/app/(app)/teacher/inspection/page.tsx` : 교원 서비스 > 검사검수 — 물품 검수조서 작성·내 검수조서 탭 (`?cloneId=` 반려/복사 건 불러오기)
  * `src/app/(app)/teacher/development/page.tsx` : 교원 서비스 > 연수/자기계발 — 연수·동아리·연구회·나의 이력 탭(+ 담당자·관리자 전용 운영 관리 탭), 학년도 선택 (`?id=` 메신저 바로가기로 상세 열기, `?tab=`)
  * `src/app/(app)/teacher/overtime/page.tsx` : 초과근무 신청
  * `src/app/(app)/teacher/substitution/page.tsx` : 보강/대결 신청
  * `src/app/(app)/teacher/registry/page.tsx` : 교원 복무 내역 대장
  * `src/app/(app)/teacher/graduation/page.tsx` : 졸업 업무 관리 페이지 (6학년 부장·담임 및 지정 담당자; [졸업사정] 탭은 졸업사정위원회 위원만)
  * `src/app/(app)/teacher/level-groups/page.tsx` : 교육활동 > 수준별 수업 그룹 — 학년·과목별(기본 영어·베트남어, 과목 설정으로 추가) 수준별 그룹·담당 교사·학생 배정 (컴포넌트: `src/components/teacher/level-groups/` LevelGroupManager 그룹 카드, LevelGroupStudentTable 학생 배정 표, LevelSubjectSettingsDialog [과목 설정] 과목 추가·순서·삭제, LevelGroupTemplateButtons·levelGroupTemplate 학생 일괄 배정 엑셀 템플릿, LevelGroupSetupTemplateButtons·levelGroupSetupTemplate 전 학년·과목 그룹과 담당 교사 일괄 등록 템플릿)
  * `src/app/(app)/teacher/student-council/page.tsx` : 교육활동 > 학생 자치 — 학기별 전교어린이회(전교회장·전교부회장·학급회장·학급부회장) 구성. 권한: 조직도 '자치' 업무 담당·교장·교감·교무부장·6학년 부장·관리자 (컴포넌트: `src/components/student-council/` StudentCouncilManager 학년도·학기·저장 조율, SchoolOfficerSection 전교 임원 검색 추가, ClassOfficerSection 학년 탭·반별 임원 선택, councilStudents 그해 학년·반 후보, CouncilHistoryList 통합 학생 상세 [학생 자치] 탭)
  * `src/app/(app)/teacher/admissions/page.tsx` : 신입생 인터뷰 관리 페이지 (신입생 모집·입학·인터뷰 담당자 및 관리자)
  * `src/app/(app)/teacher/scholarship/page.tsx` : 장학금 관리 페이지 (장학 업무 담당자 및 관리자)
  * `src/app/(app)/teacher/student-records/page.tsx` : 학생출결/전출 업무 페이지 (학생출결·학적 담당자·시스템 설정 담당자, `?student={id}` 행 강조)
* **특수 업무 및 교과**
  * `src/app/(app)/teacher/pe/page.tsx` : 체육 관리, PAPS, 팀 편성기
  * `src/app/(app)/teacher/health/page.tsx` : 보건 관리 및 학생 건강기록부 (건강기록부·감염병·전출생 건강기록부 탭)
  * `src/app/(app)/teacher/afterschool/page.tsx` : 방과후 강사 출석부 및 수강생 관리
  * `src/app/(app)/teacher/korean-school/page.tsx` : 한글학교 (담당자 화면: 학기·수강 신청·강사·반 편성·연간계획·평가·수상 / 담임 화면 `?view=homeroom&classId=&tab=`: 출석부·학급 앨범·수업 자료·운영계획·평가·통지표). 권한 `checkKoreanSchoolAccessPermission`: 관리자·로그인 이동 화면이 한글학교인 '담당' 계정·'한글학교' 직책/업무 배정자. 담임은 학급 배정만으로 담임 화면이 열리고, '한글학교강사' 직책(본교 계정 없는 강사)은 이 화면만 쓴다 (`(app)/layout.tsx` 이동 제한, 사이드바·하단 메뉴 1개)
  * `src/app/(app)/volunteer/page.tsx` : 학생 봉사활동 계획서 및 보고서 승인 관리
* **대장 조회**
  * `src/app/(app)/attendance-registry/page.tsx` : 전교 출결 마스터 대장
  * `src/app/(app)/field-trip-registry/page.tsx` : 현장체험학습 승인 대장
  * `src/app/(app)/parents-absence/page.tsx` : 학부모 결석계 접수 목록
  * `src/app/(app)/parents-fieldtrip/page.tsx` : 학부모 체험학습 신청 접수 목록

### 나. 학부모 포털 (`src/app/parents/` & `src/app/(parents)/`)
* `src/app/parents/page.tsx` : 학부모 홈 대시보드
* `src/app/parents/login/page.tsx` : 학부모 로그인
* `src/app/parents/setup/page.tsx` : 학부모 최초 자녀 PIN 연동 및 설정
* `src/app/parents/apply/page.tsx` : 결석계 및 체험학습 신청서 작성 (1,753줄 → 846줄, `parents-apply/` 컴포넌트 호출)
* `src/app/parents/history/page.tsx` : 신청 내역 및 결과보고서 제출
* `src/app/parents/bus/page.tsx` : 스쿨버스 탑승 조회 및 '오늘 안 탐' 신청
* `src/app/parents/bus/apply/page.tsx` : 신규 스쿨버스 이용 신청서
* `src/app/parents/volunteer/page.tsx` : 봉사활동 사전 계획서 및 확인서 신청
* `src/app/parents/afterschool/page.tsx` : 방과후 수강신청 및 현황
* `src/app/parents/consultation/page.tsx` : 학부모 상담 신청
* `src/app/parents/documents/page.tsx` : 가정통신문 및 공지 목록

### 다. 단독 교사 화면 & API
* `src/app/teacher/bus/page.tsx` : 스쿨버스 탑승 지도 교사용 화면 (전체 탑승, QR 체크)
* **한글학교 공개 신청 (로그인 없음)**
  * `src/app/korean-school/apply/page.tsx` : 한글학교 수강 신청 (강좌·학년·성별·학생 이름·보호자 전화·주소·토요 스쿨버스 이용, 같은 학생 중복 신청 차단, 다른 자녀 이어서 신청)
  * `src/app/korean-school/instructor/page.tsx` : 한글학교 강사 신청 (임시 양식 — 정식 양식을 받으면 교체, 중등·외부 강사는 [시스템 접근 필요] 체크)
  * `src/app/api/korean-school/apply/route.ts` / `instructor/route.ts` : 공개 신청 API (GET 운영 학기 안내, POST 접수 — `src/lib/server/koreanSchoolPublic.ts`가 Admin SDK로 저장)
* `src/app/api/drive/` : Google Drive 연동 API (폴더 동기화, 결석계 완결 PDF 자동 아카이빙, 시트 생성 등)
  * `src/app/api/drive/archive-absence/route.ts` : 결석계 최종 승인 시 Google Drive 03_결석계(완료) 폴더에 소견서 포함 완결 PDF 자동 아카이빙
  * `src/app/api/drive/archive-handover/route.ts` : 학년 말 인수인계(업무 및 비품) 교감 최종 결재 완료 시 Google Drive 인수인계 폴더에 A4 완결 PDF 자동 아카이빙
* `src/app/api/messenger/update/[file]/route.ts` : KIS 메신저 자동 업데이트 서버 (electron-updater generic provider, Storage `messenger-updates/`의 latest.yml 직접 응답 / 설치 파일·blockmap은 다운로드 URL 리디렉트)
* `messenger/updater.js` : 메신저 자동 업데이트 (시작 15초 후·4시간마다 확인, 백그라운드 다운로드 후 재시작 안내, 트레이 [업데이트 확인])
* `messenger/renderer/icons.js` : 메신저 아이콘 (Lucide SVG 데이터, ISC — 상단 바로가기 저장값(이모지)→SVG 아이콘·색상 매핑, 설정·로그아웃 아이콘)
* `messenger/renderer/popup.html` : 메신저 우측 하단 알림 팝업 창 (바로 처리 양식, 묶음 팝업 — 결재 요청·업무 요청은 묶음별 창 1개에 건수만 올림, 2건 이상이면 목록 + [결재함 열기]/[업무 확인하기])
* `messenger/renderer/app.js` 알림 규칙 : 결재·업무 요청 묶음 팝업(`showGroupPopup`), 웹앱 '결재 중' 표시 동안 보류 후 일괄 표시(`flushHeldPopups`), 미결재 문서 평일 하루 1회 재알림(`remindPendingApprovals`, 알림함 `remind_approval_YYYY-MM-DD`)
* `messenger/renderer/org-groups.js` : 메신저 '내 그룹' 만들기·수정 대화상자 (학교 조직도와 별개인 개인 그룹, 구성원 검색·선택, 저장은 app.js가 `messenger_prefs/{email}.custom`에)
* `messenger/renderer/room-groups.js` : 메신저 대화 목록 그룹 칩([전체][안읽음][내 그룹…], › 넘김)·상단 고정 정렬과 대화방 그룹 만들기·수정 대화상자 (저장은 app.js가 `messenger_prefs/{email}.roomPins`·`roomGroups`에)
* `messenger/renderer/desktop-settings.js` : PC 메신저 설정 창(위쪽 톱니바퀴) — 알림 설정(팝업 받을 종류·방해 금지 시간·작업 표시줄 숫자, 이 PC에 저장), 언어, 바로가기 편집(관리자)
* `messenger/renderer/i18n.js` · `i18n-dict.js` : 메신저 화면 언어(한국어/English/Tiếng Việt) — 사전에 통째로 맞는 화면 문구만 바꾸고 대화·이름은 그대로, 설정 → 언어(PC)·설정 시트(휴대폰)
* `messenger/renderer/global-search.js` : 메신저 대화 내용·쪽지 통합 검색 (대화방별 최근 메시지 캐시, 일치 부분 강조·발췌) — 결과 클릭 시 app.js가 해당 메시지로 이동·강조, 쪽지는 [쪽지] 탭 상세
* `messenger/renderer/app.js` 쪽지함 : [쪽지] 탭(받은 쪽지 = 알림함 items의 type `note`, 보낸 쪽지 = `messenger_notes` fromEmail) — 쪽지는 알림함 목록·배지에서 빠지고 [쪽지] 배지로 셈 (팝업은 기존대로 1회)
* `messenger/scripts/release.mjs` : 메신저 릴리스 (`npm run release` — 버전 올리기 → NSIS 빌드 → Firebase Storage 업로드, latest.yml 마지막 업로드)
* **휴대폰 KIS 메신저 (PWA, https://app.cjwave.kr/messenger)** : 데스크톱 `messenger/renderer`를 그대로 쓰고 웹 환경 부분만 `messenger/web/`이 대신함
  * `scripts/sync-messenger-web.mjs` : `messenger/renderer` + `messenger/web` → `public/messenger/` 복사 (`npm run dev`·`build` 전에 자동 실행, 모바일 meta·스크립트 주입, sw.js 빌드 번호)
  * `messenger/web/platform-web.js` : 데스크톱 preload(`window.kis`)와 같은 API를 웹으로 구현 (로그인 토큰, 알림 카드, 웹앱 열기, 파일 올리기·받기, 알림 눌러 이동 `#nav=`)
  * `messenger/web/web-login.js` / `web-install.js` : 로그인 화면(웹앱 계정 + PC 연결 코드, `?code=` 자동 로그인) / 홈 화면 설치 안내·설치 안내 팝업(QR 접속 시, 앱 안 브라우저면 Chrome·Safari로 다시 열기)
  * `messenger/web/web-popups.js` / `web-sheet.js` / `web-view.js` : 화면 위 알림 카드(popup.html iframe, 바로 처리) / 아래에서 올라오는 시트 / 앱 안 웹앱 화면(`/messenger-auth` 자동 로그인, 파일 저장 — 아이폰은 공유 시트)
  * `messenger/web/web-exit.js` : 상단바 [앱 나가기] 버튼 (창 닫기, 닫을 수 없는 휴대폰은 닫는 방법 안내 — 로그인은 유지)
  * `messenger/web/web-mobile.js` : 모바일 조작 (화면 높이·키보드, 길게 누르기 메뉴, 휴대폰 뒤로 가기로 맨 위 화면부터 닫기, 대화방 ⋯ 메뉴)
  * `messenger/web/web-notify-settings.js` : 설정 → 알림 세부 설정 (알림 받기, 받을 종류(대화·쪽지·결재/업무·설문·기타), 미리 보기, 소리·진동, 방해 금지 시간, 앱 아이콘 숫자) — 서버 기기 등록 `prefs`로 반영
  * `messenger/web/web-push.js` : 알림 권한 안내, 푸시 기기 등록·해제, 앱 아이콘 숫자, 설정 시트(PC 메신저 켜져 있으면 휴대폰 알림 끄기·알림 테스트·로그아웃)
  * `messenger/web/sw.js` : 서비스워커 (화면 파일 캐시, 푸시 알림 표시, 알림 누르면 해당 대화방·알림으로 이동, 앱 아이콘 숫자) — `manifest.webmanifest`, `mobile.css`, `icons/` 함께
  * `src/app/messenger-phone/page.tsx` : PC에서 휴대폰 연결 코드·QR 표시 (데스크톱 메신저 [휴대폰 연결] 버튼이 엶)
  * `src/app/api/messenger/link-code/route.ts` / `link-claim/route.ts` : 연결 코드 발급(교직원, 8자리·5분·1회용, 해시만 `messenger_link_codes`에 저장) / 코드 → 메신저 로그인 토큰 (IP별 실패 제한, 교직원 재확인)
  * `src/app/api/messenger/push/route.ts` : 웹 푸시 공개키 조회, 기기 등록·해제(`messenger_push_devices`), 알림 테스트
  * `src/lib/server/messengerLinkCode.ts` / `messengerPush.ts` : 연결 코드 생성·해시 / VAPID 키 생성·보관(`messenger_secrets/webpush`) — 서버 전용
  * `functions/index.js` : Firestore 트리거 `messengerPushRoom`(새 대화) · `messengerPushInbox`(알림함 새 항목) → 휴대폰 웹 푸시 (`payload.js` 알림 문구, `send.js` 발송·만료 기기 정리, `test/` 단위 테스트)

---

## 3. 분리 및 모듈화된 핵심 컴포넌트 (`src/components/`)

### 가. 스쿨버스 교사용 화면 (`src/components/bus/`)
* `all-group-leaders-status.tsx` : 노선별 조장 탑승 현황 및 통계
* `all-students-boarding-status.tsx` : 전체 학생 탑승 상태 목록 및 필터링
* `teacher-assignment-view-dialog.tsx` : 버스별 탑승 학생 명단 및 좌석 확인 다이얼로그
* `teacher-settings-dialog.tsx` : 교사 담당 버스 설정
* `teacher-login-screen.tsx` : 교사 전용 로그인 인터페이스
* `web-copy-seat-plan-dialog.tsx` : 좌석 배치도 웹 클립보드 복사 모달
* `qr-camera-feed.tsx` : 학생 QR 스캔을 위한 실시간 카메라 피드
* `bus-page-utils.ts` : 스쿨버스 화면 전용 공통 유틸
* `BusSafetyConsentModal.tsx` : 스쿨버스 안전수칙 및 생활지도규정(제31조 2) 준수 동의서 모달

### 나. 봉사활동 관리 (`src/components/volunteer/`)
* `ApplyTabContent.tsx` : 봉사활동 개별 신청 탭
* `BatchTabContent.tsx` : 동아리/단체 봉사활동 일괄 신청 탭
* `RegistryTabContent.tsx` : 전교 봉사활동 승인 대장 탭
* `ReportTabContent.tsx` : 사후 확인서 및 결과보고서 검토 탭
* `HistoryTabContent.tsx` : 학생/학급별 봉사활동 이력 탭
* `StudentVolunteerLookup.tsx` : 개인별 누적 봉사 시간 조회(교내 명단 + 신청 봉사, 활동 내역, 엑셀)
* `school/` : 교내 고정 봉사 등록 — 학기·활동 선택(`SchoolVolunteerTab.tsx`), 명단과 시간(`RosterPanel.tsx`), 학생 추가·붙여넣기(`RosterAdd.tsx`), 엑셀 양식 받기·올리기(`RosterExcel.tsx`, 읽기 로직 `src/lib/volunteer/rosterExcel.ts`), 구독·버스 차장 맞추기(`useSchoolVolunteer.ts`)
* `src/lib/volunteer/schoolRoster.ts` : 교내 봉사 명단 모델·인정 시간·학기 판정(순수 로직), `src/lib/services/schoolVolunteerService.ts` : `school_volunteer` 저장과 버스 차장 자동 등록
* `src/lib/volunteer/records.ts` : 봉사 문서 → 학생별 인정 시간 변환·누적 계산(순수 로직), `src/lib/services/volunteerRecordService.ts` : 봉사 문서에 통합 학생 ID(`volunteerStudentIds`) 연결·학생별 조회
* `BatchSubmitDialog.tsx` : 다수 학생 일괄 등록 모달
* `StudentSearchDialog.tsx` : 봉사 대상 학생 검색 다이얼로그
* `RejectDialog.tsx` : 봉사활동 반려 사유 작성 모달
* `PrintPreviewDialog.tsx` : A4 규격 출력 미리보기 모달

### 다. 담임 학급 관리 (`src/components/teacher/homeroom/`)
* `HomeroomAttendanceTab.tsx` : 담임 일일 출석부 탭
* `ClassManagementTab.tsx` : 학급 관리 종합 탭 (칠판 알림, 숙제 확인, 행동 관찰, 기록·상담, 월별 현황, 자료 공유, 수업 도구 7대 서브탭 오케스트레이션)
* **`class-management/` 서브 모듈**:
  * `HomeworkTabContent.tsx` : 미확인 과제 통합 피드, 시간순 정렬 및 담임 확인 처리
  * `HomeworkArchiveView.tsx` : 확인된 숙제 아카이브 보관함, 학생별 제출 통계/4단계 평가 산출 및 XLSX 다운로드
  * `RecurringHomeworkDialog.tsx` : 정기 과제(반복 과제) 설정 팝업 — 매주/격주/매월 주기, 요일/날짜 선택, 기간 설정, 활성/일시중지 토글, 삭제 관리. 해당 날짜 도달 시 자동 과제 추가 트리거 연동
  * `BehaviorTabContent.tsx` : 학생 행동특성 및 종합의견 기록
  * `MemoTabContent.tsx` : 일일 메모 및 특이사항 관리
  * `MatrixTabContent.tsx` : 학생 평가 매트릭스 뷰
  * `ReviewTabContent.tsx` : 학기말 종합 평가 검토 탭
  * `BehaviorInputDialog.tsx` : 행동 기록 빠른 입력 팝업
  * `EditHomeworkDialog.tsx` : 과제 수정 모달
  * `MemoHistoryDialog.tsx` : 과거 메모 이력 조회 모달
* **`tools/` (수업 도구 종합 서브 모듈)**:
  * `ClassToolsMainTab.tsx` : 수업 도구 메인 컨테이너 (자리 배치, 칭찬, 숙제, 칠판, 뽑기, 팀 나누기 6대 핵심 도구 탭 및 전체화면 오케스트레이션)
  * `PraiseTabContent.tsx` : 칭찬 전용 탭 (우리 반 칭찬 온도계 게이지 및 학생별 10개 단위 보석 티어 칭찬 도장판 그리드, 원터치 칭찬 부여)
  * `RandomPickerTab.tsx` : 1~12명 발표자 및 인원 랜덤 뽑기 탭 (원클릭 칩 선택, 긴장감 넘치는 롤링 셔플 애니메이션, 당첨자 영웅 카드 및 즉시 칭찬 연동)
  * `TeamGeneratorTab.tsx` : 모둠/팀 나누기 탭 (팀 개수/팀당 인원수 분할, 성별 균등 배분, 팀별 컬러 카드, 팀장 랜덤 뽑기, 명단 복사 및 A4 인쇄)
  * `EditTeamModal.tsx` : 모둠/팀 커스텀 설정 모달 (팀 이름 임의 변경, 8대 테마 색상 팔레트 선택, 팀장 수동 변경 및 자리배치 책상 색상 실시간 연동)
* **`seating/` (자리 배치 & 칭찬 관리 서브 모듈)**:
  * `SeatingTabContent.tsx` : 자리 배치 & 칭찬 관리 메인 탭 컨테이너 (배치도 선택/생성/저장/삭제, 뽑기/팀 나누기 슬라이드 다운 탭 바 오케스트레이션, 카운트다운/결과 모달, A4 인쇄/명단 복사)
  * `SeatingBoardView.tsx` : 교실 칠판 및 좌석 그리드 뷰 (우클릭 학생 카드 모달 연동, 팀 나누기 연동 책상 색상 통일 및 팀 배지, 등급 아이콘 연동 별 배지, 룰렛 하이라이트 애니메이션, 사진 숨김 모드 2단 분리)
  * `SeatingPraiseWidget.tsx` : 자리 배치도 내 칭찬 현황 접이식(Collapsible) 위젯 (학급/분단/팀 드롭다운 선택, 실시간 온도계 및 통계 카드, 칭찬 탭 디폴트 뷰 연동)
  * `SeatingPickerBar.tsx` : 자리 배치도 상단 슬라이드 다운 발표자 뽑기 탭 바 (인원수 증감, 성별 필터, 중복 제외, 룰렛 트리거)
  * `PickerResultModal.tsx` : 발표자 뽑기 당첨 결과 축하 팝업 모달 (당첨 학생 대형 카드, 성별/번호, 원터치 칭찬 도장, 다시 뽑기)
  * `SeatingTeamBar.tsx` : 자리 배치도 상단 슬라이드 다운 팀 나누기 탭 바 (나누기 방식/팀 수 선택, 팀별 명단 보기 메뉴, 팀 나누기 실행)
  * `TeamResultModal.tsx` : 팀 나누기 결과 팝업 모달 (각 팀별 이름, 색상 팔레트, 팀원 목록 및 자리배치도 실시간 색상 연동 확인)
  * `TeamListModal.tsx` : 팀별 상세 명단 확인 및 팀 이름/색상 수정 모달
  * `StudentDetailModal.tsx` : 좌석 우클릭 시 화면 중앙 대형 학생 정보 카드 및 수업·학급 관리 톱니바퀴 모달 (대형 프로필/아바타, 번호/성명/성별/팀 배지, 칭찬 게이지, 관리 4대 탭: 내 PC 사진 파일 직접 등록 및 용량 자동 최적화/16종 캐릭터 아바타 등록/복원, 과제 제출 토글/통계, 칭찬 점수/사유 가산, 상담·관찰 일지 등록/열람/삭제)
  * `PraiseModal.tsx` : 좌석 클릭 시 학생 칭찬 포인트 부여/차감(+1, +2, +3, +5, -1), 칭찬 등급 직관적 아이콘(새싹/줄기/꽃봉오리/열매/나무/황금숲) 표출, 칭찬 사유 태그 및 좌석 고정/이동/비우기 관리 모달 (자리배치도에서는 상단에 오늘 출결 드롭다운 표시)
  * `SeatingAttendanceSelect.tsx` : 학생 관리 팝업 상단 오늘 출결(출석/결석/조퇴/개별하교) 드롭다운 — saveHomeroomAttendanceAndSync로 담임 출석부·스쿨버스 notBoarding·방과후 출석부 동시 반영, '전출 신청/수정/취소' 항목(TransferRequestDialog → 학적 담당자 요청, 예정일까지 명단 유지, 전출 D-day 배지)
  * `TransferRequestDialog.tsx` : 담임 전출 신청 입력창 — 유형(전출/면제/기타)·전출 예정일·가는 학교·사유, 7일 이내 경고, '신청 후 담임이 할 일' 안내
  * `PraiseGaugeBar.tsx` : 학급 전체/분단별/모둠별 3대 뷰 전환 칭찬 온도계 프로그레스 바, 다주기(오늘/이번주/월간/학기/연간) 목표 드롭다운 선택 및 목표 점수 설정 팝오버, 실시간 집계 게이지 & 1등 왕관 배지 바
  * `PraiseGrowthSettingModal.tsx` : 칭찬 시스템 관리 통합 모달 (칭찬 성장 체계/티어 가이드 탭 & 포인트 통장 및 보상 관리 탭 2분할 제공)
  * **`reward/` 서브 모듈 (포인트 통장 및 보상 관리)**:
    * `RewardManagerTab.tsx` : 학급 포인트 통장 & 보상 관리 메인 탭 컨테이너 (포인트 통장 현황, 보상 아이템 목록, 거래 내역 3대 서브 탭 제어)
    * `AccountListSubTab.tsx` : 학생별 포인트 통장 잔액 현황, 시중 유통 포인트 통계, 보상 교환 처리 및 포인트 수동 지급/차감 모달
    * `RewardItemSettingSubTab.tsx` : 교사 보상 아이템 목록 설정 (쿠폰, 특권, 상품 등 아이템 추가/수정/삭제, 활성화 토글, 기본 추천 보상 복원)
    * `TransactionHistorySubTab.tsx` : 포인트 적립(+), 보상 교환 소비(-), 수동 조정 내역 시간순 타임라인 및 필터 검색
  * **`promotion/` 서브 모듈 (칭찬 성장 등급 승급 축하 순차 팝업)**:
    * `PraisePromotionModal.tsx` : 등급 승급 축하 팝업 모달 (복수 승급 시 등급별 그룹화, 높은 등급부터 순차 팝업 큐 제어, 학생 사진/이름/승급 등급/축하 멘트)
    * `ConfettiCanvas.tsx` : 모달 오픈 시 화면 전면 화려한 축하 폭죽 파티클 렌더링 캔버스 엔진
  * `SeatingDisplayToggles.tsx` : 자리배치도 내 칭찬 현황 바 및 책상 등급 노출 여부를 제어하는 컴팩트 토글 컨트롤러
  * `ViewOptionsPopover.tsx` : 학생 사진, 칭찬 포인트, 모둠/학급 게이지, 성별 배지 표시 여부를 켜고 끄는 선택적 보기 설정 팝오버
  * `SeatingConfigModal.tsx` : 자리배치도 대형 설정 모달 (분단형, 모둠형, 자유형 3대 대형, 짝꿍 성별 설정, 결과보기 효과 선택)
  * `StudentAssignModal.tsx` : 좌석 사전 지정(고정 핀) 및 학생 수동 배정/고정 해제/비우기 모달
  * `CountdownOverlay.tsx` : 3, 2, 1 카운트다운 및 줄바꿈 없는 고급 '배정 완료!' 축하 카드 오버레이 애니메이션
* `GradeMaterialsTab.tsx` : 학년 자료실 탭
* `ParentConsultationTab.tsx` : 학부모 상담 관리 탭
* **`parent-communication/` (학부모 소통 종합 서브 모듈)**:
  * `ParentCommunicationTab.tsx` : 학부모 소통 메인 컨테이너 (알림장, 메신저, 학부모상담 3대 하위탭 오케스트레이션)
  * `ParentNoticeTab.tsx` : 학급 알림장 하위탭
  * `ParentMessengerTab.tsx` : 학부모 1:1 메신저 하위탭
* `HomeroomProxyApplyForm.tsx` : 담임 대리 결석/체험학습 신청 폼

### 라. 보건 및 감염병 관리 (`src/components/health/`)
* `HealthRecordManagement.tsx` : 건강기록부 관리 메인 컨테이너 (인적사항, 검진, PAPS 연동)
* `DiseaseSurveillanceManagement.tsx` : 감염병 및 질병 현황 모니터링 관리 컨테이너 (초·중등·교직원 분리, 결석/발생 핀포인트 대장, 월간/연간 인쇄 및 엑셀)
* **`transfer-health-record/` 서브 모듈**:
  * `TransferHealthRecordTab.tsx` : 보건 관리 [전출생 건강기록부] 탭 — 전출자 정보(학년·반·번호·구분·예정일·가는 곳·담임)와 업로드 요청 목록, 건강기록부 엑셀 업로드·다시 올리기 (메신저 팝업 업로드와 같은 업무 요청에 저장)
* **`disease-surveillance/` 서브 모듈**:
  * `types.ts` : 감염병 및 질병현황 공통 타입, 통계 인터페이스, 공통 질병 메타데이터
  * `AbsenceDiseaseSelector.tsx` : 결석계 전용 질병 형태(단순/감염/식중독) 3대 탭, 병명 검색/칩 선택, 직접 입력 및 상세 증상 입력 컴포넌트
  * `DiseaseStatsCards.tsx` : 핵심 4대 대시보드 통계 카드 (결석/질병 수, 발생 학급/부서 수, 격리 수, 다발 병명)
  * `DiseaseToolbar.tsx` : 대상/연월/연간 전체 선택 툴바, 인쇄/엑셀/등록 액션 바, 검색 및 병명 필터
  * `DiseaseTable.tsx` : 발생 학급/부서 핀포인트 테이블 (병명 클릭 수정, 등교·출근재개/격리 빠른 전환, 삭제)
  * `DiseaseAddDialog.tsx` : 신규 감염병 및 질병 환자 발생 등록 모달 다이얼로그 (학생 검색 / 교직원 입력 지원)
  * `DiseaseEditDialog.tsx` : 담당자 질병명 및 분류 직접 수정 모달 (원본 사유 확인, 빠른 칩 입력, 표준 병명 입력)
  * `DiseaseCertificateDialog.tsx` : 소견서/진단서 사진 원본 확인, 사진 교체 등록 및 보건교사 직권 제출완료/미제출 관리 모달
* **`src/components/teacher/disease/` (교직원 건강/질병 신고 모듈)**:
  * `StaffDiseaseForm.tsx` : 교직원 건강/질병 직접 신고서 작성 폼 (병명 선택, 기간, 소견서 사진 첨부)
  * `StaffDiseaseHistory.tsx` : 내가 신고한 질병 내역 리스트 및 출근완료(완치) 전환 테이블
* **`src/components/teacher/inspection/` (물품 검수조서 — 검사검수)**:
  * `InspectionForm.tsx` : 작성 폼 조율 (검증·첫 오류 포커스, 사진 업로드, 임시 저장, 영수증 사용액 자동 맞춤, 교감 결재 요청, 출력 미리보기·출력, 서명 미등록 시 서명 등록)
  * `InspectionBasicSection.tsx` : 사업명 · 납품처/납품일(여러 곳) · 검수일 · 내 직책
  * `InspectionItemsSection.tsx` : 검수 내역 품목(품명·모델명·단위·계약/검수 수량·단가, 금액 자동 계산) + 세금 적용·세율·최종 금액 + 품목별 검수 사진, 200만동 이상 '사진 필수'
  * `InspectionReceiptSection.tsx` : 영수증 [사진 올리기]/[빈칸(직접 붙이기)] 선택, 카드종류·명의자(입금자)·사용액(마지막 결제는 최종 금액 나머지로 자동)
  * `InspectionHistory.tsx` : 내 검수조서 목록 (임시 저장본 [이어 쓰기]·[삭제], 상신 문서 [재사용]·결재 완료 [출력]·반려/회수 [삭제])
  * `InspectionSheets.tsx` : 출력물 미리보기 (인쇄 팝업과 같은 HTML)
  * `InspectionFormView.tsx` : 결재 상세(document-view)용 검수조서 보기
  * `receipt-autofill/` : 영수증 사진으로 자동 작성 — `ReceiptAutofill`(상단 [영수증 사진 고르기] 배너, 결과를 납품처·품목·세율에 병합 + 사진을 영수증 칸에 첨부), `ReceiptAutofillDialog`(장별 인식 진행·중복 의심 표시·반영 확인), `ReceiptCard`(사진 ↔ 납품처·날짜·품목 표 수정, 단가×수량≠금액·합계 불일치 강조), `types.ts`
  * `InspectionFieldBits.tsx` : 인라인 오류·사진 고르기 버튼·썸네일 공용 조각
* **`src/components/teacher/development/` (연수/자기계발 — 교직원 연수·동아리·연구회)**:
  * `management/` : 담당자용 [운영 관리] 탭 — `ManagementPanel`(조율), `KindCard`(구분별 현황), `DistributeDialog`(예산 총액·모임별 배분), `PlanDialog`(운영 계획 작성·결재), `PlanReportBadge`
  * `constants.ts` : 구분별 명칭·분류·운영자 호칭, 상태 배지, 관리 권한 판정, 기간·누적 시간 도우미
  * `GroupList.tsx` : 구분별 목록 (검색, 전체/내 참여/모집중/운영중/종료 필터, 만들기)
  * `GroupCard.tsx` : 모임 카드 (상태·분류·역할 배지, 일정·기간·장소, 인원/정원, 내 참석 시간, [참여 신청])
  * `GroupFormDialog.tsx` : 만들기/수정 모달 (이름 필수 인라인 오류, 분류·상태, 강사·장소·일정·기간·정원·이수 기준 시간)
  * `GroupDetailDialog.tsx` : 상세 모달 조율 (참여/탈퇴, 정보 수정·삭제, 활동 기록·회원 탭, 확인 대화상자)
  * `ActivitiesPanel.tsx` · `ActivityFormDialog.tsx` : 활동 기록(연수 차시·모임·협의회) 목록과 작성 모달 (날짜·인정 시간·내용·참석자 체크)
  * `MembersPanel.tsx` · `InviteMembersDialog.tsx` : 회원 명단(참석 시간·이수 여부·제외)과 교직원 검색 추가 모달 (메신저 알림)
  * `MyDevelopmentSummary.tsx` : 나의 이력 (구분별 참여 수·인정 시간, 참여 목록과 이수 여부)
  * `bulk-import/groupExcel.ts` : 연수·동아리·연구회 엑셀 일괄 등록 양식 만들기(작성 안내 시트 포함)와 읽기 — 운영자·회원은 교직원 이름 또는 이메일로 찾고, 같은 학년도 같은 이름·날짜·상태·정원 오류를 줄별로 표시
  * `bulk-import/GroupBulkImport.tsx` : 목록 툴바 [양식] [올리기] 버튼과 올리기 미리보기(정상·오류 줄) → 정상 줄만 등록, 회원은 메신저 팝업으로 알림
  * `BudgetOverview.tsx` : [운영 관리] 탭의 모임별 활동비 배정 표 (구분 필터, 산정·배정액·사용액·잔액, [배정/관리])
  * `BudgetDialog.tsx` : 활동비·회비 관리 모달 — [배정] [영수증·검수조서] [회비] 탭. 배정 탭은 (인원 기준 1인당×인원[현재 회원 수/직접 입력] 또는 총 운영비, VND/KRW, 비고, 배정 취소)
  * `finance/` : 모임 돈 관리 — `BudgetUsePanel`(활동비 배정액·사용액·잔액, 영수증 등록), `BudgetInspectionDialog`(검사검수 `InspectionForm`을 띄워 상신·차감, 반려 건 다시 작성), `LinkInspectionDialog`(이미 상신한 내 검수조서 연결), `DuesPanel`·`DuesRoundCard`·`DuesQrField`(회비 통장 QR 등록)·`DuesPayDialog`(금액 든 QR·은행 앱 열기)·`DuesRoundFormDialog`(회비 걷기·납부 명단·알림·독촉·장부), `SpendFormDialog`(영수증/회비 장부 입력), `useFinance`(실시간 구독), `FinanceBits`(공용 조각)
  * `BudgetSummary.tsx` : 상세 모달의 활동비 블록 (배정 내역, 회원 수 변동 경고, 담당자 [활동비 배정/변경])
* **`record-management/` 서브 모듈**:
  * `InputTabContent.tsx` : 신체검사 및 건강기록 측정치 입력 탭
  * `OutputTabContent.tsx` : 학급/학년별 통계 및 결과 통지표 출력 탭
  * `HealthConfigPanel.tsx` : 검사 항목 및 정상 범위 설정 패널
  * `InstitutionDialog.tsx` : 구강/건강검진 외부 의료기관 관리 모달
  * `LegacyImportDialog.tsx` : 기존 건강기록부(Student Info 양식) 다중 파일 일괄 이관 모달
  * `parseLegacyHealthExcel.ts` : 기존 시스템 건강기록부 엑셀 파서·학생 매칭·병합 유틸리티
  * `LocalBadge.tsx` : 보건 공통 검사 상태 표시 배지

### 마. 체육 관리 및 팀 밸런서 (`src/components/pe/`)
* `TeamBalancer.tsx` : AI 기반 자동 팀 밸런서 컨테이너
* **`team-balancer/` 서브 모듈**:
  * `SetupTabContent.tsx` : 종목, 대상 학급, 밸런스 가중치 설정 탭
  * `TeamsTabContent.tsx` : 편성된 팀 목록, 전력 지수, 조정 탭
  * `StudentsTabContent.tsx` : 대상 학생 전력 랭킹 및 명단 탭
  * `StudentMoveDialog.tsx` : 수동 학생 팀 맞교환/이동 모달
  * `ScoutingReportDialog.tsx` : AI 전력 분석 리포트 모달
* `MeasurementManagement.tsx` : PAPS 측정 관리 메인
* `PapsReportPrintDialog.tsx` : PAPS 학생 체육 성장 리포트 A4 인쇄 다이얼로그 (GloNaCal 테마, 5대 요인 레이더 차트, 학교 심볼 로고 탑재)
* `kisSymbolBase64.ts` : PAPS 성장 리포트 전용 호치민시한국국제학교 공식 심볼 로고 Base64 에셋
* `RecordInput.tsx` : PAPS 종목별 수기 기록 입력
* `record-input/recordExcelImport.ts` : 기록 입력 엑셀 템플릿 업로드 파싱·학생 매칭(학년·반·번호·이름 일치, BMI는 키·몸무게)
* `ClassAnalytics.tsx` : 학급별 체력 분석 통계
* `Ranking.tsx` : 학년/전교 PAPS 랭킹
* `RecordBrowser.tsx` : 기록 조회 (PAPS 종합 / 종목별 기록 / 개인별 기록 탭)
* **`student-record-lookup/` 서브 모듈** (기록 조회 > 개인별 기록 탭):
  * `StudentRecordLookup.tsx` : 학생 이름 검색, 종목별 최고 기록 미리보기, 전체/PAPS 기록 추출 버튼
  * `studentRecordSummary.ts` : 학생별 종목 최고 기록 선별(여러 회차 → 1건) 및 PAPS 종합 산출
  * `exportStudentRecordXlsx.ts` : 개인 기록 xlsx 생성(exceljs) — PAPS: 학교 전출 양식(학년도~체중 11열 2행, 체력요인별 실측 종목 중 고득점 종목 자동 선택), 전체: A4 1장 기록표
* `SportsClubManagement.tsx` : 학교 스포츠클럽 관리
* `TournamentManagement.tsx` : 대진표 및 토너먼트 관리

### 바. 학부모 신청서 모바일/데스크탑 서식 (`src/components/parents-apply/`)
* `MobileFormCard.tsx` : 결석계/체험학습/결과보고서 3종 모바일 통합 카드 UI (최대 5개 첨부 지원)
* `DesktopAbsenceForm.tsx` : 데스크탑 결석계 A4 공식 서식 (최대 5개 첨부 지원)
* `DesktopFieldTripForm.tsx` : 데스크탑 교외체험학습 신청서 A4 서식
* `DesktopFieldTripReportForm.tsx` : 데스크탑 교외체험학습 결과보고서 A4 서식
* `AbsenceEditDialog.tsx` : 결석계 직접 수정 다이얼로그 (학부모/담임교사 수정, 독감/감염병 전환, 기간/사유 변경, 최대 5개 첨부 및 전교 4대 시스템 실시간 재동기화)
* `AbsenceDocDateFields.tsx` : 결석계 수정 다이얼로그의 담임 전용 문서 날짜(작성일·확인일) 입력 칸
* `PinModal.tsx` : 학부모 2차 인증 PIN 입력 모달
* `ConfirmSubmitModal.tsx` : 신청서 최종 제출 확인 다이얼로그

### 사. 교원 복무 신청 (`src/components/teacher-duty/`)
* `TravelItemsSection.tsx` : 출장 일정, 목적지, 동행자 관리 섹션
* `StudyAbroadPlanSection.tsx` : 교육공무원법 제41조 국외자율연수 계획서 섹션
* `RepeatTravelDialog.tsx` : 출장 요일 반복 및 동행자 일괄 지정 모달

### 아. 부서 업무 및 주간 교육계획 (`src/components/tasks/`)
* `create-department-task-dialog.tsx` : 부서 업무 기안 다이얼로그
* `TaskTypeConfigSection.tsx` : 업무 유형 및 결재선 설정 섹션
* `EventDetailsSection.tsx` : 행사/일정 세부 사항 입력 섹션
* `TransferHealthRecordUploadWatcher.tsx` : 보건교사 화면 왼쪽 아래 '전출자 건강기록부를 출력해 주세요' 카드 — [출력 완료] 시 담임에게 보건실 수령 알림, 미처리 시 접속할 때마다 표시 ((app)/layout.tsx 에 장착)
* `TransferEvalRequestWatcher.tsx` : 교과 담당 화면 가운데 아래 '전출자 평가 입력 요청' 카드 — [입력하러 가기](NEIS)·[입력 완료](담임 알림, 완료 후 다시 뜨지 않음) ((app)/layout.tsx 에 장착)
* `TransferPapsRequestWatcher.tsx` : 체육 담당 화면 오른쪽 아래 '전출 학생 PAPS 기록 확인' 카드 — [입력하러 가기](해당 학생 개별 입력창)·[입력 완료](5대 요인 재확인)·[PAPS 측정 미실시] ((app)/layout.tsx 에 장착)
* `submit-department-task-dialog.tsx` : 업무 제출 다이얼로그 (확인형 / 취합 표형 / 행사 학년별 세부계획형 / 일반 업무형 분기, 업무 위임)
* `GeneralTaskSubmitSection.tsx` : 일반 업무(파일 제출·의견 작성) 단순 제출 화면 (파일 1개·웹 링크·의견, 필수 항목 인라인 오류)
* `EditDepartmentTaskDialog.tsx` : 요청한 업무 수정 창 (제목·요청 내용·마감일, 미제출 대상자에게 메신저 변경 알림 `department_task_update`)
* `AssignedTaskRow.tsx` : 나의 업무 대시보드 할당 업무 행 (나에게 할당된 업무 / 완료한 업무 탭 공용, `isTaskDoneForMe` 받는 쪽 완료 판정 — 반복 업무 제외, `isRequesterDone` 요청자 확인 완료/마감 판정, `isTaskHiddenFor`·`TaskHideButton` 완료 업무 내 목록 숨기기/다시 표시)
* `DoneTasksControls.tsx` : 완료 업무 목록 정리 도구 ([완료 업무 모두 숨기기] / [숨긴 업무 N건 보기] 토글, 완료한 업무·요청 업무 완료 공용)
* `create-weekly-proposal-dialog.tsx` : 주간 교육계획안 제출 모달
* `create-weekly-schedule-dialog.tsx` : 주간 주요일정 등록 모달

### 자. 시스템 설정 및 조직도 (`src/components/settings/`, `src/components/settings-modal.tsx`)
* `settings-modal.tsx` : 시스템 환경설정 메인 모달 (일반, 학사일정, 조직도, 전결규정, 사용자, 감사로그 탭 통합 관리, 교직원 테이블 내 '서명/도장' 컬럼 및 서명 등록/미등록 필터, '담당 시설(학급)' 컬럼·배지 표출)
* `settings/OrgSettingsTab.tsx` : 조직도 관리 메인 탭 (학교 리더십, 업무 담당, 학년별 담임/교과, 부서 관리, 시설 및 학급 5대 서브탭 오케스트레이션)
* `settings/FacilitiesOrgTab.tsx` : [시설 및 학급] 전용 조직도 서브탭 (학교 전체 시설/학급 등록·수정·삭제, 순수 교직원 인라인 담당 배정, 차년도 학급 및 시설 매핑 토글, 2026년 시설/담당자 ➔ 2027년 시설/인수자 4단 확장 헤더 테이블 및 일괄 저장 지원)
* `settings/TeacherSignatureProxyModal.tsx` : 교직원 서명/도장 확인 및 대리 등록 모달 (실제 서명 판별 및 검증, 결재란 직인 날인 예시 시뮬레이션, 도장/서명 사진 초경량 투명화 최적화, 직접 그리기 서명패드 및 대리 등록·삭제 지원)

### 차. 학년 말 인수인계 및 비품 인계서 (`src/components/handover/`) & 졸업 업무 (`src/components/graduation/`)
* `src/components/graduation/GraduationOverviewCards.tsx` : 졸업 대상자/사정 완료/프로필 누락/체크리스트 진행률 통계 카드
* `src/components/graduation/GraduationRosterTab.tsx` : 6학년 졸업 대상자 명부, 영문명/사진 확인, 사정 상태·수상/비고 관리 및 엑셀 다운로드
* `src/components/graduation/GraduationChecklistTab.tsx` : 졸업 준비 업무 체크리스트 추가/완료/삭제 및 기본 템플릿 생성
* **`src/components/graduation/assessment/`** : [졸업사정] 탭 — KIS대상·대외상 선정 기초 자료 (`GraduationAssessmentTab` 위원 권한·구독·순위 계산 조율, `AssessmentInputPanel` 반·입력 영역 선택, `GradeFromSelect` 배점표의 봉사·수상 시작 학년 선택, `BasicInputTable` 재학·공로·수상·봉사·팝스, `SubjectInputTable` 과목별 1·2학기 수행평가·베트남어 레벨, `BehaviorInputTable` 행동발달 상·중·하 비율 확인·감점, `AssessmentRankingTable` 학년/반 순위·동점자 처리·순위명부 엑셀, `AssessmentRulesPanel` 위원 명단·회의 기록·산정 마감일·규정 확정, `AssessmentRulesEditor` 배점표 편집, `MaxScoreSummary` 배점표 총점(만점)·영역별 최대 점수 요약, `SubjectScoreExample` 교과 수행평가 계산 예시(현재 배점표 값으로 계산), `ScoreCells` 칸 입력·점수 표시·시스템 제안값(SuggestHint), `AutoFillBar` 시스템 자료 불러오기·빈 칸만 채우기/시스템 값으로 바꾸기, `useAssessmentSources` 팝스·봉사 제안값 로드·6학년 베트남어 수준별 그룹, `rowTypes`, `awards/` 시상 화면(`AwardsPanel` 시상 확정·결과 보고 기안·특기상 입력 요청 메신저 팝업, `AwardListEditor` KIS대상·대외상 순서·인원·지정 수상자, `AwardAllocationTable` 배정 결과·동점·지정 오류 점검, `SpecialtyTable` 특기상 1인 1수상·6년 개근상); 전출 신청 학생은 순위 제외·차순위 승계)
* `src/lib/graduation/assessment/` : 졸업사정 순수 로직 (`types.ts` 모델, `defaultRules.ts` 2026 규정 기본 배점·동점자 순서·normalizeRules, `scoring.ts` 항목별 점수·총점·순위(rankResults)·행발 비율, `permission.ts` 위원회 구성·권한, `exportExcel.ts` 3시트 순위명부, `awards.ts` 시상 배정(순위대로·중복 없음·지정 학생 제외 후 차순위 승계)·특기상 점검, `awardReport.ts` 결과 보고 기안 본문·붙임 명단 HTML, `autofill.ts` 팝스 2등급↑ 종목 수·봉사 시간 매칭(그해 이름+학년+반 3중 일치)·베트남어 레벨 대응)
* `src/lib/bus-guidance/` : 차량 안전 탑승 지도요청서 모델·차수·기본 문구·검증(`types.ts`, `logic.ts`), 지도요청서·내부결재 기안문 인쇄 HTML과 /new 초안(`printHtml.ts`)
* `src/components/bus/guidance/` : 스쿨버스 학생카드 > 지도요청서 작성·출력 팝업 (`GuidanceRequestDialog` 조율, `GuidanceForm` 입력, `GuidanceHistory` 발급 이력)
* **`src/components/safety/guidance/`** : 학생 안전지도 관리 > 3. 학생 생활지도 (`StudentGuidanceTab` 학년도·화면 선택, 구독·저장·메신저 소집 알림 조율; `PreventionPanel`·`PreventionItemDialog` 학교폭력 예방교육 학기별 계획·실시 기록·계획/결과 기안; `CommitteePanel`·`CommitteeMembersDialog`·`MeetingDialog` 선도위원회 위원·회의·회의록; `CasesPanel`·`CaseCreateDialog`·`CaseDetailDialog` 사안 접수~종결; `StudentPicker` 학생 선택, `fields` 입력 칸 공용)
* `src/lib/student-guidance/` : 생활지도 모델(`types.ts`), 조치 목록·진행 단계·검증·기본 예방교육 계획·열람 권한(`logic.ts`), 출석 통지서·조치 결정 통지서·회의록 인쇄(`printHtml.ts`), /new 기안 초안(`drafts.ts`, 선도위원회 기안은 학생 이름을 가림)
* `src/lib/student-council/` : 학생 자치 모델·로직 (`types.ts` 임원 직(졸업사정 공로 키와 같음)·학기 문서·학생 이력, `logic.ts` 인원·겸직 점검, 학생 이력 병합, 학생별 직별 횟수)
* **`src/components/teacher/homeroom/transfer/`** : 담임 전출 처리 진행 (`TransferProgressButton` 담임 업무 상단 바 학급 배지 옆 [전출 처리 진행 n/N] 버튼 — 학급에 전출 신청 학생이 있을 때만, `TransferChecklistDialog` 학생별 단계형 체크리스트 팝업(지금 할 일·단계 기한·진행률, 체크 즉시 저장), `TransferReadyPanel` 전출 전 단계 완료 시 학적 담당자에게 [준비 완료 보내기], `TransferEvalGuide` 전출 시기별 평가 기준표; `TransferFormDownloadButton` 원서 작성 항목의 [원서 양식 내려받기] — 학생 정보를 채운 HWPX; `TransferPapsDownloadButton`·`exportTransferPaps` 건강기록부 항목의 PAPS 기록(5·6학년만) — 5대 체력요인 판정, 모두 있으면 [PAPS 기록 내려받기], 모자라면 체육 담당 확인 요청·응답 상태; `TransferEvalRequestButton` 교과학습발달상황 항목의 [교과 평가 요청] — 학생을 가르친 교과 담당 선택·교사별 입력 완료 상태; `TransferFollowupButton` 학적 담당자가 [전학 처리]를 마친 학생의 [전출 후 확인 n] 버튼·팝업(체크리스트 마지막 단계, NEIS 학적 확인); `TransferCancelButton` 체크리스트 하단 [전출 신청 취소](한 번 더 확인); `TransferHealthRecordDownload` 건강기록부 항목에서 보건교사가 올린 건강기록부 내려받기(없으면 '아직 준비되지 않음'·업로드 요청 버튼); `useTransferRequestActions` 전출 신청·수정·취소 공용 훅 — 자리배치도·출석부 오늘 출결 드롭다운 공용)
* `src/components/student-records/TransferRequestsTable.tsx` : 전출 신청 학생 표 — 유형·예정일(D-day)·확정일·가는 학교·명단 유지 여부, [전학 처리](purge) 확정·[되돌리기], 학생별 [체크리스트 n/N]
* `src/components/student-records/TransferManagerChecklistDialog.tsx` : 학적(전출) 담당자 체크리스트 팝업 — 서류 받기·확인 → 결재·행정실 이관 → NEIS 전출/면제 처리(문구 복사), 항목 정의는 `src/lib/students/transferManagerChecklist.ts`
* `src/components/student-records/TransferConfirmedDateCell.tsx` : 전출 표 '확정일' 칸 (날짜 입력 + [저장] → setTransferConfirmedDate)
* `src/components/student-records/AttendanceShortcutCards.tsx` : 학생출결 업무 바로가기 카드 (전교 출석부·결석계 보관함·체험학습 문서함)
* `src/app/handover-write/page.tsx` : KIS 메신저 전용 인수인계 작성 창 (포털 레이아웃 없음, 기본=업무·비품 인수인계서 탭 선택 작성(`?tab=fixture`) / `type=receive` 업무 인수 확인 / `type=fixture-receive` 비품 인수 확인, /messenger-auth 자동 로그인 경유)
* **`src/components/handover/messenger-write/`** : 메신저 작성 창 화면 (`HandoverWriteTabs` 업무/비품 탭 + 제출 여부 배지, `WriteWindowStatus` 공용 상태 화면, `DutyHandoverWriteView`, `DutyReceiveWriteView`, `FixtureHandoverWriteView`, `FixtureReceiveWriteView` — 웹앱 작성기·인수 확인 모달 재사용)
* **`src/components/handover/next-year-roster/`** : 교무부장 총괄 관리 [차년도 업무분장표] (`NextYearDutyRosterEditor` 분장표 편집·저장 및 인계서 재연결, `RosterRoleRow` 차년도 업무명·담당자·넘겨받을 올해 업무 한 줄, `AssigneePicker` 담당 교사 선택, `SourceDutyPicker` 올해 업무 다중 선택)
* `src/app/(app)/teacher/handover/page.tsx` : 학년 말 인수인계 통합 메인 페이지 (업무 인수인계 vs 비품 인수인계 2대 메인 모드 탭, 교무부장/관리자 전용 상단 인수인계 제어 토글 `[열림(잠그기)] / [잠김(열기)]`, 전역 마감 배너 및 잠금 상태 하위 전파)
* `src/components/handover/admin/HandoverNoticeSendDialog.tsx` : 교무부장 학년 말 인수인계 알림 팝업 발송 창 (업무·비품 인수인계 탭 공용, 업무+비품 인계서 통합 작성 요청 / 통합 인수 확인 요청) ([작성 요청]/[인수 확인 요청] 종류 선택, 수신자 대상 전체 또는 직접 선택, 이미 제출·확인한 사람 제외 — 웹앱·KIS 메신저 동시 발송)
* `src/components/handover/popup/HandoverPendingStatusDialog.tsx` : 웹 로그인 시 미제출 인계서 안내 팝업 (업무·비품 인계서별 제출 현황, 아직 제출하지 않은 인계서로만 [작성하기]/[비품 인계서로] 바로가기, 하루 한 번)
* `src/components/handover/admin/HandoverExcludeDialog.tsx` : 교무부장 명렬표 [제외] — 업무 인수인계서 작성 대상 제외 사유 입력 창 (원어민 교사·베트남어 강사 등 빠른 선택)
* `src/components/handover/admin/ExcludedFacultySection.tsx` : 명렬표 하단 「작성 대상에서 제외된 교원」 접이식 목록 및 [다시 포함]
* **`src/components/handover/fixture/` (학급・특별실 비품 인수인계 모듈)**:
  * `FixtureHandoverMainTab.tsx` : 비품 인수인계 종합 대시보드 및 서브탭 (잠금 상태 연동, 제출 완료 전용 뷰/회수 액션 전환, 내 작성/수정, 수신 비품 목록, 교무부장 총괄 확인, 교감 최종 결재, 전체 목록)
  * `FixtureHandoverEditor.tsx` : 비품 인계서 작성/수정 에디터 (시스템 설정 [시설 및 학급] 실시간 연동, 특별실 검색 및 정식 시설 칩 선택기, 윈도우 비밀번호 가로 행 입력, 교원 전용 후임 인수자 자동완성 검색, 잠금 시 비활성화)
  * `FixtureHandoverViewer.tsx` : 비품 인계서 상세 뷰어 (A4 인쇄 미리보기, 인계자 제출 회수 기능, 3단계 인계・인수・입회 전자 서명 날인 현황 카드, 잠금 시 회수/수정 차단, 차년도 사용 공간·인수 불필요 처리 내역 표시)
  * **`successor/`** : 비품 인계서 인수자 연결 (`FixtureSuccessorLinkSection` 수신 탭 「인수자 미정 인계서」 [내가 인수] / 교무부장 총괄 탭 인수자 지정·변경·해제·인수 불필요, `FixtureClaimDialog` 직접 인수·차년도 사용 공간 메모, `FixtureAssignSuccessorDialog` 관리자 인수자 지정, `FixtureNoSuccessorDialog` 폐실·통합 인수 불필요 처리)

### 차-2. 학년도 전환 준비 (`src/components/year-transition/`)
* `YearTransitionHeader.tsx` : 상단 요약(현재→차년도, 점검 결과 배지) 및 [학년도 전환] 버튼 (관리자·시스템 설정 담당자만)
* `TransitionChecklist.tsx` : 전환 전 점검표 (오류/확인/완료/준비 중, 항목 클릭 시 해당 탭 이동)
* **`staff-moves/`** : [교원 이동] 탭 (`StaffMovesTab` 하위 탭 전환, `ReturningTeachersSection` 귀임 교원 명단(orgStructure.returningTeacherEmails 추가·해제), `NewTeachersSection` 신임 교원 등록(이름·직책·이메일) — 귀임 교원은 차년도 학급·담임/조직도 후보에서 빠지고 신임 교원은 "(신임)"으로 후보에 추가)
* `HomeroomDraftTab.tsx` : 차년도 학년별 학급 수·학급 담임·학년부장·교과전담 초안 (올해 조직도 불러오기, 담임 중복 경고, 학급별 배정 학생 수)
* **`homeroom-draft/`** : [학급·담임] 탭 하위 (`SubjectGroupsSection` 차년도 교과전담 과목·교사 지정, `RoomTeachersSection` 특별실 차년도 담당 자동 배정 결과·직접 지정)
* `LinksTab.tsx` : [업무분장표·시설] 탭 — 인수인계 차년도 업무분장표·설정 시설 차년도 매핑 읽기 전용 요약 (떠나는 교원·미지정·담임 초안 불일치 표시)
* **`org-draft/`** : 차년도 조직도 초안 (`OrgDraftTab` 시작(올해 조직도 복사)·섹션 전환·업무분장표 반영·저장 조율, `LeadershipSection` 교장·교감·행정실장·교무부장, `DepartmentsSection` 부서·부장·부원, `DutiesSection` 기본 업무·업무 직책 담당, `SubjectsSection` 교과전담·학년별 교과, `EmailChips` 교원 다중 지정 칩)
* **`run/`** : 학년도 전환 실행·되돌리기 (`TransitionRunDialog` 실행 차단 사유·요약·확인 문구 입력·단계별 진행, `RestoreDialog` 보관본으로 되돌리기, `TransitionStatusBanner` 중단·완료·되돌림 상태 안내 띠)
* **`student-placement/`** : 학생 진급·반편성 초안 (`StudentPlacementTab` 필터·일괄 배정·번호 자동 매기기 조율, `PlacementToolbar` 1줄 필터/번호/엑셀/템플릿/저장 툴바, `PlacementTable` 학년·반·번호 인라인 편집 표, `placementExcel` 8열 진급 서식 내려받기·신학반 명부 템플릿 내려받기·업로드 양식 판별, `RosterImportDialog` 신학반 명부 업로드 미리보기 — 가·나·다반 → 차년도 반 번호 맞추기·전출예정·못 찾은 학생 확인)

### 카. 방과후학교 관리 (`src/components/afterschool/teacher/`)
* `AdminPanel.tsx` : 방과후학교 관리자 메인 패널 (강좌 현황, 강좌 일괄 개설, 수강생 관리, 교실 관리, 강사 관리, 전자결재 일괄 기안 6대 탭 오케스트레이션)
* `TeacherManagementTab.tsx` : 방과후학교 강사 관리 탭 (강사별 배정 강좌, 예상 및 실제 수업시수, 보결·대강 내역, 실시간 총 강사수당 산출 및 5개 시트 엑셀 다운로드)
* `OfficialAttendanceSheet.tsx` : A4 세로 공식 출석부 모달 및 인쇄 컴포넌트
* `OfficialWorkRegister.tsx` : A4 세로 공식 강사출근부 인쇄 컴포넌트
* `SubstituteModal.tsx` : 관리자 및 강사 결근·보결(대강) 등록/수정 모달
* `CourseManagement.tsx` : 강좌 개별/일괄 관리 및 승인
* `StudentManagement.tsx` : 방과후 수강생 및 대기자 관리

### 카-2. 한글학교 (`src/components/korean-school/`)
* `manager/ManagerView.tsx` : 담당자 화면 (수강 신청 | 강사 | 반 편성 | 연간계획 | 평가·수상 | 예산 탭), `manager/TermBar.tsx` : 학기 선택·새 학기(이전 학기 설정 이어받기)·운영 학기 지정, `manager/TermCloseControl.tsx` : [학기 종료](수료 기록·스쿨버스 명단에서 빼기·좌석 비우기)·종료 취소
* `manager/applications/` : 수강 신청 기간·안내·링크/QR 설정(`ApplySettingsCard`), 신청 학생 표(확정·취소·전체 확정·엑셀·직접 추가, `StudentApplicationsTable`), 학생 입력(`StudentFormDialog`)
* `manager/instructors/` : 강사 모집 기간·링크·교직원 메신저 모집 안내(`InstructorSettingsCard`), 강사 신청 표(선발·반려·접근 권한 부여/회수, `InstructorApplicationsTable`), 강사 직접 추가(`InstructorFormDialog`), 신청서 보기·지원서 출력(`InstructorDetailDialog`)
* `manager/classes/` : 학급 목록·만들기·담임 배정(`ClassListPanel`, `ClassEditDialog`), 학생 반 배정(인원·요주의·수준·성별 고르게 자동 배정·번호 다시 매기기, `StudentPlacementPanel`), 학급별 구성표(`ClassBalanceSummary`), 스쿨버스로 학생 보내기(`BusSyncCard`)
* `manager/plan/` : 연간계획(운영기간·수업 요일·휴업일·행사, `AnnualPlanCard`), 학급별 수업 일자(`ClassDatesDialog`), 운영계획 제출 현황·제출 요청(`ClassPlanTable`)
* `manager/evaluation/` : 평가 영역 설정, 반별 진단평가·학기말 평가 입력 현황·입력 요청, 수상(개근상 자동 판별·직접 입력·명단 인쇄) — `EvaluationAwardsTab`이 묶음
* `manager/budget/` : 예산 — `BudgetTab`(조율: 편성 | 집행 현황 | 학급 증빙 | 집행 내역), `BudgetPlanCard`(총액·항목별 편성 — 공통 금액 / 학급별 1인당 단가 × 학생 수, 확정 시 학급 배분·편성 수정), `BudgetExecutionCard`(항목별 편성·사용·잔액·집행률, 학급별 배분·사용), `ClassEvidenceCard`+`BudgetTable`(영수증·검수조서 제출 요청·일괄 확인·zip 다운로드), `BudgetRequestDialog`(기한·안내 → 담임 메신저 팝업 `?tab=budget`), `BudgetExpenseLedger`·`BudgetExpenseDialog`(담당자 집행 기록 + 담임 전자 검수조서)
* `homeroom/budget/` : 담임 예산 탭 — `HomeroomBudgetTab`(우리 반 항목별 배분·사용·잔액, 영수증/검수조서 파일 올리기), `KsInspectionDialog`(예산 항목 고르고 검사검수 `InspectionForm`을 그대로 띄워 교감 결재 상신 + 학급 예산에 연결)
* `shared/BudgetFileList.tsx` : 예산 증빙 파일·전자 검수조서(`/documents/{id}`) 목록 공용, `shared/MoneyInput.tsx` : 동(VND) 금액 입력
* `homeroom/HomeroomView.tsx` : 담임 화면 (반 선택 + 출석부 | 학생 관리 | 학급 앨범 | 수업 자료 | 운영계획 | 평가·통지표 | 예산) — `AttendanceTab`(저장 시 스쿨버스 반영)·`StudentsTab`(메모·요주의·수준)·`AttendanceSummaryTable`·`AlbumTab`·`MaterialsTab`·`CurriculumPlanTab`·`EvaluationTab`(통지표 인쇄)
* `public/` : 공개 신청 화면 (`StudentApplyForm`·`InstructorApplyForm`·`PublicFormLayout`·`PublicTermHeader`·`PrivacyConsent`·`usePublicTerm`)
* `public/instructor-apply/` : 강사 신청서를 학교 '교사 지원서·자기소개서' 양식대로 받는 조각 — 입력 상태(`formState`), 자격 요건(`QualificationFields`), 1~3지망 학년·과목(`PreferenceFields`), 외부 교원 교직 경력·토요한글학교 교육경력(`CareerFields`), 신청인 서명(`SignatureField`, 불러온 이전 서명 사용 가능), 로그인한 교직원·강사의 내 정보·지난 지원서 불러오기(`PrefillCard`)
* `shared/ExcelImportDialog.tsx` : 엑셀 일괄 등록 창(템플릿 받기·파일 고르기·미리 보기·오류 행 안내), 학생 `manager/applications/StudentImportButton.tsx`·강사 `manager/instructors/InstructorImportButton.tsx`의 [엑셀 업로드] 버튼에서 씀
* `shared/student-record/` : 학생 기록 (교직원 전용, 학부모 비공개) — `StudentRecordDialog`(반 편성 참고 수준·요주의 `StudentFlagsForm`, 메모 `StudentNotesSection`, 지난 학기 수료·메모 `StudentHistorySection`), 이름 옆 표시 `StudentBadges`(요주의·수준·메모 수·수료 n회·지난 학기 요주의)
* `shared/` : 공용 조각 (`SectionCard`·`WindowStateBadge`·`LinkShareBox`(링크 복사·QR)·`ChipListEditor`·`DateItemsEditor`·`ConfirmDialog`)

### 타. 전자결재 및 공통 (`src/components/document-form/`, `src/components/inbox/`)
* `document-form/` : 기안서 폼 컨테이너 및 결재선/공람 다이얼로그
* `inbox/OvertimeBarChart.tsx` : 부서/개인별 초과근무 시간대별 시각화 차트
* `official-document-print.tsx` : 표준 기안문 인쇄 서식
* `parent-document-print.tsx` : 학부모 결석계/체험학습 A4 인쇄 서식
* `document-view/AttachmentViewerModal.tsx` : 결석계 증빙서류(진단서/소견서/처방전) 이미지 및 PDF 원본 모달 뷰어
* `document-view/EvidenceAttachmentSection.tsx` : 결재 상세 화면 내 첨부 증빙서류 전용 카드, 용량/확장자 표시 및 미리보기/새창/다운로드 연동

---

## 4. 비즈니스 로직 및 서비스 레이어 (`src/lib/`)

### 가. Firestore 서비스 계층 (`src/lib/services/`)
* `settingsService.ts` : 학교 기본 설정, 조직도, 직책, 학사일정 조회/저장
* `userService.ts` : 교직원 사용자 프로필 및 권한 동기화
* `safetyService.ts` : 학교 시설 및 학급 점검 대장, 월별 안전점검표, 교사 이메일 자동 매칭 보강
* `fixtureHandoverService.ts` : 학급・특별실 비품 인수인계 CRUD, 문서 회수(recallFixtureDocument), 품목 지속 템플릿 학습, 전자서명/직인도장 자동 날인, 교감 최종 입회 및 Google Drive 완결 PDF 자동 아카이빙 연동, A4 인쇄 HTML 생성
* `fixtureSuccessorClaimService.ts` : 비품 인계서 인수자 연결 (후임자 직접 인수·인수 취소, 인수인계 관리자 인수자 지정·해제, 인수 불필요(폐실·통합) 처리 후 교감 결재 대기 전환, 트랜잭션 중복 인수 방지, 전임자·관리자 메신저 알림)
* `fixtureHandoverNoticeService.ts` : 업무·비품 인수인계서 통합 작성 요청(triggerCombinedHandoverNotice: handover_notice·fixture_handover_notice 동시 활성, 미제출 대상만 메신저 1건)·비품 인수 확인 요청 메신저 팝업
* `handoverPendingStatusService.ts` : 웹 로그인 팝업용 내 비품 인계서 미제출 상태 판정 (제출했으면 null → 다시 알리지 않음, 임시저장·반려·미작성 구분)
* `handoverExclusionService.ts` : 학년도별 업무 인수인계서 작성 대상 제외 명단 (settings/handover_exclusions_{year}, 제외·다시 포함) — 명렬표·작성 요청 대상에서 제외 (비품 인계서 무관)
* `handoverSuccessorNotify.ts` : 인수자 연결 즉시 인수자에게 인수 확인 메신저 팝업 자동 발송 (업무 제출·[인수자 연결]·비품 제출 시)
* `src/lib/handover/handoverDeadline.ts` : 학년 말 인수인계서 제출 기한 D-n 판정 (D-1부터 임박 → 웹 배지·메신저 팝업 깜빡임, 메신저 app.js handoverDeadlineInfo 와 동일 기준)
* `handoverRosterService.ts` : 차년도 업무분장표(`settings/handover_next_year_roster_{학년도}`) 조회·저장(저장 시 제출 인계서 인수자 재연결)·올해 업무 목록 생성
* `yearTransitionStaffService.ts` : 학년도 전환 준비 신임 교원 명단 (`settings/year_transition_new_teachers_{차년도}` = {teachers:[{name, role, email}]})
* `yearTransitionService.ts` : 학년도 전환 준비 초안 저장소 (`settings/year_transition_{차년도}` 학급 수·담임·학년부장, `settings/year_transition_{차년도}_placements` 학생 진급·반편성, `settings/year_transition_{차년도}_org` 조직도 초안, 업무분장표·시설 차년도 매핑 읽기) — 현재 학년도 데이터는 쓰지 않음
* `yearTransitionRunService.ts` : [학년도 전환] 실행·되돌리기 — 보관(`settings/year_transition_{차년도}_snapshot`, `_snapshot_students`) → 조직도 → 시설 → 학생 진급 → 시스템 학년도·학사일정·방과후 학년도 순서, 실행 기록 `settings/year_transition_{차년도}_run` (실패 시 이어서 실행, 동시 실행 차단)
* `src/lib/year-transition/` : 학년도 전환 순수 로직 (`transitionPlan.ts` 최종 조직도·학생 진급 목록·시설 변경 계산, `facilityPlan.ts` 시설 차년도 담당 계산(직접 지정 → 담임 → 시설 설정 → 교과전담 → 올해 유지), `types.ts` 초안 모델, `placement.ts` 기본 진급안·번호 자동 매기기·엑셀 반영, `rosterExcel.ts` 신학반 명부(반별 시트) 파싱·이전학적+이름 매칭·템플릿 시트 생성, `checklist.ts` 학급·학생 점검표, `orgDraft.ts` 조직도 초안 시작·업무분장표 반영·배정 교원 목록, `orgChecklist.ts` 조직도·업무분장표·시설 점검표)
* `src/hooks/use-year-transition.ts` : 학년도 전환 준비 화면 데이터 조율 훅 (현재 학년도·조직도·교직원·학생 명단·초안 구독/저장)
* `src/hooks/use-year-transition-org.ts` : 학년도 전환 준비 조직도 초안 구독·저장 및 업무분장표·시설 매핑 로드 훅
* `src/hooks/use-year-transition-run.ts` : 학년도 전환 실행·되돌리기 상태 구독 및 실행 훅
* `src/hooks/use-approval-activity-beacon.ts` : '결재 중' 표시 훅 (결재함·문서 보기·방과후 증빙 결재 화면에서 조작하는 동안 1분마다 `messenger_prefs/{email}.approvingAt` 갱신, 2분 손대지 않거나 화면을 벗어나면 해제 → 메신저가 결재·업무 팝업 보류) — 헤더(AppHeader)에서 호출
* `src/lib/handover/handoverReceivers.ts` : 업무 인계서 인수자 판정 공용 로직 (분장표 → 받을 사람, 복수 인수자 이메일·인수자별 확인 여부, 인수자 시점 문서 투영)
* `handoverLockService.ts` : 학년 말 인수인계 전역 잠금/해제(Firestore `settings/handover_lock_{year}` SSOT) 관리, 교감 최종 결재 완료 시 자동 잠금 및 교무부장(관리자) 재오픈 토글 제어 서비스
* `handoverService.ts` : 교원 업무 인수인계 기안문서 자동 연동, 후임자 자동 라우팅, 교무부장 일괄 상신, 교감 최종 결재 및 Google Drive 완결 PDF 자동 아카이빙 연동, 작성 요청 팝업(triggerHandoverNotice: 미제출 대상만·수신자 지정)·인수 확인 요청 메신저 팝업(sendSuccessorConfirmReminder)
* `graduationService.ts` : 6학년 졸업 업무 관리(학생별 졸업사정 상태/수상/비고, 졸업 준비 체크리스트 CRUD 및 실시간 동기화)
* `graduationAssessmentService.ts` : 졸업사정 기초 자료 `graduation_assessments/{학년도}`(firestore.rules isGraduationCommittee — 위원·관리자만) 구독·학생 입력값 칸 단위 merge 저장·여러 학생 일괄 반영(saveManyStudentInputs)·배점표·위원회 기록/확정 저장·시상 목록·특기상·6년 개근상·시상 확정 저장
* `graduationAssessmentSourceService.ts` : 졸업사정 시스템 자료 읽기 전용 — 체육 기록 `pe_schools/KISH/records` 팝스 등급, 결재 완료(승인+확인서 제출) 봉사 문서 `approvals` 학생별 펼침
* `busGuidanceService.ts` : 차량 안전 탑승 지도요청서 `bus_guidance_requests`(firestore.rules — 강사를 뺀 교직원, 수정·취소는 작성자·관리자) 저장·구독, 졸업사정 통학버스 서면경고 감점에 자동 합산
* `studentGuidanceService.ts` : 학생 생활지도 — 예방교육 `student_guidance_plans/{학년도}`(교직원), 선도위원회 `student_guidance_committees/{학년도}`·`student_guidance_meetings`, 사안 `student_guidance_cases`(firestore.rules isGuidanceAuthorized — 관리자·교장·교감·안전지도 담당자, 삭제 불가·취소로 남김)
* `studentCouncilService.ts` : 학생 자치 `student_council/{학년도}_{학기}`(firestore.rules — 교직원 계정만) 구독·저장, 저장 시 바뀐 학생의 `master_students.councilHistory` 동기화 (졸업사정 공로 제안값·학생 상세 이력)
* `masterStudentService.ts` : 통합 마스터 학생 DB upsert, 검색, 휴지통 백업
* `studentTransferService.ts` : 담임 '전출' 신청(transferPending·유형·예정일 저장, 학적 담당자 메신저 팝업), 확정일 기입(setTransferConfirmedDate), isRemovedFromRoster(확정일/예정일 다음 날부터 명단 제외, 예전 status='transferred'는 즉시 제외), D-day 계산, 전출 되돌리기, 전학 처리 확정
* `transferFollowupService.ts` : 전출 후 확인 기록(student_transfer_followups) — [전학 처리] 직전 생성, 담임 [확인 완료] 시 done
* `transferHealthRecordService.ts` : 전출 학생 건강기록부 — 전출 신청 시 보건교사에게 출력 요청(department_tasks, 개인정보 보호로 파일 없음), [출력 완료]·담임 보건실 수령 알림, 예전 파일 업로드 건 호환, 보건 관리 탭 목록 구독(전학 처리 끝난 건 제외)·예전 요청 정보 보강, 담임 체크리스트 구독, 전출 취소 시 마감·전학 처리 시 완료 표시
* `transferEvalService.ts` : 전출자 교과 평가 입력 요청 — 대상 교사 판정(조직도 학년 교과 담당 + 수준별 그룹 담당), 요청·입력 완료(master_students.transferEvalRequest, pendingEmails), 메신저 팝업·담임 알림
* `levelGroupService.ts` : 수준별 수업 그룹 (settings/levelGroups: groups·subjects) — 그룹·과목 구독·저장, 학년 학생 구독, 편집 권한 판정
* `transferPapsService.ts` : 전출 학생(5·6학년) PAPS 기록 확인 요청 — 5대 체력요인 누락 시 학년 체육 담당에게 요청(master_students.transferPapsRequest, 메신저 팝업), 입력 완료/측정 미실시 응답·담임 알림, 학년 체육 담당 판정
* `transferChecklistService.ts` : 담임 전출 체크리스트 항목 저장(`updateTransferChecklistItem`, 해제 시 준비 완료 표시 삭제)과 [준비 완료] 기록·학적 담당자 메신저 알림(`sendTransferReadyReport`)
* `homeroomClassService.ts` : 담임 학급 배정 및 학생 목록 서비스
* `homeroomAttendanceSync.ts` : 출석부와 학부모 신청서 실시간 연동
* `documentService.ts` : 전자결재 기안, 승인, 반려, 회수 라이프사이클
* `inspectionService.ts` : 물품 검수조서 — 사진 축소 후 Storage(`inspection/{uid}/`) 업로드, 입회자(조직도 교감) 조회, approvals `docType: 'inspection'` 상신(문서번호 `Kish-{학년도}-검수-{n}`), 내 검수조서 실시간 구독
* `src/lib/types/inspection.ts` : 물품 검수조서 데이터 모델 (납품처·품목·검수사진·영수증·결제 내역)
* `src/lib/inspection/receiptOcr.ts` : 영수증 사진 글자 읽기 — Tesseract.js(vie·kor·eng)를 브라우저 안에서 실행(사진 서버 전송 없음), 사진마다 엔진 새로 시작, 회색조·명암 펴기 전처리, 파일 해시(중복 첨부 확인)
* `src/lib/inspection/receiptFormats.ts` : 영수증 형식별 전용 규칙 — 쇼핑몰 주문 상세 화면 캡처(판매자·배송 완료일·상품 xN·결제액), 베트남 전자 부가세 계산서(판매자·MST·날짜·품목 표·세전/세액/합계)
* `src/lib/inspection/receiptParse.ts` : 영수증 글자 → 납품처·날짜·품목(수량·단가·금액)·합계·부가세·사업자번호 추출 순수 규칙, 합계 검증·중복 키
* `src/lib/inspection/inspectionRules.ts` : 검수조서 순수 규칙 (200만동 이상 사진 필수, 합계, 날짜·필수값 검증, 사진 격자 배치, 금액 형식)
* `src/lib/inspection/inspectionDrafts.ts` : 검수조서 임시 저장본 목록 (서버 Firestore `inspection_drafts/{email}/items`, 본인 전용 — 예전 기기 localStorage 보관분은 목록 조회 시 서버로 이전, 서버 실패 시 기기 임시 보관) — 저장·목록·삭제, [내 검수조서]에서 이어 쓰기
* `src/lib/inspection/inspectionPrint.ts` : 검수조서 출력물 HTML (1쪽 물품검수조서·2쪽 영수증 서식·3쪽 검수사진, 검수자·입회자 서명 날인, 독립 팝업 한 번에 인쇄)
* `staffDevelopmentService.ts` : 연수/자기계발 — `staff_development/{id}` 학년도 구독, 만들기·수정·삭제, 참여/탈퇴·회원 추가(트랜잭션 정원 검증, 메신저 팝업 `source: 'staff_development'`), 활동 기록 저장·삭제, 회원별 참석 시간
* `staffDevBudgetService.ts` : 연수/자기계발 활동비 — 담당자 = 조직도 `customDutyRoles` 중 직책명에 '연수'가 든 업무(예: 연수/수업나눔)의 배정 교원(`getStaffDevManagerEmails`), 모임 `budget` 배정·취소(운영자 메신저 알림 `source: 'staff_development_budget'`), 총액 계산·금액 표기
* `staffDevFinanceService.ts` : 연수/자기계발 활동비 사용(`staff_development/{id}/budget_expenses`, 반려·회수·삭제된 검수조서로만 등록한 건은 차감 제외)과 회비(`dues_rounds`·`dues_entries`, 회원·운영자만 읽기), 납부 알림·미납 독촉 메신저(`staff_development_dues`·`staff_development_dues_remind`)
* `staffDevPlanService.ts` : 연수/자기계발 운영 계획·예산 총액 — `staff_development_plans/{학년도}_{training|club|research}` 구독·저장, 모임별 일괄 배정, 계획서 결재 상태(`approvals.linkedSource.type = 'staff_dev_plan'`). 타입 `src/lib/types/staffDevPlan.ts`, 배분·집계 계산 `src/lib/staff-dev/distribution.ts`, 계획서 기안·A4 붙임 `src/lib/staff-dev/planDraft.ts`
* `src/lib/types/staffDevFinance.ts` : 활동비 사용·회비 걷기·회비 장부 모델
* `src/lib/payment/vietqr.ts` / `readQrImage.ts` : 베트남 계좌이체 QR(VietQR) 읽기·금액 넣어 만들기, 은행 앱 목록·열기 주소 / 사진에서 QR 읽기
* `src/lib/types/staffDevelopment.ts` : 연수·동아리·연구회 공통 모델 (회원, 활동 기록, 정원·이수 기준 시간)
* `departmentTaskService.ts` : 부서 업무 및 결재 진행
* `weeklyEducationPlanService.ts` : 주간 교육계획안 관리
* `monthlyEducationPlanService.ts` : 월간 교육계획안 관리
* `peService.ts` : PAPS 측정 기록 및 체육 통계 CRUD
* `seatingService.ts` : 학급 랜덤 자리 배치 CRUD (Firestore `homeroom_classes/{classKey}/seating_plans` SSOT), 사전 고정 좌석 보존 알고리즘, 성별 짝꿍 매칭(이성/동성/랜덤), 이전 짝꿍 중복 방지
* `healthService.ts` : 보건실 건강기록부 및 신체검사 데이터 CRUD
* `notificationService.ts` : 결재/출결/버스 알림 전송 (새 결재 문서 브라우저 알림은 같은 tag 하나에 건수만 올림·결재 화면에서 작업 중이면 생략, 미결재 문서 평일 08:30 이후 하루 1회 재알림 — 메신저 실행 중이면 메신저가 알림)
* `messengerService.ts` : KIS 메신저 팝업 발송(`messenger_inbox`), 메신저 실행 여부, '결재 중' 화면 판정(`isApprovalActivityPath`)·표시(`setApprovalActivity`)
* `src/lib/types/teams.ts` : 학급 팀 나누기 모델, 8대 테마 색상 팔레트 및 로컬 동기화 헬퍼
* `src/lib/types/avatars.ts` : 학급 전용 학생 캐릭터 아바타(16종 프리셋) 및 직접 등록 사진(Base64) 모델, 로컬 스토리지 헬퍼
* `src/lib/utils/imageOptimizer.ts` : 브라우저 Canvas 기반 학생 아바타 사진(1:1 중앙 크롭) 및 교직원 서명/도장(종횡비 보존 투명 PNG, <30KB) 자동 최적화 압축 유틸
* `src/lib/zodI18nResolver.ts` : zod 검증 메시지 다국어화 resolver (`localizedZodResolver`) — 스키마 메시지는 `zod.*` 번역 키, 검증 결과 오류 메시지를 현재 언어로 변환
* `src/lib/utils/zip.ts` : 다수 바이너리 파일을 UTF-8 파일명 보존 표준 ZIP(Store) Blob으로 묶는 경량 유틸
* `src/lib/students/transferChecklist.ts` : 담임 전출 처리 체크리스트 항목(원서·생활기록부·건강기록부·인계·전출 후, 유형별 NEIS 항목 분기)과 진행률 계산
* **`src/lib/students/transferFormHwpx.ts`** : 전출/면제 원서 한글 양식(`public/forms/transfer-exemption-form.hwpx`)에 학년·반·이름·성별·전출 예정일·제출일자를 채워 HWPX Blob 생성 (jszip)
* `src/lib/absence/absenceGuidance.ts` : 결석 종류(미인정·병결·기타·출석인정)별 사유 및 필수 증빙서류 기준 SSOT
* `src/components/absence/AbsenceEvidenceGuide.tsx` : 결석 종류별 증빙서류 안내 아코디언 UI 컴포넌트
* `src/lib/types/seating.ts` : 자리배치도 3대 대형 설정 모델, 좌석 슬롯, 칭찬 티어/성장 단계 계산 엔진
* `src/lib/types/praiseReward.ts` : 칭찬 보상 아이템, 학생별 소비형 포인트 통장(잔액/누적), 거래 내역 타입 모델
* `src/lib/types/praisePromotion.ts` : 칭찬 성장 등급 승급 학생 정보 및 등급별 순차 그룹 모델
* `src/lib/services/praiseRewardService.ts` : 보상 아이템 CRUD, 학생 계좌 싱크, 칭찬 적립/보상 소비/수동 입출금 및 거래 내역 영속화 엔진
* `src/lib/services/praisePromotionStore.ts` : 승급 판별 평가 및 등급별 승급 이벤트 발행 버스
* `src/lib/services/koreanSchoolService.ts` : 한글학교 학기·수강 신청 학생·강사·학급, 담임 소속 조회, 접근 권한 부여/회수 (본교 계정이 없으면 `users` 문서를 '한글학교강사' 직책으로 생성)
* `src/lib/services/koreanSchoolImportService.ts` : 한글학교 학생·강사 명단 엑셀 일괄 저장(강사는 이메일 기준으로 있으면 고침)
* `src/lib/services/koreanSchoolRecordService.ts` : 한글학교 학생 기록 — 학기 종료(수료 기록 + 스쿨버스 명단 정리)·종료 취소, 반 편성 참고 수준·요주의·메모(`staffNotes`), 지난 학기 이력(이름 + 보호자 전화번호로 같은 학생 판별, `useKoreanSchoolHistory` 훅)
* `src/lib/services/koreanSchoolBudgetService.ts` : 한글학교 예산 — 편성 `korean_school_terms/{학기ID}/budget_plan/main`(임시 저장·확정 시 학급 배분·편성 수정), 집행 내역 `budget_expenses`, 학급 예산 `budgets/{classId}` 배분액·제출 요청 기록·영수증/검수조서 파일(Storage `korean_school/{학기ID}/{classId}/budget/`)·전자 검수조서 연결·담당자 확인
* `src/lib/services/koreanSchoolClassService.ts` : 한글학교 출석부(저장 시 스쿨버스 승차 반영)·학급 앨범·수업 자료·운영계획 파일·평가·수상 — 데이터는 `korean_school_terms/{학기ID}`의 하위 컬렉션 `students`·`instructors`·`classes`·`attendance`·`posts`·`evaluations`·`awards`, 파일은 Storage `korean_school/{학기ID}/`

### 나. 스쿨버스 로직 (`src/lib/kisbus/`)
* `assignments.ts` : 등교/하교/방과후 버스 좌석 배정 엔진
* `buses.ts` : 버스 노선 및 실운행 버스 필터링
* `routes.ts` : 노선 관리 및 정류장 정보
* `students.ts` : 스쿨버스 탑승 학생 매핑 및 연동
* `attendance.ts` : 버스별 일일 출결 기록 ('오늘 안 탐' 연동)
* `firebase.ts` : 보조 Firebase 앱(`kisbusDb`) 초기화

### 다. 체육 및 방과후 로직
* `src/lib/pe/paps.ts` : PAPS 등급 계산 공식, 4~6학년 남/여 BMI 공식 기준표 및 체력 등급 산출
* `src/lib/pe/papsReportCommentEngine.ts` : PAPS 학생 성장 리포트 맞춤형 4대 총평/칭찬/처방 및 BMI 가이드 생성 엔진
* `src/lib/pe/peReportEngine.ts` : 체육 평가 보고서 텍스트 생성
* `src/lib/afterschool/schedule.ts` : 방과후 수업 요일/시간 스케줄 유틸
* `src/lib/afterschool/fareCalculator.ts` : 방과후 수강료 및 버스 요금 계산

### 다-2. 한글학교 로직 (`src/lib/korean-school/`)
* `constants.ts` : 경로·직책('한글학교강사')·기본 강좌/학년/평가 영역·성취 수준·라벨, 스쿨버스 학년 표기(`ksBusGrade` → 'S3')
* `rules.ts` : 신청 기간 상태, 학기 기본값, 수업 일자 계산(휴업일 제외), 출결 집계·개근 판별, 정렬, 전화번호·이름 정규화, Firestore 저장 전 정리(`cleanForFirestore`)
* `instructorApplication.ts` : 강사 지원서 공용 규칙(자격 이름, 4~8학년 과목 선택, 근무 기간 문구), `instructorPrint.ts` : 교사 지원서·자기소개서 A4 출력(신청 완료 화면·강사 명단 공용)
* `bulkImport.ts` : 학생·강사 명단 엑셀 템플릿 만들기·파일 읽기·행 검사(강좌·학년·성별·전화·이메일·소속, 이미 있는 학생 건너뛰기)
* `placement.ts` : 반 자동 배정(인원·요주의·수준·성별 균형)·학급별 구성 집계·번호 다시 매기기
* `budgetPlan.ts` : 예산 편성·집행 계산 (기본 항목 강사비·학급운영비·교재비·학습준비물비·협의회비·공통운영비, 학급별 학생 수·배분액, 항목/학급별 사용액)
* `budget.ts` : 학급 예산 상태(미할당·할당·제출 요청·일부 제출·제출 완료·확인 완료)·사용액, 증빙 zip(학급별 폴더, 전자 검수조서는 인쇄 버튼이 든 HTML)
* `busSync.ts` : 스쿨버스(kisbusDb) 학생 등록(학년 앞 'S', 동명이인은 연동 ID → 학생 ID → 이름+전화번호로만 매칭)·출결을 그날 요일 노선 승차 기록에 반영·학기 종료 시 명단에서 빼고 좌석 비우기(`removeKoreanSchoolStudentsFromKisbus`)
* `notify.ts` : 메신저 팝업 (담임 배정·강사 모집/선발·운영계획/평가 입력 요청, 바로가기 → 담임 화면 해당 반·탭)
* `printing.ts` / `excel.ts` / `imageResize.ts` / `format.ts` : 통지표·수상 명단 인쇄(팝업 창), 신청 학생 엑셀, 사진 줄이기, 날짜 표시
* `src/lib/server/koreanSchoolPrefill.ts` : 한글학교 강사 신청서 불러오기(로그인한 본인 계정 정보·가장 최근 지원서·지난 학기 담임 기록으로 교육경력), API `src/app/api/korean-school/instructor/prefill/route.ts`
* `src/lib/server/koreanSchoolPublic.ts` : 공개 수강·강사 신청 접수 (Admin SDK, 서버 전용)
* `src/lib/types/koreanSchool.ts` : 한글학교 데이터 타입 / `src/hooks/use-korean-school.ts` : 학기 목록·학기 데이터·담임 소속 구독 훅

### 라. 전역 디자인 시스템 및 학교 공식 브랜드 컬러
* `src/app/globals.css` : 학교 공식 브랜드 컬러 3종(:root `--primary-color: #2471B2`, `--secondary-color: #B01E23`, `--accent-color: #C49832`) 및 ShadCN UI 시맨틱 HSL 토큰 정의
* `tailwind.config.ts` : Tailwind CSS 설정 및 `brand` 확장 팔레트(brand.blue, brand.red, brand.gold) 토큰 등록
* `src/components/ui/` : Button, Badge, Tabs, Alert 등 브랜드 테마와 동기화된 기본 원자 컴포넌트
* `src/components/ui/button-row.tsx` : 버튼 묶음 한 줄 유지(ButtonRow) — 폭이 좁아지면 글씨·이름을 단계적으로 줄이고 줄을 바꾸지 않음
* `src/components/ui/date-picker-input.tsx` : 직접 입력(YYYY-MM-DD)과 하단 드롭다운 달력 선택을 동시 지원하는 공통 날짜 입력 컴포넌트
* `src/components/ui/signature-pad.tsx` : Pointer Events 기반 High-DPI(레티나) 지원, 무오차 좌표 보정 및 자체 트림(Trim) 알고리즘을 내장한 전자 서명 컴포넌트

---

## 5. 파일맵 유지 및 개발 원칙
1. **핀포인트 접근**: 코드 수정 전 반드시 본 `FILEMAP.md`에서 대상 파일의 경로를 먼저 확인하고 정확한 타겟 파일 1곳만 수정합니다.
2. **파일 변경 시 실시간 동기화**: 신규 파일 추가, 기존 파일의 분리/삭제/이동 발생 시 즉시 본 파일맵의 해당 항목을 갱신합니다.
3. **디렉토리 분리 규칙**: 1,000줄 이상의 거대 컴포넌트는 단일 파일에 방치하지 않고 `src/components/[도메인]/[기능명]/` 하위로 컴포넌트를 분리하여 모듈화합니다.
