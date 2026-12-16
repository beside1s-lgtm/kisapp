'use client';

import { useRef, useState } from 'react';
import { CalendarDays, FileCheck2, FileText, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { KS_WEEKDAY_LABELS } from '@/lib/korean-school/constants';
import { formatDateTime, formatYmdKo, formatYmdShort } from '@/lib/korean-school/format';
import { getClassDates } from '@/lib/korean-school/rules';
import { saveKoreanSchoolCurriculumPlan } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolClass, KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { openFileInNewTab } from '@/lib/utils';
import { SectionCard } from '../shared/SectionCard';

const MAX_MB = 50;

/** 운영계획: 담당자가 정한 연간계획·수업일 확인 + 교육과정 운영계획 올리기 */
export function CurriculumPlanTab({ term, cls, me }: { term: KoreanSchoolTerm; cls: KoreanSchoolClass; me: { email: string; name?: string } }) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const dates = getClassDates(term, cls);
  const eventsByDate = new Map(term.events.map((e) => [e.date, e.name]));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      toast({ variant: 'destructive', title: `${MAX_MB}MB가 넘는 파일은 올릴 수 없습니다` });
      return;
    }
    setUploading(true);
    try {
      await saveKoreanSchoolCurriculumPlan(term.id, cls.id, file, me, cls.curriculumPlan);
      toast({ title: '교육과정 운영계획을 올렸습니다', description: '한글학교 담당자 화면에 제출로 표시됩니다.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '올리지 못했습니다', description: err?.message || String(err) });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="교육과정 운영계획"
        icon={<FileCheck2 className="w-4 h-4" />}
        description="연간계획과 아래 수업일을 보고 학급 교육과정 운영계획(한글·PDF·워드 파일)을 올려 주세요. 다시 올리면 새 파일로 바뀝니다."
        actions={
          <>
            <input ref={inputRef} type="file" accept=".hwp,.hwpx,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button size="sm" className="h-9" onClick={() => inputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Upload className="w-4 h-4 mr-1.5" />}{cls.curriculumPlan ? '새 파일로 바꾸기' : '운영계획 올리기'}
            </Button>
          </>
        }
      >
        {cls.curriculumPlan ? (
          <button type="button" onClick={() => openFileInNewTab(cls.curriculumPlan!.url, cls.curriculumPlan!.name)} className="w-full text-left flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-2.5">
            <FileText className="w-5 h-5 text-emerald-700 shrink-0" />
            <span className="min-w-0">
              <span className="block font-bold text-sm text-slate-900 truncate">{cls.curriculumPlan.name}</span>
              <span className="block text-[11px] text-slate-600">{cls.curriculumPlan.uploadedByName || cls.curriculumPlan.uploadedBy} · {formatDateTime(cls.curriculumPlan.uploadedAt)} 제출</span>
            </span>
          </button>
        ) : (
          <p className="text-sm font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-xl p-2.5">아직 제출하지 않았습니다.</p>
        )}
      </SectionCard>

      <SectionCard title="연간계획" icon={<CalendarDays className="w-4 h-4" />} description={`${term.label} · 한글학교 담당자가 정한 일정입니다.`}>
        <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="font-bold text-slate-600">운영 기간</dt>
          <dd>{term.operationStart && term.operationEnd ? `${formatYmdKo(term.operationStart)} ~ ${formatYmdKo(term.operationEnd)}` : '미정'}</dd>
          <dt className="font-bold text-slate-600">수업</dt>
          <dd>매주 {KS_WEEKDAY_LABELS[term.classWeekday ?? 6]}요일 {term.classTime}{cls.room ? ` · ${cls.room}` : ''}</dd>
          <dt className="font-bold text-slate-600">휴업일</dt>
          <dd className="break-keep">{term.holidays.length ? term.holidays.map((h) => `${formatYmdShort(h.date)} ${h.name}`).join(', ') : '없음'}</dd>
          <dt className="font-bold text-slate-600">행사</dt>
          <dd className="break-keep">{term.events.length ? term.events.map((e) => `${formatYmdShort(e.date)} ${e.name}`).join(', ') : '없음'}</dd>
        </dl>
        <div className="space-y-1">
          <div className="text-xs font-bold text-slate-800">우리 반 수업일 {dates.length}일{cls.classDates?.length ? ' (학급 지정)' : ''}</div>
          <div className="flex flex-wrap gap-1">
            {dates.map((d, i) => (
              <span key={d} className={`text-[11px] font-bold rounded-md px-1.5 py-0.5 border whitespace-nowrap ${eventsByDate.has(d) ? 'bg-amber-50 text-amber-900 border-amber-300' : 'bg-white text-slate-800 border-slate-300'}`}>
                {i + 1}회 {formatYmdShort(d)}{eventsByDate.has(d) ? ` ${eventsByDate.get(d)}` : ''}
              </span>
            ))}
            {!dates.length && <span className="text-xs text-slate-600">수업일이 아직 정해지지 않았습니다.</span>}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
