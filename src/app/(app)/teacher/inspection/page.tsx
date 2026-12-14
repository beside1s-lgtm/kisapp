'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardCheck, Loader2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import type { ApprovalDoc } from '@/lib/types';
import type { InspectionData } from '@/lib/types/inspection';
import { deleteDocument, getDocumentById } from '@/lib/services/documentService';
import { deleteInspectionDraft, listInspectionDrafts, type InspectionDraft } from '@/lib/inspection/inspectionDrafts';
import { getInspectionWitness, subscribeMyInspectionDocs } from '@/lib/services/inspectionService';
import { InspectionForm } from '@/components/teacher/inspection/InspectionForm';
import { InspectionHistory } from '@/components/teacher/inspection/InspectionHistory';

/** 교원 서비스 > 검사검수 : 물품 검수조서 작성 → 교감(입회자) 결재 → 검수조서·영수증·검수사진 한 번에 출력 */
function InspectionContent() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const cloneId = searchParams.get('cloneId');

  const [tab, setTab] = useState<'write' | 'list'>('write');
  const [witness, setWitness] = useState<{ email: string; name: string } | null>(null);
  const [witnessLoaded, setWitnessLoaded] = useState(false);
  const [docs, setDocs] = useState<ApprovalDoc[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [initialData, setInitialData] = useState<InspectionData | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<InspectionDraft[]>([]);

  const userEmail = (profile?.email || user?.email || '').toLowerCase();

  useEffect(() => {
    getInspectionWitness()
      .then(setWitness)
      .finally(() => setWitnessLoaded(true));
  }, []);

  useEffect(() => {
    if (!userEmail) return;
    setDocsLoading(true);
    return subscribeMyInspectionDocs(
      userEmail,
      (list) => {
        setDocs(list);
        setDocsLoading(false);
      },
      () => setDocsLoading(false)
    );
  }, [userEmail]);

  const uid = profile?.uid || '';
  const refreshDrafts = useCallback(() => {
    if (!userEmail) return;
    listInspectionDrafts(userEmail, uid)
      .then(setDrafts)
      .catch((e) => console.error('[inspection] 임시 저장본 목록 조회 실패:', e));
  }, [userEmail, uid]);
  useEffect(() => {
    refreshDrafts();
  }, [refreshDrafts]);

  const loadIntoForm = useCallback((data: InspectionData, fromDraftId: string | null = null) => {
    setInitialData(JSON.parse(JSON.stringify(data)));
    setDraftId(fromDraftId);
    setFormKey((k) => k + 1);
    setTab('write');
  }, []);

  const handleDeleteDoc = async (doc: ApprovalDoc) => {
    const res = await deleteDocument(doc.id, userEmail, !!profile?.isAdmin);
    if (res.success) {
      toast({ title: '삭제했습니다.' });
      return true;
    }
    toast({ variant: 'destructive', title: '삭제하지 못했습니다.', description: res.error });
    return false;
  };

  // 결재 상세 화면의 [수정 및 재기안]·[재기안(복사)] → ?cloneId= 로 내용 불러오기 (본인 문서만)
  useEffect(() => {
    if (!cloneId || !userEmail) return;
    getDocumentById(cloneId).then((doc: ApprovalDoc | null) => {
      if (doc?.inspectionData && doc.requesterEmail?.toLowerCase() === userEmail) {
        loadIntoForm(doc.inspectionData);
      } else {
        toast({ variant: 'destructive', title: '불러올 검수조서를 찾지 못했습니다.' });
      }
      router.replace('/teacher/inspection');
    });
  }, [cloneId, userEmail, loadIntoForm, router, toast]);

  // 지난번 입력한 카드 명의자(입금자)를 기본값으로
  const defaultHolder = useMemo(
    () => docs.find((d) => d.inspectionData?.payments?.[0]?.holder)?.inspectionData?.payments[0].holder || profile?.name || '',
    [docs, profile?.name]
  );

  const pendingCount = docs.filter((d) => d.status === 'pending').length;

  if (!profile || !witnessLoaded) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 w-full h-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="w-full max-w-5xl mx-auto overflow-x-hidden px-3 sm:px-6 py-4 space-y-4 pb-28 sm:pb-32">
        <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <div className="rounded-xl bg-primary p-2 text-primary-foreground">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">검사검수 (물품 검수조서)</h1>
            <p className="mt-0.5 text-xs text-slate-600 break-keep">
              작성 → 교감 결재 → 검수조서·영수증·검수사진을 한 번에 출력해 품의서와 함께 행정실에 제출합니다.
            </p>
          </div>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'write' | 'list')} className="flex flex-col gap-4">
          <TabsList className="grid h-11 w-full grid-cols-2 sm:w-80">
            <TabsTrigger value="write" className="h-9 font-bold">
              검수조서 작성
            </TabsTrigger>
            <TabsTrigger value="list" className="h-9 font-bold">
              내 검수조서{docs.length + drafts.length > 0 ? ` (${docs.length + drafts.length})` : ''}
              {pendingCount > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[11px] leading-5 text-white">{pendingCount}</span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="write" className="m-0 data-[state=inactive]:hidden">
            <InspectionForm
              key={formKey}
              profile={profile}
              witness={witness}
              initialData={initialData}
              draftId={draftId}
              onDraftsChanged={refreshDrafts}
              defaultHolder={defaultHolder}
              onSubmitted={() => {
                setInitialData(null);
                setDraftId(null);
                setTab('list');
              }}
            />
          </TabsContent>

          <TabsContent value="list" className="m-0 data-[state=inactive]:hidden">
            <InspectionHistory
              docs={docs}
              loading={docsLoading}
              drafts={drafts}
              onOpenDraft={(dr) => loadIntoForm(dr.data, dr.id)}
              onDeleteDraft={async (dr) => {
                try {
                  await deleteInspectionDraft(userEmail, uid, dr.id);
                  if (dr.id === draftId) setDraftId(null);
                  toast({ title: '임시 저장본을 삭제했습니다.' });
                } catch {
                  toast({ variant: 'destructive', title: '삭제하지 못했습니다.', description: '잠시 후 다시 시도해 주세요.' });
                } finally {
                  refreshDrafts();
                }
              }}
              onReuse={(doc) => {
                if (!doc.inspectionData) return;
                loadIntoForm(doc.inspectionData);
                toast({ title: '내용을 불러왔습니다.', description: '고쳐서 새 검수조서로 상신하세요.' });
              }}
              onDeleteDoc={handleDeleteDoc}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default function TeacherInspectionPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <InspectionContent />
    </Suspense>
  );
}
