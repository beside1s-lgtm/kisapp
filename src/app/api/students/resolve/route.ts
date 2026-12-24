import { jsonPostRoute, resolveSchoolCaller } from '@/lib/server/schoolAccountCaller';
import { resolveStudentHints } from '@/lib/server/masterStudentAccess';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 이름·학년·반 등의 단서로 통합학생 ID 찾기 (학생 명단을 읽을 수 없는 학부모·학생 화면용) */
export const POST = jsonPostRoute('api/students/resolve', async (body, req) => {
  await resolveSchoolCaller(req);
  return { ids: await resolveStudentHints(body.hints) };
});
