'use client';

import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { downloadInstructorTemplate, parseInstructorFile, type KsInstructorImportItem } from '@/lib/korean-school/bulkImport';
import { KS_AFFILIATION_LABELS } from '@/lib/korean-school/constants';
import { bulkUpsertKoreanSchoolInstructors } from '@/lib/services/koreanSchoolImportService';
import type { KoreanSchoolTerm, KsInstructorStatus } from '@/lib/types/koreanSchool';
import { ExcelImportDialog } from '../../shared/ExcelImportDialog';

/** 강사 명단 엑셀 일괄 등록 버튼 + 창 */
export function InstructorImportButton({ term }: { term: KoreanSchoolTerm }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOpen(true)}>
        <FileUp className="w-3.5 h-3.5 mr-1" />엑셀 업로드
      </Button>
      <ExcelImportDialog<KsInstructorImportItem>
        open={open}
        onOpenChange={setOpen}
        title="강사 명단 엑셀로 등록"
        description="템플릿에 강사를 적어 올리면 한 번에 등록됩니다. 이메일이 같은 강사가 이미 있으면 연락처·소속 등 내용만 고치고 선발 상태는 그대로 둡니다. 시스템 접근 권한은 등록 후 명단에서 [권한 부여]로 줍니다."
        onTemplate={() => downloadInstructorTemplate(term)}
        parse={(file) => parseInstructorFile(file, term)}
        columns={[
          { label: '이름', value: (s) => s.name },
          { label: '이메일', value: (s) => s.email },
          { label: '전화번호', value: (s) => s.phone },
          { label: '소속', value: (s) => KS_AFFILIATION_LABELS[s.affiliation] },
          { label: '희망 강좌', value: (s) => s.desiredCourse || '상관없음' },
          { label: '접근 필요', value: (s) => (s.needsSystemAccess ? '필요' : '') },
        ]}
        statusOptions={[
          { value: 'approved', label: '선발 (바로 담임 배정 가능)' },
          { value: 'applied', label: '신청 (선발 전)' },
        ]}
        onSubmit={async (items, status) => {
          const r = await bulkUpsertKoreanSchoolInstructors(term.id, items, status as KsInstructorStatus);
          toast({ title: `강사 명단을 등록했습니다: 새로 ${r.created}명, 고침 ${r.updated}명` });
        }}
      />
    </>
  );
}
