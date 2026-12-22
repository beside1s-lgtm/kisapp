# 작업 인수인계 (최종 갱신 2026-12-22)

> **다른 컴퓨터에서 이어가기:** `git checkout work` → `git pull --ff-only origin work` → `npm install` → `npm run dev`(포트 9002) → 이 문서 0절부터 읽기.
> 저장소: `https://github.com/beside1s-lgtm/kisapp` (작업 브랜치 `work`, 배포 브랜치 `main` — main 푸시 = App Hosting 자동 배포).
> Firebase 프로젝트: `studio-9153973571-7837c`. Node 22 필요.

## 0. 다음 작업일에 먼저 할 일 (12-22 기준)
> **12-22 저녁 — 2027 교원 배정·교실 배치(아래 0-000000절, main 미배포) 남은 일:**
> 1. 학년도 전환 준비 > [교실 배치] > [2026 배치]에서 **4학년 5반·5학년 6반의 실제 교실을 지정**(받은 배치도에 없음)하고, 2-5 자리(배치도에는 있으나 시설 목록에는 없음)의 올해 쓰임을 확인. 이어 [2027 배치]를 확인하고 [저장]. **아직 저장한 배치 없음.**
> 2. 차년도 업무분장표 작성 — 저장하는 순간 인수자들에게 메신저 팝업이 가므로, 받을 사람을 확정한 뒤 저장.
> 3. 학생 진급·반편성(미정). 점검표의 오류 1건이 이것.
> 4. 1층·신관 도면을 받으면 `floorPlan.ts`의 `FLOORS`에 추가.
> 5. 운영 배포는 사용자 승인("배포해") 후 `work` → `main`.
> **12-22 — 확인 창을 누르면 앱이 먹통되던 문제 수정:** 상세 창(Dialog) 위의 확인 창(AlertDialog)을 누르면 상세 창이 닫히고 클릭 잠금이 남던 문제. 두 부품의 버전이 달라 생김 → `@radix-ui/react-alert-dialog`를 `@radix-ui/react-dialog`와 같은 1.1.15로 고정. **둘 중 하나를 올릴 때는 반드시 같은 버전 계열로 함께 올릴 것.** 다른 PC는 pull 후 `npm install` 필요.
> **12-22 — 회비 [나에게 시험 보내기]:** 회비 카드에서 운영자 본인에게만 납부 알림(QR) 팝업을 보냄. 회원에게는 가지 않고 알림·독촉 기록도 남지 않음 (`staffDevFinanceService.sendStaffDevDuesMessage` kind `test`).
> **12-22 — Firestore 규칙·색인 자동 배포 인증 변경:** main에 `firestore.rules`·`firestore.indexes.json`을 푸시하면 GitHub Actions(`.github/workflows/firebase-deploy.yml`)가 배포함. 인증은 전용 서비스 계정 키(저장소 비밀 `FIREBASE_DEPLOY_KEY`). 운영 규칙을 통째로 바꾸므로, 직접 배포한 규칙도 반드시 main에 올릴 것.
> **12-22 추가 — 회비 입금 QR 남은 일:**
> - **실제 휴대폰 확인 필요:** (1) 신한은행 베트남 앱으로 금액 든 QR을 찍어 금액이 입력되는지, (2) 앱에서 저장한 QR 사진을 불러올 수 있는지, (3) 휴대폰 메신저의 [입금하기]로 신한 앱이 열리는지(안드로이드·아이폰). 이체는 하지 않고 확인만 하면 됨.
> - 웹앱(휴대폰 메신저 포함)은 12-22 main 푸시로 배포(커밋 제목 `feat(development): 활동비 사용·회비 관리와 입금 QR`). **PC 메신저 v0.1.16도 12-22 릴리스**(운영 `latest.yml`·설치 파일 해시 확인). 업데이트 전 PC는 [바로가기]로 입금 창이 열림. 실제 회비 알림 수신은 미시험.
> **12-22 추가 — 연수/자기계발 활동비 사용·회비(아래 0-00000절) 남은 일:**
> - `staff_development` 하위 컬렉션 규칙(`budget_expenses`·`dues_rounds`·`dues_entries`)은 **12-22 운영 배포 완료**(당시 운영 규칙 = main과 동일함을 확인하고 30줄만 추가). 웹앱과 이 규칙이 든 `firestore.rules`도 12-22 main에 푸시함 — 다른 PC는 pull 후에만 규칙을 배포할 것.
> - 미시험(운영 DB·실계정 필요): 영수증 사진 실제 업로드, 검수조서 실제 상신 → 활동비 연결, 원화 활동비 환율 차감, 실제 메신저 수신.
> **12-22 오후 추가 — 봉사활동·지도요청서(아래 0-0000절) 남은 일:**
> - 봉사활동 담당자나 관리자가 학생 봉사활동 > [교내 봉사 등록]을 한 번 열면 현재 버스 차장이 2학기 명단에 8시간으로 들어감 — 인원이 맞는지 확인.
> - 1학기 차장은 버스 시스템에 기록이 없어 1학기를 골라 직접 등록. 또래 상담·방송부·예술제는 1인당 시간을 정해 명단 등록.
> - 미시험: 로그인한 실제 봉사 화면, 누적 조회 엑셀 파일 내용, 봉사 신청 → 승인 → 확인서·사진 제출 전체 과정.
> - 담당자 확인: 30일을 못 채우고 해제된 차장은 0시간(임의로 정한 기준, `MIN_SERVICE_DAYS`), 봉사·수상 반영 학년(기본 3~6학년).
> **12-22 추가 — 학생 생활지도(아래 0-0000절) 남은 확인:**
> - 확인됨(12-22, 관리자 계정, 로컬 9002 → 운영 DB): 세 화면 불러오기, 학생·교직원 검색, 예방교육 저장·새로고침 유지·삭제(시험값 원복, `student_guidance_plans/2026` 빈 문서만 남음), 계획 기안 → 기안기 제목·본문·붙임 채움(상신 안 함).
> - 미확인: 사안·회의·위원 실제 저장(사안·회의는 삭제 불가라 시험하지 않음), 위원 소집 메신저 발송, 통지서·회의록 인쇄 모양, 관리자가 아닌 계정의 접근.
> - 조치 목록과 출석정지 한도(1회 10일, 연 30일)를 학교 생활지도 규정과 대조.
> - 봉사활동 규칙 2건도 12-22 운영 배포 완료 — 운영 규칙 = 생활지도 + 봉사 규칙이 모두 든 이 PC의 `firestore.rules`. main의 `firestore.rules`에도 생활지도 규칙이 들어감. 규칙을 배포하기 전에는 반드시 main을 먼저 받을 것(옛 파일로 배포하면 지워짐).
> **12-22 추가 — 학생 자치·졸업사정 배점표(아래 0-000절) 남은 확인:**
> - 교육활동 > 학생 자치에서 실제 1·2학기 임원 입력(2026-1학기는 임원 0명인 빈 문서만 있음). 미시험: 학급 임원 저장, [1학기 구성 가져오기], 자치 담당 교사 계정 접속.
> - 위원회 확인: 베트남어 레벨 순서(지금 A 0.5점 ~ E 2.5점, E가 가장 높음), 수행평가 1건 만점(3)과 과목별 평가 건수, 임원 '1학기 = 1회' 계산 기준.
> - 배점표 변경 뒤 행동발달 입력표와 순위명부 엑셀의 만점 표기는 직접 열어 보지 않음.
> **12-21 오후 점검 결과(관리자 계정, 로컬 9002 → 운영 DB):** 아래 1·2·4·5번 중 저장 기능은 모두 확인하고 시험값은 원복함. 남은 것만 적음.
> - 확인됨: 점수 칸 저장·지우기, 순위 반영(봉사 16시간 → 6점), [빈 칸만 채우기] 34칸 일괄 저장, 특기상·특기 사항·6년 개근 저장, 기타 대외상 추가·지정 수상자 → 순위 배정에서 빠지고 차순위 승계, [시상 확정] 시 입력 잠김, [결과 보고 기안] → 기안기에 제목·본문·붙임(시상 대상자 명단.html) 채워짐(상신 안 함), [확정 풀기].
> - 원복: 시험 점수 36칸·특기상·개근·시험상 모두 지움(새로고침 후 빈 칸 확인). 남은 흔적은 `graduation_assessments/2026`의 `awardsConfirmedAt`·`reportDraftedAt` 시각과 `awardsStatus: 'draft'`뿐(동작 영향 없음).
1. **졸업사정 권한 확인(미시험):** 6학년 담임 계정으로 자기 반만 입력되는지, 위원이 아닌 교사 계정에서 탭이 안 보이고 권한 오류로 막히는지. (다른 계정이 없어 못 함)
2. ~~산정 마감일~~ → **2027-02-10으로 연장 완료(12-21).**
3. **위원회 확인 사항(배점표에서 바꿀 수 있음):** 교과 평균 방식(규정 '학기별 평균의 평균' 기본 / 기존 엑셀 '전체 항목 평균'), 항목 만점(기본 3), 베트남어 레벨 A~E와 실제 반 이름 대응, 레벨 안 평가 점수 2단계 여부. — 위원회 결정 사항이라 손대지 않음.
4. **자동 연동 남은 것:** 6학년 베트남어 수준별 그룹을 만들고 [규정·위원회] 대응표에서 레벨 지정. 봉사활동 대장에 결재 완료 문서가 생기면 시간 합산 확인(12-21 기준 대장 0건).
5. **시상 남은 것:** 메신저 [미정 반 담임에게 입력 요청]은 실제 담임에게 팝업이 가므로 시험하지 않음 — 실제 운영 때 1회 확인. 실제 기안 상신 시 공개 여부를 비공개로 직접 바꿀 것(자동으로 바뀌지 않음).

