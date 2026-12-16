'use client';

import { useMemo, useState } from 'react';
import { BellRing, ClipboardCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { notifyEvaluationRequest, type KsSender } from '@/lib/korean-school/notify';
import { sortClasses } from '@/lib/korean-school/rules';
import type { KoreanSchoolClass, KoreanSchoolEvaluation, KoreanSchoolStudent, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';

type Progress = { students: number; diagnostic: number; final: number; comment: number };

/** 학급별 평가 입력 현황 (진단평가 · 학기말 평가 · 통지표 의견) + 입력 요청 */
export function EvaluationStatusCard({ term, classes, students, evaluations, me }: {
  term: KoreanSchoolTerm;
  classes: KoreanSchoolClass[];
  students: KoreanSchoolStudent[];
  evaluations: KoreanSchoolEvaluation[];
  me: KsSender;
}) {
  const { toast } = useToast();
  const [sending, setSending] = useState<string | null>(null);
  const sorted = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);

  const progress = useMemo(() => {
    const map: Record<string, Progress> = {};
    sorted.forEach((c) => {
      const ids = students.filter((s) => s.status === 'enrolled' && s.classId === c.id).map((s) => s.id);
      const ev = evaluations.find((e) => e.id === c.id);
      map[c.id] = {
        students: ids.length,
        diagnostic: ids.filter((id) => { const d = ev?.diagnostic?.[id]; return !!(d?.score || d?.level); }).length,
        final: ids.filter((id) => Object.values(ev?.final?.[id]?.areas || {}).some(Boolean)).length,
        comment: ids.filter((id) => !!ev?.final?.[id]?.comment?.trim()).length,
      };
    });
    return map;
  }, [sorted, students, evaluations]);

  const request = async (kind: 'diagnostic' | 'final') => {
    const targets = sorted.filter((c) => {
      const p = progress[c.id];
      if (!c.homeroomEmails?.length || !p?.students) return false;
      return kind === 'diagnostic' ? p.diagnostic < p.students : p.final < p.students || p.comment < p.students;
    });
    if (!targets.length) {
      toast({ title: '모든 학급이 입력을 마쳤습니다' });
      return;
    }
    setSending(kind);
    try {
      const what = kind === 'diagnostic' ? '학기 초 진단평가' : '학기 말 평가 결과와 통지표 의견';
      const sent = await notifyEvaluationRequest(targets.map((c) => ({ classId: c.id, className: c.name, emails: c.homeroomEmails })), term.label, what, me);
      toast({ title: sent ? `${targets.length}학급 담임 ${sent}명에게 입력 요청을 보냈습니다` : '보내지 못했습니다', variant: sent ? 'default' : 'destructive' });
    } finally {
      setSending(null);
    }
  };

  const cell = (done: number, total: number) => (
    <span className={`font-bold whitespace-nowrap ${total && done >= total ? 'text-emerald-700' : done ? 'text-amber-800' : 'text-slate-500'}`}>{done}/{total}</span>
  );

  return (
    <SectionCard
      title="평가 입력 현황"
      icon={<ClipboardCheck className="w-4 h-4" />}
      description="담임이 학급 화면의 [평가·통지표] 탭에서 입력합니다. 덜 입력한 학급 담임에게 메신저로 요청할 수 있습니다."
      actions={
        <>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => request('diagnostic')} disabled={!!sending}>
            {sending === 'diagnostic' ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <BellRing className="w-3.5 h-3.5 mr-1" />}진단평가 요청
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => request('final')} disabled={!!sending}>
            {sending === 'final' ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <BellRing className="w-3.5 h-3.5 mr-1" />}학기말 평가·통지표 요청
          </Button>
        </>
      }
    >
      {sorted.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[620px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                <TableHead className="text-xs whitespace-nowrap">담임</TableHead>
                <TableHead className="text-xs whitespace-nowrap">진단평가</TableHead>
                <TableHead className="text-xs whitespace-nowrap">학기말 평가</TableHead>
                <TableHead className="text-xs whitespace-nowrap">통지표 의견</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((c) => {
                const p = progress[c.id];
                return (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs font-bold whitespace-nowrap">{c.name}</TableCell>
                    <TableCell className="text-xs break-keep">{c.homeroomNames?.join(', ') || '-'}</TableCell>
                    <TableCell className="text-xs">{cell(p.diagnostic, p.students)}</TableCell>
                    <TableCell className="text-xs">{cell(p.final, p.students)}</TableCell>
                    <TableCell className="text-xs">{cell(p.comment, p.students)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>학급이 없습니다.</EmptyNote>
      )}
    </SectionCard>
  );
}
