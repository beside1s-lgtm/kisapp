import { getAdminAuth, getAdminDb } from '@/lib/server/firebaseAdmin';
import { BUS_ACCOUNT_EMAIL, deptMembersOf, privilegeCorrections } from '@/lib/auth/profilePolicy';
import type { UserProfile } from '@/lib/types';

/**
 * 로그인한 본인 계정의 권한 항목(관리자·교직원 표시, 직책, 이동 경로)을 서버에서 보정한다.
 * 보정값은 저장된 프로필과 조직도로만 계산하며, 요청 본문의 값은 쓰지 않는다.
 */
export class EnsureProfileError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function ensureUserProfile(authorization: string | null): Promise<{ changed: string[] }> {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) throw new EnsureProfileError(401, '로그인이 필요합니다.');

  const decoded = await getAdminAuth().verifyIdToken(token).catch(() => null);
  if (!decoded) throw new EnsureProfileError(401, '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.');
  const email = String(decoded.email || '').trim().toLowerCase();
  const verified = decoded.email_verified === true || decoded.firebase?.sign_in_provider === 'custom';
  if (!verified || !/^[^@]+@kshcm\.net$/.test(email)) throw new EnsureProfileError(403, '학교 계정으로 로그인해 주세요.');

  const db = getAdminDb();
  const ref = db.collection('users').doc(email);
  return db.runTransaction(async (tx) => {
    const [snap, orgSnap] = await tx.getAll(ref, db.collection('settings').doc('orgStructure'));
    if (!snap.exists) {
      // 스쿨버스 전담 계정만 자동으로 만든다. 학부모·학생 계정은 화면에서 만들고, 그 밖은 등록된 계정만 쓸 수 있다.
      if (email !== BUS_ACCOUNT_EMAIL) throw new EnsureProfileError(404, '등록되지 않은 계정입니다.');
      tx.set(ref, {
        uid: decoded.uid, email, name: decoded.name || '스쿨버스 담당자', role: '행정실',
        signature: '', isAdmin: true, loginRedirectUrl: '/admin/bus',
      });
      return { changed: ['created'] };
    }
    const fix = privilegeCorrections({ ...(snap.data() as UserProfile), email }, email, deptMembersOf(orgSnap.data()));
    if (!Object.keys(fix).length) return { changed: [] };
    tx.update(ref, fix);
    return { changed: Object.keys(fix) };
  });
}
