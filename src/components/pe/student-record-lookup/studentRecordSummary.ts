import type { Student, MeasurementItem, MeasurementRecord } from '@/lib/pe/types';
import {
  getPapsGrade,
  calculatePapsScore,
  getCustomItemGrade,
  getLevelEvaluationLabel,
  getBmiStatusText,
  papsStandards,
} from '@/lib/pe/paps';

/** PAPS 종목 → 체력요인 (RecordBrowser 의 PAPS 종합 매핑과 동일) */
export const PAPS_ITEM_FACTORS: Record<string, string> = {
  '왕복오래달리기': '심폐지구력',
  '오래달리기': '심폐지구력',
  '앉아윗몸앞으로굽히기': '유연성',
  '윗몸 말아올리기': '근력/근지구력',
  '팔굽혀펴기': '근력/근지구력',
  '무릎 대고 팔굽혀펴기': '근력/근지구력',
  '악력': '근력/근지구력',
  '50m 달리기': '순발력',
  '제자리 멀리뛰기': '순발력',
  '체질량지수(BMI)': '체질량지수(BMI)',
};

export const PAPS_FACTOR_ORDER = ['심폐지구력', '유연성', '근력/근지구력', '순발력', '체질량지수(BMI)'];

export type BestRecordRow = {
  itemName: string;
  factor: string; // PAPS: 체력요인, 기타: 분류
  isPaps: boolean;
  value: number;
  displayValue: string;
  unit: string;
  grade: number | null;
  gradeLabel: string; // 'N등급' / '잘함' / '-'
  score: number | null; // PAPS 20점 만점
  date: string;
  count: number; // 측정 횟수
  note: string;
};

export type StudentRecordSummary = {
  papsRows: BestRecordRow[];
  otherRows: BestRecordRow[];
  totalScore: number | null; // 100점 환산
  totalGrade: string; // '1등급' ~ '5등급' / '-'
  scoredFactorCount: number;
  /** 가장 최근 측정된 신장/체중 (BMI 측정 기록 기준) */
  body: { height: number | null; weight: number | null; date: string | null };
  /** 조회 대상 기록 중 가장 최근 측정일의 학년도 */
  latestAcademicYear: number | null;
};

/** 학년도 (3월 ~ 익년 2월) */
export const getAcademicYearOfDate = (date: string): number | null => {
  const [y, m] = date.split('-').map(Number);
  if (!y || !m) return null;
  return m >= 3 ? y : y - 1;
};

const isLowerBetter = (itemName: string, item?: MeasurementItem) => {
  if (papsStandards[itemName]) return papsStandards[itemName].type === 'time';
  return item?.recordType === 'time';
};

const formatValue = (value: number) =>
  Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);

/** 측정 당시 학년 기준으로 등급을 판정하기 위해 학년을 보정한 학생 객체 */
const studentAtRecord = (student: Student, record: MeasurementRecord): Student => ({
  ...student,
  grade: record.grade || student.grade,
  gender: record.gender || student.gender,
});

/** 종목별 여러 회차 중 최고 기록 1건 선택 (동점은 최근 측정일 우선) */
const pickBestRecord = (
  records: MeasurementRecord[],
  itemName: string,
  student: Student,
  item?: MeasurementItem,
): MeasurementRecord => {
  const byLatest = [...records].sort((a, b) => b.date.localeCompare(a.date));
  if (itemName === '체질량지수(BMI)') {
    // BMI 는 수치의 높고 낮음이 아니라 등급(정상=1등급)이 좋은 기록
    return byLatest.reduce((best, r) => {
      const g = getPapsGrade(itemName, studentAtRecord(student, r), r.value) ?? 99;
      const bg = getPapsGrade(itemName, studentAtRecord(student, best), best.value) ?? 99;
      return g < bg ? r : best;
    });
  }
  const lower = isLowerBetter(itemName, item);
  return byLatest.reduce((best, r) => {
    if (lower ? r.value < best.value : r.value > best.value) return r;
    return best;
  });
};

