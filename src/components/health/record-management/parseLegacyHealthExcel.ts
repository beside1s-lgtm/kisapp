import * as XLSX from 'xlsx';
import type {
  Student,
  SchoolHistoryEntry,
  PreSchoolImmunization,
  PostSchoolImmunization,
  HealthExam,
  OtherExam,
  LegacyGrowthEntry,
  LegacyAbilityEntry,
} from '@/lib/pe/types';

export const STANDARD_IMMUNIZATION_DISEASES = [
  '디프테리아',
  '백일해',
  '파상풍',
  '홍역',
  '볼거리(유행성이하선염)',
  '풍진',
  '폴리오(소아마비)',
  '결핵',
  '일본뇌염',
  '수두',
  'B형 간염',
  '신종인플루엔자A(H1N1)',
  '기타',
];

export interface ParsedLegacyHealthRecord {
  fileName: string;
  name: string;
  gender: '남' | '여' | '';
  grade: string;
  classNum: string;
  studentNum: string;
  residentRegistrationNumber?: string;
  bloodType?: string;
  guardianName?: string;
  officialSchoolName?: string;
  teacherName?: string;
  schoolHistory: SchoolHistoryEntry[];
  preSchoolImmunizations: PreSchoolImmunization;
  postSchoolImmunizations: PostSchoolImmunization[];
  healthExams: Record<string, { general?: HealthExam; dental?: HealthExam }>;
  otherExams: OtherExam[];
  legacyGrowth: Record<string, LegacyGrowthEntry>;
  legacyAbility: Record<string, LegacyAbilityEntry>;
  summaryTags: string[];
  parseError?: string;
}

export interface LegacyImportItem {
  id: string;
  parsed: ParsedLegacyHealthRecord;
  matchStatus: 'matched' | 'ambiguous' | 'unmatched' | 'error';
  matchedStudentId: string;
  candidateStudentIds: string[];
  selected: boolean;
}

const GROWTH_GRADE_COLS: { col: string; key: string }[] = [
  { col: 'D', key: '초1' },
  { col: 'E', key: '초2' },
  { col: 'F', key: '초3' },
  { col: 'G', key: '초4' },
  { col: 'H', key: '초5' },
  { col: 'I', key: '초6' },
  { col: 'J', key: '중1' },
  { col: 'K', key: '중2' },
  { col: 'L', key: '중3' },
  { col: 'M', key: '고1' },
  { col: 'N', key: '고2' },
  { col: 'O', key: '고3' },
];

const ABILITY_GRADE_COLS: { col: string; key: string }[] = [
  { col: 'G', key: '초4' },
  { col: 'H', key: '초5' },
  { col: 'I', key: '초6' },
  { col: 'J', key: '중1' },
  { col: 'K', key: '중2' },
  { col: 'L', key: '중3' },
  { col: 'M', key: '고1' },
  { col: 'N', key: '고2' },
  { col: 'O', key: '고3' },
];

const EXAM_GRADE_COLS: { col: string; key: string }[] = [
  { col: 'G', key: '1' },
  { col: 'H', key: '2' },
  { col: 'I', key: '3' },
  { col: 'J', key: '4' },
  { col: 'K', key: '5' },
  { col: 'L', key: '6' },
  { col: 'M', key: '중1' },
  { col: 'N', key: '고1' },
];

function getCellText(ws: XLSX.WorkSheet, addr: string): string {
  const cell = ws[addr];
  if (!cell) return '';
  if (cell.t === 'n' && cell.w && /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(cell.w)) {
    return String(cell.w).trim();
  }
  const raw = cell.w !== undefined ? String(cell.w) : cell.v !== undefined ? String(cell.v) : '';
  return raw.replace(/\r?\n/g, ' ').trim();
}

function cleanDummy(val: string): string {
  const s = val.trim();
  if (!s || s === '-' || s === '--' || s === '-(-)' || s === '없음') return '';
  return s;
}

function cleanAbilityValue(val: string): string {
  const s = cleanDummy(val);
  if (!s) return '';
  if (/^0+(\.0+)?(회|초|cm|%|점|등급|kg)?$/i.test(s)) return '';
  if (s === '0:00' || s === '00:00') return '';
  return s;
}

