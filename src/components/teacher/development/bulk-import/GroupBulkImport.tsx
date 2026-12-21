'use client';

import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, Upload, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import { createStaffDevGroup, inviteStaffDevMembers } from '@/lib/services/staffDevelopmentService';
import type { StaffDevGroup, StaffDevKind } from '@/lib/types/staffDevelopment';
import { KIND_META, STATUS_META } from '../constants';
import { downloadGroupTemplate, parseGroupExcel, type ParsedGroupRow, type StaffPerson } from './groupExcel';

interface Props {
  kind: StaffDevKind;
  schoolYear: number;
  groups: StaffDevGroup[];
  me: StaffPerson;
}

/** 연수·동아리·연구회 목록 툴바의 [양식] [올리기] 버튼과 올리기 미리보기 */
export function GroupBulkImport({ kind, schoolYear, groups, me }: Props) {
  const meta = KIND_META[kind];
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [rows, setRows] = useState<ParsedGroupRow[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [saving, setSaving] = useState(false);

  const okRows = rows?.filter((r) => r.errors.length === 0) ?? [];
  const errorRows = rows?.filter((r) => r.errors.length > 0) ?? [];

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParsing(true);
    try {
      const users = await getUsersDirectory();
      const staff: StaffPerson[] = users
        .filter((u) => isFacultyMember(u) && u.email && u.role !== '강사')
        .map((u) => ({ email: u.email.toLowerCase(), name: u.name || u.email, dept: (u as any).dept || '' }));
      if (!staff.some((s) => s.email === me.email)) staff.push(me);
      const result = await parseGroupExcel(file, kind, schoolYear, staff, groups);
      if (result.missingTitleColumn) {
        toast({ variant: 'destructive', title: '양식이 맞지 않습니다', description: "첫 시트 첫 줄에 '이름' 열이 있어야 합니다. [양식]으로 받은 파일에 적어 주세요." });
        return;
      }
      if (result.rows.length === 0) {
        toast({ variant: 'destructive', title: '등록할 내용이 없습니다', description: '첫 시트 두 번째 줄부터 한 줄에 하나씩 적어 주세요.' });
        return;
      }
      setFileName(file.name);
      setRows(result.rows);
    } catch (err) {
      console.error('[GroupBulkImport] parse failed', err);
      toast({ variant: 'destructive', title: '파일을 읽지 못했습니다', description: '엑셀(.xlsx) 파일인지 확인해 주세요.' });
    } finally {
      setParsing(false);
    }
  };

  const handleRegister = async () => {
    if (okRows.length === 0) return;
    setSaving(true);
    let created = 0;
    const failed: string[] = [];
    for (const row of okRows) {
      try {
        const leader = row.leader || me;
        const id = await createStaffDevGroup(row.input, leader, me.email);
        created++;
        const invitees = row.members.filter((m) => m.email !== leader.email);
        if (invitees.length > 0) {
          const group = { ...row.input, id, memberEmails: [leader.email], members: [], activities: [] } as unknown as StaffDevGroup;
          await inviteStaffDevMembers(group, invitees, { email: me.email, name: me.name }, meta.label);
        }
      } catch (err) {
        failed.push(`${row.rowNo}행 ${row.input.title}: ${err instanceof Error ? err.message : '저장 실패'}`);
      }
    }
    setSaving(false);
    setRows(null);
    toast({
      variant: failed.length ? 'destructive' : 'default',
      title: `${meta.label} ${created}건을 등록했습니다.`,
      description: failed.length ? `등록하지 못한 줄: ${failed.join(' / ')}` : undefined,
    });
  };

  return (
    <>
      <Button
        variant="outline"
        className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-3"
        onClick={() => downloadGroupTemplate(kind, schoolYear)}
        aria-label={`${meta.label} 일괄 등록 양식 내려받기`}
        title="일괄 등록 양식 내려받기"
      >
        <Download className="h-4 w-4 sm:mr-1.5" />
        <span className="hidden sm:inline">양식</span>
      </Button>
      <Button
        variant="outline"
        className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-3"
        onClick={() => fileRef.current?.click()}
        disabled={parsing}
        aria-label={`${meta.label} 엑셀 일괄 등록`}
        title="엑셀로 일괄 등록"
      >
        {parsing ? <Loader2 className="h-4 w-4 animate-spin sm:mr-1.5" /> : <Upload className="h-4 w-4 sm:mr-1.5" />}
        <span className="hidden sm:inline">올리기</span>
      </Button>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} />

      <Dialog open={!!rows} onOpenChange={(o) => !o && !saving && setRows(null)}>
        <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col">
          <DialogHeader>
            <DialogTitle>{meta.label} 일괄 등록 확인</DialogTitle>
            <DialogDescription className="break-keep">
              {fileName} · {schoolYear}학년도 · 등록 가능 {okRows.length}건
              {errorRows.length > 0 && <span className="font-semibold text-destructive"> · 오류 {errorRows.length}건(등록 안 함)</span>}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1">
            {rows?.map((r) => {
              const bad = r.errors.length > 0;
              return (
                <div key={r.rowNo} className={`rounded-lg border p-3 text-sm ${bad ? 'border-destructive/40 bg-destructive/5' : 'border-slate-200'}`}>
                  <div className="flex items-start gap-2">
                    {bad ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
                    <div className="min-w-0 flex-1">
                      <p className="break-keep font-semibold text-slate-900">
                        <span className="mr-1.5 text-xs font-normal text-slate-500">{r.rowNo}행</span>
                        {r.input.title || '(이름 없음)'}
                      </p>
                      <p className="mt-0.5 break-keep text-xs text-slate-600">
                        {r.input.category} · {STATUS_META[r.input.status].label} · {meta.leaderLabel} {(r.leader || me).name}
                        {(() => {
                          const n = r.members.filter((m) => m.email !== (r.leader || me).email).length;
                          return n > 0 ? ` · 회원 ${n}명` : '';
                        })()}
                        {(r.input.startDate || r.input.endDate) && ` · ${r.input.startDate || ''} ~ ${r.input.endDate || ''}`}
                      </p>
                      {r.errors.map((m) => (
                        <p key={m} className="mt-1 break-keep text-xs font-medium text-destructive">{m}</p>
                      ))}
                      {r.warnings.map((m) => (
                        <p key={m} className="mt-1 flex items-start gap-1 break-keep text-xs text-amber-800">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          {m}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" className="h-11" onClick={() => setRows(null)} disabled={saving}>
              취소
            </Button>
            <Button className="h-11" onClick={handleRegister} disabled={saving || okRows.length === 0}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {okRows.length}건 등록
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
