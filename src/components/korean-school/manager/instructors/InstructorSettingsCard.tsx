'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Megaphone, Save, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { KOREAN_SCHOOL_INSTRUCTOR_APPLY_PATH, KOREAN_SCHOOL_INSTRUCTOR_ROLE } from '@/lib/korean-school/constants';
import { formatDateTime, isoToLocalInput, localInputToIso } from '@/lib/korean-school/format';
import { notifyInstructorRecruitment, type KsSender } from '@/lib/korean-school/notify';
import { getWindowState } from '@/lib/korean-school/rules';
import { updateKoreanSchoolTerm } from '@/lib/services/koreanSchoolService';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import type { KoreanSchoolTerm } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { LinkShareBox } from '../../shared/LinkShareBox';
import { SectionCard } from '../../shared/SectionCard';
import { WindowStateBadge } from '../../shared/WindowStateBadge';

/** 강사 모집 설정: 모집 기간 · 안내문 · 신청 링크 · 교직원 메신저 안내 */
export function InstructorSettingsCard({ term, me }: { term: KoreanSchoolTerm; me: KsSender }) {
  const { toast } = useToast();
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [recipients, setRecipients] = useState<string[] | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setOpenAt(isoToLocalInput(term.instructorOpenAt));
    setCloseAt(isoToLocalInput(term.instructorCloseAt));
    setNotice(term.instructorNotice || '');
  }, [term.id, term.instructorOpenAt, term.instructorCloseAt, term.instructorNotice]);

  const state = getWindowState(term.instructorOpenAt, term.instructorCloseAt, Date.now());
  const dirty = useMemo(() => openAt !== isoToLocalInput(term.instructorOpenAt) || closeAt !== isoToLocalInput(term.instructorCloseAt) || notice !== (term.instructorNotice || ''), [openAt, closeAt, notice, term]);

  const save = async () => {
    if (openAt && closeAt && openAt >= closeAt) {
      setError('마감 시각은 시작 시각보다 뒤여야 합니다.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await updateKoreanSchoolTerm(term.id, { instructorOpenAt: localInputToIso(openAt), instructorCloseAt: localInputToIso(closeAt), instructorNotice: notice.trim() });
      toast({ title: '강사 모집 설정을 저장했습니다' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: '저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setSaving(false);
    }
  };

  const prepareSend = async () => {
    try {
      const users = await getUsersDirectory();
      const list = users
        .filter((u) => isFacultyMember(u) && !['강사', '담당', KOREAN_SCHOOL_INSTRUCTOR_ROLE].includes(u.role))
        .map((u) => (u.email || '').trim().toLowerCase())
        .filter((e) => e && e !== me.email.toLowerCase());
      setRecipients(Array.from(new Set(list)));
      setConfirmOpen(true);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '교직원 명단을 불러오지 못했습니다', description: err?.message || String(err) });
    }
  };

  return (
    <SectionCard
      title="강사 모집 설정"
      icon={<Settings2 className="w-4 h-4" />}
      description="모집 기간 안에 강사 희망 교사가 링크로 신청서를 냅니다. 본교 계정이 없는 강사는 신청서에서 시스템 접근 권한을 요청합니다."
      actions={
        <>
          <WindowStateBadge state={state} />
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={prepareSend} disabled={state !== 'open'} title={state !== 'open' ? '모집 기간 중에만 보낼 수 있습니다' : undefined}>
            <Megaphone className="w-3.5 h-3.5 mr-1" />교직원에게 모집 안내
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving || !dirty}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}저장
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="ks-ins-open" className="text-xs font-bold">모집 시작</Label>
          <Input id="ks-ins-open" type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} className="h-9 text-sm" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-ins-close" className="text-xs font-bold">모집 마감</Label>
          <Input id="ks-ins-close" type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className={`h-9 text-sm ${error ? 'border-destructive' : ''}`} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="ks-ins-notice" className="text-xs font-bold">신청 화면 안내문</Label>
        <Textarea id="ks-ins-notice" value={notice} onChange={(e) => setNotice(e.target.value)} rows={3} placeholder="모집 인원, 근무 조건, 강사료, 제출 서류 등을 적어 주세요." className="text-sm" />
      </div>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
      <LinkShareBox path={KOREAN_SCHOOL_INSTRUCTOR_APPLY_PATH} label="강사 신청 링크" />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`교직원 ${recipients?.length || 0}명에게 강사 모집 안내를 보낼까요?`}
        description="KIS 메신저 팝업으로 보내며, [바로가기]를 누르면 강사 신청서가 열립니다. 본교 계정이 없는 분(외부·중등)께는 위 링크를 따로 보내 주세요."
        confirmLabel="보내기"
        onConfirm={async () => {
          const sent = await notifyInstructorRecruitment(recipients || [], term.label, formatDateTime(term.instructorCloseAt), me);
          toast({ title: sent ? `${sent}명에게 보냈습니다` : '보내지 못했습니다', variant: sent ? 'default' : 'destructive' });
        }}
      />
    </SectionCard>
  );
}
