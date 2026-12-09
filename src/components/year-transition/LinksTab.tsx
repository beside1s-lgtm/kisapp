'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { FacilityLite, RosterRoleLite, YearTransitionDraft } from '@/lib/year-transition/types';

type Props = {
  roster: { exists: boolean; roles: RosterRoleLite[]; updatedAt?: string } | null;
  facilities: FacilityLite[] | null;
  homeroom: YearTransitionDraft;
  leaving: Set<string>;
  nameOf: (email: string) => string;
  onReload: () => void;
};

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

/** 기존 차년도 준비 기능 연결 (읽기 전용): 인수인계 업무분장표, 설정 시설·학급 차년도 매핑 */
export function LinksTab({ roster, facilities, homeroom, leaving, nameOf, onReload }: Props) {
  const [onlyMissing, setOnlyMissing] = useState(false);

  const facilityRows = useMemo(() => {
    const list = (facilities || []).filter((f) => f.isActive);
    return onlyMissing ? list.filter((f) => !f.nextYearTeacherEmail && !f.nextYearTeacherName) : list;
  }, [facilities, onlyMissing]);

  const teacherCell = (email?: string, name?: string) => {
    if (!email && !name) return <span className="text-rose-700 font-bold">미지정</span>;
    const warn = email && leaving.has(lc(email));
    return (
      <span className={cn('whitespace-nowrap', warn && 'text-amber-800 font-bold')} title={warn ? '올해 떠나는 교원' : email}>
        {email ? nameOf(email) : name}
        {warn && ' (떠남)'}
      </span>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600 break-keep">
          이미 따로 준비하던 차년도 자료를 모아 봅니다. 수정은 각 원래 화면에서 하고 [새로고침]을 누르세요.
        </p>
        <Button variant="outline" size="sm" className="h-9 gap-1 text-xs font-bold shrink-0" onClick={onReload}>
          <RefreshCw className="w-3.5 h-3.5" /> 새로고침
        </Button>
      </div>

      {/* 1. 차년도 업무분장표 */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900">차년도 업무분장표</h3>
          <Link href="/teacher/handover" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline min-h-[32px]">
            인수인계 &gt; 관리자 보기 &gt; 차년도 업무분장표에서 수정 <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
        {!roster ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : !roster.exists || roster.roles.length === 0 ? (
          <p className="px-3 py-4 text-xs text-slate-600">작성된 업무분장표가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm border-collapse">
              <thead className="bg-slate-50 text-xs text-slate-700">
                <tr>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">차년도 업무</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">부서</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">담당자</th>
                </tr>
              </thead>
              <tbody>
                {roster.roles.map((r) => (
                  <tr key={r.id || r.name} className="border-t">
                    <td className="px-3 py-1.5 font-bold break-keep">{r.name || '(업무명 없음)'}</td>
                    <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">{r.dept || '-'}</td>
                    <td className="px-3 py-1.5">{teacherCell(r.assigneeEmail, r.assigneeName)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 2. 시설·학급 차년도 매핑 */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900">시설·학급 차년도 담당</h3>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 min-h-[32px]">
              <input type="checkbox" className="w-4 h-4" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
              미지정만
            </label>
            <span className="text-xs text-slate-600 whitespace-nowrap">수정: 설정 &gt; 조직도 &gt; 시설 및 학급</span>
          </div>
        </div>
        {!facilities ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : facilityRows.length === 0 ? (
          <p className="px-3 py-4 text-xs text-slate-600">{onlyMissing ? '차년도 담당이 비어 있는 시설이 없습니다.' : '등록된 시설이 없습니다.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm border-collapse">
              <thead className="bg-slate-50 text-xs text-slate-700">
                <tr>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">올해 시설</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">올해 담당</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap text-primary">차년도 시설</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap text-primary">차년도 담당</th>
                  <th className="px-3 py-1.5 text-left whitespace-nowrap">담임 초안</th>
                </tr>
              </thead>
              <tbody>
                {facilityRows.map((f) => {
                  // 차년도 학년·반이 비어 있으면 올해와 같은 학급으로 본다
                  const ng = f.nextYearGrade || f.grade;
                  const nc = f.nextYearClassNum || f.classNum;
                  const key = f.category === 'classroom' && ng && nc ? `${ng}-${nc}` : '';
                  const hr = key ? lc(homeroom.homerooms?.[key]) : '';
                  const differs = !!hr && !!f.nextYearTeacherEmail && hr !== f.nextYearTeacherEmail;
                  return (
                    <tr key={f.id} className="border-t">
                      <td className="px-3 py-1.5 font-bold whitespace-nowrap">{f.fullName}</td>
                      <td className="px-3 py-1.5 text-slate-700">{f.teacherEmail || f.teacherName ? teacherCell(f.teacherEmail, f.teacherName) : '-'}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{f.nextYearName || <span className="text-slate-500">(같음)</span>}</td>
                      <td className="px-3 py-1.5">{teacherCell(f.nextYearTeacherEmail, f.nextYearTeacherName)}</td>
                      <td className={cn('px-3 py-1.5 whitespace-nowrap', differs ? 'text-amber-800 font-bold' : 'text-slate-600')}>
                        {key ? (hr ? `${nameOf(hr)}${differs ? ' (다름)' : ''}` : '미배정') : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
