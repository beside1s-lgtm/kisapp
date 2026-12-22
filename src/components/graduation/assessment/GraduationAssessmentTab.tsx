'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { AlertTriangle, Award, ClipboardEdit, Lock, ScrollText, Trophy } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { OrgStructure } from '@/lib/types';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { defaultDeadline, normalizeRules } from '@/lib/graduation/assessment/defaultRules';
import { getAssessmentAccess, getCommitteeMembers, grade6Homerooms } from '@/lib/graduation/assessment/permission';
import { computeStudentAssessment, rankResults } from '@/lib/graduation/assessment/scoring';
import type { AssessmentRules, AssessmentYearDoc, AwardDef, SpecialtyAward, StudentAssessmentInput } from '@/lib/graduation/assessment/types';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import {
  onGraduationAssessmentUpdate,
  saveAssessmentMeta,
  saveManyStudentInputs,
  saveAssessmentRules,
  saveStudentAssessmentInput,
  saveAwardList,
  saveAwardsMeta,
  savePerfectAttendance,
  saveSpecialty,
} from '@/lib/services/graduationAssessmentService';
import { AwardsPanel } from './awards/AwardsPanel';
import type { AssessmentRow } from './rowTypes';
import { AssessmentInputPanel } from './AssessmentInputPanel';
import { AssessmentRankingTable } from './AssessmentRankingTable';
import { AssessmentRulesPanel } from './AssessmentRulesPanel';
import { useAssessmentSources, useGrade6VietGroups } from './useAssessmentSources';
import { onGuidanceUntilYearUpdate } from '@/lib/services/busGuidanceService';
import { issuedCountByStudent } from '@/lib/bus-guidance/logic';
import { withScopedDeductions } from '@/lib/graduation/assessment/scoring';
import { isTransferPending } from '@/lib/services/studentTransferService';

type View = 'input' | 'ranking' | 'awards' | 'rules';
const VIEWS: View[] = ['input', 'ranking', 'awards', 'rules'];