## 0-000000. 2026-12-22 저녁 작업 내용 — 2027 교원 배정·교실 배치 (work만 푸시, main 미배포)
- **교실 배치(신규):** 학년도 전환 준비 > [교실 배치]. 본관 2·3층 도면 위에서 방을 눌러 학급 지정, 방·학년 맞바꾸기, 점검표에 교실 없는 학급 표시. 중등 교실은 회색 위치 참고용이며 배정·점검·비품 대상이 아님.
- 전환 실행 때 시설의 학년·반·담임·층을 바꾸고 비품 목록을 교실 자리로 옮김. 시설 ID는 방에 붙어 있어 안전점검 기록은 그대로. 새로 학급이 되는 방은 시설을 만들고, 학급으로 안 쓰는 방은 특별실(자리를 모르면 사용 중지)로 바꿈. 되돌리기도 지원(`_snapshot_fixtures`).
- 배치를 저장하면 비품 인계서의 인수자가 내년에 그 교실을 쓰는 담임으로 채워짐.
- **신임 교원:** 이름·직책 수정, 등록 시 시스템 교직원 계정 자동 생성, 업무분장표 담당자 목록에 "(신임)" 표시. 신임 10명 계정과 2027 담임·교과전담·조직도 초안은 운영 DB에 저장됨.
- 전환 시 유치원 담임 유지, 시설 차년도 담당·위치 반영 보완.
- 파일: `src/components/year-transition/floor-plan/`, `src/lib/year-transition/floorPlan.ts`·`roomLayout.ts`·`transitionPlan.ts`, `src/lib/services/roomLayoutService.ts`·`yearTransitionRunService.ts`·`yearTransitionService.ts`·`yearTransitionStaffService.ts`, `staff-moves/`, `NextYearDutyRosterEditor.tsx`, `FixtureHandoverEditor.tsx`, `admin/year-transition/page.tsx`.
- 검증: 타입 검사 0건. 모의 DB에서 전환 → 시설 단계 재실행 → 되돌리기 결과 일치. 로컬 화면에서 배치 조작·휴대폰 폭 확인. **미시험:** 로그인한 화면에서 배치 [저장], 비품 인계서 화면의 인수자 표시, 신임 등록·삭제 시 계정 자동 생성·삭제.

