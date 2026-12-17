'use client';

import React, { useMemo, useState } from 'react';
import type { UserProfile } from '@/lib/types';
import type { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import {
  isFixtureUnassigned,
  isFixtureAwaitingSuccessor,
  getFixtureRoomLabel,
  claimFixtureAsSuccessor,
  assignFixtureSuccessorByManager,
  unassignFixtureSuccessorByManager,
  markFixtureNoSuccessorRequired,
} from '@/lib/services/fixtureSuccessorClaimService';
import { FixtureClaimDialog } from './FixtureClaimDialog';
import { FixtureAssignSuccessorDialog } from './FixtureAssignSuccessorDialog';
import { FixtureNoSuccessorDialog } from './FixtureNoSuccessorDialog';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Eye, UserPlus, UserCheck, UserX, Archive, School, Building2, HelpCircle, Clock } from 'lucide-react';

interface FixtureSuccessorLinkSectionProps {
  /** teacher: 인수자 미정 인계서를 골라 [내가 인수] / manager: 인수자 지정·변경·해제·인수 불필요 */
  mode: 'teacher' | 'manager';
  docs: FixtureHandoverDocument[];
  currentUserProfile: UserProfile;
  isLocked?: boolean;
  onView: (doc: FixtureHandoverDocument) => void;
  onChanged: () => void | Promise<void>;
}

type DialogState =
  | { kind: 'claim' | 'assign' | 'nosucc'; doc: FixtureHandoverDocument }
  | null;

