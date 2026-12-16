import { KS_STUDENT_STATUS_LABELS, ksGradeLabel } from './constants';
import { sortStudents } from './rules';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';

/** 한글학교 수강 신청 명단·반별 명단 엑셀 내보내기 (화면에서 거른 목록 그대로) */
export async function exportKoreanSchoolStudents(term: KoreanSchoolTerm, students: KoreanSchoolStudent[], classes: KoreanSchoolClass[], fileLabel = '수강신청명단') {
  const XLSX = await import('xlsx');
  const classById = new Map(classes.map((c) => [c.id, c]));
  const rows = students.map((s) => {
    const cls = s.classId ? classById.get(s.classId) : undefined;
    return {
      상태: KS_STUDENT_STATUS_LABELS[s.status] || s.status,
      강좌: s.course,
      학년: ksGradeLabel(s.grade),
      이름: s.name,
      영문이름: s.nameEn || '',
      성별: s.gender || '',
      전화번호: s.phone,
      주소: s.address,
      보호자: s.parentName || '',
      스쿨버스: s.busUse ? '이용' : '',
      배정학급: cls?.name || '',
      번호: s.number ?? '',
      메모: s.memo || '',
      신청일시: s.submittedAt ? s.submittedAt.replace('T', ' ').slice(0, 16) : '',
    };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), '명단');

  // 반별 시트 (배정된 학생이 있을 때)
  classes.forEach((c) => {
    const members = sortStudents(students.filter((s) => s.classId === c.id && s.status !== 'cancelled'));
    if (!members.length) return;
    const sheetRows = members.map((s) => ({ 번호: s.number ?? '', 이름: s.name, 성별: s.gender || '', 학년: ksGradeLabel(s.grade), 전화번호: s.phone, 주소: s.address, 스쿨버스: s.busUse ? '이용' : '' }));
    const name = c.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || c.id.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), name);
  });
  XLSX.writeFile(wb, `${term.label}_한글학교_${fileLabel}.xlsx`.replace(/\s+/g, '_'));
}
