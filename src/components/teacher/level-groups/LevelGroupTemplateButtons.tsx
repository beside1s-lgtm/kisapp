'use client';

import { useRef, useState } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { LevelGroup } from '@/lib/services/levelGroupService';
import { downloadLevelGroupTemplate, parseLevelGroupTemplate, type LevelGroupImportResult } from './levelGroupTemplate';

interface Props {
  grade: string;
  subjectLabel: string;
  students: MasterStudent[];
  groups: LevelGroup[]; // 선택한 학년·과목의 그룹
  canEdit: boolean;
  teacherName: (email: string) => string;
  onApply: (assignments: Map<string, string | null>) => Promise<void>;
}

/** 학생 배정 [템플릿 내려받기] · [템플릿 올리기] — 그룹이 하나 이상 있을 때 사용 */
export function LevelGroupTemplateButtons({ grade, subjectLabel, students, groups, canEdit, teacherName, onApply }: Props) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LevelGroupImportResult | null>(null);
  const [applying, setApplying] = useState(false);

  const noGroups = groups.length === 0 || students.length === 0;
  const missingTeacher = groups.filter((g) => g.teacherEmails.length === 0).length;

  const download = async () => {
    setBusy(true);
    try {
      await downloadLevelGroupTemplate({ grade, subjectLabel, students, groups, teacherName });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '템플릿을 만들지 못했습니다', description: e?.message });
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    setBusy(true);
    try {
      setResult(await parseLevelGroupTemplate(file, students, groups));
    } catch (e: any) {
      toast({ variant: 'destructive', title: '엑셀을 읽지 못했습니다', description: e?.message });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const apply = async () => {
    if (!result) return;
    setApplying(true);
    try {
      await onApply(result.assignments);
      toast({ title: '일괄 배정을 반영했습니다', description: `${result.changed}명 변경 (배정 ${result.assigned} · 미배정 ${result.cleared})` });
      setResult(null);
    } finally {
      setApplying(false);
    }
  };

  const hint = groups.length === 0 ? '그룹을 먼저 만들면 템플릿을 쓸 수 있습니다' : students.length === 0 ? '학생 명단을 불러오는 중입니다' : undefined;

  return (
    <>
      <Button type="button" variant="outline" onClick={download} disabled={busy || noGroups} title={hint} className="h-11 sm:h-9 shrink-0 gap-1 text-xs font-bold">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        <span className="hidden sm:inline">템플릿 </span>내려받기
      </Button>
      {canEdit && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            disabled={busy || noGroups}
            title={hint}
            className="h-11 sm:h-9 shrink-0 gap-1 text-xs font-bold"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">템플릿 </span>올리기
          </Button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </>
      )}

      <Dialog open={!!result} onOpenChange={(o) => !o && !applying && setResult(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>일괄 배정 확인</DialogTitle>
            <DialogDescription className="break-keep">
              {grade}학년 {subjectLabel} — 엑셀 {result?.assignments.size || 0}명 중 <b>{result?.changed || 0}명</b>이 바뀝니다 (배정 {result?.assigned || 0} · 미배정 {result?.cleared || 0}).
            </DialogDescription>
          </DialogHeader>
          {missingTeacher > 0 && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 break-keep">담당 교사가 없는 그룹이 {missingTeacher}개 있습니다. 교과 평가 요청이 가려면 담당 교사를 지정해 주세요.</p>
          )}
          {!!result?.errors.length && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2">
              <p className="text-xs font-bold text-[#B01E23]">반영하지 않는 행 {result.errors.length}건</p>
              <ul className="mt-1 max-h-40 overflow-y-auto text-[11px] text-red-900 space-y-0.5">
                {result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setResult(null)} disabled={applying}>
              취소
            </Button>
            <Button type="button" onClick={apply} disabled={applying || !result?.changed} className="gap-1.5 font-bold">
              {applying && <Loader2 className="h-4 w-4 animate-spin" />}
              {applying ? '반영 중…' : `${result?.changed || 0}명 반영`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