## 0-00000. 2026-12-22 작업 내용 — 연수/자기계발 활동비 사용·회비
- **활동비:** 모임 상세 [활동비] 탭과 [활동비·회비 관리] 창에서 영수증 등록·검수조서 작성 → 배정액에서 차감. 영수증 1건에 검수조서를 이어 쓰면 한 건으로 묶여 한 번만 차감. 검수조서로만 등록한 건은 반려·회수·삭제되면 차감 제외. 담당자 [활동비] 표에 사용액·잔액 추가.
- **회비(활동비와 별도):** 회비 걷기(1인당 금액·기한·계좌), 회원별 납부 확인·면제, 납부 알림, 미납자만 독촉, 사용·기타 수입 장부와 잔액. 회원은 본인 납부 상태와 사용 내역을 봄.
- 등록 권한: 활동비 = 운영자·개설자·관리자·배정한 담당자, 회비 = 운영자·개설자·관리자. 돈 기록이 있는 모임은 삭제 불가(상태를 종료로).
- 파일: `src/components/teacher/development/finance/`, `src/lib/services/staffDevFinanceService.ts`, `src/lib/types/staffDevFinance.ts`, 기존 `BudgetDialog`·`BudgetOverview`·`BudgetSummary`·`GroupDetailDialog`·`teacher/development/page.tsx`·`firestore.rules`.
- 데이터: `staff_development/{id}/budget_expenses` · `dues_rounds` · `dues_entries`.
- **입금 QR:** 회비 걷기 창에서 회비 통장 QR 사진을 올리면 베트남 계좌를 읽어 회비 금액이 든 VietQR을 기기 안에서 새로 만듦(다른 QR은 올린 사진 그대로, 금액 없음). 납부 알림·독촉 팝업에 QR과 [입금하기], 휴대폰은 은행 앱 선택(기본 신한은행 베트남, 기기에 기억).
- 은행 앱 열기는 vietqr.io 무료 연결 서비스(`dl.vietqr.io`, 광고 문구 표시) 사용. 금액 자동 입력은 VietinBank·BIDV·OCB·ACB·MB 5곳만 — 이때만 계좌·금액이 그 서비스로 전달됨. 신한 등 나머지는 앱만 열리고, 저장한 QR을 앱에서 불러오는 방식.
- 입금 QR 파일: `src/lib/payment/`, `finance/DuesQrField.tsx`·`DuesPayDialog.tsx`, `messengerService.ts`(선택 필드 `pay`), `messenger/renderer/app.js`·`popup.html`·`i18n-dict.js`, `messenger/main.js`·`preload.js`(팝업이 커질 때 포커스를 가져오지 않음).
- 검증: 로컬 에뮬레이터에서 규칙 29건 통과, 차감·연결·회비·독촉 화면 동작 확인. **규칙·웹앱 모두 12-22 운영 배포(main 푸시).**

## 0-0000. 2026-12-22 작업 내용 — 학생 생활지도
- 안전지도 관리(`/teacher/safety`)의 '3. 학교폭력예방교육'을 '3. 학생 생활지도'로 바꾸고 학폭 예방교육 계획·결과, 선도위원회, 사안·징계 화면을 추가.
- 파일: `src/components/safety/guidance/`, `src/lib/student-guidance/`, `src/lib/services/studentGuidanceService.ts`, 기존 `teacher/safety/page.tsx`·`SafetyStatsCards.tsx`·`locales`·`firestore.rules`.
- 데이터: `student_guidance_plans`(교직원), `student_guidance_committees`·`student_guidance_meetings`·`student_guidance_cases`(관리자·교장·교감·안전지도 담당자만). 삭제 불가, 취소로 남김.
- 보안 규칙: 생활지도 4개 컬렉션 **12-22 운영 배포 완료**(당시 운영 규칙에 이 부분만 더해 배포). 웹앱은 12-22 main 푸시로 배포(커밋 제목 `feat(safety): 학생 생활지도`).
- 한계: 징계 조치는 졸업사정 감점에 자동 반영되지 않음.

## 0-0000. 2026-12-22 오후 작업 내용 — 교내 봉사 명단, 봉사 누적, 버스 지도요청서
- **교내 봉사 등록:** 학생 봉사활동 > [교내 봉사 등록](봉사 담당자·관리자) — 학년도·학기·활동별 명단과 1인당 시간. 학생 검색·명단 붙여넣기·지난 학기 가져오기, 활동 추가. 데이터 `school_volunteer/{학년도}_{학기}_{활동}`, 활동 목록 `school_volunteer/programs`.
- **엑셀 일괄 등록:** [교내 봉사 등록]의 [엑셀 양식 받기]·[엑셀 올리기] — 한 파일에 여러 활동, 미리보기 후 저장, 학년도·학기가 다른 양식은 거부. `src/lib/volunteer/rosterExcel.ts`, `src/components/volunteer/school/RosterExcel.tsx`. 미시험: 로그인한 실제 화면에서 저장, 받은 양식을 엑셀 프로그램에서 열기.
- **버스 차장:** 차장으로 등록하면 그 학기 8시간 자동, 해제해도 기록 유지(30일 미만 0시간), 학기당 1회. `src/lib/kisbus/group-leaders.ts` 저장 뒤 반영하며 실패해도 버스 저장은 유지.
- **개인별 누적 조회:** 교내 명단 + 승인·확인서 제출이 끝난 신청 봉사를 통합 학생 ID로 합산, 활동 내역·엑셀. 봉사 대장 300건 조회 제한 제거, 학부모 확인서 사진 압축.
- **졸업사정:** 봉사·수상 반영 시작 학년을 배점표에서 선택(기본 3학년~), 봉사 자동 합계에 교내 명단 포함, 행동발달 감점 사유 반영 기간(6학년 / 5·6학년 / 전체) 선택.
- **지도요청서:** 스쿨버스 학생카드 > [지도요청서 작성·출력](강사 제외 교직원) — 차수별 발급·인쇄·내부결재 기안 초안, 졸업사정 통학버스 서면경고 감점에 합산. 데이터 `bus_guidance_requests`(삭제 불가, 취소로 남김).
- **보안 규칙:** `bus_guidance_requests`, `school_volunteer`, 봉사 확인서 본인 제출 규칙 — **12-22 운영 배포.**
- 시험 흔적: 지도요청서에 "[시험 문서]" 취소 문서 1건.
- 당시 배포에서 빠졌던 학생 생활지도, 검수조서 영수증 자동 작성 4개·연수 엑셀 일괄 등록 1개 커밋은 12-22 이어서 main에 함께 푸시함. 검수조서·연수 엑셀은 배포 직전 화면 확인을 하지 않음.

