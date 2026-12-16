'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KS_AFFILIATION_LABELS } from '@/lib/korean-school/constants';
import { formatDateTime } from '@/lib/korean-school/format';
import { KS_QUALIFICATION_LABELS, birthDateText, preferenceLabel } from '@/lib/korean-school/instructorApplication';
import type { KoreanSchoolInstructor } from '@/lib/types/koreanSchool';

/** 강사 신청서 내용 보기 + 지원서 출력 */
export function InstructorDetailDialog({ detail, onClose, onPrint }: { detail: KoreanSchoolInstructor | null; onClose: () => void; onPrint: (ins: KoreanSchoolInstructor) => void }) {
  const row = (label: string, value: React.ReactNode, multiline = false) => (
    <>
      <dt className="font-bold text-slate-600">{label}</dt>
      <dd className={multiline ? 'whitespace-pre-wrap break-keep' : 'break-keep'}>{value || '-'}</dd>
    </>
  );
  const d = detail;
  return (
    <Dialog open={!!d} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{d?.name} 선생님 강사 신청서</DialogTitle>
          <DialogDescription>제출 {formatDateTime(d?.submittedAt)}</DialogDescription>
        </DialogHeader>
        {d && (
          <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-sm">
            {row('영문 이름', d.nameEn)}
            {row('생년월일', birthDateText(d.birthDate))}
            {row('이메일', <span className="break-all">{d.email}</span>)}
            {row('전화번호', d.phone)}
            {row('소속', `${KS_AFFILIATION_LABELS[d.affiliation] || ''} ${d.affiliationDetail || ''}`.trim())}
            {row('자격 요건', d.qualifications ? (d.qualifications.length ? d.qualifications.map((q) => `${KS_QUALIFICATION_LABELS[q.kind]}${q.detail ? ` (${q.detail})` : ''}`).join('\n') : '없음') : '', true)}
            {d.affiliation === 'external' && row('교직 경력', [d.teachingYears ? `총 ${d.teachingYears}년` : '', ...(d.teachingCareer || []).map((c) => `${c.school} ${c.period}`)].filter(Boolean).join('\n'), true)}
            {row('희망', d.preferences?.length ? d.preferences.map((p, i) => `${i + 1}지망 ${preferenceLabel(p)}`).join('\n') : [d.desiredCourse, d.desiredGrades].filter(Boolean).join(' · '), true)}
            {row('한글학교 경력', d.ksHistory?.length ? `총 ${d.ksHistory.length}학기\n${d.ksHistory.map((h) => `${h.year}년 ${h.semester}학기 ${h.grade}`).join('\n')}` : '', true)}
            {d.career && row('경력', d.career, true)}
            {row('지원 동기', d.motivation, true)}
            {row('지도 계획', d.teachingPlan, true)}
            {row('서명', d.signature ? <img src={d.signature} alt={`${d.name} 서명`} className="h-10 object-contain" /> : '')}
            {row('권한 요청', d.needsSystemAccess ? '한글학교 담임 기능 접근 권한 필요' : '없음')}
          </dl>
        )}
        <DialogFooter className="gap-2">
          {d && <Button variant="outline" onClick={() => onPrint(d)}><Printer className="w-4 h-4 mr-1.5" />지원서 출력</Button>}
          <Button onClick={onClose}>닫기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
