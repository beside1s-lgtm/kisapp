'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Loader2, Printer, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { defaultMessage, nextRound, validateDraft, type DraftErrors } from '@/lib/bus-guidance/logic';
import { buildDraftForApproval, letterSheet, letterTitle, memoSheet, openPrint, type ApprovalNames } from '@/lib/bus-guidance/printHtml';
import type { BusGuidanceDraft, BusGuidanceRequest } from '@/lib/bus-guidance/types';
import type { Student } from '@/lib/kisbus/types';
import { cancelGuidance, createGuidance, loadGuidanceNames, onStudentGuidanceUpdate, updateGuidance } from '@/lib/services/busGuidanceService';
import { getMasterStudentIndex } from '@/lib/students/masterStudentResolver';
import { resolveMasterStudentId } from '@/lib/students/masterStudentKey';
import { GuidanceForm } from './GuidanceForm';
import { GuidanceHistory } from './GuidanceHistory';

const digits = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '');
const today = () => new Date().toLocaleDateString('sv-SE');

/** 스쿨버스 학생카드 > 차량 안전 탑승 지도요청서 작성·출력 */
export function GuidanceRequestDialog({
  student,
  busNo,
  user,
  isAdmin,
  onClose,
}: {
  student: Student;
  busNo: string;
  user: { email: string; name: string };
  isAdmin: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const base = useMemo(() => {
    const raw = student as Student & { studentNum?: string; masterStudentId?: string };
    return {
      masterStudentId: raw.masterStudentId,
      email: student.studentEmail,
      name: (student.nameKo || student.name || '').trim(),
      grade: digits(student.grade),
      classNum: digits(student.class),
      studentNum: digits(student.number || raw.studentNum),
    };
  }, [student]);

  const [draft, setDraft] = useState<BusGuidanceDraft>(() => {
    const d = today();
    return {
      studentId: '',
      busStudentId: student.id,
      studentName: base.name,
      grade: base.grade,
      classNum: base.classNum,
      studentNum: base.studentNum,
      round: 1,
      busNo,
      incidentStart: d,
      incidentEnd: d,
      place: `통학버스 안${busNo ? ` (차량 번호 ${busNo})` : ''}`,
      details: '',
      message: defaultMessage({ studentName: base.name, grade: base.grade, classNum: base.classNum }),
      issuedOn: d,
      homeroomTeacher: '',
    };
  });
  const [errors, setErrors] = useState<DraftErrors>({});
  const [list, setList] = useState<BusGuidanceRequest[] | null>(null);
  const [names, setNames] = useState<Omit<ApprovalNames, 'author'>>({ deptHead: '', vicePrincipal: '', principal: '' });
  /** 저장된 문서 (있으면 수정 중) */
  const [saved, setSaved] = useState<BusGuidanceRequest | null>(null);
  const [dirty, setDirty] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [confirmCancel, setConfirmCancel] = useState<BusGuidanceRequest | null>(null);

  // 통합 학생 계정에서 한 명으로 정해져야 졸업사정에 바르게 연결된다 (이름만으로 고르지 않음)
  useEffect(() => {
    let alive = true;
    getMasterStudentIndex()
      .then((index) => {
        if (!alive) return;
        const id = resolveMasterStudentId(base, index).id;
        if (id) setDraft((d) => ({ ...d, studentId: id }));
        else setProblem('통합 학생 계정에서 이 학생을 한 명으로 찾지 못해 저장할 수 없습니다. 학생 관리에서 이름·학년·반·번호를 확인해 주세요.');
      })
      .catch(() => alive && setProblem('학생 정보를 확인하지 못했습니다. 창을 닫고 다시 열어 주세요.'));
    loadGuidanceNames(base.grade, base.classNum)
      .then(({ homeroom, ...rest }) => {
        if (!alive) return;
        setNames(rest);
        setDraft((d) => (d.homeroomTeacher ? d : { ...d, homeroomTeacher: homeroom }));
      })
      .catch((err) => console.error('[GuidanceRequestDialog] names:', err));
    return () => {
      alive = false;
    };
  }, [base]);

  const studentId = draft.studentId;
  useEffect(() => {
    if (!studentId) return;
    return onStudentGuidanceUpdate(studentId, setList, () => setProblem('지도요청서를 불러올 권한이 없거나 연결이 끊겼습니다.'));
  }, [studentId]);

  // 새 문서의 차수는 이전 발급 다음 차수로 맞춘다 (직접 고치면 그 값 유지)
  const [roundTouched, setRoundTouched] = useState(false);
  useEffect(() => {
    if (list && !saved && !roundTouched) setDraft((d) => ({ ...d, round: nextRound(list) }));
  }, [list, saved, roundTouched]);

  const change = (patch: Partial<BusGuidanceDraft>) => {
    if (patch.round !== undefined) setRoundTouched(true);
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
    setDirty(true);
  };

  const canManage = (r: BusGuidanceRequest) => isAdmin || r.createdBy === user.email.toLowerCase();

  const save = async () => {
    const found = validateDraft(draft);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`guidance-${first}`)?.focus();
      return;
    }
    setSaving(true);
    setRoundTouched(true); // 저장 직후 발급 이력이 먼저 갱신돼도 방금 저장한 차수가 다음 차수로 바뀌지 않게 한다
    try {
      if (saved) {
        await updateGuidance(saved.id, draft);
      } else {
        const id = await createGuidance(draft, user);
        const now = new Date().toISOString();
        setSaved({ ...draft, id, academicYear: 0, status: 'issued', createdBy: user.email.toLowerCase(), createdByName: user.name, createdAt: now, updatedAt: now });
      }
      setDirty(false);
      toast({ title: '지도요청서를 저장했습니다', description: '이제 출력할 수 있습니다.' });
    } catch (err) {
      console.error('[GuidanceRequestDialog] save failed:', err);
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '권한과 네트워크 상태를 확인해 주세요.' });
    } finally {
      setSaving(false);
    }
  };

  const print = (d: BusGuidanceDraft, withMemo: boolean, author: string) => {
    const origin = window.location.origin;
    const sheets = [letterSheet(d, origin)];
    if (withMemo) sheets.unshift(memoSheet(d, { ...names, author }, origin));
    if (!openPrint(letterTitle(d), sheets)) {
      toast({ variant: 'destructive', title: '인쇄 창이 막혔습니다', description: '브라우저에서 이 사이트의 팝업을 허용해 주세요.' });
    }
  };

  const startApproval = () => {
    try {
      sessionStorage.setItem('pending_doc_draft', JSON.stringify(buildDraftForApproval(draft, window.location.origin)));
      router.push('/new');
    } catch (err) {
      console.error('[GuidanceRequestDialog] draft failed:', err);
      toast({ variant: 'destructive', title: '기안기로 넘기지 못했습니다' });
    }
  };

  const edit = (r: BusGuidanceRequest) => {
    setSaved(r);
    setDraft(r);
    setErrors({});
    setDirty(false);
  };

  const doCancel = async () => {
    if (!confirmCancel) return;
    setSaving(true);
    try {
      await cancelGuidance(confirmCancel.id, user.email);
      if (saved?.id === confirmCancel.id) {
        setSaved(null);
        setRoundTouched(false);
        setDirty(true);
      }
      setConfirmCancel(null);
      toast({ title: '지도요청서 발급을 취소했습니다', description: '졸업사정 감점에서도 빠집니다.' });
    } catch (err) {
      console.error('[GuidanceRequestDialog] cancel failed:', err);
      toast({ variant: 'destructive', title: '취소하지 못했습니다' });
    } finally {
      setSaving(false);
    }
  };

  const ready = !!saved && !dirty;
  const author = saved?.createdByName || user.name;

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-3 p-4 sm:max-w-2xl sm:p-5">
        <DialogHeader className="shrink-0 border-b pb-2 text-left">
          <DialogTitle className="text-lg font-bold">차량 안전 탑승 지도요청서</DialogTitle>
          <DialogDescription className="text-xs text-slate-600">
            {base.grade}학년 {base.classNum}반 {base.studentNum && `${base.studentNum}번 `}
            {base.name} {saved ? `· ${saved.round}차 문서 수정 중` : '· 새 문서'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
          {problem && (
            <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-destructive break-keep" role="alert">{problem}</p>
          )}
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">발급 이력</h3>
            {confirmCancel && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5" role="alert">
                <p className="min-w-0 flex-1 text-xs font-semibold text-slate-900 break-keep">
                  {confirmCancel.round}차 지도요청서 발급을 취소할까요? 되돌릴 수 없고, 졸업사정 감점에서도 빠집니다.
                </p>
                <Button type="button" variant="outline" className="h-11" disabled={saving} onClick={() => setConfirmCancel(null)}>그대로 두기</Button>
                <Button type="button" variant="destructive" className="h-11" disabled={saving} onClick={doCancel}>
                  {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} 발급 취소하기
                </Button>
              </div>
            )}
            {list ? (
              <GuidanceHistory list={list} canManage={canManage} onPrint={(r) => print(r, true, r.createdByName)} onEdit={edit} onCancel={setConfirmCancel} />
            ) : (
              !problem && <p className="text-xs text-slate-600">불러오는 중입니다…</p>
            )}
          </section>
          <GuidanceForm draft={draft} errors={errors} onChange={change} />
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-slate-800 break-keep">
            저장하면 바로 발급한 것으로 셉니다. 졸업사정 배점표에서 정한 감점 반영 기간(기본: 6학년)에 발급한 것은 「통학버스 서면경고」 횟수에 자동으로 더해져 감점됩니다. 잘못 저장했으면 [발급 취소]를 눌러 주세요.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t pt-3">
          <Button type="button" variant="ghost" className="h-11" disabled={saving} onClick={onClose}>닫기</Button>
          {ready && (
            <>
              <Button type="button" variant="outline" className="h-11" onClick={startApproval}>
                <FileText className="mr-1.5 h-4 w-4" /> 시스템 기안
              </Button>
              <Button type="button" variant="outline" className="h-11" onClick={() => print(draft, false, author)}>
                <Printer className="mr-1.5 h-4 w-4" /> 지도요청서만
              </Button>
              <Button type="button" className="h-11" onClick={() => print(draft, true, author)}>
                <Printer className="mr-1.5 h-4 w-4" /> 결재용 출력
              </Button>
            </>
          )}
          {!ready && (
            <Button type="button" className="h-11" disabled={saving || !studentId || !list} onClick={save}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              {saved ? '수정 저장' : '저장하고 발급'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
