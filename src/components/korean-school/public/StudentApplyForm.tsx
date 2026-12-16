'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ksGradeLabel } from '@/lib/korean-school/constants';
import { PrivacyConsent } from './PrivacyConsent';
import { PublicTermHeader } from './PublicTermHeader';
import { usePublicTerm } from './usePublicTerm';

type Field = 'course' | 'grade' | 'name' | 'gender' | 'phone' | 'address' | 'privacyAgreed';
const ORDER: Field[] = ['course', 'grade', 'name', 'gender', 'phone', 'address', 'privacyAgreed'];
const EMPTY = { course: '', grade: '', name: '', nameEn: '', gender: '', parentName: '', phone: '', address: '', busUse: false, memo: '', privacyAgreed: false };

/** 학부모 수강 신청서 (공개 링크) */
export function StudentApplyForm() {
  const { term, loading, error, reload } = usePublicTerm('/api/korean-school/apply');
  const [form, setForm] = useState(EMPTY);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ name: string; course: string; grade: string; termLabel: string } | null>(null);
  const refs = useRef<Partial<Record<Field, HTMLElement | null>>>({});

  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    if (k in errors) setErrors((p) => ({ ...p, [k]: undefined }));
  };
  const focus = (f: Field) => setTimeout(() => refs.current[f]?.focus(), 0);

  const validate = () => {
    const next: Partial<Record<Field, string>> = {};
    if (!form.course) next.course = '신청 강좌를 골라 주세요.';
    if (!form.grade) next.grade = '학년을 골라 주세요.';
    if (form.name.trim().length < 2) next.name = '학생 이름을 2글자 이상 입력해 주세요.';
    if (!form.gender) next.gender = '성별을 골라 주세요.';
    if (form.phone.replace(/\D/g, '').length < 8) next.phone = '전화번호를 숫자 8자리 이상 입력해 주세요.';
    if (form.address.trim().length < 2) next.address = '주소를 입력해 주세요.';
    if (!form.privacyAgreed) next.privacyAgreed = '개인정보 수집·이용에 동의해 주세요.';
    return next;
  };

  const submit = async () => {
    setFormError('');
    const next = validate();
    setErrors(next);
    const first = ORDER.find((f) => next[f]);
    if (first) { focus(first); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/korean-school/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, website }) });
      const json = await res.json().catch(() => ({}));
      if (!json.success) {
        if (json.field && ORDER.includes(json.field)) {
          setErrors({ [json.field]: json.error });
          focus(json.field);
        } else {
          setFormError(json.error || '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
        if (json.errorCode === 'CLOSED' || json.errorCode === 'NO_TERM') reload();
        return;
      }
      setDone({ name: form.name.trim(), course: form.course, grade: form.grade, termLabel: json.termLabel });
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
        <h2 className="text-lg font-black text-slate-900">신청이 접수되었습니다</h2>
        <p className="text-sm text-slate-700 break-keep">{done.termLabel} · {done.course} · {ksGradeLabel(done.grade)} · <b>{done.name}</b></p>
        <p className="text-xs text-slate-600 break-keep">반 편성이 끝나면 한글학교에서 안내해 드립니다. 신청 내용을 바꾸려면 한글학교 담당자에게 연락해 주세요.</p>
        <Button variant="outline" onClick={() => { setForm((p) => ({ ...EMPTY, parentName: p.parentName, phone: p.phone, address: p.address, busUse: p.busUse, privacyAgreed: p.privacyAgreed })); setDone(null); }}>
          다른 자녀도 신청하기
        </Button>
      </div>
    );
  }

  const open = term?.state === 'open';
  const req = <span className="text-destructive ml-0.5" aria-label="필수">*</span>;
  const err = (f: Field) => errors[f] && <p id={`ks-apply-${f}-error`} className="text-xs font-bold text-destructive mt-1" role="alert">{errors[f]}</p>;

  return (
    <>
      <PublicTermHeader term={term} loading={loading} error={error} reload={reload} what="수강 신청" />
      {open && term && (
        <form className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] w-px h-px opacity-0" />
          <div>
            <Label className="text-sm font-bold">신청 강좌{req}</Label>
            <div className="grid grid-cols-2 gap-2 mt-1" role="radiogroup" aria-label="신청 강좌">
              {term.courses.map((c, i) => (
                <button key={c} type="button" role="radio" aria-checked={form.course === c} ref={i === 0 ? (el) => { refs.current.course = el; } : undefined} onClick={() => set('course', c)}
                  className={`min-h-[48px] rounded-xl border text-sm font-black ${form.course === c ? 'bg-primary text-white border-primary' : 'bg-white text-slate-800 border-slate-300'} ${errors.course ? 'border-destructive' : ''}`}>{c}</button>
              ))}
            </div>
            {err('course')}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm font-bold">학년{req}</Label>
              <Select value={form.grade} onValueChange={(v) => set('grade', v)}>
                <SelectTrigger ref={(el) => { refs.current.grade = el; }} className={`mt-1 h-11 ${errors.grade ? 'border-destructive' : ''}`} aria-label="학년" aria-invalid={!!errors.grade}><SelectValue placeholder="선택" /></SelectTrigger>
                <SelectContent>{term.grades.map((g) => <SelectItem key={g} value={g}>{ksGradeLabel(g)}</SelectItem>)}</SelectContent>
              </Select>
              {err('grade')}
            </div>
            <div>
              <Label className="text-sm font-bold">성별{req}</Label>
              <div className="grid grid-cols-2 gap-1.5 mt-1" role="radiogroup" aria-label="성별">
                {['남', '여'].map((g, i) => (
                  <button key={g} type="button" role="radio" aria-checked={form.gender === g} ref={i === 0 ? (el) => { refs.current.gender = el; } : undefined} onClick={() => set('gender', g)}
                    className={`min-h-[44px] rounded-lg border text-sm font-bold ${form.gender === g ? 'bg-primary text-white border-primary' : 'bg-white text-slate-800 border-slate-300'} ${errors.gender ? 'border-destructive' : ''}`}>{g}</button>
                ))}
              </div>
              {err('gender')}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ks-apply-name" className="text-sm font-bold">학생 이름 (한글){req}</Label>
              <Input id="ks-apply-name" ref={(el) => { refs.current.name = el; }} value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" className={`mt-1 h-11 ${errors.name ? 'border-destructive' : ''}`} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'ks-apply-name-error' : undefined} />
              {err('name')}
            </div>
            <div>
              <Label htmlFor="ks-apply-nameen" className="text-sm font-bold">학생 이름 (영문)</Label>
              <Input id="ks-apply-nameen" value={form.nameEn} onChange={(e) => set('nameEn', e.target.value)} autoComplete="off" className="mt-1 h-11" />
            </div>
            <div>
              <Label htmlFor="ks-apply-parent" className="text-sm font-bold">보호자 이름</Label>
              <Input id="ks-apply-parent" value={form.parentName} onChange={(e) => set('parentName', e.target.value)} autoComplete="name" className="mt-1 h-11" />
            </div>
            <div>
              <Label htmlFor="ks-apply-phone" className="text-sm font-bold">보호자 전화번호{req}</Label>
              <Input id="ks-apply-phone" ref={(el) => { refs.current.phone = el; }} type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" className={`mt-1 h-11 ${errors.phone ? 'border-destructive' : ''}`} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'ks-apply-phone-error' : undefined} />
              {err('phone')}
            </div>
          </div>
          <div>
            <Label htmlFor="ks-apply-address" className="text-sm font-bold">주소{req}</Label>
            <Input id="ks-apply-address" ref={(el) => { refs.current.address = el; }} value={form.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" className={`mt-1 h-11 ${errors.address ? 'border-destructive' : ''}`} aria-invalid={!!errors.address} aria-describedby="ks-apply-address-help" />
            <p id="ks-apply-address-help" className="text-xs text-slate-600 mt-1 break-keep">아파트 이름과 동·호수까지 적어 주세요. 스쿨버스 정류장을 정할 때 씁니다.</p>
            {err('address')}
          </div>
          <label className="flex items-center gap-2 min-h-[44px] cursor-pointer rounded-xl border border-slate-200 px-3">
            <Checkbox checked={form.busUse} onCheckedChange={(v) => set('busUse', v === true)} />
            <span className="text-sm font-bold text-slate-900">토요일 스쿨버스를 이용하겠습니다</span>
          </label>
          <div>
            <Label htmlFor="ks-apply-memo" className="text-sm font-bold">전달 사항</Label>
            <Textarea id="ks-apply-memo" value={form.memo} onChange={(e) => set('memo', e.target.value)} rows={3} placeholder="한국어 수준, 알레르기 등 한글학교에 알려 줄 내용 (선택)" className="mt-1" />
          </div>
          <div ref={(el) => { refs.current.privacyAgreed = el?.querySelector('button') || null; }}>
            <PrivacyConsent id="ks-apply-privacy" items="학생 이름(한글·영문), 성별, 학년, 보호자 이름·전화번호, 주소" purpose="한글학교 수강 신청 접수, 반 편성, 수업·출결 안내 연락, 스쿨버스 배정" checked={form.privacyAgreed} onChange={(v) => set('privacyAgreed', v)} error={errors.privacyAgreed} />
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
