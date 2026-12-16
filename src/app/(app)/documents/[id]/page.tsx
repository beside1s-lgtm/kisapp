'use client';

import DocumentView from "@/components/document-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, use } from "react";
import { ApprovalDoc, DocConfig } from "@/lib/types";
import { useAuth } from "@/hooks/use-auth"; 
import { getDb } from "@/lib/firebase"; 
import { doc, getDoc, Timestamp } from "firebase/firestore";
import { MainLayout } from "@/components/layout/main-layout";
import { useTranslation } from '@/hooks/use-translation';

type DocumentPageProps = {
    params: Promise<{ id: string }>;
};

export default function DocumentPage({ params }: DocumentPageProps) {
  const { t } = useTranslation();
    const { id } = use(params);
    const { user, profile, loading: authLoading } = useAuth();

    const [docData, setDocData] = useState<ApprovalDoc | null>(null);
    const [configData, setConfigData] = useState<DocConfig>({});
    const [dataLoading, setDataLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            if (authLoading) return;
            if (!user) {
                setDataLoading(false);
                setError(t('p.documents.id.1'));
                return;
            }

            setDataLoading(true);
            try {
                const decodedId = decodeURIComponent(id);
                console.log("Fetching View Doc ID:", decodedId);

                const docRef = doc(getDb(), "approvals", decodedId);
                const docSnap = await getDoc(docRef);

                const configRef = doc(getDb(), "settings", "docConfig");
                const configSnap = await getDoc(configRef);
                const config = configSnap.exists() ? (configSnap.data() as DocConfig) : {};

                if (!docSnap.exists()) {
                    setError(t('p.documents.id.2'));
                } else {
                    const data = docSnap.data();

                    const safeToISOString = (timestamp: any) => {
                        if (!timestamp) return null;
                        if (timestamp instanceof Timestamp) return timestamp.toDate().toISOString();
                        if (typeof timestamp === 'string') return timestamp;
                        if (timestamp?.seconds) return new Date(timestamp.seconds * 1000).toISOString();
                        return null;
                    };

                    const serializedDoc: ApprovalDoc = {
                        ...data,
                        id: docSnap.id,
                        createdAt: safeToISOString(data.createdAt),
                        completedAt: safeToISOString(data.completedAt),
                        approvers: data.approvers?.map((approver: any) => ({
                            ...approver,
                            approvedAt: safeToISOString(approver.approvedAt),
                        })) || [],
                    } as ApprovalDoc;

                    if (serializedDoc.docType === 'parent') {
                        const userEmail = (profile?.email || user?.email || '').trim().toLowerCase();
                        const userName = (profile?.name || user?.displayName || '').trim();
                        const isAdmin = profile?.isAdmin === true;
                        const isRequester = serializedDoc.requesterEmail?.toLowerCase()?.trim() === userEmail;
                        const isApprover = serializedDoc.approvers?.some((a: any) => {
                            const apEmail = a.email?.toLowerCase()?.trim();
                            const apName = a.name?.trim() || a.approverName?.trim();
                            return (userEmail && apEmail === userEmail) || (userName && apName === userName);
                        });
                        // 교직원(교원, 담임교사, 출결담당자, 행정실 등) 계정 판정
                        const isStaff = Boolean(
                            profile?.isFaculty || 
                            profile?.dept || 
                            (profile?.role && !['학부모', '학생', 'parent', 'student'].includes(profile.role))
                        );

                        // 학생/학부모 타인 문서 접근만 차단하고, 교직원·결재자·기안자·관리자는 열람 보장
                        if (!isAdmin && !isRequester && !isApprover && !isStaff) {
                            setError(t('p.documents.id.3'));
                            return;
                        }
                    }

                    setDocData(serializedDoc);
                    setConfigData(config);
                }
            } catch (err: any) {
                console.error("View Fetch Error:", err);
                setError(t('p.documents.id.4'));
            } finally {
                setDataLoading(false);
            }
        };

        fetchData();
    }, [id, user, authLoading]);

    if (authLoading || dataLoading) {
        return (
            <MainLayout title={t('p.documents.id.5')} contentClassName="p-0 flex items-center justify-center">
                <div className="flex h-full w-full items-center justify-center p-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }

    if (error || !docData) {
        return (
            <MainLayout title={t('p.documents.id.6')} contentClassName="p-0 flex items-center justify-center">
                <div className="flex h-full w-full items-center justify-center p-8">
                     <Alert variant="destructive" className="max-w-lg">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>{t('p.documents.id.6')}</AlertTitle>
                        <AlertDescription>
                            {error || t('p.documents.id.7')}
                            <div className="mt-4">
                                <Button asChild variant="outline">
                                   <Link href="/inbox">{t('p.documents.id.8')}</Link>
                                </Button>
                            </div>
                        </AlertDescription>
                    </Alert>
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout 
            title={docData.title || t('p.documents.id.9')} 
            contentClassName="p-0 overflow-y-auto overscroll-contain"
        >
            <DocumentView initialDoc={docData} initialConfig={configData} />
        </MainLayout>
    );
}