'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Loader2, Pencil, Plus, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  isValidEmail,
  normEmail,
  removeNewTeacherAccount,
  saveNewTeacherAccount,
  saveNewTeachers,
  type NewTeacher,
} from '@/lib/services/yearTransitionStaffService';
import type { UserProfile } from '@/lib/types';

interface Props {
  targetYear: number;
  list: NewTeacher[];
  faculty: UserProfile[];
  /** 시스템 교직원 계정이 바뀐 뒤 교직원 목록 다시 읽기 */
  onAccountsChanged: () => Promise<void>;
  userEmail?: string | null;
  canEdit: boolean;
}

/** 신임 교원 등록 — 현재 학년도 조직도에는 없고, 학년도 전환 후 나타나는 교원 */
export function NewTeachersSection({ targetYear, list, faculty, onAccountsChanged, userEmail, canEdit }: Props) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [role, setRole] = useState('교사');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<{ field: 'name' | 'email'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ email: string; name: string; role: string; invalid?: boolean } | null>(null);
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

  const accountEmails = useMemo(() => new Set(faculty.map((u) => normEmail(u.email))), [faculty]);

  /** 명단 저장 뒤 시스템 교직원 계정을 맞춘다. 실패해도 명단은 남고, 표의 [계정 등록]으로 다시 할 수 있다. */
  const syncAccount = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await onAccountsChanged();
      return true;
    } catch (e: any) {
      console.error('[신임 교원 계정]', e);
      toast({ variant: 'destructive', title: '시스템 계정 처리 실패', description: e?.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const registerAccount = async (t: NewTeacher) => {
    if (await syncAccount(() => saveNewTeacherAccount(targetYear, t))) {
      toast({ description: `${t.name} 선생님을 시스템 교직원 계정에 등록했습니다.` });
    }
  };

  const remove = async (t: NewTeacher) => {
    const ok = window.confirm(
      `${t.name} 신임 교원 등록을 삭제할까요? 초안에 배정된 자리는 그대로 남습니다.\n아직 로그인하지 않은 신임 계정이면 시스템 교직원 계정도 함께 삭제됩니다.`,
    );
    if (!ok) return;
    if (await persist(list.filter((x) => x.email !== t.email))) {
      await syncAccount(() => removeNewTeacherAccount(targetYear, t.email));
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
    if (accountEmails.has(em)) {
      setError({ field: 'email', msg: '이미 현재 교직원 계정으로 있는 이메일입니다. 신임 등록 없이 바로 배정할 수 있습니다.' });
      emailRef.current?.focus();
      return;
    }
    setError(null);
    const teacher: NewTeacher = { name: name.trim(), role: role.trim() || '교사', email: em };
    const ok = await persist([...list, teacher]);
    if (ok) {
      await registerAccount(teacher);
      setName('');
      setEmail('');
      nameRef.current?.focus();
    }
  };

  /** 이름·직책만 고친다. 이메일은 초안 배정과 연결돼 있어 바꾸지 않는다. */
  const saveEdit = async () => {
    if (!edit || busy) return;
    const nextName = edit.name.trim();
    if (!nextName) {
      setEdit({ ...edit, invalid: true });
      return;
    }
    const next = { name: nextName, role: edit.role.trim() || '교사', email: edit.email };
    const ok = await persist(list.map((t) => (t.email === edit.email ? { ...t, ...next } : t)));
    if (ok) {
      setEdit(null);
      if (accountEmails.has(edit.email) && !(await syncAccount(() => saveNewTeacherAccount(targetYear, next)))) return;
      toast({ description: `${nextName} 선생님 정보를 고쳤습니다.` });
    }
  };
  const onEditKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') saveEdit();
    if (e.key === 'Escape') setEdit(null);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600 break-keep">
        새 학년도에 오는 교원을 이름·직책·이메일로 등록합니다. 등록하면 시스템 설정 &gt; 사용자 &gt; 교직원 계정에도 함께 등록됩니다. 현재 학년도 조직도에는 나오지 않고, 차년도 학급·담임과 조직도 초안에서 배정할 수 있으며 학년도 전환 후 조직도에 나타납니다.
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
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-100 text-xs text-slate-700">
              <tr>
                <th className="px-3 py-2 text-left w-10">#</th>
                <th className="px-3 py-2 text-left">이름</th>
                <th className="px-3 py-2 text-left">직책</th>
                <th className="px-3 py-2 text-left">이메일</th>
                <th className="px-3 py-2 text-left whitespace-nowrap">시스템 계정</th>
                {canEdit && <th className="px-3 py-2 w-36" />}
              </tr>
            </thead>
            <tbody>
              {list.map((t, i) => (
                <tr key={t.email} className="border-t">
                  <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                  {edit?.email === t.email ? (
                    <>
                      <td className="px-2 py-1">
                        <Input
                          autoFocus
                          aria-label="이름 수정"
                          aria-invalid={edit.invalid || undefined}
                          value={edit.name}
                          onChange={(e) => setEdit({ ...edit, name: e.target.value, invalid: false })}
                          onKeyDown={onEditKey}
                          className={`h-9 min-w-[90px] ${edit.invalid ? 'border-destructive' : ''}`}
                        />
                        {edit.invalid && <p className="text-xs text-destructive mt-1">이름을 입력하세요.</p>}
                      </td>
                      <td className="px-2 py-1">
                        <Input
                          aria-label="직책 수정"
                          value={edit.role}
                          onChange={(e) => setEdit({ ...edit, role: e.target.value })}
                          onKeyDown={onEditKey}
                          className="h-9 min-w-[80px]"
                        />
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-3 py-2 font-bold whitespace-nowrap">{t.name}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{t.role || '-'}</td>
                    </>
                  )}
                  <td className="px-3 py-2 text-slate-600">{t.email}</td>
                  <td className="px-3 py-1 whitespace-nowrap">
                    {accountEmails.has(t.email) ? (
                      <span className="inline-flex items-center text-xs font-bold text-emerald-700">
                        <Check className="w-3.5 h-3.5 mr-0.5" />등록됨
                      </span>
                    ) : canEdit ? (
                      <Button size="sm" variant="outline" className="h-9 px-2 text-xs" disabled={busy} onClick={() => registerAccount(t)}>
                        <UserPlus className="w-3.5 h-3.5 mr-0.5" />계정 등록
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-500">미등록</span>
                    )}
                  </td>
                  {canEdit && edit?.email === t.email && (
                    <td className="px-2 py-1 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" className="h-9 px-2 text-xs text-primary" disabled={busy} onClick={saveEdit}>
                        {busy ? <Loader2 className="w-3.5 h-3.5 mr-0.5 animate-spin" /> : <Check className="w-3.5 h-3.5 mr-0.5" />}저장
                      </Button>
                      <Button size="sm" variant="ghost" className="h-9 px-2 text-xs" disabled={busy} onClick={() => setEdit(null)}>
                        취소
                      </Button>
                    </td>
                  )}
                  {canEdit && edit?.email !== t.email && (
                    <td className="px-2 py-1 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 px-2 text-xs"
                        disabled={busy}
                        onClick={() => setEdit({ email: t.email, name: t.name, role: t.role || '' })}
                      >
                        <Pencil className="w-3.5 h-3.5 mr-0.5" />수정
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 px-2 text-xs text-destructive"
                        disabled={busy}
                        onClick={() => remove(t)}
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
