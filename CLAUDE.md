한국어로 답할 것

0. [집·학교 PC 작업 연동] GitHub 동기화 규칙 (컴퓨터를 켠 첫 작업에서 1회 불러오기, 끄기 전 1회 푸시)
작업 폴더: 집 PC는 C:\dev\kisapp, 학교 노트북은 C:\myapp\kisapp에서만 작업한다. Google Drive 동기화 사본(G: 드라이브 등)은 절대 수정하지 않는다.
작업 시작 전 GitHub 작업 불러오기 (컴퓨터를 켜고 처음 작업을 시작할 때 1회만):
그날 컴퓨터를 켜고 처음 시작하는 작업에서만, 사용자의 첫 요청을 처리하기 전에 반드시 git fetch origin 후 work 브랜치를 최신으로 맞춘다 (git checkout work → git pull --ff-only origin work).
미커밋 변경이 있어 pull이 막히면 임의로 stash·reset·checkout하지 말고, 충돌 파일 목록을 보고한 뒤 사용자 지시를 받는다. fast-forward가 안 되면(양쪽 PC에서 각각 커밋) 병합 방법을 사용자에게 확인한다.
pull 결과(새로 받은 커밋 수, 최근 커밋 제목)를 한 줄로 보고하고 작업을 시작한다.
이후 컴퓨터를 끄기(작업 종료 푸시) 전까지는 새 세션·새 요청·대화 요약 후 재개 시에도 다시 불러오지 않는다. 이미 불러왔는지 불확실하면 git status -sb에서 origin/work와 같은 상태(behind 없음)인지만 확인하고 pull은 하지 않는다.
작업 종료 시에만 푸시:
GitHub 푸시는 자주 하지 않고, 사용자가 작업 종료 의사(끝, 끌게, 퇴근 등)를 밝혔을 때 한 번에 커밋하고 work 브랜치로 푸시한다.
main 브랜치 푸시는 App Hosting 운영 배포를 일으키므로, 사용자의 명시적 배포 승인("배포해")이 있을 때만 main에 합쳐 푸시한다.
같은 폴더에서 다른 세션의 미커밋 변경이 섞여 있을 수 있으므로, 커밋 전 git status -s로 확인하고 내 작업 파일/변경분만 골라 스테이징한다.

KIS 통합 관리 시스템 개발 및 아키텍처 표준 규칙 (GEMINI.md)
1. 지시어 기반 작업 모드 및 핀포인트 탐색 최적화 규칙
'빠르게' 모드 (신속 실행):
사용자가 '빠르게', '빨리', '신속히', '급해' 등의 단어를 사용하거나 유사한 뉘앙스로 지시할 때 발동한다.
불필요한 사전 분석, 주변 파일 조회, MCP 다중 호출, 계획 수립/보고 과정을 전면 생략한다.
간단한 수정이나 명확한 지시는 추가 탐색 없이 가장 빠른 네이티브 도구로 즉각 1~2회 내에 수정을 완료한다.
'테스트' 모드 (정밀 검증):
사용자가 '테스트', '꼼꼼히', '자세히', '철저히', '검증' 등의 단어를 사용하거나 유사한 뉘앙스로 지시할 때 발동한다.
기능 동작, UI 반응성, 타입 정합성, 에지 케이스, 관련 전용 스킬(UI 검증, 테스트 등)을 동원하여 꼼꼼하고 면밀하게 검증 근거를 확보한다.
불필요한 MCP 호출 및 과도한 파일 분석 원천 금지 (Zero Overhead):
작업 대상이 명확하거나 간단한 요청에 대해 불필요하게 여러 MCP 도구를 순차 호출하거나 주변 디렉토리/파일을 탐색하지 않는다.
무관한 파일 분석, 중복 검색, 맥락 없는 코드 탐색으로 인한 시간 지연을 원천 차단하고 타겟 파일 1곳만 핀포인트로 즉각 처리한다.
단순 UI/표시 수정 패스트트랙 (전체 빌드 금지):
단순 텍스트, 사용자 성명/계정 표출 변경, 배지 및 레이아웃 미세 조정 등 단일 컴포넌트의 단순 수정 시에는 무거운 전체 빌드(next build)나 복잡한 다단계 검증 절차를 일절 실행하지 않는다.
상시 실행 중인 dev 서버(next dev) 환경에서 대상 파일에 대해 즉시 수정 도구를 호출하고, 브라우저 화면(Puppeteer)을 통해 변경 결과를 다이렉트로 확인하여 작업 지연을 원천 차단한다.
전체 파일 구조 사전 숙지 및 FILEMAP.md 실시간 동기화 표준:
매 작업 시 전체 디렉토리를 재탐색하거나 헤매지 않도록, 프로젝트 루트의 FILEMAP.md를 1차 기준 지도로 활용하여 대상 파일 위치를 즉시 특정한다.
사용자가 구체적 파일명을 언급하지 않더라도 에이전트가 자체적으로 FILEMAP.md를 조회하여 타겟 파일 1곳을 즉시 핀포인트로 도출한다.
신규 파일 생성, 기존 파일의 분리/모듈화, 삭제, 경로 이동이 발생하면 작업 마무리 단계에서 반드시 FILEMAP.md를 즉시 갱신하여 프로젝트 파일맵이 항상 100% 최신 정합성을 유지하도록 한다.
작업 속도 극대화 에이전트 3대 자체 규율 (Zero Overhead Execution):
조회 범위 최소화 (view_file 핀포인트): 수백수천 줄 파일을 통째로 조회하는 행위를 일절 금지하며, 수정 대상 함수/JSX 블록의 라인 범위(StartLine/EndLine)만 3050줄 단위로 특정하여 컨텍스트 및 토큰 낭비를 원천 차단한다.
개발 중 전체 빌드(next build) 전면 금지: App Hosting 배포 승인 직전이 아닌 일반 개발/수정 단계에서는 무거운 전체 빌드를 절대 실행하지 않으며, 상시 가동 중인 Turbopack(포트 9002) 핫 리로딩 및 경량 타입 검사(tsc --noEmit)만으로 즉시 검증을 마친다.
진행 중 침묵 및 연속 도구 실행 (Zero-Chat Execution): 작업 중간에 "확인하겠습니다", "수정 중입니다" 등의 불필요한 중간 멘트 출력을 금지하고 도구를 즉각 연속 실행한 뒤 모든 작업이 끝난 후 최종 결과만 간결하게 브리핑한다.
[컴포넌트 및 기능 선제적 모듈화 표준 (Zero Monolithic Files)]:
신규 기능을 추가하거나 기존 기능을 개편할 때 단일 파일의 크기가 300~400줄 이상 비대해지지 않도록, 기능별·탭별·그룹별(통계 카드, 툴바, 테이블, 모달, 다이얼로그 등)로 선제적으로 파일을 분리하여 서브 디렉토리(예: src/components/<domain>/<feature-name>/)에 모듈화한다.
메인 컨테이너 컴포넌트는 상태 조율 및 데이터 흐름 관리(오케스트레이션)에만 집중하도록 설계하여, 사후 파일 분리나 리팩토링 정리 작업이 발생하지 않도록 개발 착수 시점부터 선제 격리한다.
2. 타 페이지 간섭 및 사이드 이펙트 원천 차단 규칙 (Target Scope Isolation)
요청 대상 외 파일 수정 절대 금지 (Zero Unintended Modifications):
사용자가 특정 페이지나 컴포넌트(예: 방과후 관리자, 체육 페이지 등)를 지정하여 수정을 요청했을 때, 요청과 무관한 다른 페이지나 타 도메인 컴포넌트 파일을 절대 건드리지 않는다.
작업 완료 전 반드시 git status -s로 변경 파일 목록을 전수 검사하며, 요청 대상 외의 파일에 변경이 발생했을 경우 즉시 git checkout으로 원복한다.
전역/공통 부모 컴포넌트 수정 격리 원칙:
특정 페이지의 레이아웃이나 스타일 문제를 해결하기 위해 여러 페이지가 공유하는 MainLayout, AppLayout, globals.css, 공통 네비게이션 등을 전역적으로 수정하는 것을 원칙적으로 금지한다.
반드시 해당 페이지의 래퍼 컨테이너나 전용 props(isFixedScreen, contentClassName 등), 또는 페이지 내부 Scoped 스타일로 격리하여 해결한다.
공통 컴포넌트 수정이 불가피한 경우, 반드시 pathname 또는 독립 prop 조건을 걸어 타 페이지에는 기존 동작과 스타일이 1%도 변하지 않도록 완벽히 격리한다.
공유 데이터 및 서비스 로직 변경 시 하위 호환성 필수:
복수 화면에서 함께 사용하는 서비스 함수(settingsService, students, masterStudentService 등)나 공통 타입을 변경할 때, 기존 파라미터와 반환값의 호환성을 100% 유지하여 다른 페이지의 데이터 바인딩이나 로딩에 간섭이 발생하지 않도록 한다.
작업 완료 시 [수정된 파일 목록] 전수 투명 보고:
모든 작업 브리핑 시 실제로 수정된 파일 경로 목록을 최상단에 투명하게 명시하여, 사용자가 의도한 파일만 정확히 수정되었는지 즉시 검증할 수 있도록 한다.
3. 브라우저 테스트 및 Firebase 배포 안전 규칙
브라우저 테스트 및 MCP 제어 규칙:
세션 초기화 금지: 새 브라우저 컨텍스트를 임의로 재시작하거나 첫 페이지로 리셋하지 말 것.
현재 열린 세션 유지: 이미 열려 있는 탭/페이지가 있다면 새로고침이나 새 창 열기 없이 해당 화면 상태(URL, 로그인 세션)에서 작업을 이어갈 것.
단계별 확인: 화면 상태가 예상과 다르면 임의로 다른 링크를 누르지 말고, 현재 화면 스크린샷이나 에러 상태를 보고하고 대기할 것.
Firebase 프로젝트 격리 및 배포 안전 규칙:
프로젝트 ID 바인딩 확인: 작업 시작 전 워크스페이스의 .firebaserc 또는 firebase.json에서 정확한 projectId를 확인하고, firebase_update_environment를 통해 현재 디렉토리와 active_project를 1:1로 일치시킨다.
배포 시 명시적 프로젝트 플래그 필수: CLI 명령어로 Firebase 배포(deploy)를 실행할 때는 반드시 --project <프로젝트ID> 플래그를 명시하여 타 프로젝트로의 오배포를 원천 차단한다.
배포 승인 규칙: 사용자의 명시적인 배포 승인("배포해", "배포해줘")이 있을 때만 원격 푸시 및 배포 명령을 실행한다.
App Hosting 환경 배포 전략: alwaysDeployFromSource: true 프로젝트에서는 npm run build 대신 npx tsc --noEmit으로 타입 오류만 전수 검사한 뒤 git push로 배포를 트리거한다.
4. [전역 UI/UX 표준] 레이아웃 및 스크롤·Sticky 고정 4대 아키텍처 공식

