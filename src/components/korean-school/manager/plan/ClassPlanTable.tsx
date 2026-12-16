'use client';

import { useMemo, useState } from 'react';
import { BellRing, CalendarDays, ClipboardList, FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/korean-school/format';
import { notifyPlanUploadRequest, type KsSender } from '@/lib/korean-school/notify';
import { generateTermClassDates, getClassDates, sortClasses } from '@/lib/korean-school/rules';
import type { KoreanSchoolClass, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { openFileInNewTab } from '@/lib/utils';
import { EmptyNote, SectionCard } from '../../shared/SectionCard';
import { ClassDatesDialog } from './ClassDatesDialog';

/** 학급별 수업일 · 교육과정 운영계획 제출 현황 */
export function ClassPlanTable({ term, classes, me }: { term: KoreanSchoolTerm; classes: KoreanSchoolClass[]; me: KsSender }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<KoreanSchoolClass | null>(null);
  const [sending, setSending] = useState(false);
  const sorted = useMemo(() => sortClasses(classes, term.courses), [classes, term.courses]);
  const defaultCount = useMemo(() => generateTermClassDates(term).length, [term]);
  const missing = sorted.filter((c) => !c.curriculumPlan && c.homeroomEmails?.length);

  const requestPlans = async () => {
    setSending(true);
    try {
      const sent = await notifyPlanUploadRequest(missing.map((c) => ({ classId: c.id, className: c.name, emails: c.homeroomEmails })), term.label, me);
      toast({ title: sent ? `담임 ${sent}명에게 제출 요청을 보냈습니다` : '보내지 못했습니다', variant: sent ? 'default' : 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <SectionCard
      title="학급별 수업일 · 운영계획"
      icon={<ClipboardList className="w-4 h-4" />}
      description={`학기 기본 수업일은 ${defaultCount}일입니다. 담임은 연간계획과 수업일을 보고 교육과정 운영계획을 올립니다.`}
      actions={
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={requestPlans} disabled={sending || !missing.length}>
          {sending ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <BellRing className="w-3.5 h-3.5 mr-1" />}미제출 {missing.length}학급에 제출 요청
        </Button>
      }
    >
      {sorted.length ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow className="bg-slate-100">
                <TableHead className="text-xs whitespace-nowrap">학급</TableHead>
                <TableHead className="text-xs whitespace-nowrap">담임</TableHead>
                <TableHead className="text-xs whitespace-nowrap">수업일</TableHead>
                <TableHead className="text-xs whitespace-nowrap">교육과정 운영계획</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((c) => {
                const custom = !!c.classDates?.length;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs font-bold whitespace-nowrap">{c.name}</TableCell>
                    <TableCell className="text-xs break-keep">{c.homeroomNames?.join(', ') || <span className="text-destructive font-bold">미배정</span>}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setEditing(c)}>
                        <CalendarDays className="w-3 h-3 mr-1" />{getClassDates(term, c).length}일{custom ? ' (학급 지정)' : ' (기본)'}
                      </Button>
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.curriculumPlan ? (
                        <button type="button" className="inline-flex items-center gap-1 text-primary font-bold underline text-left break-all" onClick={() => openFileInNewTab(c.curriculumPlan!.url, c.curriculumPlan!.name)}>
                          <FileText className="w-3.5 h-3.5 shrink-0" />{c.curriculumPlan.name}
                          <span className="text-[11px] font-normal text-slate-600 no-underline whitespace-nowrap">({formatDateTime(c.curriculumPlan.uploadedAt)})</span>
                        </button>
                      ) : (
                        <span className="text-slate-500 font-bold">미제출</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyNote>학급이 없습니다. [반 편성] 탭에서 학급을 먼저 만들어 주세요.</EmptyNote>
      )}
      <ClassDatesDialog term={term} cls={editing} open={!!editing} onOpenChange={(v) => !v && setEditing(null)} />
    </SectionCard>
  );
}
