import { jsonPostRoute } from '@/lib/server/schoolAccountCaller';
import { getSharedCourseRoster } from '@/lib/server/masterStudentAccess';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 로그인 없이 여는 공유 출석부용: 한 강좌 수강생의 영문 이름과 학생 키만 */
export const POST = jsonPostRoute('api/afterschool/shared-roster', async (body) => ({
  roster: await getSharedCourseRoster(body.courseId),
}));