UI 스크롤 덜컹거림, 상단 틈새 내용 비침, 테이블 헤더 겹침 문제는 페이지별 땜질이 아닌 다음 4대 전역 아키텍처 공식을 준수하여 원천 차단한다.

[공식 1] 스크롤 책임의 단일화 (단일 스크롤 vs 이중 스크롤 격리):

일반 문서/조회 화면 (isFixedScreen={false}, 기본값): MainLayout의 <main> 컨테이너가 overflow-y-auto overscroll-contain pb-20 lg:pb-0 단일 스크롤 컨테이너로 동작하며, 자식 컨테이너에 임의로 overflow-y-auto를 중복 적용하는 것을 금지한다.
고정 작업 화면 (isFixedScreen={true}): 담임 출석부, 체육 관리, 스쿨버스 좌석표 등 상단 컨트롤 바가 상시 노출되어야 하는 작업 화면은 부모 컨테이너를 overflow-hidden flex flex-col min-h-0으로 고정하고, 오직 내부 명단/테이블 목록 1곳만 flex-1 min-h-0 overflow-y-auto overscroll-contain으로 격리 스크롤한다.
단독 뷰/직속 페이지 (AppLayout 직속 화면): MainLayout을 거치지 않고 AppLayout에서 직접 렌더링되는 전용 뷰(보건실 등)는 부모 <main> 컨테이너가 overflow-hidden이므로, 페이지 최상단 컨테이너에 반드시 flex-1 w-full h-full min-h-0 overflow-y-auto overscroll-contain 및 하단 여백(pb-28 sm:pb-32)을 선언하여 스크롤 먹통 현상을 원천 방지한다.
html, body에는 overscroll-behavior-y: none;을 유지하여 모바일 고무줄 바운스(Rubber-banding) 및 상위 뷰포트 덜컹거림을 원천 방지한다.

[공식 2] 상단 고정(sticky top-0) 래퍼 밀착 및 상단 패딩 누출 차단:

MainLayout 내부에서 상단 탭/컨트롤 박스를 sticky top-0으로 고정할 때, 부모 MainLayout의 상단 패딩이 존재하면 스크롤 시 상단 틈새(12px)로 본문 내용이 비치거나 삐져나오는 현상이 발생한다.
상단 고정 바를 사용하는 페이지는 반드시 MainLayout의 contentClassName에서 상단 패딩을 제거(pt-0, 예: px-1.5 sm:px-3 pb-1.5 sm:pb-3 pt-0)한다.
상단 여백은 sticky 요소 내부의 상단 패딩(pt-1.5 sm:pt-3)으로 부여하고, 배경은 100% 완전 불투명 테마 배경(bg-background, z-30)을 적용하여 스크롤 뷰포트 최상단 경계(0px)에 빈틈없이 밀착시킨다. 반투명 블러(backdrop-blur, /95) 사용을 일절 금지한다.

[공식 3] 복합 상단 고정 화면 내 하위 테이블의 이중 sticky 사용 원천 금지:

상단에 탭바나 검색창/컨트롤 박스가 고정(sticky top-0)된 화면 내부의 테이블(TableHeader, thead)에 sticky top-0을 중복 적용하면, 스크롤 시 테이블 헤더가 상단 컨트롤 박스 위로 뚫고 올라와 겹치는 충돌이 발생한다.
상단 고정 영역이 존재하는 화면에서는 하위 테이블 헤더에서 sticky top-0을 반드시 제거하고 일반 블록(bg-slate-100)으로 렌더링하여, 스크롤 시 상단 고정 탭 및 컨트롤 카드 아래(뒤 레이어)로 자연스럽게 빨려 들어가 가려지도록 표준화한다.

[공식 4] 모바일 가로 팽창 방지 (w-full overflow-x-hidden):

max-w-7xl, max-w-4xl 등 최대 너비를 가진 페이지 최상위 컨테이너는 반드시 w-full overflow-x-hidden을 함께 명시하여 모바일 뷰포트에서 내부 자식 요소가 페이지 전체 레이아웃을 뷰포트 이상으로 팽창시키는 것을 원천 차단한다.
내부 수평 스크롤 요소(날짜 탭, 툴바 등)에는 overflow-x-auto overscroll-x-contain no-scrollbar를 적용한다.

[공식 5] 탭바가 있는 팝업(Dialog)의 탭바 위치 고정:

탭마다 내용 길이가 달라도 탭바는 항상 같은 자리에 있어야 한다. 화면 가운데 맞춤 팝업은 높이가 바뀔 때마다 탭바가 움직이므로, 탭바가 있는 모든 팝업은 창 위쪽을 고정한다.
DialogContent: top-[5vh] translate-y-0 flex flex-col max-h-[90vh] overflow-hidden data-[state=open]:!slide-in-from-top-0 data-[state=closed]:!slide-out-to-top-0 (높이가 바뀌면 아래쪽만 늘고 줄어든다. slide 앞의 !는 기본 등장 효과를 덮어쓰는 데 꼭 필요하다).
제목과 TabsList는 shrink-0으로 고정하고, 탭 내용(TabsContent)만 min-h-0 overflow-y-auto overscroll-contain으로 스크롤한다. 기준 예시: src/components/teacher/development/BudgetDialog.tsx
탭바 위에 긴 정보가 있어 함께 스크롤해야 하는 팝업은 탭바를 sticky top-0(불투명 배경)으로 두고, 탭을 바꾸기 직전에 탭 내용의 최소 높이를 확보해 스크롤 위치가 튀지 않게 한다. 기준 예시: src/components/teacher/development/GroupDetailDialog.tsx (holdTabBar)
5. [전역 UI/UX 표준] 모바일 반응형 컴팩트 툴바 및 뷰포트 격리 표준
모바일 툴바 유동 너비 공식 (고정 액션 버튼 + 가변 입력창):
모바일 기기 간 폭 차이(360px~430px)로 인한 버튼 잘림 및 여백 낭비를 방지하기 위해, 모든 액션/아이콘 버튼은 고정 너비 및 shrink-0(예: h-7 w-7 p-0 shrink-0 또는 텍스트 라벨 축약)을 부여하고, 텍스트/검색 입력창에는 반드시 flex-1 min-w-0을 적용하여 100% 밀착 수납한다.
드롭다운 모바일 화살표 숨김 및 1줄 컴팩트화:
모바일 화면의 드롭다운 트리거(SelectTrigger)는 [&_svg]:hidden sm:[&_svg]:block을 적용하여 우측 꺾쇠 아이콘을 숨기고 라벨을 핵심 2~3글자로 축약하여 툴바를 단 1줄에 배치한다.
버튼 배열 한 줄 유지 (ButtonRow):
함께 놓인 버튼(카드·툴바·팝업의 액션 버튼)은 기능이 같은 묶음이면 모두 한 줄에 나란히 둔다. 버튼 하나만 다른 줄이나 다른 위치에 따로 두지 않는다.
화면이 좁아져도 줄이 바뀌거나 어긋나면 안 된다. flex-wrap으로 넘기지 말고, 글씨를 줄이고 이름을 짧게 하거나 아이콘 아래에 글씨를 놓아서라도 한 줄을 유지한다. 높이는 모두 같게 44px 이상으로 한다.
구현은 공용 컴포넌트 ButtonRow(src/components/ui/button-row.tsx)를 쓴다. 폭에 맞춰 단계적으로 자동 축소하며, 좁을 때 숨길 글자는 <span data-long>, 좁을 때만 보일 글자는 <span data-short>로 감싼다. 기준 예시: src/components/teacher/development/finance/DuesRoundCard.tsx
모바일 목록 하단 드롭다운 방향 제어 (dropUp):
긴 모바일 목록의 하단 2개 항목에서는 드롭다운 팝업이 화면 바닥(하단 네비 뒤)으로 잘리지 않도록 bottom-full mb-1 방향으로 위로 열리도록 제어한다.
반응형 뷰포트 상호 간섭 원천 차단 (block sm:hidden vs hidden sm:block):
모바일 뷰 최적화 시 데스크톱 브레이크포인트(sm: 이상)에서는 기존의 여백, 폰트 크기, 정렬, 버튼 노출 상태가 100% 보존되도록 명시적 접두사로 격리 선언한다.
Radix TabsContent 비활성 패널 격리:
Radix UI TabsContent에 flex를 줄 때는 반드시 data-[state=active]:flex data-[state=active]:flex-1 data-[state=inactive]:hidden m-0 패턴을 사용하여 비활성 탭이 공간을 점유하거나 오탐 여백을 유발하지 않도록 방어한다.
[KRDS 공공 표준] 터치 타깃 최소 규격 및 텍스트 명도 대비 (WCAG 2.1 AA):
모든 대화형 컨트롤(버튼, 링크, 체크박스, 라디오, 탭)은 모바일 환경에서 최소 44×44px(패딩 포함) 이상의 터치 가능 영역을 확보한다.
일반 본문 텍스트와 배경색 간의 명도 대비는 최소 4.5:1 이상, 큰 텍스트(18pt 이상 또는 14pt 볼드 이상)는 최소 3.0:1 이상을 엄격히 유지하여 고령자 및 저시력자의 시인성을 보장한다.
[KRDS 공공 표준] 폼 입력·도움말·에러 복구 표준 (Input & Error Feedback):
필수 입력 항목은 레이블 우측에 붉은색 별표(*)와 접근성 텍스트를 명시하고, 플레이스홀더를 라벨 대용으로 사용하지 않는다.
입력 오류 발생 시 단순 토스트 알림에 그치지 않고, 해당 입력창 테두리를 붉은색(border-destructive)으로 강조하며 하단에 명확한 원인 및 해결 방법이 담긴 인라인 에러 메시지를 노출하고 포커스를 자동 이동한다.
[KRDS 공공 표준] 시각적 액션 위계 및 상태 피드백 (Action Hierarchy & Loading):
화면 내 주요 결정 액션(Primary, 파란색/짙은 테마), 보조 액션(Secondary/Outline), 취소/위험 액션(Destructive)의 시각적 위계를 1화면 1주요액션 원칙으로 명확히 구분한다.
비동기 처리(저장, 결재, 신청 등) 중에는 버튼 내 텍스트와 함께 로딩 인디케이터(Spinner)를 표출하고 버튼을 disabled 처리하여 중복 제출(Double-submit)을 원천 차단한다.
[KRDS 공공 표준] 다국어(한/영/베) 팽창 방어 및 명칭 일관성:
다국어 번역 시 한국어 대비 영어 및 베트남어의 텍스트 길이가 1.5~2배 늘어나므로, 고정 너비(w-[100px]) 대신 유동 너비와 truncate 또는 줄바꿈(break-keep) 방어 속성을 결합한다.
공공 행정 용어는 공식 표준 용어로 통일하고, 직관적이고 친숙한 쉬운 표현을 지향한다.
6. [전역 공문서/출력 및 기안 연동 표준] A4 규격 및 시스템 기안기(/new) 연동
독립 팝업 창 인쇄 원칙 (window.open 필수):
버스 좌석표, 체력평가 통지표, 봉사활동 서식 등 인쇄물 출력 시 전체 페이지 window.print()를 직접 호출하지 않는다. 상단 레이아웃 헤더, 사이드바, 분실물 카드 및 @media print 간섭으로 레이아웃이 찌그러지거나 다수의 백지 출력이 발생하기 때문이다.
반드시 window.open('', '_blank') 독립 팝업 창을 열어 대상 인쇄 DOM과 전용 인라인 CSS를 주입하고, 해당 창에서 window.print()를 자동 트리거한다. 브라우저 PDF 저장 파일명은 팝업 창의 <title>에 대상 그룹/학생명(예: 5학년_1반_체력평가보고서)을 동적으로 주입하여 결정한다.
A4 1페이지(297mm) 꽉 채우기 및 인라인 테두리 보존:
모든 단일 페이지 양식(신청서, 결과보고서, 결석계, 좌석표 등)은 브라우저 인쇄 및 PDF 변환 시 테두리가 유실되지 않도록 모든 table, th, td에 인라인 스타일(border: '1px solid #000000', borderCollapse: 'collapse')을 명시한다.
인쇄 루트 컨테이너에 flex flex-col justify-between과 minHeight: 275mm를 적용하고, 테이블 행 높이와 활동 내용/소감란 높이를 비례 계산하여 하단 서약란/학교장 귀하 영역이 A4 1장(297mm) 끝단까지 균형 있게 확장되도록 한다.
PDF 변환 엔진 화면 1:1 캡처 보존 (html-to-image):
A4 서식의 PDF 다운로드 시 가상 뷰포트 왜곡을 유발하는 html2canvas 대신, 실제 렌더링 픽셀을 그대로 캡처하는 html-to-image(toPng, pixelRatio: 2.5, cacheBust: true)를 사용하여 사용자가 보는 화면과 1:1 일치시킨다.
서명란 줄바꿈 차단 및 결재란 직책 슬롯 표준화:
서약 및 서명 영역의 라벨과 직인 슬롯은 폭 축소 시 줄바꿈되지 않도록 whitespace-nowrap 및 인라인 플렉스(inline-flex items-center whitespace-nowrap)로 묶는다.
상단 결재란 직책명은 세부 보직명을 직접 노출하지 않고 표준 슬롯명(['담임', '부장', '교감', '교장'] 또는 ['담당', '부장', '교감']) 고정으로 렌더링한다. 원본대조필 직인은 학교 보관 원본 결재문서함에는 일절 노출하지 않고 학부모 포털 완료 사본에만 날인한다.
업무별 공문서 기안 및 시스템 표준 기안기(/new) 연동 표준:
업무 화면(스쿨버스 관리자, 학생 안전지도 등)에서 공문서를 작성할 때 별도의 독립된 결재선 폼을 따로 만들지 않고, 팝업 모달에서 학년도/학기 및 양식을 선택하도록 한다.
[선택한 양식으로 기안 작성 시작] 버튼 클릭 시 sessionStorage.setItem('pending_doc_draft', JSON.stringify({ title, content, attachments }))를 주입하고 시스템 표준 기안기(/new)로 이동하여 결재선을 지정하고 상신하도록 단일화한다.
컴팩트한 계획서 작성 및 HTML 첨부파일 & 원클릭 PDF 출력 표준:
붙임 문서는 원본 서식의 틀에 얽매여 페이지 하단에 과도한 공백/여백을 남기지 않고, 세련되고 정돈된 Noto Sans KR 스타일의 컴팩트하고 유기적인 계획서로 작성한다.
단일 페이지 완결 원칙: 2페이지 분량이 3~4줄에 불과할 경우, 억지로 페이지를 넘기지 않고 상하 패딩, 요소 간 마진, 테이블 셀 높이를 최적화하여 A4 1장에 꽉 차게 완결(Single Page Complete)하며, 인쇄 시 표 쪼개짐을 원천 방지하기 위해 table, tr, td, th { page-break-inside: avoid !important; }를 강제한다.
첨부 문서는 HTML 파일(data:text/html;charset=utf-8,...) 데이터 URI로 기안문(attachments)에 동봉하며, HTML 문서 상단에 [PDF 다운로드 / 인쇄하기] 버튼과 @media print CSS를 필수로 내장하여 결재 문서함이나 팝업에서 열람 시 원클릭으로 A4 규격에 맞게 PDF 출력이 가능하도록 표준화한다.
7. [신청서 및 출결 연동 표준] 신청 기한 제약 및 전교 시스템 3중 자동 연동

사전 신청 기한 엄격 강제 (최소 N일 전 제출 원칙):

봉사활동 계획서, 체험학습 신청서 등 사전 승인이 필요한 신청서는 학생 운영 지침에 따라 신청일(오늘) 기준 최소 N일 이후 날짜(format(addDays(new Date(), N), 'yyyy-MM-dd'))부터만 선택 가능해야 한다.
신청일 당일 및 N일 이내(과거 일자 포함)는 날짜 입력 필드의 min 속성을 통해 달력 선택을 원천 차단하고, 수기 입력 및 폼 제출 시 2중 유효성 검증을 거쳐 위반 시 토스트 경고와 함께 제출을 차단한다.
종료일(endDate)의 min은 startDate || minSelectableDate로 연동하며, 시작일이 종료일보다 늦어지면 종료일을 시작일로 자동 보정한다. UI 상단 및 서식 하단에 ※ 무조건 N일 전 제출 안내문을 필수로 명시한다.

학부모 신청서 접수 시 3중 전교 자동 연동 표준:

학부모가 접수하거나 담임이 대리작성한 결석계/체험학습 신청서는 접수 즉시(pending 또는 approved) 신청 기간의 모든 평일에 대해:
담임 출석부(homeroom_daily_attendance)에 status: 'ABSENT' 및 사유/출처 자동 기록
방과후 출석부(afterschool_attendance)에 수강 요일 일치 날짜 status: 'ABSENT', markSymbol: 'X' 자동 기록
스쿨버스 시스템(kisbusDb) 해당 요일 모든 노선 출석(routes/{routeId}/attendance/{date})의 notBoarding에 자동 등록 ('오늘 안 탐' 실시간 반영)

2단계 승인 연동 라이프사이클 (계획서 승인 -> 확인서/보고서 제출):

체험학습 결과보고서 및 봉사활동 확인서는 계획서가 정식 결재선을 통해 최종 승인(approved)된 상태에서만 작성/제출 버튼이 활성화된다.
확인서/보고서 제출 시 신규 문서를 생성하지 않고 원본 문서에 데이터(reportData)를 첨부/갱신하며 reportSubmitted = true로 플래그 처리하여 단일 문서 라이프사이클을 유지한다.

감염병 및 질병 현황 대장 표준 (초·중등·교직원 분리 및 질병명 표준화):

학교 현장 양식에 맞춰 초등(16학년), 중등(712학년), 교직원으로 대상을 명확히 격리하고, 학년도 월별(3월~익년 2월) 및 연간 전체 단위로 집계한다.
유증상자 발생 학급/교직원만 핀포인트 표시: 전교 모든 학생/교직원의 빈 명렬이나 미발생 학급을 불필요하게 나열하지 않고, 실제 병결/감염병이 발생한 학생(학급/담임명) 및 질병이 입력/신고된 교직원(소속부서/직책)만 핀포인트로 테이블 행에 표시한다.
교직원 질병 현황 이원화 입력 표준:
가. 보건 교사 등록: 보건실 대장의 [+ 교직원 질병 등록] 모달에서 성명, 소속 부서, 직책, 병명, 기간 직접 수기 등록.
나. 교직원 본인 직접 신고: 사이드바 [교원 서비스] -> 건강/질병 신고 메뉴를 통해 교직원이 자신의 질병, 증상 및 의사소견서/진료확인서 사진을 직접 신고하며, 제출 즉시 보건실 대장에 실시간 등재.
사이드바 내 중복 메뉴 정리: [교원 서비스]의 중복 '봉사활동'을 제거하고 전용 '건강/질병 신고' 메뉴를 안정 배치.
체험학습 및 비질병 결석 원천 차단: 가족 문화 체험, 교외체험학습, 탐방, 여행, 인정결석, 기타결석 등 질병과 무관한 결석 건은 isNonDiseaseAbsence 검사를 통해 감염병 및 질병현황 대장에서 100% 완전 제외한다.
질병명 표준화 및 병결 표기 금지: 병명(질병명) 컬럼에 단순 '병결'이나 '병결(출석부)'을 표출하는 것을 엄격히 금지하며, 결석계 사유 텍스트를 정밀 분석하여 구체적 병명(독감, 중이염, 인후통, 급성 장염, 발열/몸살 등)으로 자동 분류한다. 미기재 시 '사유 미기재(확인필요)'로 안내한다.
담당자 질병명 직접 수정 및 영구 보존: 학부모 사유가 구구절절 작성된 경우 담당자가 테이블에서 1클릭으로 병명 및 분류를 직접 수정할 수 있어야 하며, 수정 내용은 health_disease_surveillance에 영구 저장되어 출석부/결석계 재조회 시에도 최우선 순위로 유지된다.
3대 질병 형태 표준 분류 및 배지 색상 분리:
감염병 (독감, 인플루엔자, 코로나19, 수족구, 수두, 볼거리, 홍역, 유행성결막염 등): bg-rose-100 text-rose-800 border-rose-300 (로즈/레드 계열)
식중독 (식중독, 급성 장염, 노로바이러스 장염, 로타바이러스 등): bg-amber-100 text-amber-900 border-amber-300 (호박/주황 계열)
단순질병 (중이염, 인후통/편도염, 감기/발열, 복통/위장염, 두통, 비염, 외상, 치과 질환 등): bg-sky-100 text-sky-800 border-sky-300 (스카이/블루 계열)
질병 형태 1클릭 필터링 및 엑셀(xlsx) 추출 표준:
툴바에 [전체 형태], [감염병], [단순질병], [식중독] 필터 버튼 및 세부 병명 연동 셀렉트를 배치하여 1클릭 필터링 지원.
엑셀 다운로드 시 화면에 필터링된 결과(filteredRecords)만 선별 추출하며, 질병형태 컬럼을 기본 포함.
테이블 텍스트 단어 끊김 및 줄바꿈 방지 표준:
테이블 컨테이너에 overflow-x-auto, <Table className="min-w-[1250px]">을 선언하여 가로 찌그러짐을 방어.
상태 배지(관찰중, 등교중지, 완치), 출처 배지(담임 출석부, 담임 결석계), 날짜 기간(YYYY-MM-DD ~ YYYY-MM-DD), 질병명 배지 등 모든 핵심 텍스트와 배지에 whitespace-nowrap, break-keep을 적용하여 단어 중간 분리(관찰\n중, 담임 출\n석부)를 원천 차단.
결석계 병결 사유 표준 분류(단순/감염/식중독) 및 병명 검색·직접입력 연동 표준:
결석계 제출 시(HomeroomProxyApplyForm, DesktopAbsenceForm, MobileFormCard) '병결' 선택 시 단순 서술식 텍스트만 적게 하지 않고, 단순질병 / 감염병 / 식중독 3대 형태 선택 버튼과 실시간 병명 검색창 및 빠른 칩 목록을 제공한다.
목록에 없는 질병일 경우 [목록에 없음 (직접 입력)]을 통해 임의 병명을 직접 입력할 수 있으며, '상세 증상 및 사유(선택)'를 병기하여 문서에 병명 - 상세사유 형태로 조합 기록한다.
제출 문서(approvals)의 parentFormData에 diseaseCategory와 diseaseName을 구조화하여 영구 저장함으로써 보건실 감염병/질병대장 집계 시 오분류 없이 100% 정합성을 보장한다.

결석계 소견서/진단서 증빙 연동(사진/PDF 최대 5개 첨부) 및 결석계 직접 수정·전교 동기화 표준:

소견서 업로드 및 사후 보완 제출 (사진 및 PDF 파일 최대 5개 지원, 최대 50MB Storage 연동): 학부모 신청서(DesktopAbsenceForm, MobileFormCard), 담임 대리작성(HomeroomProxyApplyForm) 및 학부모 신청내역(/parents/history), 수정 모달(AbsenceEditDialog)에서 스마트폰 촬영 사진뿐만 아니라 병원 전자문서인 PDF 파일(application/pdf)을 포함하여 최대 5개까지 복수 첨부(accept="image/*,application/pdf", multiple)할 수 있어야 한다.
대용량 파일 Firebase Storage 분리 저장 및 Firestore 1MB 한도 원천 차단: 600KB 이상 또는 PDF 파일은 Base64 대신 Firebase Storage(attachments/certificates/)에 직접 업로드하여 HTTPS 다운로드 URL을 발급받아 저장한다. storage.rules에서 비로그인 학부모도 최대 50MB까지 증빙서류 업로드/열람이 허용되도록 설정하여 Firestore 1MB 문서 한도 오류(Document exceeds maximum allowed size)를 원천 차단하고 원본 파일을 온전히 보존한다.
브라우저 최상위 네비게이션 차단(about:blank#blocked) 원천 방어 (openFileInNewTab): 최신 크롬/Edge 브라우저의 data URL 새 탭 열기 보안 차단 문제를 해결하기 위해, 모든 [새 탭/창에서 열기] 버튼은 window.open 대신 openFileInNewTab 유틸리티를 호출한다. Base64 Data URL은 Blob으로 변환 후 URL.createObjectURL(blob)로 열람하고, HTTPS Storage URL은 다이렉트로 새 창을 띄워 브라우저 기본 PDF 뷰어로 즉시 열람되도록 보장한다.
하이브리드 미디어 파이프라인 및 다중 인쇄 표준: 뷰어(parent-form-view) 및 인쇄 서식(parent-document-print)에서는 allAttachments(최대 5개)를 수집하여 각각 독립된 A4 1페이지로 연속 출력(pageBreakBefore: 'always')하며, PDF는 <iframe> 임베드 및 openFileInNewTab 기반 [새 창에서 열기] 버튼을 제공하여 문서 엑박이나 깨짐을 원천 차단한다.
학부모 및 담임교사 결석계 직접 수정 표준 (updateAbsenceApplication, AbsenceEditDialog):
일반 감기 등 단순질병으로 결석계를 제출한 후 병원 진단에서 독감·코로나 등 감염병(등교중지)으로 판정되거나 기간이 연장되는 경우, 문서를 신규 재작성할 필요 없이 학부모 포털(/parents/history) 및 교원 결재 상세 화면(document-view)에서 [결석계 수정] 모달을 통해 기간, 결석구분(병결 -> 출석인정), 질병분류/병명, 첨부 증빙(최대 5개)을 즉시 직접 수정할 수 있도록 한다.
수정 즉시 원본 결재 문서의 parentFormData 및 attachments가 갱신되며, 담임 출석부(homeroom_daily_attendance), 방과후(afterschool_attendance), 스쿨버스(kisbusDb), 보건실 감염병 대장(health_disease_surveillance)의 전교 4대 연동 시스템이 실시간 재동기화된다. 특히 감염병으로 전환 시 보건실 대장 상태가 등교중지(SUSPENDED)로 자동 승격된다.
보건교사 직권 제출완료 권한 보장: 증빙 첨부 유무와 관계없이 보건실 질병대장(DiseaseTable, DiseaseCertificateDialog)에서 1클릭 토글 또는 팝업 모달을 통해 보건교사 직권으로 '제출완료/미제출' 상태를 즉시 전환할 수 있어야 하며, 수정 내역은 Firestore 대장 및 결재 문서에 영구 보존된다.
구글 드라이브 완결 PDF 자동 아카이빙: 결석계 최종 승인(isFinal === true) 시 중앙 저장소 학년도 폴더 내 03_결석계(완료) (absenceDoneId) 폴더에 결재란 직인과 소견서 사진/PDF(부속 페이지들)가 포함된 완결 PDF 문서를 자동 생성/아카이빙하고 문서에 driveArchived, driveFileUrl을 기록한다.

[법적 표준] 담임 대리작성 시 신청인(학부모) 명의·서명 일치 및 교사 서명 원천 배제 표준:

신청서/결석계 신청인 명의 원칙: 초·중등교육법 및 학교 학사운영 지침상 체험학습 신청서와 결석계의 법적 제출 주체는 학부모(보호자)이다. 따라서 담임 교사가 시스템에서 대리 작성하더라도 서식의 신청인/보호자란에는 절대 담임 교사의 이름과 서명이 들어가서는 안 되며, 학부모의 성명과 서명(등록 서명 또는 학부모 날인)만 기재되어야 한다.
문서 기안자(requesterName, requesterSignature) 오버라이드: 담임 교사 세션에서 createDocument 호출 시 _overrideRequesterName: parentName, _overrideRequesterSignature: parentSignature || stamp를 강제 주입하여 결재 문서의 기안자 메타데이터 자체를 학부모로 바인딩한다. 담임 교사는 오직 결재선(approvers)의 1차 승인자로서만 결재란에 서명한다.
인쇄 및 뷰어 컴포넌트(parent-document-print, parent-form-view) 2중 방어: doc.parentFormData?.isProxyByTeacher === true인 경우에도 보호자 성명은 doc.parentFormData?.proxyParentName || doc.requesterName, 보호자 서명은 doc.parentFormData?.proxyParentSignature || doc.requesterSignature를 엄격히 참조하여 교사의 프로필 서명이 서식 본문 보호자란에 노출되는 것을 원천 차단한다.
학부모 서명 부재 시 법적 날인 자동 생성: 학부모가 시스템에 전자서명을 등록하지 않은 경우 generateParentStampSignature(parentName)를 통해 학부모 성명이 새겨진 인장 도장(인) SVG를 자동 생성·날인하여 서식의 법적 완전성을 보장한다.
8. [데이터 및 서비스 무결성 표준]
Firestore 비호환 값(undefined, NaN) 사전 필터링 (Zero Crash Guard):
Firestore SDK는 undefined 또는 NaN 값을 일절 허용하지 않으며 트랜잭션 전체가 중단된다. 서비스 계층에서 Firestore 저장 직전 반드시 stripUndefined()를 경유하여 미정의 키 및 NaN 값을 100% 제거하거나 기본값으로 치환한다.
통합 마스터 학생 계정 Upsert 표준 (batchImportMasterStudents):
엑셀 일괄 등록 시 무조건 batch.set 하지 않고, 동일 이메일 기존 문서 사전 조회 후 존재 시 update, 부재 시 insert하는 upsert 패턴을 사용한다.
Firestore in 쿼리 30개 제한에 따라 30개씩 청크 분할 조회하며, 중복 시 가장 오래된 createdAt 문서를 canonical 문서로 유지한다. 학년/반 파싱 불가 행은 기본값 fallback 대신 명시적 에러로 등록에서 제외한다.
학생 계정 삭제 시 Soft Delete(휴지통 백업) 및 Purge(전학 완전삭제) 분리:
일반 계정 삭제는 회계/출결 영구 보존을 위해 deleted_master_students 백업 컬렉션으로 이동하고 [휴지통] 모달에서 1클릭 복구를 지원한다.
전학/자퇴 학생의 완전 파기(purgeMasterStudent) 시에는 학생 계정 삭제와 동시에 스쿨버스 운행 노선(routes) 좌석 배정을 자동 해제하여 빈자리로 반환하고 방과후 수강 신청을 전수 취소한다.
출석번호(studentNum/number) 및 성별(gender) 100% 실시간 동기화 및 마스터 DB Enrichment 표준:
스쿨버스 학생 데이터 병합 시 통합 마스터 학생 DB(master_students)의 studentNum을 최우선으로 number에 매핑한다. 스쿨버스 학생 정보 저장 시 마스터 DB 및 users 컬렉션에도 출석번호가 실시간 동시 반영된다.
담임 출석부나 학부모 결석계 등 사용자 수기 입력 데이터는 출석번호나 성별이 누락되거나 포맷이 제각각일 수 있으므로, 대장 및 집계 조회 서비스(healthService.ts 등)에서 canonical 마스터 학생 DB(master_students)의 studentId, 이름_학년_반, 이름 3중 복합 매칭을 통해 출석번호와 성별('남'/'여' 1글자 정규화)을 100% 실시간 보완(Enrichment)하여 표출한다.
Composite Index 오류 방지 (단일 쿼리 후 메모리 정렬):
복합 인덱스 누락 위험이 있는 다중 필드 쿼리는 단일 조건으로 쿼리한 후 클라이언트 메모리에서 필터링 및 내림차순 정렬을 수행한다.
9. [도메인별 핵심 비즈니스 로직]
가. 스쿨버스 & 방과후 연동 핵심 로직
경로 및 요일 엄격 필터링: 목적지 파악, 미편성 계산, 탑승 학생 추출 시 반드시 선택된 경로(routeType)와 요일(dayOfWeek)에 실제로 탑승하는 학생만 대상으로 한다. 방과후의 경우 해당 요일에 방과후 수업을 실제로 수강하는 학생만 추출하며 수업이 없는 요일(금요일 등)에는 0명으로 처리한다.
수강생과 스쿨버스 명단 및 통합 학생 계정 간 동명이인 4단계 매칭:
e.studentId === student.id (고유 ID 우선)
e.studentEmail === student.studentEmail (이메일 일치)
이름 + 학년 + 반 3중 복합 일치 (nameMatches && gradeMatches && classMatches)
반 정보 없는 경우: 이름+학년 일치 + 동일 학년 내 동명이인 부재 시 허용
반 불일치 시 전화번호/승차권번호 일치 매칭 절대 금지: 이름이 같더라도 반이 다르면(예: 3학년 1반 vs 3학년 3반) 학부모 전화번호나 승차권 번호가 일치하더라도 동명이인 다른 학생이므로 절대 매칭해서는 안 된다.
!e.grade 또는 !e.classNum 조건으로 매칭을 허용하는 패턴은 절대 금지한다.
nameMatches 단독 매칭(이름만으로 매칭)은 동명이인 간섭을 유발하므로 코드베이스 전체에서 원천 금지한다.
버스 배정 제외 설정의 경로 타입별 독립 필드 (excludeFromAssignmentByType): 등하교, 방과후, 토요 노선의 배정 제외 상태를 분리 저장하여 타 경로 검색에서 누락되는 간섭을 원천 차단한다.
실운행 버스 필터링 (isBusOperational): 배정 테이블/모달에서는 전체 버스를 나열하지 않고 선택된 노선/요일에 실제 정류장과 운행 계획이 존재하는 실운행 버스만 노출한다.
수강 취소(CANCELLED) 배제 및 학기/방학 모드 격리: 취소된 신청이나 미확정 상태는 원천 배제하고 오직 확정(ENROLLED) 상태만 매핑한다. 학기중(regular)과 방학(vacation) 모드를 완벽히 분리한다.
하교 미배정 명단 내 방과후 이동 학생 식별 배지 ('종료후복귀'): 하교 버스 좌석 배정 시 해당 요일에 방과후 노선으로 이동한 학생에게 '종료후복귀' 배지를 노출하여 미배정 오인을 방지한다.
방과후 버스 번호 요일별 독립 매핑: 학생 문서 단일 필드에 의존하지 않고 kisbus DB routes 컬렉션에서 dayOfWeek와 busId를 조합한 busesByDay 맵을 실시간 구독하여, 주 2회 이상 타 버스를 탑승하는 학생의 버스 번호를 정확히 표출한다.
방과후 수강 취소 시 정규 하교 버스 즉시 복귀 표준 (revertCancelledStudentToAfternoonBus):
학생이 방과후 강좌를 취소(CANCELLED)하거나 삭제한 경우, 취소된 요일에 다른 유효한 확정(ENROLLED) 강좌가 없다면 스쿨버스 학생 문서(students)의 afterSchoolClassIds와 afterSchoolDestinations에서 해당 요일을 즉시 제거한다.
동시에 학생이 평일 다른 요일에 탑승 중인 정규 하교 버스(Afternoon) 노선(예: 35호 11번석)을 탐색하여, 복귀 대상 요일의 동일 하교 버스 노선의 빈 좌석(선호 좌석 우선)에 학생을 즉시 자동 배정 복귀시킨다.
이때 기존에 배정되어 있는 다른 학생의 좌석은 1%도 수정하거나 밀어내지 않으며 오직 빈 좌석(studentId === null)에만 안전하게 배정한다.
스쿨버스/교직원 화면의 학생 매핑 로직에서도 확정 수강신청이 없거나 취소된 강좌는 DB 잔여 필드에 의존하지 않고 항상 빈 객체({})에서 시작하여 실제 유효 신청만 바인딩함으로써 과거 취소 강좌의 잔여 표출을 원천 차단한다.
나. 교직원 역할/직책별 접근 권한 격리
실무 전담 계정(직책: '담당')의 진입 경로 격리: bus@kshcm.net 등 현장 업무 전담 계정은 loginRedirectUrl로 전용 화면으로 자동 이동하며, 전자결재 사이드바는 기본 비활성화(isSidebarOpen: false)하고 토글 버튼을 숨긴다.
직책 '강사'의 접근 범위 엄격 한정: '강사'(role === '강사')는 오직 본인의 방과후 출석부(/teacher/afterschool)와 스쿨버스 탑승 관리(/teacher/bus)에만 접근 가능하며, 타 행정 메뉴 및 기안 작성을 원천 차단한다. 방과후 화면에서도 본인 담당 강좌(myOwnCourses)만 반환한다.
관리자 권한 토글 및 슈퍼 관리자 한정: isAdmin: true 강제 주입은 최상위 슈퍼 관리자(beside1s@kshcm.net)로 한정하며, 사용자 관리에서 권한 변경 시 세션 프로필을 즉시 실시간 동기화한다.
다. 체육(PE) 도메인 핵심 로직
PAPS 100점 만점 평가 체계: 5대 요인(요인당 20점 x 5 = 100점 만점)을 기준으로 80점 이상(1등급)~20점 미만(5등급) 기준선을 엄격히 준수한다.
PAPS 종목 중복 생성 방지: 종목 활성화 시 isDeactivated 여부와 무관하게 동일 이름의 종목이 존재하면 신규 UUID 문서를 생성하지 않고 기존 문서를 재활성화한다.
스포츠 클럽 레거시 ID(peStudentId) 역매핑: 과거 클럽의 memberIds UUID를 최신 마스터 학생 id로 자동 역매핑하여 클럽 멤버가 0명으로 노출되는 불일치를 원천 차단한다.
PAPS 맞춤형 체력평가 보고서 GloNaCal 1:1 양식 통일 및 인쇄 표준:
푸터 양식 단일화: 학교 공통 성장 리포트 샘플 양식에 맞춰 하단 발행일자 행 및 학교 로고/텍스트를 완전 제거하고, 3색 장식선(.doc-end-band)과 슬로건 문구인 "GloNaCal 미래인재를 키우는 행복한 학교"(.doc-end-slogan)만 단정하게 남긴다.
대용량 인쇄 시트 모달 압축(바코드 왜곡) 원천 방어: 모달 내부에서 다수(100장 이상)의 A4 시트를 스크롤할 때, 부모 컨테이너는 flex flex-col items-center gap-8을 명시하고 개별 시트(SingleStudentPapsSheet) 루트에는 shrink-0, minWidth: 210mm, maxWidth: 210mm, height: 297mm, flexShrink: 0을 선언하여 가로 9.5px 강제 압축(텍스트 세로 줄바꿈 스트라이프 현상)을 원천 차단한다.
모달 및 팝업 인쇄 스타일 100% 동기화: PAPS_REPORT_STYLES 공통 스타일을 모달 DialogContent 내부에 <style>로 주입하여 미리보기 화면과 window.open 독립 팝업 인쇄 결과물이 1:1 일치하도록 보장한다. 상단 컨트롤러에는 relative z-20 shrink-0을 선언하여 스크롤 요소의 상단 툴바 침범을 차단한다.
라. 학교 조직도 및 전자결재 수기 결재선 연동
학교 리더십 수기 결재자 성명 바인딩: 학교장, 행정실장 등 전산 계정이 없는 직책은 조직도 설정에 입력된 성명(principalName, administrativeHeadName)을 공문서 및 복무 신청서 결재선에 즉시 바인딩하여 수기 결재자 성명이 정확히 출력되도록 보장한다.
봉사활동 소관 결재선 고정 자동 배정: 기안자 소속 부서와 무관하게 봉사활동 문서는 [업무 담당: 양유정] -> [담당 부장: 최선미] -> [교감: 신선영 전결] 3단계 결재선으로 100% 자동 일치 배정한다.
특수 업무 문서의 일반 문서등록대장 원천 배제: 일반 공문서 대장(/registry)에서는 출결 문서, 체험학습 문서, 봉사활동 문서를 100% 배제하고 각각 전용 대장(결석계 보관함, 체험학습 문서함, 봉사활동 대장)으로 분리 격리한다.
10. [학부모 서비스 제어] parentServiceLocks 아키텍처 표준
설정 저장 위치 및 타입: DocConfig.parentServiceLocks (Firestore settings/docConfig) 에 5개 서비스 키 (apply, history, bus, afterschool, volunteer) 가 Boolean으로 저장된다. true = 잠금(숨김), false 또는 undefined = 노출(해제).
제어 적용 3대 위치: 헤더 nav (parents/layout.tsx), 대시보드 카드 (parents/page.tsx), 설정 모달 (settings-modal.tsx) 3곳을 동시에 수정해야 한다. 1곳이라도 빠지면 절반만 잠금되어 불일치가 발생한다.
모바일 nav 그리드 → flex 전환 표준: 잠금으로 메뉴 항목 수가 가변될 때 모바일 grid grid-cols-5 는 빈 공간이 생기므로, flex gap-0.5 overflow-x-auto + 각 버튼 shrink-0 px-2 패턴으로 전환하여 노출된 항목만 좌정렬로 표시한다.
연계 교육 서비스 섹션 고정 항목: 상단 대시보드 카드와 중복되지 않도록 연계 교육 서비스 섹션에는 상담신청, 봉사활동(volunteer 잠금 설정 연동), 학생체력 3종만 표시한다. 스쿨버스·방과후학교는 연계 서비스 섹션에 절대 노출하지 않는다.
봉사활동 이중 잠금 연동: 봉사활동은 상단 대시보드 카드(잠금 시 숨김) + 연계 교육 서비스 섹션(잠금 시 숨김) 2곳 모두에서 config?.parentServiceLocks?.volunteer 조건으로 동시 격리한다.
11. [캘린더 동기화] 구글 캘린더 URL API 단일 이벤트 한계 및 ICS 표준
구글 캘린더 URL API 단일 이벤트 제약 (절대 원칙): 구글 캘린더 URL(https://www.google.com/calendar/render?action=TEMPLATE&...)은 파라미터로 이벤트 1개만 등록할 수 있다. 따라서 "구글 캘린더에 바로 등록" 버튼을 하나만 만들어 전체 일정을 일괄 등록하는 것은 기술적으로 불가능하다. 여러 이벤트를 일괄 등록하는 유일한 올바른 방법은 .ics 파일 다운로드다.
허용 패턴: 목록의 각 행마다 URL로 개별 구글 캘린더 등록 링크(+등록, +캘린더)를 붙이는 것은 정상 패턴이다 (1개 이벤트 → 1개 URL).
금지 패턴: 전체/다수 이벤트 목록을 보여주면서 하단에 단일 "구글 캘린더에 바로 등록" 버튼 하나를 배치하는 것은 절대 금지 — 사용자는 전체가 등록될 것으로 오해하나 실제로는 첫 번째 항목만 등록된다.
등교지도 근무일정 일괄 등록 표준: 교사의 학기 전체 등교지도 근무일정은 날짜별 개별 +캘린더 버튼 대신, 오늘 이후 미래 날짜만 필터하여 generateGateDutyIcsFile()로 단일 .ics 파일을 생성하고 일괄 다운로드하는 버튼 1개로 교체한다. 지난 날짜는 취소선으로 표시한다.
ICS 파일 생성 위치 및 등교지도 3중 알람(VALARM) 표준:
학사일정 전체용 generateAcademicIcsFile() 및 등교지도 전용 generateGateDutyIcsFile()은 src/lib/utils.ts에 위치한다.
등교지도 3중 알람 규약: 등교지도는 시간 엄수가 필수인 교무 행정이므로, 캘린더 등록 시 1일 전(-P1D), 1시간 전(-PT1H), 10분 전(-PT10M) 총 3개의 VALARM을 내장하여 스마트폰 캘린더 앱에서 푸시 팝업과 소리/진동 알람이 단계별로 울리도록 설계한다.
스마트폰 시계/알람 앱 연동 한계: 모바일 OS(Android, iOS) 보안 샌드박스 정책상 외부 웹페이지나 ICS 파일에서 사용자의 단말기 내장 '시계/기상 알람 앱'에 임의로 미래 특정일의 알람을 자동 생성하는 웹 표준 API는 존재하지 않으므로, 캘린더의 3단계 푸시 알람(소리/진동)을 통해 시계 알람 역할을 대체하도록 안내한다.
선택형 일정 동기화 및 체크박스 UI 표준:
목록 항목의 각 행에서 체크박스는 제목/뱃지 우측, 개별 [캘린더 등록] 버튼 바로 좌측에 배치하여 버튼과의 시각적·기능적 연결성을 제공한다.
행 클릭 시 체크박스가 토글되도록 하되, 개별 [캘린더 등록] 버튼 및 체크박스 자체 클릭 시에는 e.stopPropagation()을 적용하여 이벤트 버블링에 의한 오동작을 차단한다.
상단에 전체 선택 / 전체 해제 퀵 토글 버튼을 제공하여 대량의 일정을 사용자가 손쉽게 선택/제외할 수 있도록 한다.
선택 N건 .ics 다운로드 실행 시 체크된 학사 일정과 교직원의 등교지도 근무일정을 단일 .ics 파일에 동시 병합하여 한 번의 파일 열기로 구글/애플/아웃룩 캘린더에 전체 등록되도록 한다.
12. [디자인 시스템] 학교 공식 브랜드 테마 색상(Brand Colors) 및 디자인 토큰 적용 표준

학교 공식 브랜드 색상 3종 규격 (CMYK 기반 변환):

Color 1 (메인 블루): C:86%, M:55%, Y:7%, K:0% -> #2471B2 (RGB: 36, 113, 178, HSL: 207 66% 42%)
:root 변수: --primary-color: #2471b2;, ShadCN: --primary: 207 66% 42%;, Tailwind: brand.blue (bg-primary, text-primary, border-primary)
Color 2 (포인트 레드·버건디): C:30%, M:100%, Y:97%, K:1% -> #B01E23 (RGB: 176, 30, 35, HSL: 358 71% 40%)
:root 변수: --secondary-color: #b01e23;, ShadCN: --destructive: 358 71% 40%;, Tailwind: brand.red
Color 3 (서브 골드·올리브 옐로우): C:26%, M:40%, Y:93%, K:0% -> #C49832 (RGB: 196, 152, 50, HSL: 42 59% 48%)
:root 변수: --accent-color: #c49832;, ShadCN: --secondary: 42 59% 48%;, Tailwind: brand.gold

가독성 최우선 기본 텍스트 및 베이스 배경 원칙:

기본 본문 텍스트는 시인성과 명도 대비(WCAG 2.1 AA 기준 4.5:1 이상)를 위해 짙은 흑색 계열(--foreground: 0 0% 13%, 약 #222222)을 필수로 유지하며, 배경은 순백색/연회색(bg-background, bg-card, bg-slate-50)을 베이스로 한다.

3대 브랜드 색상 시맨틱 제한적 사용 가이드라인:

Color 1 (메인 블루 #2471B2): 상단 GNB 헤더 2px 상단 액센트 바, 헤더 로고 아이콘 배경, 주요 액션 버튼(CTA, Button default, 신규 기안 작성 등), 활성 탭(TabsTrigger [data-state=active]), 주요 배지(Badge default), 입력폼 포커스 링(focus-visible:ring-ring).
Color 2 (포인트 레드 #B01E23): 미결재함 배지, 긴급/마감임박 배지, 신규 알림 'N' 배지, 공문서/신청서 사전 제출 기한 경고문((체험학습 실시 7일전 제출) 등), 파괴적 작업(Button destructive, Alert destructive).
Color 3 (서브 골드 #C49832): 서브 액션 버튼(Button secondary, Button variant="gold"), 진행 문서함 배지, 보조 상태 라벨(Badge subGold, Badge subtleGold), 통계/그래프 보조 인디케이터.

공문서 및 인쇄물 출력 템플릿 브랜드 동기화:

공문서 결재선 내 '전결/대결' 태그, 신청서 서식 번호(<서식 1>, <서식 2>) 표제에는 메인 블루(#2471B2)를 적용한다.
사전 신청 기한 경고(※ 무조건 7일 전 제출, 휴일 제외 학기당 7일) 및 마감 경고 텍스트에는 포인트 레드(#B01E23)를 적용하여 전교 문서 양식의 아이덴티티를 통일한다.
13. [학부모 서비스] 프로필/전자서명 및 스쿨버스 목적지 연동 표준

학부모 최초 설정 및 수정 모드(?mode=edit) 듀얼 라이프사이클:

학부모 프로필 화면(/parents/setup)은 최초 가입 미설정 상태뿐 아니라, 서명이나 목적지를 변경하고자 하는 기존 학부모를 위해 수정 모드(?mode=edit) 접근을 상시 보장한다.
레이아웃 인증 가드(ParentsLayout)에서 hasSetup 완료 사용자라 하더라도 URL 쿼리에 mode=edit이 존재할 때는 대시보드로의 강제 리디렉트를 차단한다.
설정 화면 진입 시 기존 사용자 프로필(profile)의 학부모 성명, 관계, 학생 정보, 목적지, 기존 서명 이미지를 선제적으로 프리필(Pre-fill)하여 데이터 유실을 방지하고, 기존 PIN이 등록되어 있을 경우 PIN 재입력 없이도 정보 갱신이 가능하도록 보존한다.

Combobox 정류장 검색 원본 매핑 표준:

아파트명, 괄호, 베트남어 및 특수기호가 혼재된 스쿨버스 정류장 목록은 cmdk 내부 정규화 문자열을 통한 역검색(options.find(...))을 일절 금지하며, 클로저의 원본 옵션 값(option.value)을 다이렉트로 전달하여 선택 누락을 원천 차단한다.
등하교 목적지(주소)는 선택(Optional) 입력으로 처리하여 학부모가 미입력 상태로도 프로필 저장을 완료할 수 있도록 예외 처리를 보장한다.

High-DPI 정밀 서명(SignaturePad) 및 Dual DB 실시간 동기화:

외부 라이브러리의 ESM/CJS 번들링 크래시(p is not a function)를 방지하기 위해 자체 High-DPI 트림 알고리즘을 갖춘 SignaturePad를 표준으로 사용한다.
학부모가 목적지 정류장이나 거주지 주소를 등록/수정하는 즉시 syncParentResidenceToKisbus를 통해 보조 DB(kisbusDb.students) 및 메인 DB(mainDb.master_students)에 실시간 논블로킹 동기화한다.
14. [마스터 학생 관리] 성별 정규화 및 프로필·서비스 카드 필드 격리 표준

성별 다형태 입력 정규화 및 삼항 연산자 폴백 금지:

학생 성별 데이터는 영문('Male'/'Female'), 국문('남'/'여'/'남학생'/'여학생'), 약어('M'/'F') 등 다양한 소스(엑셀, 스쿨버스, 출석부)에서 유입될 수 있으므로, 단순 gender === 'Male' ? '남성' : '여성' 삼항 연산자로 비교하여 미등록이나 기타 형태의 값을 무조건 '여성'으로 강제 왜곡하는 버그를 원천 차단한다.
반드시 대소문자 무관 및 다형태 입력을 안전하게 파싱하는 정규화 로직을 거쳐 남학생, 여학생, 미등록으로 명확히 구분하여 배지/텍스트로 렌더링한다.

복합 라벨 지양 및 독립 카드 표준화:

성격이 상이한 두 데이터(예: '성별'과 '승차권 카드 번호')를 하나의 그리드 슬롯에 슬래시(/)로 묶어 복합 라벨로 렌더링하는 것을 일절 금지한다.
기본 인적사항(성별)과 부가 서비스 이용 번호(스쿨버스 NFC 카드 번호 등)는 반드시 독립 카드로 분리하고, 부가 설명 라벨과 미발급 상태 안내('미발급 / 미등록 (스쿨버스 미이용 시 불필요)')를 명확히 표기하여 사용자 혼란을 방지한다.

수정 모달 기본값 착시 방지 및 상세 프로필 실시간 동기화:

Select 컴포넌트의 기본값 fallback(value={form.gender || 'Male'}) 사용 시, 사용자가 값을 변경하지 않고 저장하면 state가 undefined로 잔류하는 문제를 방지하기 위해 폼 진입 시점에 기본값을 명시적으로 정규화하여 state에 주입한다.
저장 성공 즉시 현재 열려 있는 상세 모달의 대상 객체(selectedStudent)를 즉시 갱신하고, 상위 실시간 리스너(onSnapshot)와도 useEffect로 양방향 동기화하여 화면과 DB의 정합성을 100% 보장한다.

마스터 DB 무결성 보호 (서브도메인 역덮어쓰기 차단):

마스터 학생 계정(master_students)에 이미 유효한 필드(성별, 주소 등)가 정의되어 있는 경우, 스쿨버스 등 서브도메인의 과거/불완전한 레코드가 실시간 리스너 병합 과정에서 마스터 데이터를 덮어쓰지 못하도록 엄격히 보호한다.
15. [체육 성장 기록 및 PAPS] 체질량지수(BMI) 평가 기준표 및 등급 판정 표준

학생건강체력평가(PAPS) 초등 공식 BMI 기준표 준수:

성인 기준(18.5 미만 저체중, 18.5~23 표준 등)을 초등학생에게 적용하는 것을 엄격히 금지하며, 공식 평가 기준표(BMI_EVALUATION_STANDARDS)에 따라 남/여 및 학년별(초4, 초5, 초6)로 차등화된 5단계 기준(마름, 정상, 과체중, 경도비만, 고도비만)을 100% 적용한다.
남학생 기준:
초4: 마름 14.0 이하, 정상 14.120.1, 과체중 20.222.3, 경도비만 22.4~32.3, 고도비만 32.4 이상
초5: 마름 14.3 이하, 정상 14.420.9, 과체중 21.023.3, 경도비만 23.4~33.3, 고도비만 33.4 이상
초6: 마름 14.7 이하, 정상 14.821.8, 과체중 21.924.3, 경도비만 24.4~34.3, 고도비만 34.4 이상
여학생 기준:
초4: 마름 13.8 이하, 정상 13.920.7, 과체중 20.822.8, 경도비만 22.9~32.8, 고도비만 32.9 이상
초5: 마름 14.2 이하, 정상 14.321.6, 과체중 21.723.9, 경도비만 24.0~33.9, 고도비만 34.0 이상
초6: 마름 14.7 이하, 정상 14.822.5, 과체중 22.624.9, 경도비만 25.0~34.9, 고도비만 35.0 이상

PAPS 5단계 등급 매핑 및 무오차 판정:

BMI 판정 시 소수점 첫째 자리 반올림(Math.round(val * 10) / 10) 기준으로 연속 구간을 비교하여 판정 누락을 원천 차단한다.
등급 매핑: 정상 1등급(20점), 과체중 2등급(15점), 마름 3등급(15점), 경도비만 4등급(10점), 고도비만 5등급(10점).

기준표 UI 및 인쇄 리포트 동기화:

RecordInput.tsx의 기준표 카드에서는 일반 종목과 분기하여 '마름(이하) | 정상 | 과체중 | 경도비만 | 고도비만(이상)' 5개 열로 구성된 남/여 공식 기준표를 전용 표출하고, 단체 입력 시 실시간 등급 및 상태 배지를 즉각 피드백한다.
PapsReportPrintDialog.tsx A4 출력 시 게이지 바 및 범례도 성인 하드코딩을 배제하고 대상 학생의 학년/성별 공식 기준 수치와 100% 동적 연동한다.
16. [KIS 메신저] 업무 요청 알림 및 팝업 처리 표준 (모든 신규 업무 기능 필수)
교직원·강사에게 무언가를 요청/독려/통보하는 모든 기능은 메신저 팝업을 함께 발송한다:
@/lib/services/messengerService의 sendMessengerPopup(수신자이메일[], { title, body, link, fromEmail, fromName, source })를 호출한다.
이메일·웹 팝업·토스트만으로 끝내지 않는다. (토스트만 띄우고 실제 발송이 없는 '가짜 발송' 금지)
발송 실패가 본 업무 저장을 막지 않도록 try/catch 또는 .catch()로 격리한다.
link는 수신자가 그 업무를 바로 처리하는 웹앱 화면의 경로로 지정한다:
목록이 아니라 해당 건으로 바로 열리는 경로를 우선한다 (예: /documents/{id}, /inbox?task={id}).
팝업의 [바로가기]는 이 경로를 메신저 창에서 자동 로그인 상태로 연다 (/messenger-auth). 해당 페이지는 쿼리 파라미터만으로 대상 건이 열리도록 만든다.
간단한 응답형 업무는 팝업 안에서 처리 가능하게 한다:
확인/체크/의견 작성처럼 짧은 응답은 메신저 팝업의 [바로 처리]로 제출된다 (현재: 메신저 설문·의견 수합, 부서 업무 acknowledgment/simple_check/text_response).
새 응답형 업무를 만들면 메신저 renderer/app.js의 buildPopupItem·onPopupAction과 popup.html에 처리 양식을 추가하고, 웹앱과 같은 데이터 형식으로 저장한다.
source에는 기능 식별자를 넣는다 (예: handover, safety_reminder, department_task, approval_pending).
17. [프로젝트 구조] 폴더 구성 및 파일 배치 규칙

루트 디렉토리 역할 분리:

src/: Next.js 웹 애플리케이션 소스 코드 루트
messenger/: Electron 기반 KIS 메신저 데스크톱 앱
public/: 정적 리소스 (이미지, 아이콘, 폰트 등)
docs/: 프로젝트 설계 및 아키텍처 문서 (blueprint.md 등)
scripts/: 데이터 마이그레이션·검증·시드용 유틸리티 스크립트
.agent/: AI 에이전트 전용 스킬(skills/) 및 설정

라우팅 계층 (src/app/) — 레이아웃·사용자군별 격리:

src/app/(app)/: 교직원·관리자 내부 포털 (MainLayout 적용 — 전자결재, admin/, teacher/, 각종 대장)
src/app/parents/ 및 src/app/(parents)/: 학부모 전용 포털 (ParentsLayout 적용)
src/app/(auth)/: 로그인 등 인증 전용 라우트
src/app/teacher/bus/, src/app/messenger-auth/, src/app/attendance/share/ 등: MainLayout 없이 단독 뷰로 렌더링되는 전용 화면
src/app/api/: Next.js 서버 API Route Handlers (drive, messenger, afterschool, time 등)
원칙: page.tsx는 라우트 진입점과 최상위 상태 조율에만 집중하고, 세부 UI는 src/components/<domain>/로, 비즈니스 로직은 src/lib/로 분리한다. (예외적 소규모 모달은 해당 라우트 하위 components/ 허용)

UI 컴포넌트 계층 (src/components/) — 도메인 격리 및 선제적 모듈화:

src/components/ui/: Shadcn/Radix 기반 공통 원자 UI (kebab-case.tsx)
src/components/layout/: 전역 셸(MainLayout, AppLayout, 헤더, 사이드바)
src/components/<domain>/: 도메인별 컴포넌트 격리 (pe, health, afterschool, bus, teacher, handover, safety, settings, document-form, document-view, graduation, volunteer 등)
서브 기능 분리: 단일 파일이 300~400줄 이상 커지는 경우 src/components/<domain>/<feature-name>/ 하위 폴더를 만들어 탭·테이블·다이얼로그 단위로 선제 분리한다. (예: pe/measurement-management/, health/disease-surveillance/, teacher/homeroom/)
격리 원칙: 타 도메인 컴포넌트나 layout/, ui/ 폴더의 공통 컴포넌트를 특정 페이지 목적만으로 임의 수정하지 않는다.

비즈니스 로직·서비스 계층 (src/lib/):

src/lib/services/: Firestore CRUD 및 외부 서비스 연동 (*Service.ts, camelCase 명명)
src/lib/types/: 도메인 공용 TypeScript 모델 및 인터페이스
src/lib/server/: Firebase Admin SDK, Google Auth 등 서버 전용 모듈 (클라이언트 컴포넌트에서 직접 import 금지)
src/lib/<domain>/: 도메인 특화 순수 로직, 계산 엔진, 어댑터 (pe, kisbus, afterschool, handover, absence, safety, drive, students, teachers, utils)

보조 계층 (src/ 직속 공용 폴더):

src/hooks/: 커스텀 React Hooks (use-*.ts, use-*.tsx)
src/contexts/: 전역 React Context (*-context.tsx)
src/locales/: 다국어 리소스 (ko, en, vi)
src/types/: 외부 라이브러리 타입 선언(*.d.ts) 등 전역 타입 보강
src/ai/: Genkit 등 AI 플로우(flows/)

파일명 및 문서 동기화 원칙:

서비스/유틸/훅 파일은 각각 *Service.ts(camelCase), use-*.ts(kebab-case), UI 원자 컴포넌트(ui/)는 kebab-case.tsx, 도메인 컴포넌트는 PascalCase.tsx 또는 kebab-case.tsx(기존 도메인 폴더 관례 따름)로 통일한다.
폴더 또는 파일의 신설·이동·삭제·분리 작업이 발생하면 마무리 단계에서 반드시 FILEMAP.md를 즉시 갱신한다.

18. [세션 종료 표준] 작업 마무리 시 인수인계 문서 자동 갱신 (다른 PC 이어가기)
사용자가 작업 종료·마무리·배포를 지시하거나 그날 작업이 끝날 때마다, 별도 요청이 없어도 반드시 docs/HANDOVER.md를 갱신한다.
갱신 내용: 최종 갱신 날짜, 다른 PC에서 이어가는 방법(git pull origin main → npm install → npm run dev), 다음 작업일에 먼저 할 일(0절), 당일 작업 내역(기능·파일 경로·데이터 위치), 배포/미배포 상태(웹앱 커밋 해시, Firestore 규칙, 메신저 릴리스 버전), 검증하지 못한 부분.
기존 내용은 지우지 않고 최신 내용을 상단에 추가하며, 오래된 '할 일'은 '이전 할 일'로 내린다.
인수인계 문서는 원격 저장소에 올라가야 다른 PC에서 볼 수 있으므로, 배포 승인("배포해")이 있으면 HANDOVER.md를 같은 커밋에 포함해 푸시한다. 배포 승인이 없으면 0절에 따라 작업 종료 시 work 브랜치로만 커밋·푸시하고(운영 배포 아님), 최종 브리핑에 "main 미배포"를 명시한다.
비밀번호·API 키·학생 개인정보는 인수인계 문서에 절대 기록하지 않는다.