function normalizeDate(raw: string): string {
  const s = cleanDummy(raw);
  if (!s) return '';

  // YYYYMMDD (예: 20261014)
  const compact = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }

  // DD/MM/YYYY 또는 MM/DD/YYYY (예: 26/08/2026)
  const slash = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/);
  if (slash) {
    const a = parseInt(slash[1], 10);
    const b = parseInt(slash[2], 10);
    const yyyy = slash[3];
    // 앞 자리가 12보다 크면 DD/MM/YYYY 확정, 베트남/한국 학교 시스템 기본 DD/MM/YYYY
    const dd = a > 12 || b <= 12 ? String(a).padStart(2, '0') : String(b).padStart(2, '0');
    const mm = a > 12 || b <= 12 ? String(b).padStart(2, '0') : String(a).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // YYYY-MM-DD 또는 YYYY.MM.DD 또는 YYYY/MM/DD
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  // Excel 시리얼 넘버 (숫자만)
  if (/^\d{5}$/.test(s)) {
    const serial = parseInt(s, 10);
    if (serial > 25000 && serial < 70000) {
      const parsed = XLSX.SSF.parse_date_code(serial);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
  }

  return s;
}

function isCheckedMark(val: string): boolean {
  const s = val.trim().toUpperCase();
  return ['O', '○', '●', '◎', 'V', '✓', '✔', '1', 'Y', 'YES', '접종'].includes(s);
}

function compactText(val: string): string {
  return val.replace(/\s+/g, '').trim();
}

function findRowByKeyword(ws: XLSX.WorkSheet, maxRow: number, keywords: string[]): number {
  for (let r = 1; r <= maxRow; r++) {
    for (const col of ['B', 'C', 'D', 'E']) {
      const t = compactText(getCellText(ws, `${col}${r}`));
      if (t && keywords.some((kw) => t.includes(compactText(kw)))) {
        return r;
      }
    }
  }
  return -1;
}

export async function parseLegacyHealthExcelFile(file: File): Promise<ParsedLegacyHealthRecord> {
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheetName = wb.Sheets['Student Info'] ? 'Student Info' : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    if (!ws) {
      throw new Error('시트를 찾을 수 없습니다.');
    }

    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:O120');
    const maxRow = Math.max(range.e.r + 1, 100);

    // 1. 인적사항 (고정 좌표 + Fallback)
    const name = cleanDummy(getCellText(ws, 'C6'));
    const genderRaw = cleanDummy(getCellText(ws, 'F6'));
    const gender: '남' | '여' | '' = genderRaw === '남' || genderRaw === '여' ? genderRaw : '';
    const residentRegistrationNumber = cleanDummy(getCellText(ws, 'I6'));
    const bloodType = cleanDummy(getCellText(ws, 'L6'));
    const guardianName = cleanDummy(getCellText(ws, 'N6'));

    if (!name) {
      throw new Error('성명(C6)을 읽을 수 없습니다. 표준 건강기록부 양식인지 확인해주세요.');
    }

    // 2. 재학이력 (9~21행)
    const schoolHistory: SchoolHistoryEntry[] = [];
    const historyHeaderRow = findRowByKeyword(ws, 25, ['학교']);
    const historyStart = historyHeaderRow > 0 ? historyHeaderRow + 1 : 9;
    const preImmunSectionRow = findRowByKeyword(ws, maxRow, ['전염병예방접종', '2.전염병']);
    const historyEnd = preImmunSectionRow > historyStart ? preImmunSectionRow - 1 : 21;

    for (let r = historyStart; r <= historyEnd; r++) {
      const schoolName = cleanDummy(getCellText(ws, `B${r}`));
      const grade = cleanDummy(getCellText(ws, `E${r}`));
      const classNum = cleanDummy(getCellText(ws, `G${r}`));
      const studentNum = cleanDummy(getCellText(ws, `J${r}`));
      const teacherName = cleanDummy(getCellText(ws, `L${r}`));
      if (schoolName || grade || classNum || studentNum || teacherName) {
        schoolHistory.push({ schoolName, grade, classNum, studentNum, teacherName });
      }
    }

    const latestHistory = schoolHistory[schoolHistory.length - 1];
    const grade = latestHistory?.grade || '';
    const classNum = latestHistory?.classNum || '';
    const studentNum = latestHistory?.studentNum || '';
    const officialSchoolName = latestHistory?.schoolName || '';
    const teacherName = latestHistory?.teacherName || '';

    // 3. 가. 취학전 예방접종
    const preSchoolImmunizations: PreSchoolImmunization = {};
    STANDARD_IMMUNIZATION_DISEASES.forEach((d) => {
      preSchoolImmunizations[d] = [false, false, false, false, false];
    });

    const preHeaderRow = findRowByKeyword(ws, maxRow, ['취학전예방접종', '가.취학전']);
    const postHeaderRow = findRowByKeyword(ws, maxRow, ['취학후예방접종', '나.취학후']);
    const preStart = preHeaderRow > 0 ? preHeaderRow + 1 : 28;
    const preEnd = postHeaderRow > preStart ? postHeaderRow - 1 : 41;

    for (let r = preStart; r <= preEnd; r++) {
      const diseaseRaw = compactText(getCellText(ws, `B${r}`));
      if (!diseaseRaw || diseaseRaw === '대상전염병') continue;
      const matchedDisease = STANDARD_IMMUNIZATION_DISEASES.find(
        (d) => compactText(d) === diseaseRaw || diseaseRaw.includes(compactText(d.split('(')[0]))
      );
      if (matchedDisease) {
        preSchoolImmunizations[matchedDisease] = [
          isCheckedMark(getCellText(ws, `D${r}`)),
          isCheckedMark(getCellText(ws, `F${r}`)),
          isCheckedMark(getCellText(ws, `H${r}`)),
          isCheckedMark(getCellText(ws, `J${r}`)),
          isCheckedMark(getCellText(ws, `L${r}`)),
        ];
      }
    }

    // 4. 나. 취학후 예방접종
    const postSchoolImmunizations: PostSchoolImmunization[] = [];
    const examSectionRow = findRowByKeyword(ws, maxRow, ['건강검사현황', '건강검사실시현황', '3.건강검사']);
    if (postHeaderRow > 0) {
      const postEnd = examSectionRow > postHeaderRow ? examSectionRow - 1 : postHeaderRow + 8;
      for (let r = postHeaderRow + 1; r <= postEnd; r++) {
        const diseaseName = cleanDummy(getCellText(ws, `B${r}`));
        if (!diseaseName || compactText(diseaseName) === '대상전염병') continue;
        const postGrade = cleanDummy(getCellText(ws, `G${r}`));
        const date = normalizeDate(getCellText(ws, `K${r}`));
        if (diseaseName || postGrade || date) {
          postSchoolImmunizations.push({ diseaseName, grade: postGrade, date });
        }
      }
    }

    // 5. 가. 신체의 발달상황
    const legacyGrowth: Record<string, LegacyGrowthEntry> = {};
    const growthHeaderRow = findRowByKeyword(ws, maxRow, ['신체의발달상황', '가.신체의발달']);
    const abilityHeaderRow = findRowByKeyword(ws, maxRow, ['신체의능력', '나.신체의능력']);

    if (growthHeaderRow > 0) {
      const gEnd = abilityHeaderRow > growthHeaderRow ? abilityHeaderRow - 1 : growthHeaderRow + 10;
      let heightRow = -1;
      let weightRow = -1;
      let bmiRow = -1;
      let stdWeightRow = -1;

      for (let r = growthHeaderRow + 1; r <= gEnd; r++) {
        const bText = compactText(getCellText(ws, `B${r}`));
        const cText = compactText(getCellText(ws, `C${r}`));
        if (bText.includes('키(cm)') || bText === '키') heightRow = r;
        else if (bText.includes('몸무게(kg)') || bText === '몸무게') weightRow = r;
        if (cText.includes('체질량지수') || bText.includes('체질량지수')) bmiRow = r;
        if (cText.includes('상대체중') || bText.includes('상대체중')) stdWeightRow = r;
      }

      GROWTH_GRADE_COLS.forEach(({ col, key }) => {
        const hRaw = heightRow > 0 ? cleanDummy(getCellText(ws, `${col}${heightRow}`)) : '';
        const wRaw = weightRow > 0 ? cleanDummy(getCellText(ws, `${col}${weightRow}`)) : '';
        const bmiGrade = bmiRow > 0 ? cleanDummy(getCellText(ws, `${col}${bmiRow}`)) : '';
        const stdWeightGrade = stdWeightRow > 0 ? cleanDummy(getCellText(ws, `${col}${stdWeightRow}`)) : '';

        const height = hRaw && !isNaN(parseFloat(hRaw)) ? parseFloat(hRaw) : undefined;
        const weight = wRaw && !isNaN(parseFloat(wRaw)) ? parseFloat(wRaw) : undefined;

        if (height !== undefined || weight !== undefined || bmiGrade || stdWeightGrade) {
          legacyGrowth[key] = {
            ...(height !== undefined ? { height } : {}),
            ...(weight !== undefined ? { weight } : {}),
            ...(bmiGrade ? { bmiGrade } : {}),
            ...(stdWeightGrade ? { stdWeightGrade } : {}),
          };
        }
      });
    }

    // 6. 나. 신체의 능력 (PAPS)
    const legacyAbility: Record<string, LegacyAbilityEntry> = {};
    const healthExamHeaderRow = findRowByKeyword(ws, maxRow, ['건강검진현황', '다.건강검진']);

    if (abilityHeaderRow > 0) {
      const aEnd = healthExamHeaderRow > abilityHeaderRow ? healthExamHeaderRow - 1 : abilityHeaderRow + 22;
      const rowMap: Record<keyof LegacyAbilityEntry, number> = {
        shuttleRunVal: -1,
        runWalk1000Val: -1,
        runWalk1600Val: -1,
        runWalk1200Val: -1,
        stepTestVal: -1,
        sitAndReachVal: -1,
        totalFlexibilityVal: -1,
        pushUpsVal: -1,
        sitUpsVal: -1,
        gripHangingVal: -1,
        run50mVal: -1,
        standingLongJumpVal: -1,
        bodyFatVal: -1,
        totalScore: -1,
        totalGrade: -1,
      };

      for (let r = abilityHeaderRow + 1; r <= aEnd; r++) {
        const b = compactText(getCellText(ws, `B${r}`));
        const c = compactText(getCellText(ws, `C${r}`));
        const combined = `${b}${c}`;
        if (!combined) continue;
        if (combined.includes('왕복오래달리기')) rowMap.shuttleRunVal = r;
        else if (combined.includes('1000m')) rowMap.runWalk1000Val = r;
        else if (combined.includes('1,600m') || combined.includes('1600m')) rowMap.runWalk1600Val = r;
        else if (combined.includes('1,200m') || combined.includes('1200m')) rowMap.runWalk1200Val = r;
        else if (combined.includes('스텝검사')) rowMap.stepTestVal = r;
        else if (combined.includes('앉아윗몸앞으로굽히기')) rowMap.sitAndReachVal = r;
        else if (combined.includes('종합유연성')) rowMap.totalFlexibilityVal = r;
        else if (combined.includes('팔굽혀펴기')) rowMap.pushUpsVal = r;
        else if (combined.includes('윗몸말아올리기') || combined.includes('윗몸일으키기')) rowMap.sitUpsVal = r;
        else if (combined.includes('악력') || combined.includes('팔굽혀매달리기')) rowMap.gripHangingVal = r;
        else if (combined.includes('50m달리기')) rowMap.run50mVal = r;
        else if (combined.includes('제자리멀리뛰기')) rowMap.standingLongJumpVal = r;
        else if (combined.includes('체지방률')) rowMap.bodyFatVal = r;
        else if (combined.includes('능력점수') || combined.includes('체력점수')) rowMap.totalScore = r;
        else if (combined.includes('능력등급') || combined.includes('체력등급')) rowMap.totalGrade = r;
      }

      ABILITY_GRADE_COLS.forEach(({ col, key }) => {
        const entry: LegacyAbilityEntry = {};
        const pick = (field: keyof LegacyAbilityEntry, unit = '') => {
          const r = rowMap[field];
          if (r <= 0) return undefined;
          const v = cleanAbilityValue(getCellText(ws, `${col}${r}`));
          if (!v) return undefined;
          if (unit && !v.endsWith(unit) && !isNaN(Number(v))) return `${v}${unit}`;
          return v;
        };

        const shuttleRunVal = pick('shuttleRunVal', '회');
        const runWalk1000Val = pick('runWalk1000Val');
        const runWalk1600Val = pick('runWalk1600Val');
        const runWalk1200Val = pick('runWalk1200Val');
        const stepTestVal = pick('stepTestVal');
        const sitAndReachVal = pick('sitAndReachVal', 'cm');
        const totalFlexibilityVal = pick('totalFlexibilityVal', '점');
        const pushUpsVal = pick('pushUpsVal', '회');
        const sitUpsVal = pick('sitUpsVal', '회');
        const gripHangingVal = pick('gripHangingVal');
        const run50mVal = pick('run50mVal', '초');
        const standingLongJumpVal = pick('standingLongJumpVal', 'cm');
        const bodyFatVal = pick('bodyFatVal', '%');
        const scoreRaw = rowMap.totalScore > 0 ? cleanAbilityValue(getCellText(ws, `${col}${rowMap.totalScore}`)) : '';
        const totalScore = scoreRaw && !isNaN(parseFloat(scoreRaw)) ? parseFloat(scoreRaw) : undefined;
        const totalGrade = pick('totalGrade');

        if (shuttleRunVal) entry.shuttleRunVal = shuttleRunVal;
        if (runWalk1000Val) entry.runWalk1000Val = runWalk1000Val;
        if (runWalk1600Val) entry.runWalk1600Val = runWalk1600Val;
        if (runWalk1200Val) entry.runWalk1200Val = runWalk1200Val;
        if (stepTestVal) entry.stepTestVal = stepTestVal;
        if (sitAndReachVal) entry.sitAndReachVal = sitAndReachVal;
        if (totalFlexibilityVal) entry.totalFlexibilityVal = totalFlexibilityVal;
        if (pushUpsVal) entry.pushUpsVal = pushUpsVal;
        if (sitUpsVal) entry.sitUpsVal = sitUpsVal;
        if (gripHangingVal) entry.gripHangingVal = gripHangingVal;
        if (run50mVal) entry.run50mVal = run50mVal;
        if (standingLongJumpVal) entry.standingLongJumpVal = standingLongJumpVal;
        if (bodyFatVal) entry.bodyFatVal = bodyFatVal;
        if (totalScore !== undefined) entry.totalScore = totalScore;
        if (totalGrade) entry.totalGrade = totalGrade;

        if (Object.keys(entry).length > 0) {
          legacyAbility[key] = entry;
        }
      });
    }

    // 7. 다. 건강검진 현황
    const healthExams: Record<string, { general?: HealthExam; dental?: HealthExam }> = {};
    const otherSectionRow = findRowByKeyword(ws, maxRow, ['별도검사현황', '라.별도검사']);

    if (healthExamHeaderRow > 0) {
      const eEnd = otherSectionRow > healthExamHeaderRow ? otherSectionRow - 1 : healthExamHeaderRow + 10;
      let genDateRow = -1;
      let genInstRow = -1;
      let denDateRow = -1;
      let denInstRow = -1;

      let currentType: 'general' | 'dental' | null = null;
      for (let r = healthExamHeaderRow + 1; r <= eEnd; r++) {
        const b = compactText(getCellText(ws, `B${r}`));
        const e = compactText(getCellText(ws, `E${r}`));
        if (b.includes('건강검진')) currentType = 'general';
        else if (b.includes('구강검진')) currentType = 'dental';

        if (currentType === 'general') {
          if (e.includes('검진일자')) genDateRow = r;
          if (e.includes('검진기관')) genInstRow = r;
        } else if (currentType === 'dental') {
          if (e.includes('검진일자')) denDateRow = r;
          if (e.includes('검진기관')) denInstRow = r;
        }
      }

      EXAM_GRADE_COLS.forEach(({ col, key }) => {
        const gDate = genDateRow > 0 ? normalizeDate(getCellText(ws, `${col}${genDateRow}`)) : '';
        const gInst = genInstRow > 0 ? cleanDummy(getCellText(ws, `${col}${genInstRow}`)) : '';
        const dDate = denDateRow > 0 ? normalizeDate(getCellText(ws, `${col}${denDateRow}`)) : '';
        const dInst = denInstRow > 0 ? cleanDummy(getCellText(ws, `${col}${denInstRow}`)) : '';

        if (gDate || gInst || dDate || dInst) {
          healthExams[key] = {};
          if (gDate || gInst) {
            healthExams[key].general = { date: gDate, institution: gInst };
          }
          if (dDate || dInst) {
            healthExams[key].dental = { date: dDate, institution: dInst };
          }
        }
      });
    }

    // 8. 라. 별도검사 현황
    const otherExams: OtherExam[] = [];
    if (otherSectionRow > 0) {
      let pendingDate = '';
      let pendingName = '';
      for (let r = otherSectionRow + 1; r <= maxRow; r++) {
        const label = compactText(getCellText(ws, `B${r}`));
        const val = cleanDummy(getCellText(ws, `D${r}`));
        if (label.includes('검사일자')) {
          pendingDate = normalizeDate(val);
        } else if (label.includes('검사명')) {
          pendingName = val;
        } else if (label.includes('검사기관')) {
          if (pendingDate || pendingName || val) {
            otherExams.push({ date: pendingDate, examName: pendingName, institution: val });
          }
          pendingDate = '';
          pendingName = '';
        }
      }
    }

    const summaryTags: string[] = [];
    if (residentRegistrationNumber || bloodType || guardianName) summaryTags.push('인적사항');
    if (schoolHistory.length > 0) summaryTags.push(`재학이력 ${schoolHistory.length}건`);
    const preCheckedCount = Object.values(preSchoolImmunizations).reduce(
      (acc, arr) => acc + arr.filter(Boolean).length,
      0
    );
    if (preCheckedCount > 0) summaryTags.push(`취학전접종 ${preCheckedCount}회`);
    if (postSchoolImmunizations.length > 0) summaryTags.push(`취학후접종 ${postSchoolImmunizations.length}건`);
    if (Object.keys(legacyGrowth).length > 0) summaryTags.push(`신체발달 ${Object.keys(legacyGrowth).length}학년`);
    if (Object.keys(legacyAbility).length > 0) summaryTags.push(`체력 ${Object.keys(legacyAbility).length}학년`);
    if (Object.keys(healthExams).length > 0) summaryTags.push(`검진 ${Object.keys(healthExams).length}학년`);
    if (otherExams.length > 0) summaryTags.push(`별도검사 ${otherExams.length}건`);

    return {
      fileName: file.name,
      name,
      gender,
      grade,
      classNum,
      studentNum,
      residentRegistrationNumber: residentRegistrationNumber || undefined,
      bloodType: bloodType || undefined,
      guardianName: guardianName || undefined,
      officialSchoolName: officialSchoolName || undefined,
      teacherName: teacherName || undefined,
      schoolHistory,
      preSchoolImmunizations,
      postSchoolImmunizations,
      healthExams,
      otherExams,
      legacyGrowth,
      legacyAbility,
      summaryTags,
    };
  } catch (e: any) {
    return {
      fileName: file.name,
      name: '',
      gender: '',
      grade: '',
      classNum: '',
      studentNum: '',
      schoolHistory: [],
      preSchoolImmunizations: {},
      postSchoolImmunizations: [],
      healthExams: {},
      otherExams: [],
      legacyGrowth: {},
      legacyAbility: {},
      summaryTags: [],
      parseError: e?.message || '파일 파싱 오류',
    };
  }
}

