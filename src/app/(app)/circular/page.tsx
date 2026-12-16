'use client';

import { getCircularDocuments } from "@/lib/services/documentService";
import { DocumentList } from "@/components/document-list";
import { useAuth } from "@/hooks/use-auth";
import { ApprovalDoc } from "@/lib/types";
import { useRouter } from "next/navigation";
import { Loader2, Eye, RefreshCw, BookOpen, ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { useTranslation } from '@/hooks/use-translation';

export default function CircularPage() {
  const { t } = useTranslation();
    const router = useRouter();
    const { user, profile } = useAuth();
    const { toast } = useToast();
    const [docs, setDocs] = useState<ApprovalDoc[]>([]);
    const [loading, setLoading] = useState(true);

    const loadDocuments = useCallback(async () => {
        if (!profile?.email) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const data = await getCircularDocuments(profile.email, profile.name);
            setDocs(data || []);
        } catch (err) {
            console.error('[CircularPage] Failed to load circular docs:', err);
            toast({
                variant: 'destructive',
                title: t('p.circular.1'),
                description: t('p.circular.2'),
            });
        } finally {
            setLoading(false);
        }
    }, [profile, toast]);

    useEffect(() => {
        loadDocuments();
    }, [loadDocuments]);

    if (loading) {
        return (
            <div className="flex h-full w-full items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }
    
    return (
        <div className="p-4 md:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-4">
                <div className="flex items-center gap-3">
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => router.back()} 
                        className="h-9 w-9 rounded-xl hover:bg-slate-100 shrink-0"
                        title={t('p.recalled.10')}
                    >
                        <ArrowLeft className="h-5 w-5 text-slate-600" />
                    </Button>
                    <div>
                        <h1 className="font-headline text-2xl sm:text-3xl font-bold flex items-center gap-2.5 text-slate-900">
                            <Eye className="h-6 w-6 text-indigo-600" />
                            {t('ui.feature.circular')}
                        </h1>
                        <p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
                            {t('p.circular.3')}
                        </p>
                    </div>
                </div>
                <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={loadDocuments} 
                    className="self-start sm:self-auto h-8 gap-1.5 text-xs font-semibold rounded-xl"
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('p.recalled.12')}
                </Button>
            </div>
            <DocumentList documents={docs} />
        </div>
    );
}
