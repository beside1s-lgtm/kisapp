import { jsonPostRoute, resolveSchoolCaller } from '@/lib/server/schoolAccountCaller';
import { updateChildProfile } from '@/lib/server/masterStudentAccess';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 학부모가 적은 자녀의 주소·연락처 등을 통합학생계정에 반영 (등록된 자녀만) */
export const POST = jsonPostRoute('api/parents/student-profile', async (body, req) =>
  updateChildProfile(await resolveSchoolCaller(req), body));
