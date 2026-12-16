'use client';

import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { downloadStudentTemplate, parseStudentFile, type KsStudentImportItem } from '@/lib/korean-school/bulkImport';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import { bulkAddKoreanSchoolStudents } from '@/lib/services/koreanSchoolImportService';
import type { KoreanSchoolStudent, KoreanSchoolTerm, KsStudentStatus } from '@/lib/types/koreanSchool';
import { ExcelImportDialog } from '../../shared/ExcelImportDialog';

/** 학생 명단 엑셀 일괄 등록 버튼 + 창 */
export function StudentImportButton({ term, students }: { term: KoreanSchoolTerm; students: KoreanSchoolStudent[] }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOpen(true)}>
        <FileUp className="w-3.5 h-3.5 mr-1" />엑셀 업로드
      </Button>
      <ExcelImportDialog<KsStudentImportItem>
        open={open}
        onOpenChange={setOpen}
        title="학생 명단 엑셀로 등록"
        description="템플릿에 학생을 적어 올리면 한 번에 등록됩니다. 이 학기 명단에 이미 있는 학생(이름·보호자 전화번호·강좌가 같은 학생)은 건너뜁니다."
        onTemplate={() => downloadStudentTemplate(term)}
        parse={(file) => parseStudentFile(file, term, students)}
        columns={[
          { label: '강좌', value: (s) => s.course },
          { label: '학년', value: (s) => ksGradeLabel(s.grade) },
          { label: '이름', value: (s) => s.name },
          { label: '성별', value: (s) => s.gender || '' },
          { label: '보호자 전화', value: (s) => s.phone },
          { label: '주소', value: (s) => s.address },
          { label: '버스', value: (s) => (s.busUse ? '이용' : '') },
        ]}
        statusOptions={[
          { value: 'enrolled', label: '확정 (바로 반 편성)' },
          { value: 'applied', label: '신청 (확정 전)' },
        ]}
        onSubmit={async (items, status) => {
          const n = await bulkAddKoreanSchoolStudents(term.id, items, status as KsStudentStatus);
          toast({ title: `학생 ${n}명을 등록했습니다`, description: status === 'enrolled' ? '확정 상태로 등록되어 [반 편성]에 나타납니다.' : '신청 상태로 등록되었습니다.' });
        }}
      />
    </>
  );
}