/** 졸업 업무 > [졸업사정] — 규정 설정 · 점수 입력 · 자동 계산 · 순위 (졸업사정위원회 위원만) */
export function GraduationAssessmentTab({
  academicYear,
  students,
  orgStructure,
  userEmail,
  isAdmin,
}: {
  academicYear: number;
  students: MasterStudent[];
  orgStructure: Partial<OrgStructure> | null;
  userEmail?: string;
  isAdmin?: boolean;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<AssessmentYearDoc>({});
  const [view, setView] = useState<View>('input');
  const [linkClass, setLinkClass] = useState<string | undefined>();

  // 메신저 [바로가기] 딥링크: ?tab=assessment&view=awards&class=3
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('view') as View | null;
    if (v && VIEWS.includes(v)) setView(v);
    if (q.get('class')) setLinkClass(q.get('class') || undefined);
  }, []);
  const [names, setNames] = useState<Record<string, string>>({});

  const access = useMemo(() => getAssessmentAccess(userEmail, orgStructure, isAdmin), [userEmail, orgStructure, isAdmin]);
  const committee = useMemo(() => getCommitteeMembers(orgStructure), [orgStructure]);

  useEffect(() => {
    if (!access.canView) return;
    return onGraduationAssessmentUpdate(academicYear, setData);
  }, [academicYear, access.canView]);

  // 스쿨버스 지도요청서 → 행동발달 '통학버스 서면경고' 감점에 자동 반영
  const [busNotices, setBusNotices] = useState<Record<string, Record<string, number>>>({});
  const [busNoticeError, setBusNoticeError] = useState(false);
  useEffect(() => {
    if (!access.canView) return;
    setBusNoticeError(false);
    return onGuidanceUntilYearUpdate(academicYear, (list) => setBusNotices(issuedCountByStudent(list)), () => setBusNoticeError(true));
  }, [academicYear, access.canView]);

  // 위원 이름 (users/{email})
  const emailsKey = [...new Set([...committee.map((m) => m.email), data.confirmedBy || ''].filter(Boolean))].join(',');
  useEffect(() => {
    if (!emailsKey) return;
    let alive = true;
    Promise.all(
      emailsKey.split(',').map(async (email) => {
        const snap = await getDoc(doc(db, 'users', email)).catch(() => null);
        return [email, (snap?.exists() && (snap.data().name as string)) || ''] as const;
      })
    ).then((list) => {
      if (alive) setNames(Object.fromEntries(list.filter(([, n]) => n)));
    });
    return () => {
      alive = false;
    };
  }, [emailsKey]);
  const nameOf = useCallback((email: string) => names[email] || email.split('@')[0] || '-', [names]);

  const rules = useMemo(() => normalizeRules(data.rules), [data.rules]);
  const deadline = data.deadline || defaultDeadline(academicYear);
  const today = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD (현지 시각)
  const pastDeadline = today > deadline;

  const classNums = useMemo(
    () => [...new Set(students.map((s) => String(s.classNum || '').trim()).filter(Boolean))].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0)),
    [students]
  );

  const vietGroups = useGrade6VietGroups();
  const sources = useAssessmentSources(students, academicYear, deadline, rules, vietGroups, access.canView);

  const rows: AssessmentRow[] = useMemo(() => {
    const base = students
      .map((s) => {
        const id = s.studentId || s.id || '';
        const input = data.scores?.[id] || {};
        // 봉사 시간을 직접 적지 않았으면 봉사활동 대장의 재학기간 누적 시간을 그대로 쓴다
        const auto = sources.suggestions[id]?.volunteer;
        const volunteerHours = input.volunteerHours ?? (auto?.matched.length ? auto.hours : null);
        const extra = input.volunteerExtraHours ?? null;
        return {
          id,
          student: s,
          classNum: String(s.classNum || '').trim(),
          studentNum: String(s.studentNum || '').trim(),
          input,
          result: computeStudentAssessment(withScopedDeductions({ ...input, volunteerHours }, rules, busNotices[id]), rules),
          volunteerTotal: volunteerHours === null && extra === null ? null : (volunteerHours || 0) + (extra || 0),
          busNotices: busNotices[id] || {},
          gradeRank: 0,
          classRank: 0,
          transferring: isTransferPending(s),
        };
      })
      .filter((r) => r.id);
    // 전출 신청 학생은 졸업일 전 전학 → 시상 순위에서 빼고 차순위가 승계 (규정 제5조 1항 나목 7호)
    const ranked = base.filter((r) => !r.transferring);
    const gradeRanks = rankResults(ranked);
    const classRanks: Record<string, number> = {};
    classNums.forEach((c) => Object.assign(classRanks, rankResults(ranked.filter((r) => r.classNum === c))));
    return base.map((r) => ({ ...r, gradeRank: gradeRanks[r.id] || 0, classRank: classRanks[r.id] || 0 }));
  }, [students, data.scores, rules, classNums, busNotices, sources.suggestions]);

  const applyMany = async (patches: Record<string, Partial<StudentAssessmentInput>>) => {
    try {
      await saveManyStudentInputs(academicYear, patches, userEmail);
      toast({ title: `${Object.keys(patches).length}명에게 시스템 값을 반영했습니다` });
    } catch (err) {
      fail(err);
    }
  };

  const fail = (err: unknown) => {
    console.error('[GraduationAssessmentTab] save failed:', err);
    toast({ variant: 'destructive', title: '저장하지 못했습니다', description: '네트워크 상태를 확인하고 다시 입력해 주세요.' });
  };

  const saveInput = useCallback(
    async (studentId: string, patch: Partial<StudentAssessmentInput>) => {
      try {
        await saveStudentAssessmentInput(academicYear, studentId, patch, userEmail);
      } catch (err) {
        fail(err);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [academicYear, userEmail]
  );

  const handleSaveRules = async (next: AssessmentRules) => {
    try {
      await saveAssessmentRules(academicYear, next, userEmail);
      toast({ title: '배점표를 저장했습니다' });
    } catch (err) {
      fail(err);
    }
  };

  const handleConfirm = async () => {
    try {
      if (!data.rules) await saveAssessmentRules(academicYear, rules, userEmail);
      await saveAssessmentMeta(academicYear, { rulesStatus: 'confirmed', confirmedAt: new Date().toISOString(), confirmedBy: userEmail }, userEmail);
      toast({ title: '규정을 확정했습니다', description: '배점표가 잠겨 11월 순위표까지 그대로 쓰입니다.' });
    } catch (err) {
      fail(err);
    }
  };

  const handleUnlock = async () => {
    try {
      await saveAssessmentMeta(academicYear, { rulesStatus: 'draft' }, userEmail);
      toast({ title: '규정 확정을 풀었습니다', description: '배점표를 고친 뒤 다시 확정해 주세요.' });
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveMeta = async (patch: Pick<AssessmentYearDoc, 'meetingDate' | 'meetingNote' | 'deadline'>) => {
    try {
      await saveAssessmentMeta(academicYear, patch, userEmail);
      toast({ title: '회의 기록과 마감일을 저장했습니다' });
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveAwards = async (next: AwardDef[]) => {
    try {
      await saveAwardList(academicYear, next, userEmail);
      toast({ title: '시상 목록을 저장했습니다' });
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveSpecialty = async (studentId: string, value: SpecialtyAward | null) => {
    try {
      await saveSpecialty(academicYear, studentId, value, userEmail);
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveAttendance = async (studentId: string, on: boolean) => {
    try {
      await savePerfectAttendance(academicYear, studentId, on, userEmail);
    } catch (err) {
      fail(err);
    }
  };

  const handleAwardsConfirmed = async (on: boolean) => {
    try {
      await saveAwardsMeta(
        academicYear,
        on ? { awardsStatus: 'confirmed', awardsConfirmedAt: new Date().toISOString(), awardsConfirmedBy: userEmail } : { awardsStatus: 'draft' },
        userEmail
      );
      toast({ title: on ? '시상을 확정했습니다' : '시상 확정을 풀었습니다' });
    } catch (err) {
      fail(err);
    }
  };

  /** 특기상 미정 반 담임에게 메신저 팝업 (GEMINI.md 16절) — 실패해도 화면 작업은 막지 않는다 */
  const handleRequestSpecialty = async (targetClasses: string[]) => {
    const homerooms = grade6Homerooms(orgStructure).filter((h) => targetClasses.includes(h.classNum) && h.email !== (userEmail || '').toLowerCase());
    if (homerooms.length === 0) {
      toast({ variant: 'destructive', title: '보낼 담임이 없습니다', description: '조직도에 6학년 담임이 등록되어 있는지 확인해 주세요.' });
      return 0;
    }
    try {
      await Promise.all(
        homerooms.map((h) =>
          sendMessengerPopup([h.email], {
            title: `[졸업사정] 6-${h.classNum} 특기상·6년 개근상 입력 요청`,
            body: `${academicYear}학년도 졸업생 특기상 부문(1인 1수상)과 6년 개근상을 정해 주세요. 공로 부문은 전교 임원만 받을 수 있습니다.`,
            link: `/teacher/graduation?tab=assessment&view=awards&class=${h.classNum}`,
            fromEmail: userEmail,
            fromName: userEmail ? nameOf(userEmail) : undefined,
            source: 'graduation_specialty',
          })
        )
      );
      toast({ title: `담임 ${homerooms.length}명에게 입력 요청을 보냈습니다` });
      return homerooms.length;
    } catch (err) {
      console.error('[GraduationAssessmentTab] specialty request failed:', err);
      toast({ variant: 'destructive', title: '입력 요청을 보내지 못했습니다', description: '잠시 후 다시 시도해 주세요.' });
      return 0;
    }
  };

  if (!access.canView) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <p className="text-sm font-bold text-slate-800">졸업사정위원회 위원만 볼 수 있습니다</p>
        <p className="text-xs text-slate-600 break-keep">
          규정상 위원회 내부 협의 결과는 비공개입니다. 위원: 교감(위원장), 교무부장(부위원장), 6학년 부장(간사), 6학년 담임.
        </p>
      </div>
    );
  }

  const views: { key: View; label: string; icon: React.ElementType }[] = [
    { key: 'input', label: '점수 입력', icon: ClipboardEdit },
    { key: 'ranking', label: '순위', icon: Trophy },
    { key: 'awards', label: '시상', icon: Award },
    { key: 'rules', label: '규정·위원회', icon: ScrollText },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {views.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => setView(v.key)}
            className={cn(
              'inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-bold whitespace-nowrap',
              v.key === view ? 'border-primary bg-blue-50 text-primary' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            )}
          >
            <v.icon className="w-4 h-4" /> {v.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-600 whitespace-nowrap">
          {access.roleTitle} · 산정 마감 {deadline}
        </span>
      </div>

      {data.rulesStatus !== 'confirmed' && (
        <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 break-keep">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          아직 위원회에서 규정을 확정하지 않았습니다. 점수는 입력할 수 있지만, 배점표가 바뀌면 점수와 순위도 다시 계산됩니다.
        </p>
      )}
      {pastDeadline && (
        <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#b01e23] break-keep">
          <Lock className="w-4 h-4 shrink-0" />
          산정 마감일({deadline})이 지나 점수 입력이 잠겼습니다. 규정 제6조 2항에 따라 행동발달 감점만 고칠 수 있습니다.
        </p>
      )}

      {busNoticeError && (
        <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-destructive break-keep" role="alert">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          스쿨버스 지도요청서를 불러오지 못했습니다. 지도요청서 감점이 점수와 순위에서 빠져 있을 수 있으니 새로고침해 주세요.
        </p>
      )}

      {sources.volunteerError && (
        <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-destructive break-keep" role="alert">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          봉사활동 기록을 불러오지 못했습니다. 봉사 시간이 점수와 순위에서 빠져 있을 수 있으니 새로고침해 주세요.
        </p>
      )}

      {view === 'input' && (
        <AssessmentInputPanel
          rows={rows}
          classNums={classNums}
          rules={rules}
          access={access}
          pastDeadline={pastDeadline}
          onSave={saveInput}
          sources={sources}
          onApplyMany={applyMany}
        />
      )}
      {view === 'ranking' && <AssessmentRankingTable rows={rows} classNums={classNums} rules={rules} academicYear={academicYear} />}
      {view === 'awards' && (
        <AwardsPanel
          rows={rows}
          classNums={classNums}
          data={data}
          access={access}
          academicYear={academicYear}
          initialClass={linkClass}
          onSaveAwards={handleSaveAwards}
          onSaveSpecialty={handleSaveSpecialty}
          onSaveAttendance={handleSaveAttendance}
          onSetConfirmed={handleAwardsConfirmed}
          onRequestSpecialty={handleRequestSpecialty}
          onDrafted={() => saveAwardsMeta(academicYear, { reportDraftedAt: new Date().toISOString() }, userEmail)}
        />
      )}
      {view === 'rules' && (
        <AssessmentRulesPanel
          data={data}
          rules={rules}
          committee={committee}
          vietGroups={vietGroups}
          nameOf={nameOf}
          canManage={access.canManage}
          defaultDeadline={defaultDeadline(academicYear)}
          onSaveRules={handleSaveRules}
          onSaveMeta={handleSaveMeta}
          onConfirm={handleConfirm}
          onUnlock={handleUnlock}
        />
      )}
    </div>
  );
}