export function matchLegacyStudent(
  parsed: ParsedLegacyHealthRecord,
  students: Student[]
): {
  status: 'matched' | 'ambiguous' | 'unmatched' | 'error';
  matchedStudentId: string;
  candidateStudentIds: string[];
} {
  if (parsed.parseError || !parsed.name) {
    return { status: 'error', matchedStudentId: '', candidateStudentIds: [] };
  }

  const nameNorm = parsed.name.replace(/\s+/g, '').trim();
  const sameNameStudents = students.filter(
    (s) => s.name.replace(/\s+/g, '').trim() === nameNorm
  );

  if (sameNameStudents.length === 0) {
    return { status: 'unmatched', matchedStudentId: '', candidateStudentIds: [] };
  }

  // 1순위: 성명 + 학년/반/번호 일치
  if (parsed.grade && parsed.classNum) {
    const exactRoster = sameNameStudents.filter(
      (s) =>
        String(s.grade) === String(parsed.grade) &&
        String(s.classNum) === String(parsed.classNum) &&
        (!parsed.studentNum || String(s.studentNum) === String(parsed.studentNum))
    );
    if (exactRoster.length === 1) {
      return {
        status: 'matched',
        matchedStudentId: exactRoster[0].id,
        candidateStudentIds: exactRoster.map((s) => s.id),
      };
    }
  }

  // 2순위: 주민번호 앞 6자리(또는 전체) + 성별 일치
  if (parsed.residentRegistrationNumber) {
    const rrnDigits = parsed.residentRegistrationNumber.replace(/\D/g, '');
    if (rrnDigits.length >= 6) {
      const rrnMatch = sameNameStudents.filter((s) => {
        const sRrn = (s.residentRegistrationNumber || '').replace(/\D/g, '');
        if (sRrn.length >= 6 && sRrn.slice(0, 6) === rrnDigits.slice(0, 6)) return true;
        return false;
      });
      if (rrnMatch.length === 1) {
        return {
          status: 'matched',
          matchedStudentId: rrnMatch[0].id,
          candidateStudentIds: rrnMatch.map((s) => s.id),
        };
      }
    }
  }

  // 3순위: 성별 필터링 후 유일한 학생인 경우
  const genderFiltered = parsed.gender
    ? sameNameStudents.filter((s) => s.gender === parsed.gender)
    : sameNameStudents;

  if (genderFiltered.length === 1) {
    return {
      status: 'matched',
      matchedStudentId: genderFiltered[0].id,
      candidateStudentIds: [genderFiltered[0].id],
    };
  }

  if (sameNameStudents.length === 1) {
    return {
      status: 'matched',
      matchedStudentId: sameNameStudents[0].id,
      candidateStudentIds: [sameNameStudents[0].id],
    };
  }

  return {
    status: 'ambiguous',
    matchedStudentId: '',
    candidateStudentIds: sameNameStudents.map((s) => s.id),
  };
}

