/**
 * 학년도 전환 준비 점검표 (순수 로직)
 * error 가 하나라도 있으면 [학년도 전환]을 실행할 수 없다.
 */
import type { ChecklistItem, PlacementRow, YearTransitionDraft } from './types';
import { SCHOOL_GRADES } from './types';
import { isStayingGrade } from './placement';

type NameOf = (email: string) => string;

const MAX_SAMPLES = 8;

export function classKeysOf(draft: Pick<YearTransitionDraft, 'classCounts'>): string[] {
  const keys: string[] = [];
  SCHOOL_GRADES.forEach((g) => {
    const n = Number(draft.classCounts?.[g] || 0);
    for (let c = 1; c <= n; c++) keys.push(`${g}-${c}`);
  });
  return keys;
}

/** 차년도 학급별 인원 ("5-2" -> { total, male, female }) */
export function classHeadcounts(rows: PlacementRow[]) {
  const map = new Map<string, { total: number; male: number; female: number }>();
  rows.forEach((r) => {
    if (!isStayingGrade(r.toGrade) || !r.toClass) return;
    const k = `${r.toGrade}-${r.toClass}`;
    const cur = map.get(k) || { total: 0, male: 0, female: 0 };
    cur.total++;
    if (r.gender === '남') cur.male++;
    else if (r.gender === '여') cur.female++;
    map.set(k, cur);
  });
  return map;
}

