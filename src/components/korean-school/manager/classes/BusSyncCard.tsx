'use client';

import { useMemo, useState } from 'react';
import { Bus, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { syncKoreanSchoolStudentsToKisbus, type KsBusSyncResult } from '@/lib/korean-school/busSync';
import { formatDateTime } from '@/lib/korean-school/format';
import { updateKoreanSchoolStudents } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolClass, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { SectionCard } from '../../shared/SectionCard';

/** 스쿨버스 명단 보내기: 학년 앞에 S를 붙여 스쿨버스 학생으로 등록 (토요 노선 좌석 배정용) */
export function BusSyncCard({ term, classes, students }: { term: KoreanSchoolTerm; classes: KoreanSchoolClass[]; students: KoreanSchoolStudent[] }) {
  const { toast } = useToast();
  const [includeAll, setIncludeAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<KsBusSyncResult | null>(null);

  const classesById = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c])), [classes]);
  const assigned = students.filter((s) => s.status === 'enrolled' && s.classId && classesById[s.classId]);
  const targets = assigned.filter((s) => includeAll || s.busUse);
  const synced = targets.filter((s) => s.kisbusStudentId);
  const lastSyncedAt = synced.map((s) => s.kisbusSyncedAt || '').sort().pop();

  const sync = async () => {
    setBusy(true);
    try {
      const result = await syncKoreanSchoolStudentsToKisbus(term.id, targets, classesById);
      const now = new Date().toISOString();
      if (result.links.length) {
        await updateKoreanSchoolStudents(term.id, result.links.map((l) => ({ id: l.studentId, patch: { kisbusStudentId: l.kisbusStudentId, kisbusSyncedAt: now } })));
      }
      setLast(result);
      toast({
        variant: result.failed.length ? 'destructive' : 'default',
        title: `스쿨버스 명단 반영: 새로 등록 ${result.created}명, 갱신 ${result.updated}명`,
        description: result.failed.length ? `실패 ${result.failed.length}명: ${result.failed.map((f) => f.name).join(', ')}` : '스쿨버스 관리자 화면에서 정류장과 좌석을 배정하세요.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '스쿨버스 명단을 보내지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="스쿨버스 명단 보내기"
      icon={<Bus className="w-4 h-4" />}
      description="반에 배정된 학생을 스쿨버스 앱에 'S학년'(예: S3학년 1반)으로 등록합니다. 토요방과후 학생과 같은 토요 노선에서 좌석을 배정합니다. 이미 등록된 학생은 이름·연락처·학년반만 갱신하고 좌석은 그대로 둡니다."
      actions={
        <Button size="sm" className="h-8 text-xs" onClick={sync} disabled={busy || !targets.length || !!term.closedAt}>
          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1" />}{targets.length}명 보내기
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-800">
        <span>대상 <b>{targets.length}</b>명</span>
        <span>등록됨 <b className="text-emerald-700">{synced.length}</b>명</span>
        <span>미등록 <b className={targets.length - synced.length ? 'text-destructive' : ''}>{targets.length - synced.length}</b>명</span>
        {lastSyncedAt && <span className="text-slate-600">마지막 반영 {formatDateTime(lastSyncedAt)}</span>}
      </div>
      {term.closedAt && (
        <p className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 rounded-lg p-2 break-keep">
          종료된 학기라서 스쿨버스 명단에서 뺐습니다. 다시 보내려면 위쪽 [종료 취소]를 먼저 눌러 주세요.
        </p>
      )}
      <label className="flex items-center gap-2 text-xs cursor-pointer">
        <Checkbox checked={includeAll} onCheckedChange={(v) => setIncludeAll(v === true)} />
        버스를 타지 않는 학생도 함께 보내기
      </label>
      {last && last.created > 0 && (
        <p className="text-xs text-slate-700 bg-sky-50 border border-sky-200 rounded-lg p-2 break-keep">
          새로 등록한 {last.created}명은 스쿨버스 관리자 화면의 &apos;신청 검토&apos; 목록에 나타납니다. 신청서의 주소가 희망 정류장으로 들어가 있습니다.
        </p>
      )}
    </SectionCard>
  );
}