## 0-000. 2026-12-22 작업 내용 — 학생 자치, 졸업사정 배점표 화면
- **학생 자치(신규):** 교육활동 > 학생 자치(`/teacher/student-council`) — 학기별 전교회장 1·전교부회장 4·학급회장 1·학급부회장 2(1~6학년). 인원 초과·한 학기 겸직은 저장 막음. 권한: 관리자·교장·교감·교무부장·6학년 부장·조직도에서 이름에 '자치'가 든 업무 담당.
- 저장하면 `student_council/{학년도}_{학기}`와 해당 학생의 `master_students.councilHistory`가 함께 바뀜 → 통합 학생 계정 상세 [학생 자치] 탭, 졸업사정 공로 칸의 「자치 n」·[빈 칸만 채우기]에 반영(1학기 = 1회).
- 한계: 임원에서 빼도 이미 채운 공로 횟수는 자동으로 지워지지 않음. 시스템 이전 학년의 임원 이력은 졸업사정에 직접 입력. 보안 규칙은 교직원 여부까지만 검사(편집 권한은 화면에서 한정).
- 보안 규칙 `student_council` **12-22 운영 배포 완료.**
- **졸업사정:** 위원 명단에서 간사·위원 겸직을 한 칸으로 표시. 배점표 맨 위 총점(만점)·영역별 만점 요약(100점이 아니면 경고, 저장은 막지 않음), 교과 수행평가 라벨 변경·계산 예시, 베트남어 ① 수행평가 / ② 수업 레벨 구분 설명. 순위표·입력표·엑셀의 만점 숫자를 배점표에서 계산(`maxScores`). 학생 점수·순위 계산식은 그대로.
- 파일: `src/lib/student-council/*`, `src/lib/services/studentCouncilService.ts`, `src/components/student-council/*`, `src/app/(app)/teacher/student-council/page.tsx`, `src/components/graduation/assessment/MaxScoreSummary.tsx`·`SubjectScoreExample.tsx` 외 기존 졸업사정 파일.

## 0-00. 2026-12-21 작업 내용 — 졸업사정 3단계(시상)
- 졸업사정 > [시상]: KIS대상·대외상 목록(순서=시상 순서, 인원, 기타 대외상 추가, 위원회 지정 수상자) → 순위대로 자동 배정·중복 수상 없음·지정 학생은 순위 배정에서 빠지고 차순위 승계·전출 예정 제외. 동점 갈림·인원 부족·지정 오류·미입력 수상자 점검 표시.
- 학교장상(특기상) 13개 부문 1인 1수상(공로는 전교 임원만)·특기 사항·6년 개근상 체크 — 담임은 자기 반. 미정 반 담임에게 메신저 팝업(`graduation_specialty`, 링크 `/teacher/graduation?tab=assessment&view=awards&class=N`).
- [시상 확정] 후 [결과 보고 기안] → `/new`에 본문 + 붙임 명단 HTML(인쇄/PDF 버튼).
- 데이터: `graduation_assessments/{학년도}`의 awards·specialties·perfectAttendance·awardsStatus·reportDraftedAt. 보안 규칙 변경 없음.
- 파일: `src/lib/graduation/assessment/awards.ts`·`awardReport.ts`, `src/components/graduation/assessment/awards/*`.

## 0-0. 2026-12-21 작업 내용 — 졸업사정 2단계(시스템 자료 연동)
- 점수 입력 화면 [시스템 자료 불러오기](읽기 전용): 팝스 = 올해 체육 기록 규정 4종목 2등급 이상 종목 수(성별 미등록은 판정 불가), 봉사 = 계획서 승인+확인서 제출 문서 시간(3학년~산정 마감일, 그해 이름+학년+반 3중 일치만, 학적 이력 없는 해는 '직접 확인' 건수로 안내), 베트남어 레벨 = 6학년 수준별 그룹 → [규정·위원회] 대응표.
- 입력칸 아래 시스템 값 표시(같으면 초록 ✓, 다르면 주황), [빈 칸만 채우기]/[시스템 값으로 바꾸기(확인창)]로만 저장 — 자동 덮어쓰기 없음.
- 봉사 칸을 교내 시간 + 추가 시간(전입 전 학교 등)으로 분리, 합산해 점수 계산.
- 전출 신청 학생(`transferPending`)은 순위·엑셀에서 '전출 예정 · 순위 제외', 차순위 승계(규정 제5조).
- 파일: `src/lib/graduation/assessment/autofill.ts`, `src/lib/services/graduationAssessmentSourceService.ts`, `src/components/graduation/assessment/AutoFillBar.tsx`·`useAssessmentSources.ts` 외 기존 졸업사정 파일 수정. 보안 규칙 변경 없음.

## 0-1. 2026-12-21 작업 내용 — 졸업사정(KIS대상·대외상 선정 기초 자료) 1단계
- 근거: 「2026학년도 초등 졸업사정위원회 시상 규정」, 기존 `졸업사정 순위명부(6-1).xlsx`(3시트). 기존 엑셀의 문제(봉사 15.5시간 → 3점 오계산, 동점자 처리 없음, 반별 파일)를 규정대로 바로잡음.
- 화면: 졸업 업무 관리(`/teacher/graduation`) > [졸업사정] 탭 — 점수 입력(반·영역별 칸 입력, 칸을 벗어나면 저장) / 순위(학년·반, 동점자 공로→봉사→수상→재학→평가→행발, 3시트 엑셀) / 규정·위원회(위원 자동 명단, 회의 기록, 산정 마감일, 배점표 편집, 규정 확정 잠금).
- 권한: 교감·교무부장·6학년 부장·관리자 = 전체 입력·규정 관리, 6학년 담임 = 자기 반 입력, 교장 = 열람. 그 외 졸업 담당자도 탭이 보이지 않음(규정상 비공개).
- 데이터: Firestore `graduation_assessments/{학년도}` (rules·rulesStatus·meeting*·deadline·scores.{studentId}). 계산 결과는 저장하지 않고 화면에서 계산.
- 보안 규칙: `firestore.rules` `isGraduationCommittee()` (조직도 `settings/orgStructure`의 교감·교무부장·교장·6학년 부장·6-1~6-10 담임, 관리자). **12-21 운영 배포 완료.**
- 파일: `src/lib/graduation/assessment/*`(계산·규정 기본값·권한·엑셀), `src/lib/services/graduationAssessmentService.ts`, `src/components/graduation/assessment/*`, `src/app/(app)/teacher/graduation/page.tsx`.
- 다음 단계(2단계 제안): PAPS 4종목 등급·봉사활동 대장 결재 완료 시간·수준별 그룹 베트남어 레벨 자동 연동, 전출 학생 차순위 승계. 3단계: 시상 배정·특기상·위원회 기안 연동.

