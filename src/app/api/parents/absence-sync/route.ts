import { jsonPostRoute, resolveSchoolCaller } from '@/lib/server/schoolAccountCaller';
import { syncParentAbsence } from '@/lib/server/parentAbsenceSync';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 본인이 낸 결석계·체험학습 신청서를 담임 출석부와 질병대장에 반영 */
export const POST = jsonPostRoute('api/parents/absence-sync', async (body, req) =>
  syncParentAbsence(await resolveSchoolCaller(req), body));