export function buildMergedHealthRecord(
  existing: Student,
  parsed: ParsedLegacyHealthRecord,
  mode: 'fill_empty' | 'overwrite'
): Partial<Student> {
  const isFill = mode === 'fill_empty';

  const pickStr = (curr?: string, next?: string) => {
    if (!next) return curr;
    if (isFill && curr) return curr;
    return next;
  };

  // 재학이력 병합 (학교+학년+반 기준 중복 제거)
  const mergedHistory = [...(existing.schoolHistory || [])];
  if (!isFill && parsed.schoolHistory.length > 0) {
    mergedHistory.splice(0, mergedHistory.length, ...parsed.schoolHistory);
  } else {
    parsed.schoolHistory.forEach((h) => {
      const exists = mergedHistory.some(
        (e) =>
          e.schoolName === h.schoolName &&
          String(e.grade) === String(h.grade) &&
          String(e.classNum) === String(h.classNum)
      );
      if (!exists) mergedHistory.push(h);
    });
  }

  // 취학전 예방접종 병합 (기존 체크는 보존, 새 체크 추가)
  const mergedPre: PreSchoolImmunization = { ...(existing.preSchoolImmunizations || {}) };
  Object.entries(parsed.preSchoolImmunizations).forEach(([disease, arr]) => {
    const prevArr = mergedPre[disease] || [false, false, false, false, false];
    mergedPre[disease] = isFill
      ? prevArr.map((v, idx) => Boolean(v || arr[idx]))
      : [...arr];
  });

  // 취학후 예방접종 병합
  const mergedPost = [...(existing.postSchoolImmunizations || [])];
  if (!isFill && parsed.postSchoolImmunizations.length > 0) {
    mergedPost.splice(0, mergedPost.length, ...parsed.postSchoolImmunizations);
  } else {
    parsed.postSchoolImmunizations.forEach((p) => {
      const exists = mergedPost.some(
        (e) => e.diseaseName === p.diseaseName && e.date === p.date
      );
      if (!exists) mergedPost.push(p);
    });
  }

  // 건강/구강검진 병합 (undefined 키 생성 방지)
  const mergedExams: Record<string, { general?: HealthExam; dental?: HealthExam }> = {
    ...(existing.healthExams || {}),
  };
  Object.entries(parsed.healthExams).forEach(([gKey, val]) => {
    const prevG = mergedExams[gKey] || {};
    const nextGeneral = isFill && prevG.general?.date ? prevG.general : val.general || prevG.general;
    const nextDental = isFill && prevG.dental?.date ? prevG.dental : val.dental || prevG.dental;
    const entry: { general?: HealthExam; dental?: HealthExam } = {};
    if (nextGeneral) entry.general = nextGeneral;
    if (nextDental) entry.dental = nextDental;
    if (Object.keys(entry).length > 0) {
      mergedExams[gKey] = entry;
    }
  });

  // 별도검사 병합
  const mergedOthers = [...(existing.otherExams || [])];
  if (!isFill && parsed.otherExams.length > 0) {
    mergedOthers.splice(0, mergedOthers.length, ...parsed.otherExams);
  } else {
    parsed.otherExams.forEach((o) => {
      const exists = mergedOthers.some(
        (e) => e.date === o.date && e.examName === o.examName
      );
      if (!exists) mergedOthers.push(o);
    });
  }

  // 과거 신체발달/PAPS 폴백 데이터 병합
  const mergedLegacyGrowth: Record<string, LegacyGrowthEntry> = {
    ...(existing.legacyGrowth || {}),
  };
  Object.entries(parsed.legacyGrowth).forEach(([gKey, entry]) => {
    if (!isFill || !mergedLegacyGrowth[gKey]) {
      mergedLegacyGrowth[gKey] = entry;
    } else {
      mergedLegacyGrowth[gKey] = { ...entry, ...mergedLegacyGrowth[gKey] };
    }
  });

  const mergedLegacyAbility: Record<string, LegacyAbilityEntry> = {
    ...(existing.legacyAbility || {}),
  };
  Object.entries(parsed.legacyAbility).forEach(([gKey, entry]) => {
    if (!isFill || !mergedLegacyAbility[gKey]) {
      mergedLegacyAbility[gKey] = entry;
    } else {
      mergedLegacyAbility[gKey] = { ...entry, ...mergedLegacyAbility[gKey] };
    }
  });

  return {
    residentRegistrationNumber: pickStr(
      existing.residentRegistrationNumber,
      parsed.residentRegistrationNumber
    ),
    bloodType: pickStr(existing.bloodType, parsed.bloodType),
    guardianName: pickStr(existing.guardianName, parsed.guardianName),
    officialSchoolName: pickStr(existing.officialSchoolName, parsed.officialSchoolName),
    teacherName: pickStr(existing.teacherName, parsed.teacherName),
    schoolHistory: mergedHistory,
    preSchoolImmunizations: mergedPre,
    postSchoolImmunizations: mergedPost,
    healthExams: mergedExams,
    otherExams: mergedOthers,
    legacyGrowth: mergedLegacyGrowth,
    legacyAbility: mergedLegacyAbility,
  };
}

