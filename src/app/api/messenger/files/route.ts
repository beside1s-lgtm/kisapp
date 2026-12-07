import { NextRequest, NextResponse } from 'next/server';
import { Readable } from 'stream';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { getGoogleDriveClient } from '@/lib/server/googleAuth';
import { resolveStaffCaller, StaffAuthError } from '@/lib/server/staffRequestAuth';
import { discardDriveTempFile } from '@/lib/server/driveTempCleanup';

/**
 * KIS 메신저 쪽지 첨부파일.
 * - 저장 위치: Google Drive 중앙 저장소(settings/googleDriveConfig.rootFolderId) 아래 'KIS 메신저 파일' 폴더
 * - POST: 업로드 (multipart, field 'file'), GET ?id=: 다운로드
 * - 보관 기간 30일: 업로드할 때마다(최대 1시간에 1번) 30일 지난 파일을 휴지통으로 보낸다.
 *   공유 드라이브 휴지통은 30일 뒤 자동 영구 삭제된다.
 */
export const runtime = 'nodejs';

const FOLDER_NAME = 'KIS 메신저 파일';
const MAX_BYTES = 25 * 1024 * 1024;
const RETENTION_DAYS = 30;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

function fail(status: number, error: string) {
  return NextResponse.json({ success: false, error }, { status });
}

async function getMessengerFolderId(drive: ReturnType<typeof getGoogleDriveClient>): Promise<string> {
  const ref = getAdminDb().collection('settings').doc('googleDriveConfig');
  const cfg = (await ref.get()).data() || {};
  if (cfg.messengerFolderId) return cfg.messengerFolderId;
  if (!cfg.rootFolderId) throw new Error('Google Drive 중앙 저장소 루트 폴더가 설정되어 있지 않습니다. (설정 → 구글 드라이브)');

  const found = await drive.files.list({
    q: `'${cfg.rootFolderId}' in parents and name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  let id = found.data.files?.[0]?.id || '';
  if (!id) {
    const created = await drive.files.create({
      requestBody: { name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', parents: [cfg.rootFolderId] },
      fields: 'id',
      supportsAllDrives: true,
    });
    id = created.data.id || '';
  }
  if (!id) throw new Error('메신저 파일 폴더를 만들 수 없습니다.');
  await ref.set({ messengerFolderId: id }, { merge: true });
  return id;
}

/** 30일 지난 첨부파일 정리 (최대 1시간에 1번) */
async function cleanupExpired(drive: ReturnType<typeof getGoogleDriveClient>, folderId: string) {
  const ref = getAdminDb().collection('settings').doc('googleDriveConfig');
  const last = Number((await ref.get()).data()?.messengerCleanupAt || 0);
  if (Date.now() - last < CLEANUP_INTERVAL_MS) return;
  await ref.set({ messengerCleanupAt: Date.now() }, { merge: true });

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and createdTime < '${cutoff}' and trashed = false`,
      fields: 'nextPageToken, files(id)',
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of res.data.files || []) await discardDriveTempFile(drive, f.id, '[messenger-files]');
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);
}

export async function POST(req: NextRequest) {
  try {
    const caller = await resolveStaffCaller(req.headers);
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return fail(400, '파일이 없습니다.');
    if (file.size > MAX_BYTES) return fail(413, `파일은 ${MAX_BYTES / 1024 / 1024}MB 이하만 보낼 수 있습니다.`);

    const drive = getGoogleDriveClient();
    const folderId = await getMessengerFolderId(drive);
    const buf = Buffer.from(await file.arrayBuffer());
    const created = await drive.files.create({
      requestBody: {
        name: file.name,
        parents: [folderId],
        description: `KIS 메신저 첨부 · ${caller.email}`,
      },
      media: { mimeType: file.type || 'application/octet-stream', body: Readable.from(buf) },
      fields: 'id, name, size, mimeType, createdTime',
      supportsAllDrives: true,
    });

    cleanupExpired(drive, folderId).catch((e) => console.warn('[messenger-files] 만료 파일 정리 실패:', e));

    const expiresAt = new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
    return NextResponse.json({
      success: true,
      file: { id: created.data.id, name: created.data.name, size: Number(created.data.size || file.size), mimeType: created.data.mimeType, expiresAt },
    });
  } catch (err: any) {
    if (err instanceof StaffAuthError) return fail(err.status, err.message);
    console.error('[messenger-files] 업로드 오류:', err);
    return fail(500, err?.message || '파일 업로드 중 오류가 발생했습니다.');
  }
}

export async function GET(req: NextRequest) {
  try {
    await resolveStaffCaller(req.headers);
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!/^[\w-]{10,}$/.test(id)) return fail(400, '잘못된 파일 ID입니다.');

    const drive = getGoogleDriveClient();
    const folderId = await getMessengerFolderId(drive);
    const meta = await drive.files.get({ fileId: id, fields: 'id, name, mimeType, parents, trashed', supportsAllDrives: true }).catch(() => null);
    // 메신저 폴더의 파일만 내려받을 수 있다 (다른 드라이브 파일 접근 차단)
    if (!meta?.data || meta.data.trashed || !(meta.data.parents || []).includes(folderId)) {
      return fail(404, '파일이 없거나 보관 기간(30일)이 지나 삭제되었습니다.');
    }
    const media = await drive.files.get({ fileId: id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' });
    const name = meta.data.name || 'file';
    return new NextResponse(Buffer.from(media.data as ArrayBuffer), {
      headers: {
        'Content-Type': meta.data.mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      },
    });
  } catch (err: any) {
    if (err instanceof StaffAuthError) return fail(err.status, err.message);
    console.error('[messenger-files] 다운로드 오류:', err);
    return fail(500, err?.message || '파일 다운로드 중 오류가 발생했습니다.');
  }
}
