'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Save, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { KOREAN_SCHOOL_APPLY_PATH, ksGradeLabel } from '@/lib/korean-school/constants';
import { isoToLocalInput, localInputToIso } from '@/lib/korean-school/format';
import { getWindowState } from '@/lib/korean-school/rules';
import { updateKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import type { KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ChipListEditor } from '../../shared/ChipListEditor';
import { LinkShareBox } from '../../shared/LinkShareBox';
import { SectionCard } from '../../shared/SectionCard';
import { WindowStateBadge } from '../../shared/WindowStateBadge';

/** 수강 신청 설정: 신청 기간 · 강좌 · 학년 · 안내문 · 신청 링크 */
export function ApplySettingsCard({ term }: { term: KoreanSchoolTerm }) {
  const { toast } = useToast();
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [courses, setCourses] = useState<string[]>([]);
  const [grades, setGrades] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // 다른 사람이 학기 설정을 바꿨을 때만 입력값을 다시 불러온다 (스냅샷마다 배열이 새로 만들어지므로 값으로 비교)
  const sourceKey = JSON.stringify([term.id, term.applyOpenAt, term.applyCloseAt, term.courses, term.grades, term.applyNotice]);
  useEffect(() => {
    setOpenAt(isoToLocalInput(term.applyOpenAt));
    setCloseAt(isoToLocalInput(term.applyCloseAt));
    setCourses(term.courses);
    setGrades(term.grades);
    setNotice(term.applyNotice || '');
    setError('');
  }, [sourceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const state = getWindowState(term.applyOpenAt, term.applyCloseAt, Date.now());
  const dirty = useMemo(() =>
    openAt !== isoToLocalInput(term.applyOpenAt)
    || closeAt !== isoToLocalInput(term.applyCloseAt)
    || courses.join('|') !== term.courses.join('|')
    || grades.join('|') !== term.grades.join('|')
    || notice !== (term.applyNotice || ''),
  [openAt, closeAt, courses, grades, notice, term]);

  const save = async () => {
    if (openAt && closeAt && openAt >= closeAt) {
      setError('마감 시각은 시작 시각보다 뒤여야 합니다.');
      return;
    }
    if (!courses.length || !grades.length) {
      setError('강좌와 학년을 1개 이상 입력해 주세요.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await updateKoreanSchoolTerm(term.id, {
        applyOpenAt: localInputToIso(openAt),
        applyCloseAt: localInputToIso(closeAt),
        courses,
        grades,
        applyNotice: notice.trim(),
      });
      toast({ title: '수강 신청 설정을 저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="수강 신청 설정"
      icon={<Settings2 className="w-4 h-4" />}
      description="신청 기간 안에만 학부모가 링크로 신청할 수 있습니다. 기간 판정은 서버 시각 기준입니다."
      actions={
        <>
          <WindowStateBadge state={state} />
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving || !dirty}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}저장
          </Button>
        </>
      }
    >
      {!term.active && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 break-keep">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          이 학기는 운영 학기가 아닙니다. 신청 링크는 운영 학기로만 접수되므로 위에서 [운영 학기로 지정]을 눌러 주세요.
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="ks-apply-open" className="text-xs font-bold">신청 시작</Label>
          <Input id="ks-apply-open" type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} className="h-9 text-sm" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-apply-close" className="text-xs font-bold">신청 마감</Label>
          <Input id="ks-apply-close" type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)}
            className={`h-9 text-sm ${error.includes('마감') ? 'border-destructive' : ''}`} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">신청 강좌</Label>
          <ChipListEditor values={courses} onChange={setCourses} placeholder="예: 한글반, 역사반" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">신청 학년</Label>
          <ChipListEditor values={grades} onChange={setGrades} placeholder="예: K, 1, 2 … (쉼표로 여러 개)" format={ksGradeLabel} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="ks-apply-notice" className="text-xs font-bold">신청 화면 안내문</Label>
        <Textarea id="ks-apply-notice" value={notice} onChange={(e) => setNotice(e.target.value)} rows={4}
          placeholder="수업 일정, 수업료, 준비물, 문의처 등 학부모에게 보여 줄 안내를 적어 주세요." className="text-sm" />
      </div>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
      <LinkShareBox path={KOREAN_SCHOOL_APPLY_PATH} label="학부모 수강 신청 링크" />
    </SectionCard>
  );
}