export function buildStudentRecordSummary(
  student: Student,
  allRecords: MeasurementRecord[],
  allItems: MeasurementItem[],
  academicYear: number | 'all',
): StudentRecordSummary {
  const records = allRecords.filter((r) => {
    if (r.studentId !== student.id) return false;
    if (typeof r.value !== 'number' || isNaN(r.value)) return false;
    if (academicYear === 'all') return true;
    return getAcademicYearOfDate(r.date) === academicYear;
  });

  const byItem = new Map<string, MeasurementRecord[]>();
  records.forEach((r) => {
    const list = byItem.get(r.item) || [];
    list.push(r);
    byItem.set(r.item, list);
  });

  const papsRows: BestRecordRow[] = [];
  const otherRows: BestRecordRow[] = [];

  byItem.forEach((itemRecords, itemName) => {
    const item = allItems.find((i) => i.name === itemName);
    const isPaps = !!PAPS_ITEM_FACTORS[itemName];
    const best = pickBestRecord(itemRecords, itemName, student, item);
    const gradedStudent = studentAtRecord(student, best);
    const unit = item?.unit || papsStandards[itemName]?.unit?.replace('단위', '') || '';

    let grade: number | null = null;
    let gradeLabel = '-';
    let score: number | null = null;
    let displayValue = formatValue(best.value);
    let note = '';

    if (isPaps) {
      grade = getPapsGrade(itemName, gradedStudent, best.value);
      score = calculatePapsScore(itemName, gradedStudent, best.value);
      gradeLabel = grade ? `${grade}등급` : '-';
      if (itemName === '체질량지수(BMI)') {
        note = getBmiStatusText(gradedStudent.grade, gradedStudent.gender, best.value);
        if (best.height && best.weight) note += ` (키 ${best.height}cm / 몸무게 ${best.weight}kg)`;
      }
    } else if (item?.recordType === 'level') {
      gradeLabel = getLevelEvaluationLabel(best.value);
      displayValue = gradeLabel;
    } else if (item) {
      grade = getCustomItemGrade(item, best.value);
      gradeLabel = grade ? `${grade}등급` : '-';
    }

    if (best.grade && best.grade !== student.grade) {
      note = note ? `${note} · ${best.grade}학년 측정` : `${best.grade}학년 측정`;
    }

    const row: BestRecordRow = {
      itemName,
      factor: isPaps ? PAPS_ITEM_FACTORS[itemName] : item?.category || '기타',
      isPaps,
      value: best.value,
      displayValue,
      unit: item?.recordType === 'level' ? '' : unit,
      grade,
      gradeLabel,
      score,
      date: best.date,
      count: itemRecords.length,
      note,
    };
    (isPaps ? papsRows : otherRows).push(row);
  });

  papsRows.sort(
    (a, b) =>
      PAPS_FACTOR_ORDER.indexOf(a.factor) - PAPS_FACTOR_ORDER.indexOf(b.factor) ||
      a.itemName.localeCompare(b.itemName, 'ko'),
  );
  otherRows.sort((a, b) => a.factor.localeCompare(b.factor, 'ko') || a.itemName.localeCompare(b.itemName, 'ko'));

  // 종합: 요인별 최고 점수(BMI 제외)를 100점으로 환산 (PAPS 종합 탭과 동일 공식)
  const factorBest = new Map<string, number>();
  papsRows.forEach((r) => {
    if (r.factor === '체질량지수(BMI)' || r.score === null) return;
    factorBest.set(r.factor, Math.max(factorBest.get(r.factor) ?? 0, r.score));
  });
  const scoredFactorCount = factorBest.size;
  let totalScore: number | null = null;
  let totalGrade = '-';
  if (scoredFactorCount > 0) {
    const sum = Array.from(factorBest.values()).reduce((s, v) => s + v, 0);
    const finalScore = (sum / (scoredFactorCount * 20)) * 100;
    totalScore = Math.round(finalScore);
    if (finalScore >= 80) totalGrade = '1등급';
    else if (finalScore >= 60) totalGrade = '2등급';
    else if (finalScore >= 40) totalGrade = '3등급';
    else if (finalScore >= 20) totalGrade = '4등급';
    else totalGrade = '5등급';
  }

  const bodyRecord = [...records]
    .filter((r) => typeof r.height === 'number' || typeof r.weight === 'number')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const body = {
    height: bodyRecord?.height ?? null,
    weight: bodyRecord?.weight ?? null,
    date: bodyRecord?.date ?? null,
  };
  const latestDate = records.reduce<string | null>((m, r) => (!m || r.date > m ? r.date : m), null);
  const latestAcademicYear = latestDate ? getAcademicYearOfDate(latestDate) : null;

  return { papsRows, otherRows, totalScore, totalGrade, scoredFactorCount, body, latestAcademicYear };
}
