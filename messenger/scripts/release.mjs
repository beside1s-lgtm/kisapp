// KIS 메신저 릴리스: 버전 올리기 → 설치 파일 빌드 → Firebase Storage(messenger-updates/) 업로드
// 사용법 (messenger 폴더에서):
//   npm run release              # 패치 버전 +1 (0.1.0 → 0.1.1)
//   npm run release -- minor     # 마이너 버전 +1 (0.1.x → 0.2.0)
//   npm run release -- 0.3.0     # 지정 버전
//   npm run release -- --upload-only   # 빌드 없이 현재 버전 dist 파일만 다시 업로드
// 자격 증명: 웹앱 루트 .env 의 FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY (서비스 계정)
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, cert } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';

const MESSENGER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_DIR = path.resolve(MESSENGER_DIR, '..');
const PROJECT_ID = 'studio-9153973571-7837c';
const BUCKET = 'studio-9153973571-7837c.firebasestorage.app';
const PREFIX = 'messenger-updates/';
const UPDATE_URL = 'https://app.cjwave.kr/api/messenger/update/latest.yml';

const args = process.argv.slice(2);
const uploadOnly = args.includes('--upload-only');
const bump = args.find((a) => !a.startsWith('--')) || 'patch';
const run = (cmd) => execSync(cmd, { cwd: MESSENGER_DIR, stdio: 'inherit' });
const readVersion = () => JSON.parse(readFileSync(path.join(MESSENGER_DIR, 'package.json'), 'utf8')).version;

function loadEnv() {
  const env = {};
  for (const f of ['.env', '.env.local']) {
    const p = path.join(ROOT_DIR, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      env[m[1]] = v;
    }
  }
  return env;
}

async function main() {
  if (!uploadOnly) {
    console.log(`\n▶ 버전 올리기 (${bump})`);
    run(`npm version ${bump} --no-git-tag-version`);
    console.log(`\n▶ 설치 파일 빌드 (v${readVersion()})`);
    run('npx electron-builder --win nsis --publish never');
  }

  const version = readVersion();
  const dist = path.join(MESSENGER_DIR, 'dist');
  const exe = `KIS-Messenger-Setup-${version}.exe`;
  // latest.yml 은 반드시 마지막에 올린다 (설치 파일이 올라가기 전에 새 버전이 보이지 않도록)
  const files = [exe, `${exe}.blockmap`, 'latest.yml'];
  for (const f of files) {
    if (!existsSync(path.join(dist, f))) throw new Error(`빌드 결과가 없습니다: dist/${f}`);
  }
  const yml = readFileSync(path.join(dist, 'latest.yml'), 'utf8');
  if (!yml.includes(`version: ${version}`)) throw new Error(`dist/latest.yml 버전이 v${version}이 아닙니다. 다시 빌드하세요.`);

  const env = { ...loadEnv(), ...process.env };
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error('.env 에 FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY 가 없습니다.');
  }
  const app = initializeApp({
    credential: cert({ projectId: PROJECT_ID, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') }),
    projectId: PROJECT_ID,
  });
  const bucket = getStorage(app).bucket(BUCKET);

  console.log(`\n▶ Firebase Storage 업로드 (gs://${BUCKET}/${PREFIX})`);
  for (const f of files) {
    const isYml = f === 'latest.yml';
    await bucket.upload(path.join(dist, f), {
      destination: PREFIX + f,
      resumable: !isYml,
      metadata: {
        contentType: isYml ? 'text/yaml' : 'application/octet-stream',
        cacheControl: isYml ? 'no-store' : 'public, max-age=31536000',
        metadata: { firebaseStorageDownloadTokens: randomUUID() },
      },
    });
    console.log(`  ✓ ${f}`);
  }

  console.log(`\n✅ KIS 메신저 v${version} 배포 완료`);
  console.log(`   업데이트 확인 주소: ${UPDATE_URL}`);
  console.log('   설치된 메신저는 시작 15초 후 또는 4시간마다 확인하여 자동으로 업데이트합니다.');
}

main().catch((err) => {
  console.error('\n❌ 릴리스 실패:', err.message || err);
  process.exit(1);
});
