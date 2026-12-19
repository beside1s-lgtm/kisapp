'use client';

import { useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { isValidEmail, normEmail, saveNewTeachers, type NewTeacher } from '@/lib/services/yearTransitionStaffService';
import type { UserProfile } from '@/lib/types';

interface Props {
  targetYear: number;
  list: NewTeacher[];
  faculty: UserProfile[];
  userEmail?: string | null;
  canEdit: boolean;
}

/** 신임 교원 등록 — 현재 학년도 조직도에는 없고, 학년도 전환 후 나타나는 교원 */
export function NewTeachersSection({ targetYear, list, faculty, userEmail, canEdit }: Props) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [role, setRole] = useState('교사');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<{ field: 'name' | 'email'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const persist = async (next: NewTeacher[]) => {
    setBusy(true);
    try {
      await saveNewTeachers(targetYear, next, userEmail);
      return true;
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const em = normEmail(email);
    if (!name.trim()) {
      setError({ field: 'name', msg: '이름을 입력하세요.' });
      nameRef.current?.focus();
      return;
    }
    if (!isValidEmail(em)) {
      setError({ field: 'email', msg: '이메일 형식이 올바르지 않습니다. 예: hong@kshcm.net' });
      emailRef.current?.focus();
      return;
    }
    if (list.some((t) => t.email === em)) {
      setError({ field: 'email', msg: '이미 신임 교원으로 등록된 이메일입니다.' });
      emailRef.current?.focus();
      return;
    }
    if (faculty.some((u) => normEmail(u.email) === em)) {
      setError({ field: 'email', msg: '이미 현재 교직원 계정으로 있는 이메일입니다. 신임 등록 없이 바로 배정할 수 있습니다.' });
      emailRef.current?.focus();
      return;
    }
    setError(null);
    const ok = await persist([...list, { name: name.trim(), role: role.trim() || '교사', email: em }]);
    if (ok) {
      setName('');
      setEmail('');
      nameRef.current?.focus();
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600 break-keep">
        새 학년도에 오는 교원을 이름·직책·이메일로 등록합니다. 현재 학년도 조직도에는 나오지 않고, 차년도 학급·담임과 조직도 초안에서 배정할 수 있으며 학년도 전환 후 조직도에 나타납니다.
      </p>

      {canEdit && (
        <div className="rounded-lg border bg-slate-50 p-3">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px_1.4fr_auto] gap-2 items-start">
            <div>
              <label htmlFor="nt-name" className="text-xs font-bold text-slate-700">
                이름 <span className="text-destructive" aria-label="필수">*</span>
              </label>
              <Input
                id="nt-name"
                ref={nameRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`h-10 bg-white ${error?.field === 'name' ? 'border-destructive' : ''}`}
                onKeyDown={(e) => e.key === 'Enter' && add()}
              />
              {error?.field === 'name' && <p className="text-xs text-destructive mt-1">{error.msg}</p>}
            </div>
            <div>
              <label htmlFor="nt-role" className="text-xs font-bold text-slate-700">직책</label>
              <Input id="nt-role" value={role} onChange={(e) => setRole(e.target.value)} className="h-10 bg-white" onKeyDown={(e) => e.key === 'Enter' && add()} />
            </div>
            <div>
              <label htmlFor="nt-email" className="text-xs font-bold text-slate-700">
                이메일 <span className="text-destructive" aria-label="필수">*</span>
              </label>
              <Input
                id="nt-email"
                ref={emailRef}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`h-10 bg-white ${error?.field === 'email' ? 'border-destructive' : ''}`}
                onKeyDown={(e) => e.key === 'Enter' && add()}
              />
              {error?.field === 'email' && <p className="text-xs text-destructive mt-1 break-keep">{error.msg}</p>}
            </div>
            <Button className="h-10 sm:mt-[18px]" onClick={add} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Plus className="w-4 h-4 mr-1" />}등록
            </Button>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">등록된 신임 교원이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-slate-100 text-xs text-slate-700">
              <tr>
                <th className="px-3 py-2 text-left w-10">#</th>
                <th className="px-3 py-2 text-left">이름</th>
                <th className="px-3 py-2 text-left">직책</th>
                <th className="px-3 py-2 text-left">이메일</th>
                {canEdit && <th className="px-3 py-2 w-16" />}
              </tr>
            </thead>
            <tbody>
              {list.map((t, i) => (
                <tr key={t.email} className="border-t">
                  <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                  <td className="px-3 py-2 font-bold whitespace-nowrap">{t.name}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{t.role || '-'}</td>
                  <td className="px-3 py-2 text-slate-600">{t.email}</td>
                  {canEdit && (
                    <td className="px-2 py-1 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 px-2 text-xs text-destructive"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`${t.name} 신임 교원 등록을 삭제할까요? 초안에 배정된 자리는 그대로 남습니다.`)) {
                            persist(list.filter((x) => x.email !== t.email));
                          }
                        }}
                      >
                        <X className="w-3.5 h-3.5 mr-0.5" />삭제
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