function stableNormalizeObject(obj: Record<string, any> | undefined): string {
  if (!obj) return '{}';
  const sortedKeys = Object.keys(obj).sort();
  const clean: Record<string, any> = {};
  for (const k of sortedKeys) {
    const v = obj[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'object' && !Array.isArray(v)) {
      const nested = stableNormalizeObject(v);
      if (nested !== '{}') clean[k] = JSON.parse(nested);
    } else {
      clean[k] = typeof v === 'string' ? v.trim() : v;
    }
  }
  return JSON.stringify(clean);
}

/**
 * 기존 학생의 저장된 건강기록부 데이터와 병합 예정 데이터를 비교하여
 * 실제 변경된 항목이 있는지 판별합니다. (변경사항이 없으면 자동 건너뛰기 용도)
 */
export function diffHealthRecord(
  existing: Student,
  merged: Partial<Student>
): { hasChanges: boolean; changedLabels: string[] } {
  const changedLabels: string[] = [];

  const strDiff = (a?: string, b?: string) => (a || '').trim() !== (b || '').trim();

  if (
    strDiff(existing.residentRegistrationNumber, merged.residentRegistrationNumber) ||
    strDiff(existing.bloodType, merged.bloodType) ||
    strDiff(existing.guardianName, merged.guardianName) ||
    strDiff(existing.officialSchoolName, merged.officialSchoolName) ||
    strDiff(existing.teacherName, merged.teacherName)
  ) {
    changedLabels.push('인적사항');
  }

  const normHistory = (list?: SchoolHistoryEntry[]) =>
    JSON.stringify(
      (list || []).map((h) => ({
        s: (h.schoolName || '').trim(),
        g: String(h.grade || '').trim(),
        c: String(h.classNum || '').trim(),
        n: String(h.studentNum || '').trim(),
        t: (h.teacherName || '').trim(),
      }))
    );
  if (normHistory(existing.schoolHistory) !== normHistory(merged.schoolHistory)) {
    changedLabels.push('재학이력');
  }

  // 취학전 예방접종: 빈 배열/미존재 키와 [false,false,false,false,false]를 동일하게 취급
  const allDiseases = Array.from(
    new Set([
      ...STANDARD_IMMUNIZATION_DISEASES,
      ...Object.keys(existing.preSchoolImmunizations || {}),
      ...Object.keys(merged.preSchoolImmunizations || {}),
    ])
  );
  const preChanged = allDiseases.some((d) => {
    const a = existing.preSchoolImmunizations?.[d] || [];
    const b = merged.preSchoolImmunizations?.[d] || [];
    return [0, 1, 2, 3, 4].some((i) => Boolean(a[i]) !== Boolean(b[i]));
  });
  if (preChanged) {
    changedLabels.push('취학전접종');
  }

  const normPost = (list?: PostSchoolImmunization[]) =>
    JSON.stringify(
      (list || []).map((p) => ({
        d: (p.diseaseName || '').trim(),
        g: (p.grade || '').trim(),
        dt: (p.date || '').trim(),
      }))
    );
  if (
    normPost(existing.postSchoolImmunizations) !==
    normPost(merged.postSchoolImmunizations)
  ) {
    changedLabels.push('취학후접종');
  }

  if (
    stableNormalizeObject(existing.healthExams) !==
    stableNormalizeObject(merged.healthExams)
  ) {
    changedLabels.push('건강/구강검진');
  }

  const normOthers = (list?: OtherExam[]) =>
    JSON.stringify(
      (list || []).map((o) => ({
        dt: (o.date || '').trim(),
        n: (o.examName || '').trim(),
        inst: (o.institution || '').trim(),
      }))
    );
  if (normOthers(existing.otherExams) !== normOthers(merged.otherExams)) {
    changedLabels.push('별도검사');
  }

  if (
    stableNormalizeObject(existing.legacyGrowth) !==
    stableNormalizeObject(merged.legacyGrowth)
  ) {
    changedLabels.push('신체발달');
  }

  if (
    stableNormalizeObject(existing.legacyAbility) !==
    stableNormalizeObject(merged.legacyAbility)
  ) {
    changedLabels.push('체력(PAPS)');
  }

  return {
    hasChanges: changedLabels.length > 0,
    changedLabels,
  };
}
