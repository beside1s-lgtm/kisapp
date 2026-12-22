'use client';

import { useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchableUserSelect } from '@/components/settings-modal';
import { useToast } from '@/hooks/use-toast';
import { saveOrgStructure } from '@/lib/services/settingsService';
import type { OrgStructure, UserProfile } from '@/lib/types';

const lc = (e?: string | null) => (e || '').trim().toLowerCase();

interface Props {
  currentOrg: Partial<OrgStructure> | null;
  faculty: UserProfile[];
  canEdit: boolean;
}

/** 귀임 교원 명단 — 시스템 설정 > 조직도 > 부서 관리의 [귀임] 체크와 같은 데이터(orgStructure.returningTeacherEmails) */
export function ReturningTeachersSection({ currentOrg, faculty, canEdit }: Props) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const emails = useMemo(() => (currentOrg?.returningTeacherEmails || []).map(lc).filter(Boolean), [currentOrg]);

  const deptOf = (email: string) => {
    const names = (currentOrg?.departments || [])
      .filter((d) => lc(d.headEmail) === email || (d.memberEmails || []).some((m) => lc(m) === email))
      .map((d) => (lc(d.headEmail) === email ? `${d.name}(부장)` : d.name));
    return names.join(', ');
  };
  const userOf = (email: string) => faculty.find((u) => lc(u.email) === email);

  const save = async (next: string[], message: string) => {
    setBusy(true);
    const res = await saveOrgStructure({ returningTeacherEmails: Array.from(new Set(next)) });
    setBusy(false);
    if (res.success) toast({ title: message });
    else toast({ variant: 'destructive', title: '저장 실패', description: res.error });
  };

  const candidates = faculty
    .filter((u) => u.email && !emails.includes(lc(u.email)))
    .map((u) => ({ name: u.name || u.email, email: lc(u.email) }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-slate-600 flex-1 min-w-[200px] break-keep">
          올해 학교를 떠나는 교원입니다. 차년도 학급·담임과 조직도 초안의 교원 목록에서 빠집니다. 시스템 설정 &gt; 조직도 &gt; 부서 관리의 [귀임] 체크와 같은 명단입니다.
        </p>
        {canEdit && (
          <div className="w-60 shrink-0">
            <SearchableUserSelect
              users={candidates}
              onSelect={(em) => em && save([...emails, lc(em)], `${userOf(lc(em))?.name || em} 선생님을 귀임 교원 명단에 추가했습니다.`)}
              clearOnSelect
              placeholder="+ 귀임 교원 추가"
              triggerClassName="h-9 w-full text-xs bg-white"
            />
          </div>
        )}
        {busy && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
      </div>

      {emails.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">지정된 귀임 교원이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-slate-100 text-xs text-slate-700">
              <tr>
                <th className="px-3 py-2 text-left w-10">#</th>
                <th className="px-3 py-2 text-left">이름</th>
                <th className="px-3 py-2 text-left">직책</th>
                <th className="px-3 py-2 text-left">이메일</th>
                <th className="px-3 py-2 text-left">소속 부서</th>
                {canEdit && <th className="px-3 py-2 w-16" />}
              </tr>
            </thead>
            <tbody>
              {emails.map((em, i) => {
                const u = userOf(em);
                return (
                  <tr key={em} className="border-t">
                    <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 font-bold whitespace-nowrap">{u?.name || '(계정 없음)'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{u?.role || '-'}</td>
                    <td className="px-3 py-2 text-slate-600">{em}</td>
                    <td className="px-3 py-2 text-slate-600 break-keep">{deptOf(em) || '-'}</td>
                    {canEdit && (
                      <td className="px-2 py-1 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 px-2 text-xs text-destructive"
                          disabled={busy}
                          onClick={() => save(emails.filter((x) => x !== em), `${u?.name || em} 선생님을 귀임 교원 명단에서 뺐습니다.`)}
                        >
                          <X className="w-3.5 h-3.5 mr-0.5" />해제
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