## 0-2. 이전 할 일 (12-19 기준)
0. **미배포 작업 있음:** 아래 1-6(귀임 교원 저장 오류 수정, 교원 이동 탭)은 `work` 브랜치에만 푸시됨(운영 main 미배포). 다른 PC에서 `git checkout work; git pull --ff-only origin work`로 받고, 확인 후 "배포해"로 배포.
1. ~~**메신저 0.1.16 릴리스**~~ → **12-22 완료.** (이전 기록) 12-19에 `messenger/renderer/app.js`·`popup.html`을 고쳤으나(보건 출력 완료·PAPS 요청·교과 평가 요청 팝업 처리) 설치본은 아직 0.1.15입니다. `cd messenger; npm run dist` 후 릴리스해야 메신저 팝업에서 [출력 완료]/[입력 완료]가 동작합니다. 그 전까지는 웹앱 하단 팝업에서 처리됩니다.
2. **운영 확인(실사용 데이터로):**
   - 교육활동 > **수준별 수업 그룹**: [그룹 템플릿 내려받기]로 학년·과목별 그룹·담당 교사를 채워 [그룹 일괄 등록] → 학년·과목 선택 후 학생 배정 템플릿으로 학생 배정.
   - 전출 체크리스트 `교과 기록` 항목의 [교과 평가 요청] → 교과 교사에게 팝업 → [입력 완료] 시 담임에게 알림, 같은 팝업 재노출 없음. (실제 교사에게 가는 알림이라 개발 중 끝까지 눌러보지 않았음)
   - 보건실 > 전출 건강기록부: [출력 완료]/[전체 완료]/[출력하러 가기](교내 로컬 http://192.168.10.250:8080/eapprove/system/login.gw).
   - 5·6학년 전출 PAPS 5요인 누락 시 체육 교사 요청 → [PAPS 측정 미실시]/[입력 완료]/[입력하러 가기].
   - 연수/자기계발 활동비(예산) 배정 — 다른 세션 작업, 아래 1-4.
3. 이전 할 일(12-10 기준, 아래 "이전 할 일")은 대부분 완료·진행됨. 필요 시 참고.

## 1. 2026-12-19 작업 내용 (배포됨)

### 1-1. 전출 건강기록부: 파일 업로드 → 출력 완료 방식
- 개인정보 보호 때문에 보건교사가 건기부 파일을 올리지 않고 [출력 완료]를 누르면 담임이 출력물을 찾으러 가는 흐름.
- 보건실 탭 상단 한 줄에 [출력하러 가기](로컬 보관소 링크)·[전체 완료] 일괄 버튼. 전출이 최종 완료된 학생은 목록에서 사라짐.
- 파일: `transferHealthRecordService.ts`, `components/health/transfer-health-record/TransferHealthRecordTab.tsx`, `teacher/health/page.tsx`, `tasks/TransferHealthRecordUploadWatcher.tsx`, `homeroom/transfer/TransferHealthRecordDownload.tsx`, 메신저 app.js/popup.html.

### 1-2. 전출 PAPS 점검 (5·6학년만)
- 5요인 중 누락이 있으면 해당 학년 체육 교사에게 요청(`master_students.transferPapsRequest`). 체육 교사는 [PAPS 측정 미실시] 또는 [입력 완료], [입력하러 가기](`/teacher/pe/...?student=` 딥링크, `RecordInput.tsx`).
- 파일: `lib/services/transferPapsService.ts`(신규), `tasks/TransferPapsRequestWatcher.tsx`(신규), `exportTransferPaps.ts`, `TransferPapsDownloadButton.tsx`.

### 1-3. 수준별 수업 그룹 + 전출 교과 평가 요청
- 메뉴: 교육활동 > **수준별 수업 그룹** (`/teacher/level-groups`, 강사·담당 숨김). 데이터: `settings/levelGroups` = `{groups, subjects}`.
- [과목 설정]: 영어·베트남어 외 과목 추가·이름 변경·순서·삭제(그룹 있는 과목은 삭제 불가).
- 템플릿 2종:
  - **그룹 일괄 등록** `수준별수업그룹_일괄등록.xlsx` (학년·과목·그룹 이름·담당 교사[이름/이메일, 쉼표 구분]). 같은 그룹은 교사만 교체, 없으면 생성, 시트에 없는 그룹은 유지, 모르는 과목은 새 과목으로 추가, 동명이인은 이메일 요구.
  - **학생 배정** `{학년}학년_{과목}_수준별그룹_배정.xlsx` (학생ID·반·번호·이름·그룹). 엑셀에 있는 학생만 반영, 빈칸=미배정.
- 전출 체크리스트 `recordSubjects` 항목에 [교과 평가 요청] → 학년 교과 담당(+학생이 속한 수준별 그룹 교사) 선택 → 팝업(source `transfer_eval_request`, NEIS 링크 https://oke.neis.go.kr/jsp/main.jsp) → [입력 완료] 시 `pendingEmails`에서 제거하고 담임에게 `transfer_eval_done` 알림.
- `sendMessengerPopup`에 선택 필드 `refId` 추가(있을 때만 저장, 하위 호환).
- 파일: `lib/services/levelGroupService.ts`, `lib/services/transferEvalService.ts`, `app/(app)/teacher/level-groups/page.tsx`, `components/teacher/level-groups/*`, `homeroom/transfer/TransferEvalRequestButton.tsx`, `tasks/TransferEvalRequestWatcher.tsx`(`(app)/layout.tsx`에 마운트), `layout/sidebar.tsx`, locales(`ui.sidebar.level_groups`).

### 1-4. 연수/자기계발 활동비 (다른 세션 "교원 서비스 연수/자기계발 메뉴")
- 커밋 `ca038e1`(메뉴 추가)에 이어 활동비(budget) 배정 UI: `BudgetDialog.tsx`·`BudgetOverview.tsx`·`BudgetSummary.tsx`, `staffDevBudgetService.ts`, `teacher/development/page.tsx`.
- `firestore.rules`: `staff_development`의 budget 필드는 관리자 또는 본인 명의(allocatedBy) 배정·취소만 허용 → **규칙 배포 필요**(아래 1-5).

### 1-6. 귀임 교원 저장 오류 수정 + 학년도 전환 준비 [교원 이동] 탭 (**work 브랜치에만 푸시, main 미배포**, 1-5 배포 이후 작업)
- 귀임 교원 "저장 안 됨" 원인: 저장은 정상(운영 DB에 귀임 10명 있음). 시스템 설정 창이 조직도를 불러올 때 `returningTeacherEmails`를 빼고 읽어 다시 열면 체크가 풀린 것처럼 보였음. 이 상태에서 다시 저장하면 명단이 덮어써질 수 있었음.
  - 수정: `settings-modal.tsx` fetchOrgStructure에 `returningTeacherEmails` 포함. `OrgSettingsTab.tsx`는 귀임 교원이 있으면 [귀임 교원 지정] 체크 칸을 자동으로 켬.
- 학년도 전환 준비에 [교원 이동] 탭 추가(`components/year-transition/staff-moves/`):
  - **귀임 교원 명단**: 이름·직책·이메일·소속 부서. 추가(+ 귀임 교원 추가)·해제 → 조직도 설정과 같은 `orgStructure.returningTeacherEmails`에 저장.
  - **신임 교원 등록**: 이름(필수)·직책(기본 교사)·이메일(필수). 저장: `settings/year_transition_new_teachers_{차년도}` (`yearTransitionStaffService.ts`). 이미 계정 있는 이메일·중복은 인라인 오류.
- 차년도 [학급·담임]·[조직도] 초안의 교원 후보: 귀임 교원 제외, 신임 교원은 "이름 (신임)"으로 추가(`page.tsx` nextFaculty/nextNameOf). 점검표도 신임 이메일을 알려진 교직원으로 취급. 초안에 이미 배정된 귀임 교원은 기존처럼 경고 표시만 함(자동 삭제 안 함).
- 확인: tsc 오류 0, 화면에서 교원 이동 탭·귀임 명단(10명)·신임 등록 입력 검증 확인. **신임 교원 실제 등록·초안 배정·학년도 전환 후 표시는 시험하지 않음.**
- 남은 점: 신임 교원은 계정이 없어 전환 후 조직도에 이메일로만 보일 수 있음 — 첫 로그인 시 계정이 생기면 이름이 나옴. 필요하면 전환 실행 때 신임 교원 이름을 조직도 표시용으로 넘기는 작업 검토.

### 1-5. 배포 기록
- 배포 전 `tsc --noEmit` 오류 0.
- 웹앱: `work` 커밋을 `main`에 푸시 → App Hosting 자동 빌드.
- **Firestore 규칙: 미배포.** 이 PC(C:\dev\kisapp)에는 firebase CLI가 없어 배포하지 못함. 규칙 배포가 가능한 PC에서 `firebase deploy --only firestore:rules --project studio-9153973571-7837c` 실행 필요(연수 활동비 배정이 규칙 배포 전에는 권한 오류 날 수 있음).

---

## 이전 할 일 (2026-12-10 기준)
1. **메신저 수동 설치(마지막 1회):** 업데이트 기능이 없는 0.1.0을 쓰는 교직원 PC에는 최신 설치 파일(`KIS-Messenger-Setup-0.1.2.exe`)을 한 번 설치합니다. 그 뒤로는 자동 업데이트됩니다(아래 2-2).
2. ~~메신저 연결 오류 재확인~~ → 12-09 해결 확인(아래 3). `route.ts` 에러 표시 개선분은 12-10 배포 완료.
2-1. **스마트 앱 컨트롤 차단:** 서명 없는 설치 파일은 스마트 앱 컨트롤이 켜진 PC(주로 Win11 새로 설치)에서 설치가 차단됩니다. 노트북은 SAC를 끄고 설치했습니다. 막히는 교직원 PC가 많으면 Microsoft Store(MSIX, 개발자 등록 무료, 스토어가 서명) 배포를 검토합니다.
3. **자동 업데이트 실동작 확인:** 운영 `latest.yml`이 이제 `version: 0.1.2`를 응답합니다(12-10 확인). 0.1.1이 설치된 PC를 켜서 15초 뒤 업데이트 안내가 뜨고 0.1.2로 바뀌는지 확인합니다. 아직 실제 업데이트 과정은 검증하지 못했습니다.
4. **학년도 전환 준비 실사용 준비:** 교원 서비스 > 학년도 전환 준비에서 [학급·담임] 초안(담임·교과전담)을 저장하면 시설 차년도 담당이 채워집니다(아래 2-4). 2026학년 신학반 명부는 2027 진급용이 아니므로, 실제 2027 명부가 나오면 [학생 진급·반편성]에서 업로드해 확인합니다.
5. **전출 기능 후속(아래 2-5):** 12-10 운영 테스트 때 보낸 전출 요청·되돌리기 메신저 팝업이 학적 담당자에게 도착했는지 확인합니다. 전학 처리 이력 보관, 기능 검색에 메뉴 추가가 필요한지 정합니다.

---

## 1. 2026-12-08 배포 내용
- 커밋 `620a025`를 main에 푸시했습니다(`d929a0d..620a025`, 이전 미푸시 커밋 `48864cd` 포함). App Hosting이 소스에서 자동으로 빌드합니다.
- 배포 전 `npx tsc --noEmit`은 오류 없이 통과했습니다.
- 주요 내용
  - 인수인계: 메신저용 작성 화면(`/handover-write`), 관리자 뷰 분리(`components/handover/admin/`), 마감 계산(`lib/handover/handoverDeadline.ts`), 후임자 알림(`handoverSuccessorNotify.ts`), 비품 인수인계 공지(`fixtureHandoverNoticeService.ts`)
  - 업무: 완료 탭 제어(`DoneTasksControls.tsx`), 제출 현황 다이얼로그
  - 담임 좌석표: 출결 선택(`SeatingAttendanceSelect.tsx`), 칭찬 모달
  - 체육·버스·결재함·기안 폼 화면 개선

## 2. 2026-12-09 작업 내용

### 2-1. 메신저: 이름 더블클릭으로 쪽지 보내기
- 조직도에서 이름을 마우스 왼쪽 버튼으로 더블클릭하면 쪽지 보내기 창이 열립니다. 이전에는 1:1 대화가 열렸습니다.
- 1:1 대화는 우클릭 메뉴에서 열 수 있습니다. 체크박스를 더블클릭하면 아무 동작도 하지 않습니다.
- 파일: `messenger/renderer/app.js` (`orgTree` dblclick 핸들러)

### 2-2. 메신저 자동 업데이트 (electron-updater)
- **구조**
  - 메신저 쪽 `messenger/updater.js`: 시작 15초 후와 4시간마다 확인합니다. 새 버전은 백그라운드로 받은 뒤 [지금 다시 시작 / 나중에]를 묻고, [나중에]를 고르면 종료할 때 설치합니다. 트레이에 버전 표시와 [업데이트 확인]이 있습니다.
  - 업데이트 주소(`messenger/package.json`의 `build.publish`): `https://app.cjwave.kr/api/messenger/update` (generic provider)
  - 웹앱 쪽 `src/app/api/messenger/update/[file]/route.ts`: `latest.yml`은 직접 응답하고, `.exe`와 `.blockmap`은 Storage 다운로드 URL로 리디렉트합니다(Range 요청 지원). 허용하는 파일명은 정해진 형식만입니다.
  - 파일 저장소: Firebase Storage `gs://studio-9153973571-7837c.firebasestorage.app/messenger-updates/`
  - **버킷 이름 주의:** `appspot.com`이 아니라 `firebasestorage.app`입니다. `src/lib/server/firebaseAdmin.ts`의 `MAIN_STORAGE_BUCKET`, `getAdminBucket()`에 있습니다.
  - 설치 파일 이름: `KIS-Messenger-Setup-<버전>.exe` (영문, 공백 없음)
- **배포 방법** (`messenger` 폴더에서)
  - `npm run release`: 패치 버전 +1, 빌드, Storage 업로드(`latest.yml`은 마지막에)
  - `npm run release -- minor` 또는 `npm run release -- 0.3.0`
  - 빌드 없이 다시 올리기: `npm run release -- --upload-only`
  - 자격 증명은 루트 `.env`의 `FIREBASE_CLIENT_EMAIL`과 `FIREBASE_PRIVATE_KEY`를 씁니다.
  - **주의:** 작업 폴더의 코드를 그대로 빌드합니다. 다른 편집기에서 작업 중인 `renderer/app.js` 수정(인수인계 복수 인수자 `targetSuccessorEmails` 조회)이 완성되기 전에 실행하면 그 수정도 함께 배포됩니다. 미완성 수정이 있으면 이번처럼 커밋 기준 별도 worktree에서 빌드한 뒤 `dist/`로 복사하고 `--upload-only`로 올립니다.
- **배포 상태**
  - 웹앱 커밋: `9febfee`(기능), `ee359b0`(버킷 이름 수정). main에 푸시했고 운영 반영을 확인했습니다.
  - 메신저 v0.1.1을 업로드했습니다. 운영 `latest.yml`이 `version: 0.1.1`을 응답하고, 설치 파일 Range 다운로드는 206입니다.
  - 0.1.1은 커밋 `9febfee` 기준으로 빌드했고, 다른 편집기의 미완성 인수인계 수정은 들어가지 않았습니다.
  - 교직원 배포 링크: `https://app.cjwave.kr/api/messenger/update/KIS-Messenger-Setup-0.1.1.exe`
  - 로컬 파일: `messenger/dist/KIS-Messenger-Setup-0.1.1.exe`
- **한계**
  - 기존 0.1.0에는 업데이트 기능이 없어 0.1.1은 수동 설치가 1회 필요합니다.
  - 코드 서명이 없어 처음 설치할 때 SmartScreen 경고가 뜹니다. 자동 업데이트 동작에는 지장이 없습니다.

### 2-3. ~~커밋하지 않고 남겨 둔 변경~~ → 12-10 모두 커밋·푸시·배포 완료 (아래 2-4)

### 2-4. 2026-12-09 ~ 12-10 커밋·배포 (`ee359b0..945b0d8`)
- **학년도 전환 준비** (`5ace2fd`, `d8208d7`, `5401ced`)
  - 화면 `/admin/year-transition`: 메뉴는 교원 서비스 > 학년도 전환 준비. 통합 학생 계정 관리 권한자만 보입니다.
  - 탭: 점검표 / 학급·담임 / 학생 진급·반편성 / 조직도 / 업무분장표·시설.
  - 초안은 `settings/year_transition_{차년도}`(학급 수·담임·학년부장·교과전담·특별실 직접 지정), `_placements`(학생), `_org`(조직도)에 저장됩니다. 올해 데이터는 [학년도 전환] 실행 전까지 바뀌지 않습니다.
  - [2027학년도로 전환]: 보관본(`_snapshot`, `_snapshot_students`) 저장 → 조직도·시설·학생 학적·학사일정·시스템 학년도 단계별 반영. 중단되면 이어서 실행하고, 보관본으로 되돌릴 수 있습니다.
  - 진급·반편성: 신학반 명부(반별 시트) 업로드 → 이전학적+이름으로 학생 매칭, 가나다반 → 반 번호 맞추기, 전출예정 처리. [템플릿]으로 빈 양식을 받을 수 있습니다. 이름만으로는 매칭하지 않습니다.
  - 교과전담은 [학급·담임] 탭에서 지정합니다([조직도] 탭에는 안내만). 시설 차년도 담당은 `lib/year-transition/facilityPlan.ts`가 계산합니다: 직접 지정 → 담임 초안(교실) → 시설 설정의 차년도 담당 → 교과전담(특별실) → 올해 유지(떠나는 교원이면 미정).
  - 조직도 부서 관리의 '후임 설정'은 없앴고 '귀임 교원 지정'만 남겼습니다(업무는 차년도 업무분장표로 재배정하는 방식).
  - 확인된 데이터 문제: 통합 학생 계정에 같은 반·번호 중복 의심 3건(이지민 2-2-22 / 2-3-21, 김윤아 2-4-8). 진급 전에 정리가 필요합니다.
- **인수인계 차년도 업무분장표** (`c09d721`): 교무부장 총괄 관리 > 차년도 업무분장표 편집기, 분장표 기준 인수자(복수) 판정 공용화.
- **스쿨버스·메신저** (`1d386e0`): 등교지도 회당 수당 단가, 근무 내역서(구 수불부) 서명 자동 날인, 메신저 복수 인수자 확인.
- **메신저** (`cac2f88`, `fecd55a`, `945b0d8`): 토큰 발급 오류 코드·원인 안내, Fluent 2 기반 UI 리디자인, v0.1.2 릴리스(운영 `latest.yml` 0.1.2 확인).
- **배포:** 12-10 `git push`(`ee359b0..5401ced`) 후 App Hosting 롤아웃을 `5401ced` 기준으로 만들어 반영했습니다(`/admin/year-transition` 200 확인). 배포 전 `npx tsc --noEmit` 통과. Firestore·Storage 규칙 변경은 없습니다.

### 2-5. 2026-12-10 담임 '전출' 요청·되돌리기, 학생출결/전출 페이지 (`f9fb572`, `954a3c1`)
- **흐름**
  1. 담임이 자리배치 학생 팝업의 [오늘 출결] 드롭다운에서 '전출'을 고르면 확인 팝업이 뜹니다. [아니요]는 값을 바꾸지 않습니다.
  2. [예]를 누르면 `master_students`에 `status: 'transferred'`와 함께 `transferPrevStatus`, `transferRequestedAt/By/ByName`, `transferGradeClass`를 저장합니다. 학급 명단(기존 `transferred` 제외 필터)에서 빠지고, 좌석은 비워집니다(자리배치는 담임이 저장해야 반영).
  3. 학적 담당자에게 메신저 팝업을 보냅니다(source `student_transfer`, 링크 `/teacher/student-records?student={문서ID}`). 성공 토스트에 [되돌리기] 버튼이 있습니다.
  4. 학적 담당자는 **교육활동 > 학생출결/전출**(`/teacher/student-records`, 접근: `canAccessAllClasses`)에서 [되돌리기] 또는 [전학 처리]를 합니다. [전학 처리]는 `purgeMasterStudent`(버스 좌석 해제·방과후 취소·계정 정리) 후 요청자에게 알립니다(`student_transfer_done`). [상세]는 시스템 관리자에게만 보이고 `/admin/students?student=`로 학생 상세를 엽니다(상세 화면에 전출 배너·[전출 되돌리기]).
  5. 되돌리기(`cancelStudentTransfer`)는 이전 상태를 복원하고 전출 필드를 지운 뒤 담당자·요청자에게 알립니다(`student_transfer_cancel`, 되돌린 본인 제외).
- **담당자 찾기:** `customDutyRoles`의 `student_admin` 권한 또는 이름에 학적/학생출결/출결 포함(방과후 제외) + 부서 업무 담당. 없으면 시스템 관리자.
- **파일:** `lib/services/studentTransferService.ts`, `components/teacher/homeroom/seating/SeatingAttendanceSelect.tsx`·`PraiseModal.tsx`, `app/(app)/teacher/student-records/page.tsx`, `components/student-records/`(`TransferRequestsTable`, `AttendanceShortcutCards`), `app/(app)/admin/students/TransferPendingBanner.tsx`, 사이드바 메뉴(`layout/sidebar.tsx`).
- **버그 수정(`954a3c1`):** `onMasterStudentsUpdate`가 주는 학생 객체는 통합 학생 문서 ID가 `studentId`에 있고 `id`는 비어 있습니다. 처음엔 `id`를 써서 [예]가 '통합 학생 계정 미연결'로 막혔고, `studentId || id`로 고쳤습니다. **새 코드에서도 문서 ID는 `studentId`를 먼저 쓸 것.**
- **운영 검증(12-10, 배포 `954a3c1`):** 5학년 5반 김수연으로 [아니요] 유지 → [예](34→33명, 요청 목록 1건) → 학생출결/전출에서 되돌리기(요청 0건, 명단 34명 복귀)까지 정상. 학생은 원상태입니다.
- **미확인·남은 일**
  - 메신저 팝업이 담당자·요청자에게 실제 도착했는지 확인하지 못했습니다.
  - [전학 처리](`purgeMasterStudent`)는 되돌릴 수 없어 운영에서 눌러 보지 않았습니다.
  - 전학 처리 후 이력이 남지 않습니다. 필요하면 새 컬렉션 + Firestore 규칙 변경·배포가 필요합니다.
  - 기능 검색(featureRegistry)·바로가기 목록에는 '학생출결/전출'을 넣지 않았습니다.

## 3. 진행 중인 이슈: 다른 PC에서 메신저 연결 실패
- **증상:** 다른 계정·다른 PC에서 [메신저 연결]을 누르면 "메신저 토큰 발급 중 오류가 발생했습니다."가 나옵니다. 웹앱 로그인은 정상입니다.
- **오류 위치:** `src/app/api/messenger/token/route.ts`의 catch(500)
- **추정 원인:** 운영(App Hosting)에는 서비스 계정 키가 없어 ADC로 동작합니다. 이때 `createCustomToken`이 IAM signBlob을 호출하는데, 실행 계정에 서명 권한이 없었던 것으로 보입니다. 로컬은 `.env` 키를 써서 정상입니다.
- **조치:** 사용자가 `firebase-app-hosting-compute@studio-9153973571-7837c.iam.gserviceaccount.com`에 "서비스 계정 토큰 생성자" 역할을 부여했습니다(2026-12-08).
- **결과:** 2026-12-09 다른 PC(노트북, 다른 환경)에서 메신저 0.1.1 설치 후 [메신저 연결] → **로그인 성공. 해결됨.**
- **추가 조치(12-10 배포):** `route.ts` catch가 에러 코드(`code`, `detail`)와 원인 안내(API 꺼짐/서명 권한 없음/사용자 없음)를 응답합니다(`cac2f88`).
- **재발 시 참고(과거 대응안)**
  1. `route.ts` catch에서 `err.code`와 `err.message`를 응답이나 로그에 노출해 원인을 확인합니다.
  2. IAM Credentials API(`iamcredentials.googleapis.com`)가 활성화되어 있는지 확인합니다.

## 4. 참고
- Firebase 프로젝트: `studio-9153973571-7837c` (`.firebaserc` default)
- 웹앱 배포: `npx tsc --noEmit` 확인 후 `git push origin main`. 롤아웃이 자동으로 안 보이면 `npx firebase apphosting:rollouts:create studio --git-branch main --force --project studio-9153973571-7837c`로 푸시한 main을 배포합니다. 운영 주소는 `https://app.cjwave.kr`입니다.
- 메신저 배포: 위 2-2 참고 (`npm run release`)
- 이 문서(`docs/HANDOVER.md`)는 커밋하지 않고 작업 폴더에만 둡니다.