export function FixtureSuccessorLinkSection({
  mode,
  docs,
  currentUserProfile,
  isLocked = false,
  onView,
  onChanged,
}: FixtureSuccessorLinkSectionProps) {
  const { toast } = useToast();
  const [dialog, setDialog] = useState<DialogState>(null);
  const me = (currentUserProfile.email || '').trim().toLowerCase();
  const actor = { email: me, name: currentUserProfile.name || me };

  const unassigned = useMemo(() => docs.filter(isFixtureUnassigned), [docs]);
  const awaiting = useMemo(() => (mode === 'manager' ? docs.filter(isFixtureAwaitingSuccessor) : []), [docs, mode]);

  if (unassigned.length === 0 && awaiting.length === 0) return null;

  const run = async (fn: () => Promise<unknown>, okTitle: string, okDesc: string) => {
    try {
      await fn();
      toast({ title: okTitle, description: okDesc });
      await onChanged();
    } catch (e: any) {
      toast({ variant: 'destructive', title: '처리하지 못했습니다', description: e?.message || String(e) });
      throw e;
    }
  };

  const renderRow = (d: FixtureHandoverDocument, kind: 'unassigned' | 'awaiting') => {
    const isClass = d.type === 'CLASSROOM';
    const isMine = (d.authorEmail || '').trim().toLowerCase() === me;
    return (
      <div key={d.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white">
        <div className="flex items-start gap-2 min-w-0">
          <div className="p-2 bg-blue-50 text-[#0E6EB8] rounded-lg shrink-0">
            {isClass ? <School className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 flex-wrap">
              <span className="break-keep">{getFixtureRoomLabel(d)}</span>
              {kind === 'awaiting' ? (
                <Badge className="bg-amber-500 text-white text-[10px] font-bold gap-1 whitespace-nowrap">
                  <Clock className="w-3 h-3" />
                  <span>{d.successorName} 서명 대기</span>
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] font-bold text-slate-600 bg-slate-50 whitespace-nowrap">
                  인수자 미정
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              작성: {d.authorName} · 품목 {d.items?.length || 0}개
              {d.nextYearSpaceNote ? ` · 차년도: ${d.nextYearSpaceNote}` : ''}
              {kind === 'awaiting' && d.successorAssignedBy === 'self' ? ' · 직접 인수' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => onView(d)} className="h-8 text-xs gap-1">
            <Eye className="w-3.5 h-3.5" />
            <span>열람</span>
          </Button>

          {mode === 'teacher' && !isLocked && !isMine && (
            <Button type="button" size="sm" onClick={() => setDialog({ kind: 'claim', doc: d })} className="h-8 text-xs font-bold gap-1">
              <UserPlus className="w-3.5 h-3.5" />
              <span>내가 인수</span>
            </Button>
          )}

          {mode === 'manager' && !isLocked && (
            <>
              <Button type="button" size="sm" onClick={() => setDialog({ kind: 'assign', doc: d })} className="h-8 text-xs font-bold gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>{kind === 'awaiting' ? '인수자 변경' : '인수자 지정'}</span>
              </Button>
              {kind === 'awaiting' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!window.confirm(`${getFixtureRoomLabel(d)} 인계서의 인수자(${d.successorName}) 연결을 해제하고 인수자 미정으로 되돌릴까요?`)) return;
                    run(() => unassignFixtureSuccessorByManager(d.id), '연결 해제', '인수자 미정으로 되돌렸습니다.').catch(() => {});
                  }}
                  className="h-8 text-xs gap-1 text-slate-700"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span>연결 해제</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDialog({ kind: 'nosucc', doc: d })}
                className="h-8 text-xs gap-1 text-[#C30D23] border-[#C30D23]/30 hover:bg-rose-50"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>인수 불필요</span>
              </Button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card className="border border-slate-200 rounded-2xl shadow-2xs bg-slate-50/50">
      <CardHeader className="p-4 border-b border-slate-100 space-y-0.5">
        <CardTitle className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <HelpCircle className="w-4 h-4 text-[#0E6EB8]" />
          <span>
            {mode === 'teacher'
              ? `인수자 미정 비품 인계서 (${unassigned.length}건)`
              : `인수자 연결 관리 (미정 ${unassigned.length}건 · 서명 대기 ${awaiting.length}건)`}
          </span>
        </CardTitle>
        <p className="text-[11px] text-slate-500 break-keep">
          {mode === 'teacher'
            ? '받을 사람이 정해지지 않은 인계서입니다. 내가 맡을 학급·특별실이 있으면 [내가 인수]를 눌러 가져가세요. 서명 전에는 취소할 수 있습니다.'
            : '인수자를 지정·변경하거나, 교실이 없어지거나 통합된 경우 [인수 불필요]로 처리합니다. 인수인계 관리자(교무부장·인수인계 담당자·교감) 누구나 처리할 수 있습니다.'}
        </p>
      </CardHeader>
      <CardContent className="p-4 space-y-2">
        {unassigned.map((d) => renderRow(d, 'unassigned'))}
        {awaiting.length > 0 && (
          <>
            {unassigned.length > 0 && <div className="pt-2 text-[11px] font-bold text-slate-500">인수자 서명 대기</div>}
            {awaiting.map((d) => renderRow(d, 'awaiting'))}
          </>
        )}
      </CardContent>

      <FixtureClaimDialog
        open={dialog?.kind === 'claim'}
        onOpenChange={(v) => !v && setDialog(null)}
        document={dialog?.kind === 'claim' ? dialog.doc : null}
        onConfirm={(note) =>
          run(
            () => claimFixtureAsSuccessor(dialog!.doc.id, actor, note),
            '인수 완료',
            '내 수신 비품 인계서로 옮겼습니다. 품목을 확인하고 인수 확인·서명을 해 주세요.'
          )
        }
      />
      <FixtureAssignSuccessorDialog
        open={dialog?.kind === 'assign'}
        onOpenChange={(v) => !v && setDialog(null)}
        document={dialog?.kind === 'assign' ? dialog.doc : null}
        onConfirm={(successor, note) =>
          run(
            () => assignFixtureSuccessorByManager(dialog!.doc.id, successor, actor, note),
            '인수자 지정',
            `${successor.name} 선생님에게 인수 확인 요청을 보냈습니다.`
          )
        }
      />
      <FixtureNoSuccessorDialog
        open={dialog?.kind === 'nosucc'}
        onOpenChange={(v) => !v && setDialog(null)}
        document={dialog?.kind === 'nosucc' ? dialog.doc : null}
        onConfirm={(input) =>
          run(
            () => markFixtureNoSuccessorRequired(dialog!.doc.id, input, actor),
            '인수 불필요 처리',
            '인수자 없이 교감 결재 대기로 넘겼습니다.'
          )
        }
      />
    </Card>
  );
}
