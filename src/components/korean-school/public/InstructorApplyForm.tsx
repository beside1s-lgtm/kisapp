'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, Loader2, Printer, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { KS_AFFILIATION_LABELS } from '@/lib/korean-school/constants';
import { KS_MOTIVATION_MAX, KS_TEACHING_PLAN_MAX, preferenceNeedsSubject } from '@/lib/korean-school/instructorApplication';
import { printInstructorApplications, type KsApplicationPrintContext, type KsApplicationPrintData } from '@/lib/korean-school/instructorPrint';
import type { KsInstructorAffiliation } from '@/lib/types/koreanSchool';
import { TeachingCareerFields, KsHistoryFields } from './instructor-apply/CareerFields';
import { EMPTY_INSTRUCTOR_FORM, INSTRUCTOR_FIELD_ORDER, applyInstructorPrefill, toInstructorPayload, type InstructorField, type InstructorFormState, type SetInstructorField } from './instructor-apply/formState';
import { PreferenceFields } from './instructor-apply/PreferenceFields';
import { PrefillCard } from './instructor-apply/PrefillCard';
import { QualificationFields } from './instructor-apply/QualificationFields';
import { SignatureField, type SignatureFieldRef } from './instructor-apply/SignatureField';
import { PrivacyConsent } from './PrivacyConsent';
import { PublicTermHeader } from './PublicTermHeader';
import { usePublicTerm } from './usePublicTerm';

/**
 * 한글학교 강사 신청서 (공개 링크) — 학교 '교사 지원서·자기소개서' 양식 항목을 받아
 * 제출 후 신청자·담당자 모두 같은 양식으로 출력한다. 서버 검증: src/lib/server/koreanSchoolPublic.ts
 */
