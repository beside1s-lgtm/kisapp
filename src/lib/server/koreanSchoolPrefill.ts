import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { KS_TERMS_COLLECTION } from '@/lib/korean-school/constants';
import type { KoreanSchoolInstructor, KsInstructorAffiliation, KsInstructorPrefill, KsPastTeaching } from '@/lib/types/koreanSchool';

/**
 * 한글학교 강사 신청서 불러오기 (로그인한 본인 것만)
 * - 앱 계정 정보(이름·전화·소속·서명)
 * - 지난 학기(또는 이번 학기에 이미 낸) 지원서 중 가장 최근 것
 * - 한글학교 교육경력: 지난 학기 담임 배정 기록 + 이전 지원서에 적은 경력
 */


const PREVIOUS_FIELDS: (keyof KoreanSchoolInstructor)[] = [
  'name', 'nameEn', 'birthDate', 'phone', 'affiliation', 'affiliationDetail', 'qualifications', 'teachingYears', 'teachingCareer',
  'preferences', 'ksHistory', 'motivation', 'teachingPlan', 'signature', 'needsSystemAccess',
];

const pngOnly = (v: unknown) => (typeof v === 'string' && v.startsWith('data:image/png;base64,') ? v : '');

function guessAffiliation(profile: Record<string, any>): KsInstructorAffiliation | '' {
  const role = String(profile.role || '');
  const dept = `${profile.dept || ''} ${profile.department || ''}`;
  if (role === '한글학교강사') return 'external';
  if (/중등|중학|고등/.test(dept)) return 'secondary';
  if (/유초등|초등|유치/.test(dept)) return 'elementary';
  return '';
}

export async function loadInstructorPrefill(email: string, profile: Record<string, any>): Promise<KsInstructorPrefill> {
  const db = getAdminDb();
  const termsSnap = await db.collection(KS_TERMS_COLLECTION).get();
  const terms = termsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as any) }))
    .sort((a, b) => b.id.localeCompare(a.id));
  const activeId = terms.filter((t) => t.active).map((t) => t.id).sort().pop() || '';

  const perTerm = await Promise.all(terms.map(async (t) => {
    const ref = db.collection(KS_TERMS_COLLECTION).doc(t.id);
    const [ins, classes] = await Promise.all([
      ref.collection('instructors').doc(email).get(),
      ref.collection('classes').where('homeroomEmails', 'array-contains', email).get(),
    ]);
    return { term: t, ins: ins.exists ? (ins.data() as KoreanSchoolInstructor) : null, classes: classes.docs.map((c) => c.data() as any) };
  }));

  // 가장 최근 지원서 (이번 학기에 낸 것이 있으면 그것)
  let previous: KsInstructorPrefill['previous'] = null;
  for (const p of perTerm) {
    if (!p.ins) continue;
    const data: Partial<KoreanSchoolInstructor> = {};
    PREVIOUS_FIELDS.forEach((k) => {
      const v = (p.ins as any)[k];
      if (v !== undefined && v !== null && v !== '') (data as any)[k] = v;
    });
    if (data.signature) data.signature = pngOnly(data.signature);
    previous = { termId: p.term.id, termLabel: p.term.label || p.term.id, submittedAt: p.ins.submittedAt || '', isCurrentTerm: p.term.id === activeId, data };
    break;
  }

  // 한글학교 교육경력: 지난 학기 담임 기록 (이번 학기·앞으로의 학기 제외) + 이전 지원서에 적은 경력
  const seen = new Set<string>();
  const history: KsPastTeaching[] = [];
  const push = (h: KsPastTeaching) => {
    const key = `${h.year}|${h.semester}|${h.grade}`;
    if (!h.year || seen.has(key)) return;
    seen.add(key);
    history.push(h);
  };
  perTerm.filter((p) => p.term.id < activeId || (!activeId && p.term.closedAt)).forEach((p) => {
    const grades = Array.from(new Set(p.classes.map((c) => String(c.grade || '')).filter(Boolean)));
    if (grades.length) push({ year: String(p.term.year || p.term.id.split('-')[0]), semester: String(p.term.semester || p.term.id.split('-')[1] || ''), grade: grades.join(', ') });
  });
  (previous?.data.ksHistory || []).forEach(push);
  history.sort((a, b) => `${a.year}-${a.semester}`.localeCompare(`${b.year}-${b.semester}`));

  return {
    email,
    profile: {
      name: String(profile.name || ''),
      phone: String(profile.phoneNumber || profile.phone || ''),
      affiliation: guessAffiliation(profile),
      affiliationDetail: [profile.grade, profile.role && profile.role !== '한글학교강사' ? profile.role : ''].filter(Boolean).join(' '),
      signature: pngOnly(profile.signature),
    },
    previous,
    history: history.slice(-8),
  };
}
