'use client';

/**
 * [방과후 관리자 › 전자결재 일괄 기안] 탭의 "방과후 강사료 증빙서류 결재" 카드
 * 기안문 작성(기안기)과 별도로, 교사가 상신한 출석부·강사출근부를 담당 부장이 결재하고 교감에게 상신한다.
 * 교감은 [방과후 증빙서류 결재] 페이지(/teacher/afterschool/evidence-approval)에서 결재한다.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Loader2, Send, Undo2, AlertTriangle, PenLine, Printer } from 'lucide-react';
import type { Course, SubmittedApprovalDoc } from '@/lib/afterschool/types';
import { useAuth } from '@/hooks/use-auth';
import { getOrgStructure } from '@/lib/services/settingsService';
import { findTeacherSignature, type TeacherSignatureBook } from '@/lib/teachers/teacherRegistry';
import { EvidenceBatchPrint } from '@/components/afterschool/EvidenceBatchPrint';
import {
  EVIDENCE_STAGE_LABEL,
  approveEvidenceAsManager,
  cancelManagerApproval,
  canManagerApprove,
  evidenceStage,
} from '@/lib/afterschool/evidenceApproval';
import { useTranslation } from '@/hooks/use-translation';

interface Props {
  courses: Course[];
  approvalDocs: SubmittedApprovalDoc[];
  sigBook: TeacherSignatureBook | null;
  onViewDoc: (course: Course, type: 'ATTENDANCE' | 'WORK_REGISTER') => void;
  onRequestSignature: (teacherName: string, teacherEmail: string) => void;
}

export function EvidenceApprovalCard({ courses, approvalDocs, sigBook, onViewDoc, onRequestSignature }: Props) {
  const { t } = useTranslation();
  const { profile, user } = useAuth();
  const myEmail = String(profile?.email || user?.email || '').trim().toLowerCase();
  const myName = String(profile?.name || '').trim();
  const mySignature = findTeacherSignature(sigBook, myName, myEmail) || (profile as any)?.signature || '';

  const [vpEmail, setVpEmail] = useState('');
  useEffect(() => {
    getOrgStructure().then((org: any) => setVpEmail(String(org?.vicePrincipal || '').trim().toLowerCase())).catch(() => {});
  }, []);
  const vpName = (vpEmail && sigBook?.index.byEmail.get(vpEmail)?.name) || '';

  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const docs = useMemo(
    () => approvalDocs.filter((d) => courseById.has(d.courseId) && courseById.get(d.courseId)?.status !== 'CANCELLED'),
    [approvalDocs, courseById]
  );
  const toApprove = docs.filter(canManagerApprove);
  const vpPending = docs.filter((d) => evidenceStage(d) === 'VP_PENDING');
  const approved = docs.filter((d) => evidenceStage(d) === 'APPROVED');
  const submittedCourseIds = new Set(docs.map((d) => d.courseId));
  const notSubmitted = courses.filter((c) => (c.status === 'OPEN' || c.status === 'CLOSED') && !submittedCourseIds.has(c.id));

  const [selected, setSelected] = useState<Set<string>>(new Set());
  // 같은 화면에서 바로 인쇄 창 (새 페이지를 열지 않음)
  const [printJob, setPrintJob] = useState<{ ids: string[]; manual: boolean } | null>(null);
  // 증빙 서류 출력 종류: 출석부·출근부 모두 / 출석부만 / 출근부만
  const [printKind, setPrintKind] = useState<'both' | 'attendance' | 'work'>('both');
  const printKinds = { attendance: printKind !== 'work', work: printKind !== 'attendance' };
  const toApproveKey = toApprove.map((d) => d.id).join(',');
  useEffect(() => {
    setSelected(new Set(toApprove.map((d) => d.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toApproveKey]);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleApprove = async () => {
    const ids = toApprove.filter((d) => selected.has(d.id)).map((d) => d.id);
    if (!ids.length) return alert(t('c.afterschool.teacher.EvidenceApprovalCard.1'));
    if (!vpEmail) return alert(t('c.afterschool.teacher.EvidenceApprovalCard.2'));
    if (!mySignature) {
      if (confirm(t('c.afterschool.teacher.EvidenceApprovalCard.3'))) onRequestSignature(myName, myEmail);
      return;
    }
    if (!confirm(t('c.afterschool.teacher.EvidenceApprovalCard.4', { length: ids.length, v: vpName || vpEmail }))) return;
    setBusy(true);
    try {
      await approveEvidenceAsManager(ids, { email: myEmail, name: myName, signature: mySignature }, vpEmail);
      alert(t('c.afterschool.teacher.EvidenceApprovalCard.5', { length: ids.length }));
    } catch (e: any) {
      alert(t('c.afterschool.teacher.EvidenceApprovalCard.6', { v: e?.message || e }));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (d: SubmittedApprovalDoc) => {
    if (!confirm(t('c.afterschool.teacher.EvidenceApprovalCard.7', { courseTitle: d.courseTitle }))) return;
    try {
      await cancelManagerApproval([d.id]);
    } catch (e: any) {
      alert(t('c.afterschool.teacher.EvidenceApprovalCard.8', { v: e?.message || e }));
    }
  };

  const DocButtons = ({ d }: { d: SubmittedApprovalDoc }) => {
    const c = courseById.get(d.courseId);
    if (!c) return null;
    return (
      <div className="flex gap-1 shrink-0">
        <button type="button" onClick={() => onViewDoc(c, 'ATTENDANCE')} className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">
          {t('teacher_afterschool.tab_attendance')}
        </button>
        <button type="button" onClick={() => onViewDoc(c, 'WORK_REGISTER')} className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">
          {t('c.afterschool.teacher.EvidenceApprovalCard.9')}
        </button>
      </div>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex justify-between items-start gap-2">
        <div>
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            {t('c.afterschool.teacher.EvidenceApprovalCard.10')}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {t('c.afterschool.teacher.EvidenceApprovalCard.11')}
          </p>
        </div>
        <FileCheck2 className="w-5 h-5 text-amber-500 shrink-0" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        {[
          { label: t('c.afterschool.teacher.EvidenceApprovalCard.12'), n: notSubmitted.length, cls: 'bg-slate-50 text-slate-700 border-slate-200' },
          { label: t('c.afterschool.teacher.EvidenceApprovalCard.13'), n: toApprove.length, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
          { label: t('c.afterschool.teacher.EvidenceApprovalCard.14'), n: vpPending.length, cls: 'bg-blue-50 text-blue-800 border-blue-200' },
          { label: t('ui.docstatus.approved'), n: approved.length, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
        ].map((s) => (
          <div key={s.label} className={`rounded-xl border p-2 ${s.cls}`}>
            <div className="text-lg font-black">{s.n}</div>
            <div className="text-[11px] font-bold">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 text-slate-600">
        <div>{t('c.afterschool.teacher.EvidenceApprovalCard.15')}</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {t('c.afterschool.teacher.EvidenceApprovalCard.16')}{' '} <b>{myName || myEmail}</b>
          {mySignature ? (
            <img src={mySignature} alt={t('c.afterschool.teacher.EvidenceApprovalCard.17')} className="h-6 object-contain" />
          ) : (
            <button type="button" onClick={() => onRequestSignature(myName, myEmail)} className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-300">
              <PenLine className="w-3 h-3" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.18')}
            </button>
          )}
        </div>
        <div>
          {t('c.afterschool.teacher.EvidenceApprovalCard.19')}{' '} {vpEmail ? <b>{vpName || vpEmail}</b> : <span className="text-rose-600 font-bold">{t('c.afterschool.teacher.EvidenceApprovalCard.20')}</span>}
        </div>
      </div>

      {notSubmitted.length > 0 && (
        <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
          <span>{t('c.afterschool.teacher.EvidenceApprovalCard.21')}{' '} {notSubmitted.map((c) => c.title).join(', ')}</span>
        </div>
      )}

      {toApprove.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>{t('c.afterschool.teacher.EvidenceApprovalCard.22', { length: toApprove.length })}</span>
            <button
              type="button"
              className="text-[11px] text-indigo-600"
              onClick={() => setSelected(selected.size === toApprove.length ? new Set() : new Set(toApprove.map((d) => d.id)))}
            >
              {selected.size === toApprove.length ? t('deselect_all') : t('select_all')}
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {toApprove.map((d) => (
              <label key={d.id} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2 cursor-pointer">
                <input type="checkbox" checked={selected.has(d.id)} onChange={() => toggle(d.id)} className="w-4 h-4 accent-amber-600" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{d.courseTitle}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {t('c.afterschool.teacher.EvidenceApprovalCard.23', { instructorName: d.instructorName, submittedAt: d.submittedAt })}
                  </div>
                  {evidenceStage(d) === 'RETURNED' && (
                    <div className="text-[11px] text-rose-600 font-bold">{t('c.afterschool.teacher.EvidenceApprovalCard.24', { vpRejectReason: d.vpRejectReason })}</div>
                  )}
                </div>
                <DocButtons d={d} />
              </label>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={handleApprove}
        disabled={busy || toApprove.length === 0}
        className="w-full bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow"
      >
        {busy ? (
          <><Loader2 className="w-3.5 h-3.5 animate-spin" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.25')}</>
        ) : toApprove.length === 0 ? (
          <><CheckCircle2 className="w-3.5 h-3.5" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.26')}</>
        ) : (
          <><Send className="w-3.5 h-3.5" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.27')}{toApprove.filter((d) => selected.has(d.id)).length}{t('c.afterschool.teacher.EvidenceApprovalCard.28')}</>
        )}
      </button>

      {/* 출력할 서류 종류 선택 (수기 결재용·결재 완료본 출력에 함께 적용) */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-bold text-slate-500 shrink-0">{t('c.afterschool.teacher.EvidenceApprovalCard.29')}</span>
        <div className="flex-1 grid grid-cols-3 gap-1 bg-slate-100 rounded-xl p-1">
          {([
            ['both', t('c.afterschool.teacher.EvidenceApprovalCard.30')],
            ['attendance', t('c.afterschool.teacher.EvidenceApprovalCard.31')],
            ['work', t('c.afterschool.teacher.EvidenceApprovalCard.32')],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPrintKind(k)}
              className={`text-[11px] font-bold py-1.5 rounded-lg transition ${
                printKind === k ? 'bg-white text-indigo-700 shadow-sm border border-indigo-200' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 교감 상신 없이 종이로 결재받을 때: 부장·교감 서명 칸이 빈 출석부·출근부를 일괄 출력 */}
      {(() => {
        const printIds = toApprove.filter((d) => selected.has(d.id)).map((d) => d.id);
        return (
          <button
            type="button"
            disabled={printIds.length === 0}
            onClick={() => setPrintJob({ ids: printIds, manual: true })}
            className="w-full bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 text-slate-800 border border-slate-300 font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5"
            title={t('c.afterschool.teacher.EvidenceApprovalCard.34')}
          >
            <Printer className="w-3.5 h-3.5" /> {printKind === 'both' ? t('c.afterschool.teacher.EvidenceApprovalCard.35') : printKind === 'attendance' ? t('teacher_afterschool.tab_attendance') : t('c.afterschool.teacher.EvidenceApprovalCard.9')} {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.33', { length: printIds.length })}
          </button>
        );
      })()}

      {vpPending.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-bold text-blue-800">{t('c.afterschool.teacher.EvidenceApprovalCard.36', { length: vpPending.length })}</summary>
          <div className="mt-1.5 space-y-1.5">
            {vpPending.map((d) => (
              <div key={d.id} className="flex items-center gap-2 bg-blue-50/50 border border-blue-100 rounded-xl p-2">
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-900 truncate">{d.courseTitle}</div>
                  <div className="text-[11px] text-slate-500">{t('c.afterschool.teacher.EvidenceApprovalCard.37', { VP_PENDING: EVIDENCE_STAGE_LABEL.VP_PENDING, managerName: d.managerName })}</div>
                </div>
                <DocButtons d={d} />
                <button type="button" onClick={() => handleCancel(d)} className="text-[11px] font-bold px-2 py-1 rounded-lg border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 flex items-center gap-1 shrink-0">
                  <Undo2 className="w-3 h-3" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.38')}
                </button>
              </div>
            ))}
          </div>
        </details>
      )}

      {approved.length > 0 && (
        <button
          type="button"
          onClick={() => setPrintJob({ ids: [], manual: false })}
          className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow"
        >
          <Printer className="w-3.5 h-3.5" /> {' '}{t('c.afterschool.teacher.EvidenceApprovalCard.39', { length: approved.length })}
        </button>
      )}

      {printJob && (
        <EvidenceBatchPrint ids={printJob.ids} manual={printJob.manual} kinds={printKinds} autoPrint onClose={() => setPrintJob(null)} />
      )}

      {approved.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-bold text-emerald-800">{t('c.afterschool.teacher.EvidenceApprovalCard.40', { length: approved.length })}</summary>
          <div className="mt-1.5 space-y-1.5">
            {approved.map((d) => (
              <div key={d.id} className="flex items-center gap-2 bg-emerald-50/50 border border-emerald-100 rounded-xl p-2">
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-900 truncate">{d.courseTitle}</div>
                  <div className="text-[11px] text-slate-500">
                    {t('c.afterschool.teacher.EvidenceApprovalCard.41', { v: d.vicePrincipalName || '' })} {d.vicePrincipalApprovedAt ? `· ${new Date(d.vicePrincipalApprovedAt).toLocaleString('ko-KR')}` : ''}
                  </div>
                </div>
                <DocButtons d={d} />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