export function InstructorApplyForm() {
  const { term, loading, error, reload } = usePublicTerm('/api/korean-school/instructor');
  const [form, setForm] = useState<InstructorFormState>(EMPTY_INSTRUCTOR_FORM);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Partial<Record<InstructorField, string>>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ data: KsApplicationPrintData; ctx: KsApplicationPrintContext } | null>(null);
  const refs = useRef<Partial<Record<InstructorField, HTMLElement | null>>>({});
  const signatureRef = useRef<SignatureFieldRef>(null);
  const [presetSignature, setPresetSignature] = useState('');

  const clearError = (k: string) => { if (k in errors) setErrors((p) => ({ ...p, [k]: undefined })); };
  const set: SetInstructorField = (k, v) => {
    setForm((p) => ({ ...p, [k]: v }));
    clearError(k);
  };
  const focus = (f: InstructorField) => setTimeout(() => (f === 'signature' ? signatureRef.current?.focus() : refs.current[f]?.focus()), 0);

  const submit = async () => {
    setFormError('');
    const next: Partial<Record<InstructorField, string>> = {};
    if (form.name.trim().length < 2) next.name = '이름을 2글자 이상 입력해 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) next.birthDate = '생년월일을 입력해 주세요.';
    if (form.phone.replace(/\D/g, '').length < 8) next.phone = '전화번호를 숫자 8자리 이상 입력해 주세요.';
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(form.email.trim())) next.email = '올바른 이메일 주소를 입력해 주세요.';
    if (!form.affiliation) next.affiliation = '현재 소속을 골라 주세요.';
    if (!form.preferences[0]?.grade) next.preferences = '1지망 학년을 골라 주세요.';
    else if (form.preferences.some((p) => preferenceNeedsSubject(p.grade) && !p.subject)) next.preferences = '4~8학년을 고른 지망은 과목도 골라 주세요.';
    if (form.motivation.trim().length < 10) next.motivation = '지원 동기를 10글자 이상 적어 주세요.';
    if (form.teachingPlan.trim().length < 10) next.teachingPlan = '향후 지도 계획을 10글자 이상 적어 주세요.';
    const signature = signatureRef.current?.getDataUrl() || '';
    if (!signature) next.signature = '서명란에 서명해 주세요.';
    if (!form.privacyAgreed) next.privacyAgreed = '개인정보 수집·이용에 동의해 주세요.';
    setErrors(next);
    const first = INSTRUCTOR_FIELD_ORDER.find((f) => next[f]);
    if (first) { focus(first); return; }
    setSubmitting(true);
    try {
      const payload = toInstructorPayload(form, signature);
      const res = await fetch('/api/korean-school/instructor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, website }) });
      const json = await res.json().catch(() => ({}));
      if (!json.success) {
        if (json.field && INSTRUCTOR_FIELD_ORDER.includes(json.field)) {
          setErrors({ [json.field]: json.error });
          focus(json.field);
        } else {
          setFormError(json.error || '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
        if (json.errorCode === 'CLOSED' || json.errorCode === 'NO_TERM') reload();
        return;
      }
      setDone({
        data: { ...payload, affiliation: payload.affiliation as KsInstructorAffiliation, qualifications: payload.qualifications as KsApplicationPrintData['qualifications'], submittedAt: new Date().toISOString() },
        ctx: { termLabel: json.termLabel || term?.label || '', workPeriod: term?.workPeriod || '', courses: term?.courses || [] },
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setFormError('인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="bg-white border border-emerald-300 rounded-2xl p-6 text-center space-y-3">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
        <h2 className="text-lg font-black text-slate-900">강사 신청이 접수되었습니다</h2>
        <p className="text-sm text-slate-700 break-keep">{done.ctx.termLabel} · <b>{done.data.name}</b> 선생님</p>
        <p className="text-xs text-slate-600 break-keep">선발 결과는 한글학교 담당자가 알려 드립니다. 같은 이메일로 다시 제출하면 신청 내용이 바뀝니다.</p>
        <Button className="h-11" onClick={() => { if (!printInstructorApplications([done.data], done.ctx)) setFormError('팝업이 막혀 있습니다. 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.'); }}>
          <Printer className="w-4 h-4 mr-1.5" />지원서 출력 (PDF 저장)
        </Button>
        {formError && <p className="text-xs font-bold text-destructive" role="alert">{formError}</p>}
      </div>
    );
  }

  const open = term?.state === 'open';
  const req = <span className="text-destructive ml-0.5" aria-label="필수">*</span>;
  const err = (f: InstructorField) => errors[f] && <p className="text-xs font-bold text-destructive mt-1" role="alert">{errors[f]}</p>;
  const inputCls = (f: InstructorField) => `mt-1 h-11 ${errors[f] ? 'border-destructive' : ''}`;
  const section = (title: string) => <h2 className="text-base font-black text-slate-900 border-b border-slate-200 pb-1.5 pt-2">{title}</h2>;
  const inSchool = form.affiliation === 'elementary' || form.affiliation === 'secondary';

  return (
    <>
      <PublicTermHeader term={term} loading={loading} error={error} reload={reload} what="강사 모집" />
      {open && term && (
        <form className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] w-px h-px opacity-0" />
          {term.workPeriod && <p className="text-sm text-slate-800 bg-slate-50 rounded-xl p-3 break-keep"><b>근무 기간</b> {term.workPeriod}</p>}

          <PrefillCard onLoaded={(p) => {
            setForm((prev) => applyInstructorPrefill(prev, p, term.grades, term.courses));
            setErrors({});
            setPresetSignature(p.previous?.data.signature || p.profile.signature || '');
          }} />

          {section('개인 정보')}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ks-ins-name" className="text-sm font-bold">이름 (한글){req}</Label>
              <Input id="ks-ins-name" ref={(el) => { refs.current.name = el; }} value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" className={inputCls('name')} aria-invalid={!!errors.name} />
              {err('name')}
            </div>
            <div>
              <Label htmlFor="ks-ins-name-en" className="text-sm font-bold">이름 (영문)</Label>
              <Input id="ks-ins-name-en" value={form.nameEn} onChange={(e) => set('nameEn', e.target.value)} placeholder="예: Hong Gildong" className="mt-1 h-11" />
            </div>
            <div>
              <Label htmlFor="ks-ins-birth" className="text-sm font-bold">생년월일{req}</Label>
              <Input id="ks-ins-birth" ref={(el) => { refs.current.birthDate = el; }} type="date" value={form.birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('birthDate', e.target.value)} className={inputCls('birthDate')} aria-invalid={!!errors.birthDate} />
              {err('birthDate')}
            </div>
            <div>
              <Label htmlFor="ks-ins-phone" className="text-sm font-bold">휴대전화{req}</Label>
              <Input id="ks-ins-phone" ref={(el) => { refs.current.phone = el; }} type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" className={inputCls('phone')} aria-invalid={!!errors.phone} />
              {err('phone')}
            </div>
          </div>
          <div>
            <Label htmlFor="ks-ins-email" className="text-sm font-bold">이메일{req}</Label>
            <Input id="ks-ins-email" ref={(el) => { refs.current.email = el; }} type="email" inputMode="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" className={inputCls('email')} aria-invalid={!!errors.email} aria-describedby="ks-ins-email-help" />
            <p id="ks-ins-email-help" className="text-xs text-slate-600 mt-1 break-keep">학교 계정(@kshcm.net)이 있으면 그 주소를 적어 주세요. 선발되면 이 계정으로 한글학교 담임 화면에 로그인합니다.</p>
            {err('email')}
          </div>
          <QualificationFields value={form.qualifications} onChange={(v) => set('qualifications', v)} />

          {section('소속')}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-sm font-bold">현재 소속{req}</Label>
              <Select value={form.affiliation} onValueChange={(v) => set('affiliation', v as KsInstructorAffiliation)}>
                <SelectTrigger ref={(el) => { refs.current.affiliation = el; }} className={inputCls('affiliation')} aria-label="현재 소속" aria-invalid={!!errors.affiliation}><SelectValue placeholder="선택" /></SelectTrigger>
                <SelectContent>{(Object.keys(KS_AFFILIATION_LABELS) as KsInstructorAffiliation[]).map((a) => <SelectItem key={a} value={a}>{KS_AFFILIATION_LABELS[a]}</SelectItem>)}</SelectContent>
              </Select>
              {err('affiliation')}
            </div>
            <div>
              <Label htmlFor="ks-ins-aff" className="text-sm font-bold">{inSchool ? '현재 직무 (직위)' : '현재 직업'}</Label>
              <Input id="ks-ins-aff" value={form.affiliationDetail} onChange={(e) => set('affiliationDetail', e.target.value)} placeholder={inSchool ? '예: 초등학교 교사, 3학년 담임' : '예: 학원 강사, 주부'} className="mt-1 h-11" />
            </div>
          </div>
          {form.affiliation === 'external' && (
            <TeachingCareerFields years={form.teachingYears} onYears={(v) => set('teachingYears', v)} rows={form.teachingCareer} onRows={(v) => set('teachingCareer', v)} />
          )}
          {(form.affiliation === 'secondary' || form.affiliation === 'external') && (
            <label className="flex items-start gap-2 cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 p-3">
              <Checkbox checked={form.needsSystemAccess} onCheckedChange={(v) => set('needsSystemAccess', v === true)} className="mt-0.5" />
              <span className="space-y-0.5">
                <span className="block text-sm font-bold text-slate-900">KIS 통합포털 접근 권한이 필요합니다 (한글학교 담임 기능만)</span>
                <span className="block text-xs text-slate-700 break-keep">유초등 교직원 계정이 없는 분이 선택합니다. 선발되면 한글학교 출석부·학급 관리 화면만 쓸 수 있는 권한을 드립니다.</span>
              </span>
            </label>
          )}

          {section('한글학교 지원 내용')}
          <PreferenceFields ref={(el) => { refs.current.preferences = el; }} value={form.preferences} onChange={(v) => set('preferences', v)} grades={term.grades} courses={term.courses} error={errors.preferences} />
          <KsHistoryFields rows={form.ksHistory} onRows={(v) => set('ksHistory', v)} />

          {section('자기소개서')}
          <div>
            <Label htmlFor="ks-ins-motivation" className="text-sm font-bold">1. 지원 동기{req}</Label>
            <Textarea id="ks-ins-motivation" ref={(el) => { refs.current.motivation = el; }} value={form.motivation} onChange={(e) => set('motivation', e.target.value)} rows={6} maxLength={KS_MOTIVATION_MAX} className={`mt-1 ${errors.motivation ? 'border-destructive' : ''}`} aria-invalid={!!errors.motivation} />
            <p className="text-xs text-slate-600 text-right mt-0.5">{form.motivation.length} / {KS_MOTIVATION_MAX}자</p>
            {err('motivation')}
          </div>
          <div>
            <Label htmlFor="ks-ins-plan" className="text-sm font-bold">2. 향후 지도 계획{req}</Label>
            <Textarea id="ks-ins-plan" ref={(el) => { refs.current.teachingPlan = el; }} value={form.teachingPlan} onChange={(e) => set('teachingPlan', e.target.value)} rows={8} maxLength={KS_TEACHING_PLAN_MAX} placeholder="교육과정 재구성, 주별 운영 계획, 차시별 수업 방법, 평가 계획, 특색 활동 등" className={`mt-1 ${errors.teachingPlan ? 'border-destructive' : ''}`} aria-invalid={!!errors.teachingPlan} />
            <p className="text-xs text-slate-600 text-right mt-0.5">{form.teachingPlan.length} / {KS_TEACHING_PLAN_MAX}자</p>
            {err('teachingPlan')}
          </div>

          <SignatureField ref={signatureRef} preset={presetSignature} error={errors.signature} onChange={(empty) => { if (!empty) clearError('signature'); }} />
          <div ref={(el) => { refs.current.privacyAgreed = el?.querySelector('button') || null; }}>
            <PrivacyConsent id="ks-ins-privacy" items="이름(한글·영문), 생년월일, 이메일, 전화번호, 소속, 자격, 경력, 자기소개서, 서명" purpose="한글학교 강사 선발, 지원서 보관·출력, 담임 배정, 시스템 접근 권한 부여, 업무 연락" checked={form.privacyAgreed} onChange={(v) => set('privacyAgreed', v)} error={errors.privacyAgreed} />
          </div>
          {formError && <p className="text-sm font-bold text-destructive bg-rose-50 border border-rose-200 rounded-xl p-3 break-keep" role="alert">{formError}</p>}
          <Button type="submit" className="w-full h-12 text-base font-black" disabled={submitting}>
            {submitting ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Send className="w-5 h-5 mr-2" />}신청하기
          </Button>
        </form>
      )}
    </>
  );
}