export function buildChecklist(
  draft: YearTransitionDraft,
  rows: PlacementRow[],
  nameOf: NameOf,
): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const classKeys = classKeysOf(draft);

  // ── 1. 학급·담임 ──────────────────────────────
  if (classKeys.length === 0) {
    items.push({ id: 'classCounts', group: '학급·담임', label: '차년도 학년별 학급 수', level: 'error', detail: '학년별 학급 수를 입력하세요.', tab: 'homeroom' });
  } else {
    const summary = SCHOOL_GRADES.map((g) => `${g}학년 ${draft.classCounts?.[g] || 0}반`).join(' · ');
    items.push({ id: 'classCounts', group: '학급·담임', label: '차년도 학년별 학급 수', level: 'ok', detail: summary, tab: 'homeroom' });
  }

  const noHomeroom = classKeys.filter((k) => !draft.homerooms?.[k]);
  items.push({
    id: 'homeroomMissing',
    group: '학급·담임',
    label: '담임 배정',
    level: classKeys.length === 0 ? 'pending' : noHomeroom.length ? 'error' : 'ok',
    detail: classKeys.length === 0 ? '학급 수를 먼저 정하세요.' : noHomeroom.length ? `담임 미배정 ${noHomeroom.length}개 학급` : `${classKeys.length}개 학급 모두 배정`,
    samples: noHomeroom.slice(0, MAX_SAMPLES).map((k) => k.replace('-', '학년 ') + '반'),
    tab: 'homeroom',
  });

  const byTeacher = new Map<string, string[]>();
  classKeys.forEach((k) => {
    const em = (draft.homerooms?.[k] || '').toLowerCase();
    if (!em) return;
    byTeacher.set(em, [...(byTeacher.get(em) || []), k]);
  });
  const dupTeachers = Array.from(byTeacher.entries()).filter(([, ks]) => ks.length > 1);
  if (dupTeachers.length) {
    items.push({
      id: 'homeroomDup',
      group: '학급·담임',
      label: '한 교사가 여러 학급 담임',
      level: 'error',
      detail: `${dupTeachers.length}명`,
      samples: dupTeachers.slice(0, MAX_SAMPLES).map(([em, ks]) => `${nameOf(em)}: ${ks.join(', ')}`),
      tab: 'homeroom',
    });
  }

  const orphanHomerooms = Object.keys(draft.homerooms || {}).filter((k) => draft.homerooms[k] && !classKeys.includes(k));
  if (orphanHomerooms.length) {
    items.push({
      id: 'homeroomOrphan',
      group: '학급·담임',
      label: '학급 수 밖의 담임 배정',
      level: 'warn',
      detail: '학급 수를 줄여서 남은 배정입니다. 전환 시 반영되지 않습니다.',
      samples: orphanHomerooms.slice(0, MAX_SAMPLES),
      tab: 'homeroom',
    });
  }

  const noHead = SCHOOL_GRADES.filter((g) => Number(draft.classCounts?.[g] || 0) > 0 && !draft.gradeHeads?.[g]);
  items.push({
    id: 'gradeHead',
    group: '학급·담임',
    label: '학년부장 지정',
    level: classKeys.length === 0 ? 'pending' : noHead.length ? 'warn' : 'ok',
    detail: classKeys.length === 0 ? '학급 수를 먼저 정하세요.' : noHead.length ? `${noHead.map((g) => `${g}학년`).join(', ')} 미지정` : '모든 학년 지정',
    tab: 'homeroom',
  });

  // ── 2. 학생 진급·반편성 ───────────────────────
  const staying = rows.filter((r) => isStayingGrade(r.toGrade));
  const graduating = rows.filter((r) => r.toGrade === '졸업');
  const leaving = rows.filter((r) => r.toGrade === '전출');
  const unsaved = rows.filter((r) => r.isUnsaved);

  items.push({
    id: 'studentSummary',
    group: '학생 진급·반편성',
    label: '대상 학생',
    level: 'ok',
    detail: `재학생 ${rows.length}명 → 진급 ${staying.length}명 · 졸업 ${graduating.length}명 · 전출 ${leaving.length}명`,
    tab: 'students',
  });

  const noEmail = rows.filter((r) => !r.studentEmail);
  if (noEmail.length) {
    items.push({
      id: 'studentNoEmail',
      group: '학생 진급·반편성',
      label: '계정 이메일이 없는 학생',
      level: 'error',
      detail: `${noEmail.length}명 — 진급 반영이 안 됩니다. 통합 학생 계정 관리에서 이메일을 등록하세요.`,
      samples: noEmail.slice(0, MAX_SAMPLES).map((r) => `${r.fromGrade}-${r.fromClass} ${r.name}`),
      tab: 'students',
    });
  }

  if (unsaved.length) {
    items.push({
      id: 'studentUnsaved',
      group: '학생 진급·반편성',
      label: '초안에 저장되지 않은 학생',
      level: 'warn',
      detail: `${unsaved.length}명 (기본 진급안으로 표시 중 — 신규 등록 학생 포함)`,
      samples: unsaved.slice(0, MAX_SAMPLES).map((r) => `${r.fromGrade}-${r.fromClass} ${r.name}`),
      tab: 'students',
    });
  }

  const noClass = staying.filter((r) => !r.toClass);
  items.push({
    id: 'studentNoClass',
    group: '학생 진급·반편성',
    label: '반 배정',
    level: noClass.length ? 'error' : 'ok',
    detail: noClass.length ? `반 미배정 ${noClass.length}명` : '모든 진급 학생 반 배정 완료',
    samples: noClass.slice(0, MAX_SAMPLES).map((r) => `${r.fromGrade}-${r.fromClass} ${r.name}`),
    tab: 'students',
  });

  const outOfRange = staying.filter((r) => r.toClass && Number(r.toClass) > Number(draft.classCounts?.[r.toGrade] || 0));
  if (outOfRange.length) {
    items.push({
      id: 'studentOutOfRange',
      group: '학생 진급·반편성',
      label: '없는 학급에 배정된 학생',
      level: 'error',
      detail: `${outOfRange.length}명 (학년별 학급 수보다 큰 반)`,
      samples: outOfRange.slice(0, MAX_SAMPLES).map((r) => `${r.name} → ${r.toGrade}학년 ${r.toClass}반`),
      tab: 'students',
    });
  }

  const noNum = staying.filter((r) => r.toClass && !r.toNum);
  items.push({
    id: 'studentNoNum',
    group: '학생 진급·반편성',
    label: '번호 배정',
    level: noClass.length && !noNum.length ? 'pending' : noNum.length ? 'error' : 'ok',
    detail: noNum.length ? `번호 미배정 ${noNum.length}명` : noClass.length ? '반 배정 후 확인' : '모든 학생 번호 배정 완료',
    samples: noNum.slice(0, MAX_SAMPLES).map((r) => `${r.name} (${r.toGrade}-${r.toClass})`),
    tab: 'students',
  });

  const numSeen = new Map<string, string[]>();
  staying.forEach((r) => {
    if (!r.toClass || !r.toNum) return;
    const k = `${r.toGrade}-${r.toClass}-${r.toNum}`;
    numSeen.set(k, [...(numSeen.get(k) || []), r.name]);
  });
  const dupNums = Array.from(numSeen.entries()).filter(([, names]) => names.length > 1);
  if (dupNums.length) {
    items.push({
      id: 'studentDupNum',
      group: '학생 진급·반편성',
      label: '같은 반 번호 중복',
      level: 'error',
      detail: `${dupNums.length}건`,
      samples: dupNums.slice(0, MAX_SAMPLES).map(([k, names]) => {
        const [g, c, n] = k.split('-');
        return `${g}학년 ${c}반 ${n}번: ${names.join(', ')}`;
      }),
      tab: 'students',
    });
  }

  const skipGrade = staying.filter((r) => {
    const from = parseInt(r.fromGrade, 10);
    const to = parseInt(r.toGrade, 10);
    return !isNaN(from) && !isNaN(to) && to !== from + 1;
  });
  if (skipGrade.length) {
    items.push({
      id: 'studentGradeChange',
      group: '학생 진급·반편성',
      label: '학년 +1이 아닌 학생 (유급·월반 등)',
      level: 'warn',
      detail: `${skipGrade.length}명 — 의도한 것인지 확인하세요.`,
      samples: skipGrade.slice(0, MAX_SAMPLES).map((r) => `${r.name}: ${r.fromGrade}학년 → ${r.toGrade}학년`),
      tab: 'students',
    });
  }

  const emptyClasses = classKeys.filter((k) => !staying.some((r) => `${r.toGrade}-${r.toClass}` === k));
  // 1학년은 신입생 등록 전이면 비어 있는 것이 정상 → 2학년 이상만 경고
  const emptyUpper = emptyClasses.filter((k) => !k.startsWith('1-'));
  if (emptyUpper.length) {
    items.push({
      id: 'emptyClass',
      group: '학생 진급·반편성',
      label: '학생이 없는 학급',
      level: 'warn',
      detail: `${emptyUpper.length}개 학급`,
      samples: emptyUpper.slice(0, MAX_SAMPLES).map((k) => k.replace('-', '학년 ') + '반'),
      tab: 'students',
    });
  }

  items.push({
    id: 'freshmen',
    group: '학생 진급·반편성',
    label: '신입생(차년도 1학년)',
    level: 'pending',
    detail: '신입생 반편성은 추후 지원 예정입니다. 통합 학생 계정 관리에서 등록해 주세요.',
  });

  return items;
}

export function checklistSummary(items: ChecklistItem[]) {
  return {
    error: items.filter((i) => i.level === 'error').length,
    warn: items.filter((i) => i.level === 'warn').length,
    ok: items.filter((i) => i.level === 'ok').length,
    pending: items.filter((i) => i.level === 'pending').length,
  };
}
