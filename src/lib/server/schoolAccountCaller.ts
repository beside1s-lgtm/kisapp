import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/server/firebaseAdmin';
import { normalizeEmail } from '@/lib/students/masterStudentKey';

/**
 * 학교 계정(학부모·학생·교직원)으로 로그인한 요청자 확인 (서버 전용)
 * 보안 규칙 초안의 schoolEmail과 같은 기준: 이메일이 확인된 @kshcm.net 로그인 또는 메신저 로그인.
 */
export class SchoolApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface SchoolCaller {
  uid: string;
  email: string;
  profile: Record<string, any>;
}

export async function resolveSchoolCaller(req: { headers: Headers }): Promise<SchoolCaller> {
  const authorization = req.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) throw new SchoolApiError(401, '로그인이 필요합니다. 다시 로그인한 뒤 시도해 주세요.');

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token);
  } catch {
    throw new SchoolApiError(401, '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.');
  }
  const email = normalizeEmail(decoded.email);
  const verified = decoded.email_verified === true || decoded.firebase?.sign_in_provider === 'custom';
  if (!verified || !/^[^@]+@kshcm\.net$/.test(email)) {
    throw new SchoolApiError(403, '학교 계정으로 로그인한 뒤 이용해 주세요.');
  }
  const snap = await getAdminDb().collection('users').doc(email).get();
  if (!snap.exists) throw new SchoolApiError(403, '등록된 계정만 이용할 수 있습니다.');
  return { uid: decoded.uid, email, profile: snap.data() || {} };
}

const NO_STORE = { 'Cache-Control': 'no-store' };

/** JSON POST 라우트 공통 처리: 본문 읽기, 오류 응답, 캐시 금지 */
export function jsonPostRoute(label: string, handler: (body: any, req: NextRequest) => Promise<Record<string, any>>) {
  return async (req: NextRequest) => {
    try {
      const body = await req.json().catch(() => ({}));
      return NextResponse.json({ success: true, ...(await handler(body || {}, req)) }, { headers: NO_STORE });
    } catch (err) {
      if (err instanceof SchoolApiError) {
        return NextResponse.json({ success: false, error: err.message }, { status: err.status, headers: NO_STORE });
      }
      console.error(`[${label}] error:`, err);
      return NextResponse.json({ success: false, error: '요청을 처리하지 못했습니다.' }, { status: 500, headers: NO_STORE });
    }
  };
}
