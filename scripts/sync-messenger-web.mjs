// KIS 메신저 휴대폰(웹) 버전 만들기: messenger/ → public/messenger/ (git 에는 올리지 않는 생성물)
// npm run dev / npm run build 앞에 자동 실행된다 (package.json predev·prebuild).
//   messenger/renderer/*  데스크톱과 같은 화면 파일 (그대로 복사, ../assets/ 경로만 assets/ 로)
//   messenger/web/*       휴대폰 전용 (어댑터·화면·서비스워커·manifest·아이콘)
//   messenger/assets/logo.png
// index.html 에는 휴대폰용 <meta>·manifest·mobile.css·platform-web.js 를 끼워 넣는다.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_RENDERER = join(ROOT, 'messenger', 'renderer');
const SRC_WEB = join(ROOT, 'messenger', 'web');
const SRC_LOGO = join(ROOT, 'messenger', 'assets', 'logo.png');
const OUT = join(ROOT, 'public', 'messenger');

if (!existsSync(SRC_RENDERER) || !existsSync(SRC_WEB)) {
  console.warn('[sync-messenger-web] messenger/renderer 또는 messenger/web 이 없어 건너뜁니다.');
  process.exit(0);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'assets'), { recursive: true });

const TEXT = /\.(html|js|css|json|webmanifest)$/;
for (const name of readdirSync(SRC_RENDERER)) {
  const src = join(SRC_RENDERER, name);
  if (!statSync(src).isFile()) continue;
  if (TEXT.test(name)) writeFileSync(join(OUT, name), readFileSync(src, 'utf8').replaceAll('../assets/', 'assets/'));
  else cpSync(src, join(OUT, name));
}
cpSync(SRC_WEB, OUT, { recursive: true });
cpSync(SRC_LOGO, join(OUT, 'assets', 'logo.png'));

// index.html: 휴대폰 화면 설정 + 웹 어댑터(window.kis)를 app.js 보다 먼저
const HEAD = `
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="theme-color" content="#FFFFFF" />
  <meta name="description" content="KIS 교직원 메신저 — 대화·쪽지·알림·업무 요청" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="KIS 메신저" />
  <meta name="format-detection" content="telephone=no" />
  <link rel="manifest" href="manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png" />
  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />
  <link rel="stylesheet" href="mobile.css" />
`;
const APP_TAG = '<script type="module" src="app.js"></script>';
let html = readFileSync(join(OUT, 'index.html'), 'utf8');
if (!html.includes('</head>') || !html.includes(APP_TAG)) {
  throw new Error('[sync-messenger-web] messenger/renderer/index.html 구조가 바뀌어 휴대폰용 태그를 넣을 수 없습니다.');
}
html = html
  .replace('</head>', `${HEAD}</head>`)
  .replace(APP_TAG, `<script type="module" src="platform-web.js"></script>\n  ${APP_TAG}`);
writeFileSync(join(OUT, 'index.html'), html);

// 서비스워커 빌드 표시: 화면 파일 내용이 바뀌면 새 서비스워커가 설치되어 저장해 둔 파일을 새로 받는다
const hash = createHash('sha256');
const walk = (dir) => readdirSync(dir).sort().forEach((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return walk(p);
  if (n === 'sw.js') return;
  hash.update(relative(OUT, p)).update(readFileSync(p));
});
walk(OUT);
const build = hash.digest('hex').slice(0, 12);
const swPath = join(OUT, 'sw.js');
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace('__BUILD__', build));

console.log(`[sync-messenger-web] public/messenger 준비 완료 (build ${build})`);
