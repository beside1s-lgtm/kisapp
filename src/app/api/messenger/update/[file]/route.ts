import { NextResponse } from 'next/server';
import { getDownloadURL } from 'firebase-admin/storage';
import { getAdminBucket } from '@/lib/server/firebaseAdmin';

/**
 * KIS 메신저 자동 업데이트 서버 (electron-updater generic provider).
 * - 메신저는 https://<웹앱>/api/messenger/update/latest.yml 로 최신 버전을 확인하고,
 *   설치 파일(.exe)·차등 다운로드용 .blockmap 을 같은 경로에서 받는다.
 * - 실제 파일은 Firebase Storage messenger-updates/ 에 있다 (messenger/scripts/release.mjs 가 업로드).
 * - latest.yml 은 캐시 없이 직접 내려주고, 큰 파일은 Storage 다운로드 URL 로 리디렉트한다 (Range 요청 지원).
 */
export const dynamic = 'force-dynamic';

const PREFIX = 'messenger-updates/';
const ALLOWED = /^(latest\.yml|KIS-Messenger-Setup-\d+\.\d+\.\d+\.exe(\.blockmap)?)$/;

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const name = decodeURIComponent(file || '');
  if (!ALLOWED.test(name)) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  try {
    const obj = getAdminBucket().file(PREFIX + name);
    const [exists] = await obj.exists();
    if (!exists) return NextResponse.json({ error: 'not found' }, { status: 404 });

    if (name === 'latest.yml') {
      const [buf] = await obj.download();
      return new NextResponse(new Uint8Array(buf), {
        headers: { 'Content-Type': 'text/yaml; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const url = await getDownloadURL(obj);
    return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[messenger/update] 오류:', err);
    return NextResponse.json({ error: 'update server error' }, { status: 500 });
  }
}
