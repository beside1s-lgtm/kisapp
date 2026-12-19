'use client';

import { useRef, useState } from 'react';
import { FileDown, FileUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile } from '@/lib/types';
import { saveLevelGroups, saveLevelSubjects, type LevelGroup, type LevelSubjectDef } from '@/lib/services/levelGroupService';
import { downloadLevelGroupSetupTemplate, parseLevelGroupSetupTemplate, type LevelGroupSetupResult } from './levelGroupSetupTemplate';

interface Props {
  groups: LevelGroup[]; // 전체 그룹 (전 학년·전 과목)
  subjects: LevelSubjectDef[];
  users: UserProfile[];
  canEdit: boolean;
}

/** 상단 [그룹 템플릿 내려받기] · [그룹 일괄 등록] — 전 학년·과목의 그룹과 담당 교사를 한 번에 등록 */
export function LevelGroupSetupTemplateButtons({ groups, subjects, users, canEdit }: Props) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LevelGroupSetupResult | null>(null);
  const [applying, setApplying] = useState(false);
  const nameOf = (email: string) => users.find((u) => (u.email || '').toLowerCase() === email)?.name || email;

  const download = async () => {
    setBusy(true);
    try {
      await downloadLevelGroupSetupTemplate({ groups, subjects, users });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '템플릿을 만들지 못했습니다', description: e?.message });
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    setBusy(true);
    try {
      setResult(await parseLevelGroupSetupTemplate(file, { groups, subjects, users }));
    } catch (e: any) {
      toast({ variant: 'destructive', title: '엑셀을 읽지 못했습니다', description: e?.message });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const changes = result ? result.created.length + result.updated.length + result.newSubjects.length : 0;

  const apply = async () => {
    if (!result) return;
    setApplying(true);
    try {
      if (result.newSubjects.length) await saveLevelSubjects(result.subjects);
      await saveLevelGroups(result.groups);
      toast({ title: '그룹을 일괄 등록했습니다', description: `새 그룹 ${result.created.length}개 · 담당 교사 변경 ${result.updated.length}개` });
      setResult(null);
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
    } finally {
      setApplying(false);
    }
  };

  const row = (x: LevelGroupSetupResult['created'][number], i: number) => (
    <li key={i} className="break-keep">
      {x.grade}학년 {x.subject} <b>{x.name}</b> — {x.teachers.length ? x.teachers.map(nameOf).join(', ') : <span className="text-[#B01E23]">담당 교사 없음</span>}
    </li>
  );

  return (
    <>
      <Button type="button" variant="outline" onClick={download} disabled={busy} className="h-11 sm:h-10 shrink-0 gap-1 text-xs font-bold">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
        그룹 템플릿<span className="hidden sm:inline"> 내려받기</span>
      </Button>
      {canEdit && (
        <>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} className="h-11 sm:h-10 shrink-0 gap-1 text-xs font-bold">
            <FileUp className="h-4 w-4" />
            그룹 일괄 등록
          </Button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </>
      )}

      <Dialog open={!!result} onOpenChange={(o) => !o && !applying && setResult(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>그룹 일괄 등록 확인</DialogTitle>
            <DialogDescription className="break-keep">
              새 그룹 <b>{result?.created.length || 0}개</b> · 담당 교사 변경 <b>{result?.updated.length || 0}개</b>
              {result?.newSubjects.length ? ` · 새 과목 ${result.newSubjects.join(', ')}` : ''}. 엑셀에 없는 기존 그룹은 그대로 둡니다.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] space-y-2 overflow-y-auto text-xs">
            {!!result?.created.length && (
              <div className="rounded-lg border border-slate-200 p-2">
                <p className="font-bold text-slate-900">새로 만들 그룹</p>
                <ul className="mt-1 space-y-0.5 text-slate-700">{result.created.map(row)}</ul>
              </div>
            )}
            {!!result?.updated.length && (
              <div className="rounded-lg border border-slate-200 p-2">
                <p className="font-bold text-slate-900">담당 교사가 바뀌는 그룹</p>
                <ul className="mt-1 space-y-0.5 text-slate-700">{result.updated.map(row)}</ul>
              </div>
            )}
            {!!result?.errors.length && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2">
                <p className="font-bold text-[#B01E23]">확인이 필요한 행 {result.errors.length}건</p>
                <ul className="mt-1 space-y-0.5 text-[11px] text-red-900">
                  {result.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {result && changes === 0 && !result.errors.length && <p className="text-slate-600">바뀌는 내용이 없습니다.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setResult(null)} disabled={applying}>
              취소
            </Button>
            <Button type="button" onClick={apply} disabled={applying || changes === 0} className="gap-1.5 font-bold">
              {applying && <Loader2 className="h-4 w-4 animate-spin" />}
              {applying ? '등록 중…' : '등록'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
