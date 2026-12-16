'use client';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
    BrainCircuit, 
    FileText, 
    Loader2, 
    Sparkles, 
    Printer, 
    Copy, 
    CheckCircle2, 
    Save, 
    Library, 
    Trash2, 
    Pencil, 
    Send, 
    History, 
    ChevronRight, 
    Youtube, 
    PlusCircle,
    Upload,
    Check,
    Eye,
    EyeOff,
    FileCheck,
    Share2,
    Layers,
    ListFilter
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { generateQuiz, QuizOutput } from "@/ai/flows/quiz-generation-flow";
import { Badge } from "@/components/ui/badge";
import { useAuth } from '@/hooks/use-auth';
import { saveQuiz as saveQuizToDb, getQuizzes, deleteQuiz, distributeQuiz, getQuizAssignments, deleteQuizAssignment, getQuizResultsBySchool } from '@/lib/services/peService';
import { Quiz, QuizQuestion, Student, SportsClub, QuizAssignment, QuizResult } from '@/lib/pe/types';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

interface TheoryExamManagementProps {
    allStudents?: Student[];
    sportsClubs?: SportsClub[];
}

export default function TheoryExamManagement({ allStudents = [], sportsClubs = [] }: TheoryExamManagementProps) {
  const { t } = useTranslation();
    const { user } = useAuth();
    const school = 'KISH';
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // 출제 상태
    const [content, setContent] = useState('');
    const [videoUrl, setVideoUrl] = useState('');
    const [questionCount, setQuestionCount] = useState('5');
    const [fileName, setFileName] = useState<string | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // 퀴즈 결과 및 관리 상태
    const [generatedQuiz, setGeneratedQuiz] = useState<QuizOutput | null>(null);
    const [showAnswers, setShowAnswers] = useState(false);
    const [savedQuizzes, setSavedQuizzes] = useState<Quiz[]>([]);
    const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(false);
    const [assignments, setAssignments] = useState<QuizAssignment[]>([]);
    const [isLoadingAssignments, setIsLoadingAssignments] = useState(false);
    const [quizResults, setQuizResults] = useState<QuizResult[]>([]);
    
    // 모바일 뷰 전환 탭: 'create' (문제 출제), 'quiz' (문제지 확인/편집), 'library' (보관함 및 배포 현황)
    const [mobileTab, setMobileTab] = useState<'create' | 'quiz' | 'library'>('create');
    // 보관함 서브 탭: 'saved' | 'assignments'
    const [librarySubTab, setLibrarySubTab] = useState<'saved' | 'assignments'>('saved');

    // 상세 결과 모달
    const [selectedDetailAssignment, setSelectedDetailAssignment] = useState<QuizAssignment | null>(null);
    const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);

    useEffect(() => {
        if (school) {
            fetchSavedQuizzes();
            fetchAssignments();
            fetchResults();
        }
    }, [school]);

    const fetchSavedQuizzes = async () => {
        if (!school) return;
        setIsLoadingQuizzes(true);
        try {
            const data = await getQuizzes(school);
            setSavedQuizzes(data);
        } catch (error) {
            console.error("Failed to fetch quizzes:", error);
        } finally {
            setIsLoadingQuizzes(false);
        }
    };

    const fetchAssignments = async () => {
        if (!school) return;
        setIsLoadingAssignments(true);
        try {
            const data = await getQuizAssignments(school);
            setAssignments(data);
        } catch (error) {
            console.error("Failed to fetch assignments:", error);
        } finally {
            setIsLoadingAssignments(false);
        }
    };

    const fetchResults = async () => {
        if (!school) return;
        try {
            const results = await getQuizResultsBySchool(school);
            setQuizResults(results);
        } catch (error) {
            console.error("Failed to fetch results:", error);
        }
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.type !== 'text/plain') {
                toast({ variant: 'destructive', title: t('c.afterschool.teacher.SignatureRegisterModal.1'), description: t('c.pe.TheoryExamManagement.1') });
                return;
            }
            const reader = new FileReader();
            reader.onload = (event) => {
                const text = event.target?.result as string;
                setContent(text);
                setFileName(file.name);
                toast({ title: t('c.pe.TheoryExamManagement.2'), description: t('c.pe.TheoryExamManagement.3', { name: file.name }) });
            };
            reader.readAsText(file);
        }
    };

    const handleGenerate = async () => {
        if (!content.trim()) {
            toast({ variant: 'destructive', title: t('c.pe.TournamentManagement.1'), description: t('c.pe.TheoryExamManagement.4') });
            return;
        }

        setIsGenerating(true);
        setShowAnswers(false);

        try {
            const result = await generateQuiz({
                content: content.trim(),
                count: parseInt(questionCount)
            });
            setGeneratedQuiz(result);
            // 모바일에서 생성 완료 시 자동으로 문제지 확인 탭으로 전환
            setMobileTab('quiz');
            toast({ title: t('c.pe.TheoryExamManagement.5'), description: t('c.pe.TheoryExamManagement.6', { length: result.questions.length }) });
        } catch (error) {
            console.error("Quiz generation failed:", error);
            toast({ variant: 'destructive', title: t('c.document_form.92'), description: t('c.pe.TheoryExamManagement.7') });
        } finally {
            setIsGenerating(false);
        }
    };

    const handleUpdateQuestion = (index: number, updatedQuestion: QuizQuestion) => {
        if (!generatedQuiz) return;
        const newQuestions = [...generatedQuiz.questions];
        newQuestions[index] = updatedQuestion;
        setGeneratedQuiz({
            ...generatedQuiz,
            questions: newQuestions
        });
    };

    const handleSaveQuiz = async (silent = false) => {
        if (!school || !generatedQuiz) return;
        
        setIsSaving(true);
        try {
            const saved = await saveQuizToDb(school, {
                school,
                title: generatedQuiz.quizTitle,
                content: content,
                questions: generatedQuiz.questions,
                videoUrl: videoUrl.trim()
            });
            if (!silent) {
                toast({ title: t('c.teacher.homeroom.EditHomeroomStudentDialog.13'), description: t('c.pe.TheoryExamManagement.8') });
            }
            fetchSavedQuizzes();
            return saved;
        } catch (error) {
            console.error("Failed to save quiz:", error);
            if (!silent) toast({ variant: 'destructive', title: t('c.document_form.10') });
        } finally {
            setIsSaving(false);
        }
    };

    const handleNewQuiz = () => {
        setGeneratedQuiz(null);
        setContent('');
        setVideoUrl('');
        setFileName(null);
        setShowAnswers(false);
        setMobileTab('create');
    };

    const handleDeleteQuiz = async (id: string) => {
        if (!school) return;
        try {
            await deleteQuiz(school, id);
            toast({ title: t('p.recalled.2') });
            fetchSavedQuizzes();
        } catch (error) {
            console.error("Failed to delete quiz:", error);
            toast({ variant: 'destructive', title: t('p.inbox.29') });
        }
    };

    const handleCancelAssignment = async (id: string) => {
        if (!school) return;
        try {
            await deleteQuizAssignment(school, id);
            toast({ title: t('c.pe.TheoryExamManagement.9'), description: t('c.pe.TheoryExamManagement.10') });
            fetchAssignments();
        } catch (error) {
            console.error("Failed to cancel assignment:", error);
            toast({ variant: 'destructive', title: t('c.pe.TheoryExamManagement.11') });
        }
    };

    const loadSavedQuiz = (quiz: Quiz) => {
        setContent(quiz.content);
        setVideoUrl(quiz.videoUrl || '');
        setFileName(null);
        setGeneratedQuiz({
            quizTitle: quiz.title,
            questions: quiz.questions
        });
        setShowAnswers(false);
        // 불러온 즉시 문제지 확인 탭으로 전환
        setMobileTab('quiz');
        toast({ title: t('c.pe.TheoryExamManagement.12'), description: t('c.pe.TheoryExamManagement.13', { title: quiz.title }) });
    };

    const handleCopy = () => {
        if (!generatedQuiz) return;
        const text = generatedQuiz.questions.map((q, i) => {
            let qText = `${i + 1}. ${q.question}\n`;
            if (q.options && q.options.length > 0) {
                qText += q.options.map((opt, oi) => `   ${oi + 1}) ${opt}`).join('\n') + '\n';
            }
            return qText;
        }).join('\n');
        
        navigator.clipboard.writeText(text);
        toast({ title: t('c.pe.TheoryExamManagement.14'), description: t('c.pe.TheoryExamManagement.15') });
    };

    const getTypeBadge = (type: string) => {
        switch (type) {
            case 'multiple-choice': return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] px-1.5 py-0 h-5">{t('c.pe.TheoryExamManagement.16')}</Badge>;
            case 'short-answer': return <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1.5 py-0 h-5">{t('c.pe.TheoryExamManagement.17')}</Badge>;
            case 'ox': return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] px-1.5 py-0 h-5">OX</Badge>;
            case 'fill-in-the-blanks': return <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-[10px] px-1.5 py-0 h-5">{t('c.pe.TheoryExamManagement.18')}</Badge>;
            default: return null;
        }
    };

    const getAssignmentStats = (assignment: QuizAssignment) => {
        const results = quizResults.filter(r => r.assignmentId === assignment.id);
        const uniquePassedIds = new Set(results.filter(r => r.passed).map(r => r.studentId));
        const passCount = uniquePassedIds.size;
        
        let totalCount = 0;
        if (assignment.targetType === 'class') {
            totalCount = allStudents.filter(s => s.grade === assignment.targetGrade && s.classNum === assignment.targetClassNum).length;
        } else if (assignment.targetType === 'grade') {
            totalCount = allStudents.filter(s => s.grade === assignment.targetGrade).length;
        } else if (assignment.targetType === 'school') {
            totalCount = allStudents.length;
        } else {
            const club = sportsClubs.find(c => c.id === assignment.targetClubId);
            totalCount = club?.memberIds.length || 0;
        }
        
        return { passCount, totalCount, results };
    };

    const openDetail = (assignment: QuizAssignment) => {
        setSelectedDetailAssignment(assignment);
        setIsDetailDialogOpen(true);
    };

    // ==========================================
    // 렌더링 세부 뷰 컴포넌트들
    // ==========================================

    // 1. [문제 출제 뷰]
    const renderCreateView = () => (
        <div className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 shadow-2xs p-2.5 sm:p-3 space-y-2">
            {/* 상단 라벨 & 파일 첨부 인라인 */}
            <div className="flex items-center justify-between gap-2 shrink-0">
                <Label htmlFor="content-input" className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    {t('c.pe.TheoryExamManagement.19')}
                </Label>
                
                {/* 텍스트 파일 불러오기 버튼 */}
                <input 
                    ref={fileInputRef}
                    id="file-upload" 
                    type="file" 
                    accept=".txt" 
                    className="hidden" 
                    onChange={handleFileUpload} 
                />
                <Button 
                    type="button"
                    variant="outline" 
                    size="sm" 
                    onClick={() => fileInputRef.current?.click()}
                    className="h-6 px-2 text-[11px] font-bold text-slate-600 border-slate-200 hover:bg-slate-50 shrink-0 flex items-center gap-1"
                >
                    <Upload className="w-3 h-3 text-slate-500" />
                    <span>{fileName ? t('p.parents.history.24') : t('c.pe.TheoryExamManagement.20')}</span>
                </Button>
            </div>

            {/* 파일 선택 시 컴팩트 알림 배지 */}
            {fileName && (
                <div className="shrink-0 flex items-center justify-between text-[11px] bg-indigo-50/80 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200">
                    <span className="truncate font-medium">{t('c.pe.TheoryExamManagement.21', { fileName })}</span>
                    <button 
                        onClick={() => { setFileName(null); setContent(''); }}
                        className="text-indigo-500 hover:text-indigo-800 font-bold ml-1 text-xs"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* 메인 텍스트 영역 (남은 공간을 유연하게 채움) */}
            <div className="flex-1 min-h-[120px] sm:min-h-[140px] flex flex-col">
                <Textarea 
                    id="content-input"
                    placeholder={t('c.pe.TheoryExamManagement.22')}
                    className="flex-1 w-full min-h-0 text-xs sm:text-sm resize-none rounded-lg border-slate-200 focus-visible:ring-1 p-2.5 leading-relaxed bg-slate-50/40"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                />
            </div>

            {/* 유튜브 URL 인라인 입력 */}
            <div className="flex items-center gap-1.5 shrink-0 bg-slate-50 p-1.5 rounded-lg border border-slate-200/80">
                <Youtube className="w-4 h-4 text-red-600 shrink-0 ml-0.5" />
                <Input 
                    id="video-url"
                    placeholder={t('c.pe.TheoryExamManagement.23')}
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    className="h-7 text-[11px] sm:text-xs bg-white border-slate-200 flex-1 min-w-0"
                />
            </div>

            {/* 하단 출제 옵션 및 생성 액션 바 (1줄 컴팩트 배치) */}
            <div className="flex items-center gap-1.5 shrink-0 pt-1">
                <div className="w-[85px] sm:w-[100px] shrink-0">
                    <Select value={questionCount} onValueChange={setQuestionCount}>
                        <SelectTrigger className="h-8 text-xs font-bold bg-slate-50 border-slate-200">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="5" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.24')}</SelectItem>
                            <SelectItem value="10" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.25')}</SelectItem>
                            <SelectItem value="15" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.26')}</SelectItem>
                            <SelectItem value="20" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.27')}</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <Button 
                    className="flex-1 h-8 text-xs sm:text-sm font-bold bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white shadow-xs rounded-lg flex items-center justify-center gap-1.5"
                    onClick={handleGenerate}
                    disabled={isGenerating}
                >
                    {isGenerating ? (
                        <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{t('c.pe.TheoryExamManagement.28')}</span>
                        </>
                    ) : (
                        <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>{t('c.pe.TheoryExamManagement.29')}</span>
                        </>
                    )}
                </Button>
            </div>
        </div>
    );

    // 2. [문제지 확인 / 편집 뷰]
    const renderQuizView = () => {
        if (!generatedQuiz) {
            return (
                <div className="flex flex-col items-center justify-center h-full min-h-[240px] p-6 text-center bg-white rounded-xl border border-dashed border-slate-300 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
                        <FileText className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-bold text-slate-800">{t('c.pe.TheoryExamManagement.30')}</h4>
                        <p className="text-xs text-slate-500 max-w-xs">
                            {t('c.pe.TheoryExamManagement.31')}
                        </p>
                    </div>
                    <Button 
                        size="sm" 
                        variant="outline" 
                        onClick={() => setMobileTab('create')} 
                        className="h-8 text-xs font-bold text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                    >
                        <Sparkles className="w-3.5 h-3.5 mr-1 text-indigo-600" />
                        {t('c.pe.TheoryExamManagement.32')}
                    </Button>
                </div>
            );
        }

        return (
            <div className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
                {/* 퀴즈 헤더 & 컴팩트 액션 툴바 (1줄 고정) */}
                <div className="p-2 sm:p-3 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <Badge className="bg-indigo-600 text-white hover:bg-indigo-600 text-[10px] font-bold px-1.5 h-5 shrink-0">
                            {t('c.pe.TheoryExamManagement.33', { length: generatedQuiz.questions.length })}
                        </Badge>
                        <h3 className="font-bold text-xs sm:text-sm text-slate-800 truncate" title={generatedQuiz.quizTitle}>
                            {generatedQuiz.quizTitle}
                        </h3>
                    </div>

                    {/* 액션 버튼 그룹 */}
                    <div className="flex items-center gap-1 shrink-0">
                        <DistributeQuizDialog 
                            quiz={generatedQuiz}
                            videoUrl={videoUrl}
                            allStudents={allStudents}
                            sportsClubs={sportsClubs}
                            onDistributed={fetchAssignments}
                            onSaveBeforeDistribute={() => handleSaveQuiz(true)}
                            savedQuizzes={savedQuizzes}
                        />

                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => handleSaveQuiz(false)} 
                            disabled={isSaving}
                            className="h-7 px-2 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-100 shrink-0"
                            title={t('c.pe.TheoryExamManagement.34')}
                        >
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 sm:mr-1" />}
                            <span className="hidden sm:inline">{t('save')}</span>
                        </Button>

                        <Button 
                            variant={showAnswers ? "default" : "outline"} 
                            size="sm" 
                            onClick={() => setShowAnswers(!showAnswers)}
                            className={cn(
                                "h-7 px-2 text-xs font-bold shrink-0",
                                showAnswers ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-slate-700 border-slate-200 hover:bg-slate-100"
                            )}
                            title={showAnswers ? t('c.pe.TheoryExamManagement.35') : t('c.pe.TheoryExamManagement.36')}
                        >
                            {showAnswers ? <EyeOff className="h-3.5 w-3.5 sm:mr-1" /> : <Eye className="h-3.5 w-3.5 sm:mr-1" />}
                            <span className="hidden sm:inline">{showAnswers ? t('c.pe.TheoryExamManagement.37') : t('c.pe.TheoryExamManagement.38')}</span>
                        </Button>

                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleCopy}
                            className="h-7 px-2 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-100 shrink-0"
                            title={t('c.pe.TheoryExamManagement.39')}
                        >
                            <Copy className="h-3.5 w-3.5" />
                        </Button>

                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => window.print()}
                            className="h-7 px-2 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-100 shrink-0"
                            title={t('c.pe.TheoryExamManagement.40')}
                        >
                            <Printer className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>

                {/* 문제 목록 컨테이너 (내부만 매끄럽게 스크롤) */}
                <div className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-3 space-y-2.5 overscroll-contain">
                    {generatedQuiz.questions.map((q, idx) => (
                        <div key={idx} className="p-2.5 sm:p-3 rounded-lg border border-slate-200/80 bg-white hover:border-indigo-200 transition-colors space-y-2 shadow-2xs">
                            {/* 질문 헤더 (번호 + 질문 내용 + 유형 배지 + 수정 버튼) */}
                            <div className="flex items-start justify-between gap-1.5">
                                <div className="flex items-start gap-1.5 flex-1 min-w-0">
                                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-black shrink-0 mt-0.5">
                                        {idx + 1}
                                    </span>
                                    <h4 className="font-bold text-xs sm:text-sm text-slate-800 leading-snug break-normal">
                                        {q.question}
                                    </h4>
                                </div>
                                <div className="flex items-center gap-1 shrink-0 ml-1">
                                    {getTypeBadge(q.type)}
                                    <EditQuestionDialog 
                                        question={q} 
                                        onSave={(updated) => handleUpdateQuestion(idx, updated)} 
                                    />
                                </div>
                            </div>

                            {/* 4지선다 옵션 그리드 */}
                            {q.type === 'multiple-choice' && q.options && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6 sm:pl-7">
                                    {q.options.map((opt, oi) => (
                                        <div key={oi} className="flex items-center gap-1.5 text-xs p-1.5 rounded-md border border-slate-100 bg-slate-50/60">
                                            <span className="font-black text-indigo-600 w-3.5 text-[11px]">{oi + 1}.</span>
                                            <span className="text-slate-700 break-normal flex-1">{opt}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* 빈칸 채우기 보기 */}
                            {q.type === 'fill-in-the-blanks' && q.options && (
                                <div className="flex flex-wrap gap-1.5 pl-6 sm:pl-7 items-center text-xs">
                                    <span className="text-slate-500 font-bold text-[11px]">{t('c.pe.TheoryExamManagement.41')}</span>
                                    {q.options.map((opt, oi) => (
                                        <Badge key={oi} variant="secondary" className="text-[11px] py-0 font-medium bg-slate-100 text-slate-800 border-slate-200">
                                            {opt}
                                        </Badge>
                                    ))}
                                </div>
                            )}

                            {/* OX 선택 버튼 */}
                            {q.type === 'ox' && (
                                <div className="flex gap-2.5 pl-6 sm:pl-7">
                                    <div className="flex items-center justify-center w-8 h-8 rounded-lg border-2 border-indigo-200 text-sm font-black text-indigo-500 bg-indigo-50/30">O</div>
                                    <div className="flex items-center justify-center w-8 h-8 rounded-lg border-2 border-rose-200 text-sm font-black text-rose-500 bg-rose-50/30">X</div>
                                </div>
                            )}

                            {/* 정답 및 해설 */}
                            {showAnswers && (
                                <div className="mt-2 p-2 bg-indigo-50/80 border border-indigo-200 rounded-md text-xs space-y-1">
                                    <div className="flex items-center gap-1.5 text-indigo-900 font-bold">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        <span>{t('c.pe.TheoryExamManagement.42', { answer: q.answer })}</span>
                                    </div>
                                    {q.explanation && (
                                        <p className="text-slate-600 text-[11px] leading-relaxed pl-5">
                                            {q.explanation}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    // 3. [보관함 & 실시간 배포 현황 뷰]
    const renderLibraryView = () => (
        <div className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
            {/* 세그먼트 탭 헤더 */}
            <div className="p-1 bg-slate-100/80 border-b border-slate-200 shrink-0 flex items-center gap-1">
                <button
                    type="button"
                    onClick={() => setLibrarySubTab('saved')}
                    className={cn(
                        "flex-1 py-1.5 px-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5",
                        librarySubTab === 'saved'
                            ? "bg-white text-indigo-700 shadow-2xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
                    )}
                >
                    <Library className="w-3.5 h-3.5" />
                    <span>{t('c.pe.TheoryExamManagement.43', { length: savedQuizzes.length })}</span>
                </button>
                <button
                    type="button"
                    onClick={() => setLibrarySubTab('assignments')}
                    className={cn(
                        "flex-1 py-1.5 px-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5",
                        librarySubTab === 'assignments'
                            ? "bg-white text-emerald-700 shadow-2xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
                    )}
                >
                    <History className="w-3.5 h-3.5" />
                    <span>{t('c.pe.TheoryExamManagement.44', { length: assignments.length })}</span>
                </button>
            </div>

            {/* 목록 컨테이너 */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 overscroll-contain">
                {librarySubTab === 'saved' ? (
                    isLoadingQuizzes ? (
                        <div className="flex justify-center p-8"><Loader2 className="w-5 h-5 animate-spin text-indigo-600" /></div>
                    ) : savedQuizzes.length > 0 ? (
                        savedQuizzes.map((quiz) => (
                            <div 
                                key={quiz.id} 
                                className="flex items-center justify-between gap-1.5 p-2 rounded-lg border border-slate-200/70 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all bg-white group"
                            >
                                <button 
                                    type="button"
                                    onClick={() => loadSavedQuiz(quiz)}
                                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                                >
                                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <div className="text-xs font-bold text-slate-800 truncate">{quiz.title}</div>
                                        <div className="text-[10px] text-slate-400">
                                            {t('c.pe.TheoryExamManagement.45', { v: quiz.questions?.length || 0 })}{' '} {quiz.createdAt?.toDate ? format(quiz.createdAt.toDate(), 'yy.MM.dd') : t('c.pe.TheoryExamManagement.46')}
                                        </div>
                                    </div>
                                </button>
                                
                                <div className="flex items-center gap-1 shrink-0">
                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        onClick={() => loadSavedQuiz(quiz)}
                                        className="h-6 px-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                                    >
                                        {t('c.teacher.homeroom.DailyMemoFullscreenModal.7')}
                                    </Button>
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400 hover:text-destructive hover:bg-rose-50">
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle className="text-base">{t('c.pe.TheoryExamManagement.47')}</AlertDialogTitle>
                                                <AlertDialogDescription className="text-xs">
                                                    {t('c.pe.TheoryExamManagement.48', { title: quiz.title })}
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel className="h-8 text-xs">{t('cancel')}</AlertDialogCancel>
                                                <AlertDialogAction onClick={() => handleDeleteQuiz(quiz.id)} className="h-8 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                                    {t('delete')}
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="text-center text-xs text-slate-400 py-10">{t('c.pe.TheoryExamManagement.49')}</div>
                    )
                ) : (
                    isLoadingAssignments ? (
                        <div className="flex justify-center p-8"><Loader2 className="w-5 h-5 animate-spin text-emerald-600" /></div>
                    ) : assignments.length > 0 ? (
                        assignments.map((assignment) => {
                            const { passCount, totalCount } = getAssignmentStats(assignment);
                            const targetLabel = assignment.targetType === 'class' ? 
                                t('c.pe.TheoryExamManagement.50', { targetGrade: assignment.targetGrade, targetClassNum: assignment.targetClassNum }) : 
                                assignment.targetType === 'grade' ? t('c.pe.TheoryExamManagement.51', { targetGrade: assignment.targetGrade }) :
                                assignment.targetType === 'school' ? t('c.pe.AiIntelligenceCenterDialog.8') :
                                `${assignment.targetClubName}`;

                            return (
                                <div 
                                    key={assignment.id} 
                                    className="p-2.5 rounded-lg border border-slate-200 bg-white hover:border-emerald-300 hover:shadow-2xs transition-all space-y-1.5 cursor-pointer"
                                    onClick={() => openDetail(assignment)}
                                >
                                    <div className="flex justify-between items-start gap-1.5">
                                        <div className="min-w-0 flex-1">
                                            <h5 className="font-bold text-xs text-slate-800 truncate">{assignment.quizTitle}</h5>
                                            <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200 mt-0.5 px-1 py-0">
                                                {targetLabel}
                                            </Badge>
                                        </div>
                                        
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className="h-6 w-6 text-slate-400 hover:text-destructive hover:bg-rose-50 shrink-0" 
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle className="text-base">{t('c.pe.TheoryExamManagement.52')}</AlertDialogTitle>
                                                    <AlertDialogDescription className="text-xs">
                                                        {t('c.pe.TheoryExamManagement.53')}
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel className="h-8 text-xs">{t('cancel')}</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleCancelAssignment(assignment.id)} className="h-8 text-xs bg-destructive text-destructive-foreground">
                                                        {t('c.pe.TheoryExamManagement.52')}
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                    
                                    <div className="space-y-1 pt-1">
                                        <div className="flex justify-between text-[10px] font-medium text-slate-500">
                                            <span>{t('c.pe.TheoryExamManagement.54')}</span>
                                            <span className="font-bold text-emerald-600">{t('c.pe.TheoryExamManagement.55', { passCount, totalCount })}{totalCount > 0 ? Math.round((passCount / totalCount) * 100) : 0}%)</span>
                                        </div>
                                        <Progress value={totalCount > 0 ? (passCount / totalCount) * 100 : 0} className="h-1 bg-slate-100" />
                                    </div>

                                    <div className="text-[10px] text-slate-400 pt-1 flex justify-between items-center">
                                        <span>{t('c.pe.TheoryExamManagement.56')}{' '} {assignment.createdAt?.toDate ? format(assignment.createdAt.toDate(), 'yy.MM.dd HH:mm') : '-'}</span>
                                        <span className="text-indigo-600 font-bold flex items-center text-[10px]">
                                            {t('c.teacher.homeroom.seating.SeatingPraiseWidget.6')}{' '} <ChevronRight className="h-3 w-3 inline" />
                                        </span>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="text-center text-xs text-slate-400 py-10">{t('c.pe.TheoryExamManagement.57')}</div>
                    )
                )}
            </div>
        </div>
    );

    return (
        <div className="h-full w-full flex flex-col min-h-0 overflow-hidden space-y-1 sm:space-y-1.5">
            {/* 1. 최상단 컴팩트 툴바 (제목 + 새 퀴즈 버튼 + 모바일 세그먼트 탭) */}
            <div className="bg-white px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-1.5 shrink-0">
                {/* 제목 및 새 퀴즈 버튼 */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center text-white shadow-2xs shrink-0">
                            <BrainCircuit className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </div>
                        <span className="font-black text-xs sm:text-sm text-slate-900 whitespace-nowrap">
                            {t('c.pe.TheoryExamManagement.58')}
                        </span>
                        <span className="hidden md:inline text-[11px] text-slate-500 font-normal">
                            {t('c.pe.TheoryExamManagement.59')}
                        </span>
                    </div>

                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={handleNewQuiz} 
                        className="h-6 sm:h-7 px-2 text-xs font-bold text-indigo-700 border-indigo-200 bg-indigo-50/50 hover:bg-indigo-100 shrink-0"
                    >
                        <PlusCircle className="mr-1 h-3 w-3 sm:h-3.5 sm:w-3.5 text-indigo-600" /> 
                        <span>{t('c.pe.TheoryExamManagement.60')}</span>
                    </Button>
                </div>

                {/* 모바일 세그먼트 탭 바 (lg 미만 화면 전용 - 스크롤 없이 원터치 화면 전환) */}
                <div className="flex lg:hidden items-center bg-slate-100 p-0.5 rounded-lg shrink-0 text-xs">
                    <button
                        type="button"
                        onClick={() => setMobileTab('create')}
                        className={cn(
                            "flex-1 py-1 text-center font-bold rounded-md transition-all flex items-center justify-center gap-1 text-[11px]",
                            mobileTab === 'create' ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600"
                        )}
                    >
                        <Sparkles className="w-3 h-3" />
                        <span>{t('c.pe.TheoryExamManagement.61')}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileTab('quiz')}
                        className={cn(
                            "flex-1 py-1 text-center font-bold rounded-md transition-all flex items-center justify-center gap-1 text-[11px]",
                            mobileTab === 'quiz' ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600"
                        )}
                    >
                        <FileText className="w-3 h-3" />
                        <span>{t('c.pe.TheoryExamManagement.62')}</span>
                        {generatedQuiz && (
                            <span className="w-3.5 h-3.5 rounded-full bg-indigo-600 text-white text-[9px] flex items-center justify-center ml-0.5 font-bold">
                                {generatedQuiz.questions.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileTab('library')}
                        className={cn(
                            "flex-1 py-1 text-center font-bold rounded-md transition-all flex items-center justify-center gap-1 text-[11px]",
                            mobileTab === 'library' ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600"
                        )}
                    >
                        <Library className="w-3 h-3" />
                        <span>{t('c.pe.TheoryExamManagement.63')}</span>
                    </button>
                </div>
            </div>

            {/* 2. 메인 바디 영역 */}
            {/* 모바일 화면 (lg:hidden): 선택된 단일 탭만 100% 수납하여 Zero-Scroll 실현 */}
            <div className="flex-1 min-h-0 flex flex-col lg:hidden overflow-hidden">
                {mobileTab === 'create' && renderCreateView()}
                {mobileTab === 'quiz' && renderQuizView()}
                {mobileTab === 'library' && renderLibraryView()}
            </div>

            {/* 데스크톱 화면 (lg:flex): 2패널 (좌: 출제 및 보관함 서브탭 / 우: 생성 문제지 뷰어) */}
            <div className="hidden lg:flex flex-1 min-h-0 gap-2.5 overflow-hidden">
                {/* 좌측 패널 (출제 & 보관함) */}
                <div className="w-[380px] xl:w-[420px] shrink-0 flex flex-col h-full min-h-0 space-y-1.5">
                    {/* 데스크톱 좌측 패널 탭 */}
                    <div className="bg-slate-100 p-0.5 rounded-xl flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => setMobileTab('create')}
                            className={cn(
                                "flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1",
                                mobileTab === 'create' ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                            )}
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{t('c.pe.TheoryExamManagement.61')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setMobileTab('library')}
                            className={cn(
                                "flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1",
                                mobileTab === 'library' ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                            )}
                        >
                            <Library className="w-3.5 h-3.5" />
                            <span>{t('c.pe.TheoryExamManagement.64', { v: savedQuizzes.length + assignments.length })}</span>
                        </button>
                    </div>

                    <div className="flex-1 min-h-0 overflow-hidden">
                        {mobileTab === 'create' ? renderCreateView() : renderLibraryView()}
                    </div>
                </div>

                {/* 우측 패널 (문제지 확인 & 편집) */}
                <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden">
                    {renderQuizView()}
                </div>
            </div>

            {/* 배포 현황 상세 모달 Dialog */}
            <Dialog open={isDetailDialogOpen} onOpenChange={setIsDetailDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-4 sm:p-6">
                    <DialogHeader className="shrink-0 pb-2">
                        <DialogTitle className="text-base sm:text-lg">
                            {t('c.pe.TheoryExamManagement.65', { quizTitle: selectedDetailAssignment?.quizTitle })}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {selectedDetailAssignment?.targetType === 'class' ? 
                                t('c.pe.TheoryExamManagement.50', { targetGrade: selectedDetailAssignment.targetGrade, targetClassNum: selectedDetailAssignment.targetClassNum }) : 
                                selectedDetailAssignment?.targetType === 'grade' ? t('c.pe.TheoryExamManagement.51', { targetGrade: selectedDetailAssignment.targetGrade }) :
                                selectedDetailAssignment?.targetType === 'school' ? t('c.pe.AiIntelligenceCenterDialog.8') :
                                `${selectedDetailAssignment?.targetClubName}`}
                            {t('c.pe.TheoryExamManagement.66')}
                        </DialogDescription>
                    </DialogHeader>
                    
                    <div className="flex-1 min-h-0 overflow-y-auto pr-1 py-2 space-y-4 overscroll-contain">
                        {selectedDetailAssignment && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                                    <Card className="bg-slate-50 border-slate-200">
                                        <CardContent className="p-3 text-center space-y-0.5">
                                            <p className="text-[10px] text-slate-500 uppercase font-bold">{t('c.pe.TheoryExamManagement.67')}</p>
                                            <p className="text-xl sm:text-2xl font-bold text-slate-800">{t('c.pe.TheoryExamManagement.68', { totalCount: getAssignmentStats(selectedDetailAssignment).totalCount })}</p>
                                        </CardContent>
                                    </Card>
                                    <Card className="bg-emerald-50 border-emerald-200">
                                        <CardContent className="p-3 text-center space-y-0.5">
                                            <p className="text-[10px] text-emerald-600 uppercase font-bold">{t('c.pe.TheoryExamManagement.69')}</p>
                                            <p className="text-xl sm:text-2xl font-bold text-emerald-700">{t('c.pe.TheoryExamManagement.70', { passCount: getAssignmentStats(selectedDetailAssignment).passCount })}</p>
                                        </CardContent>
                                    </Card>
                                    <Card className="bg-amber-50 border-amber-200">
                                        <CardContent className="p-3 text-center space-y-0.5">
                                            <p className="text-[10px] text-amber-600 uppercase font-bold">{t('c.pe.TheoryExamManagement.71')}</p>
                                            <p className="text-xl sm:text-2xl font-bold text-amber-700">
                                                {t('c.teacher.homeroom.seating.TeamListModal.4', { v: getAssignmentStats(selectedDetailAssignment).totalCount - getAssignmentStats(selectedDetailAssignment).passCount })}
                                            </p>
                                        </CardContent>
                                    </Card>
                                </div>

                                <div className="border border-slate-200 rounded-lg overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-slate-50">
                                            <TableRow>
                                                <TableHead className="text-xs h-8">{t('c.pe.TheoryExamManagement.72')}</TableHead>
                                                <TableHead className="text-xs h-8">{t('student.number')}</TableHead>
                                                <TableHead className="text-xs h-8">{t('student.name')}</TableHead>
                                                <TableHead className="text-xs h-8">{t('teacher_page.status')}</TableHead>
                                                <TableHead className="text-xs h-8">{t('c.pe.TheoryExamManagement.73')}</TableHead>
                                                <TableHead className="text-xs h-8">{t('c.pe.RecordBrowser.63')}</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {(() => {
                                                const { results } = getAssignmentStats(selectedDetailAssignment);
                                                let targetStudentsList: Student[] = [];
                                                if (selectedDetailAssignment.targetType === 'class') {
                                                    targetStudentsList = allStudents.filter(s => s.grade === selectedDetailAssignment.targetGrade && s.classNum === selectedDetailAssignment.targetClassNum);
                                                } else if (selectedDetailAssignment.targetType === 'grade') {
                                                    targetStudentsList = allStudents.filter(s => s.grade === selectedDetailAssignment.targetGrade);
                                                } else if (selectedDetailAssignment.targetType === 'school') {
                                                    targetStudentsList = allStudents;
                                                } else {
                                                    targetStudentsList = allStudents.filter(s => sportsClubs.find(c => c.id === selectedDetailAssignment.targetClubId)?.memberIds.includes(s.id));
                                                }
                                                
                                                return targetStudentsList.sort((a, b) => {
                                                    if (a.grade !== b.grade) return parseInt(a.grade) - parseInt(b.grade);
                                                    if (a.classNum !== b.classNum) return parseInt(a.classNum) - parseInt(b.classNum);
                                                    return parseInt(a.studentNum) - parseInt(b.studentNum);
                                                }).map(student => {
                                                    const result = results.find(r => r.studentId === student.id);
                                                    return (
                                                        <TableRow key={student.id} className="text-xs">
                                                            <TableCell className="py-2">{student.grade}-{student.classNum}</TableCell>
                                                            <TableCell className="py-2">{student.studentNum}</TableCell>
                                                            <TableCell className="py-2 font-medium">{student.name}</TableCell>
                                                            <TableCell className="py-2">
                                                                {result ? (
                                                                    result.passed ? 
                                                                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 text-[10px] py-0">{t('c.pe.TheoryExamManagement.74')}</Badge> : 
                                                                        <Badge variant="destructive" className="text-[10px] py-0">{t('c.pe.TheoryExamManagement.75')}</Badge>
                                                                ) : (
                                                                    <Badge variant="outline" className="text-slate-400 text-[10px] py-0">{t('c.pe.TheoryExamManagement.76')}</Badge>
                                                                )}
                                                            </TableCell>
                                                            <TableCell className="py-2">
                                                                {result ? `${result.score} / ${result.total}` : '-'}
                                                            </TableCell>
                                                            <TableCell className="py-2 text-[10px] text-slate-400">
                                                                {result?.createdAt?.toDate ? format(result.createdAt.toDate(), 'yy.MM.dd HH:mm') : '-'}
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                });
                                            })()}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        )}
                    </div>
                    
                    <DialogFooter className="shrink-0 pt-2">
                        <Button variant="outline" size="sm" onClick={() => setIsDetailDialogOpen(false)} className="h-8 text-xs font-bold">
                            {t('close')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <style jsx global>{`
                @media print {
                    .print-hidden { display: none !important; }
                    header, footer, .sidebar, .tabs-list { display: none !important; }
                    .card { border: none !important; box-shadow: none !important; }
                }
            `}</style>
        </div>
    );
}

function EditQuestionDialog({ question, onSave }: { question: QuizQuestion, onSave: (updated: QuizQuestion) => void }) {
  const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [edited, setEdited] = useState<QuizQuestion>({ ...question });

    useEffect(() => {
        if (isOpen) setEdited({ ...question });
    }, [isOpen, question]);

    const handleSave = () => {
        onSave(edited);
        setIsOpen(false);
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 print:hidden">
                    <Pencil className="h-3 w-3" />
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-4 sm:p-6">
                <DialogHeader className="shrink-0 pb-2">
                    <DialogTitle className="text-base">{t('c.pe.TheoryExamManagement.77')}</DialogTitle>
                    <DialogDescription className="text-xs">{t('c.pe.TheoryExamManagement.78')}</DialogDescription>
                </DialogHeader>
                <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 py-2 text-xs overscroll-contain">
                    <div className="space-y-1">
                        <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.79')}</Label>
                        <Textarea 
                            value={edited.question} 
                            onChange={e => setEdited({...edited, question: e.target.value})}
                            className="text-xs resize-none min-h-[60px]"
                        />
                    </div>
                    
                    {edited.options && (
                        <div className="space-y-1">
                            <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.80')}</Label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {edited.options.map((opt, i) => (
                                    <div key={i} className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-slate-400 w-3">{i+1}</span>
                                        <Input 
                                            value={opt} 
                                            onChange={e => {
                                                const newOpts = [...edited.options!];
                                                newOpts[i] = e.target.value;
                                                setEdited({...edited, options: newOpts});
                                            }}
                                            className="h-7 text-xs"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                            <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.81')}</Label>
                            {edited.type === 'ox' ? (
                                <Select value={edited.answer} onValueChange={v => setEdited({...edited, answer: v})}>
                                    <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="O" className="text-xs font-bold">O</SelectItem>
                                        <SelectItem value="X" className="text-xs font-bold">X</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Input 
                                    value={edited.answer} 
                                    onChange={e => setEdited({...edited, answer: e.target.value})}
                                    className="h-7 text-xs"
                                />
                            )}
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs font-bold">{t('c.teacher.homeroom.seating.TransferRequestDialog.6')}</Label>
                            <Badge variant="secondary" className="h-7 w-full justify-center text-xs font-bold">
                                {edited.type === 'multiple-choice' ? t('c.pe.TheoryExamManagement.16') : 
                                 edited.type === 'short-answer' ? t('c.pe.TheoryExamManagement.17') :
                                 edited.type === 'ox' ? 'OX' : t('c.pe.TheoryExamManagement.82')}
                            </Badge>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.83')}</Label>
                        <Textarea 
                            value={edited.explanation} 
                            onChange={e => setEdited({...edited, explanation: e.target.value})}
                            className="text-xs resize-none min-h-[60px]"
                        />
                    </div>
                </div>
                <DialogFooter className="shrink-0 pt-2 flex justify-end gap-2">
                    <DialogClose asChild><Button variant="outline" size="sm" className="h-8 text-xs font-bold">{t('cancel')}</Button></DialogClose>
                    <Button onClick={handleSave} size="sm" className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white">{t('c.pe.TheoryExamManagement.84')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function DistributeQuizDialog({ 
    quiz, 
    videoUrl, 
    allStudents, 
    sportsClubs, 
    onDistributed, 
    onSaveBeforeDistribute,
    savedQuizzes 
}: { 
    quiz: QuizOutput, 
    videoUrl: string, 
    allStudents: Student[], 
    sportsClubs: SportsClub[], 
    onDistributed: () => void, 
    onSaveBeforeDistribute: () => Promise<any>,
    savedQuizzes: Quiz[]
}) {
  const { t } = useTranslation();
    const { user } = useAuth();
    const school = 'KISH';
    const { toast } = useToast();
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const [targetType, setTargetType] = useState<'class' | 'grade' | 'school' | 'club'>('class');
    const [selectedGrade, setSelectedGrade] = useState('');
    const [selectedClassNum, setSelectedClassNum] = useState('');
    const [selectedGrades, setSelectedGrades] = useState<string[]>([]); 
    const [selectedClubId, setSelectedClubId] = useState('');

    const { grades, classNumsByGrade } = useMemo(() => {
        const grades = [...new Set(allStudents.map(s => String(s.grade || '')).filter(Boolean))].sort((a,b) => parseInt(a) - parseInt(b));
        const classNumsByGrade: Record<string, string[]> = {};
        grades.forEach(grade => {
            classNumsByGrade[grade] = [...new Set(allStudents.filter(s => s.grade === grade).map(s => String(s.classNum || '')).filter(Boolean))].sort((a,b) => parseInt(a) - parseInt(b));
        });
        return { grades, classNumsByGrade };
    }, [allStudents]);

    const handleDistribute = async () => {
        if (!school || !quiz) return;
        
        setIsSubmitting(true);
        try {
            // 배포 전 라이브러리에 저장 확인 및 자동 저장
            const isAlreadySaved = savedQuizzes.some(q => q.title === quiz.quizTitle);
            let quizIdToUse = 'temp-' + uuidv4();
            
            if (!isAlreadySaved) {
                const saved = await onSaveBeforeDistribute();
                if (saved && saved.id) quizIdToUse = saved.id;
            }

            const baseAssignment: any = {
                quizId: quizIdToUse, 
                quizTitle: quiz.quizTitle,
                questions: quiz.questions,
                videoUrl: videoUrl.trim(),
                school,
                targetType,
            };

            if (targetType === 'class') {
                if (!selectedGrade || !selectedClassNum) {
                    toast({ variant: 'destructive', title: t('c.pe.TheoryExamManagement.85'), description: t('c.pe.TheoryExamManagement.86') });
                    setIsSubmitting(false);
                    return;
                }
                await distributeQuiz(school, { ...baseAssignment, targetGrade: selectedGrade, targetClassNum: selectedClassNum });
            } else if (targetType === 'grade') {
                if (selectedGrades.length === 0) {
                    toast({ variant: 'destructive', title: t('c.pe.TheoryExamManagement.85'), description: t('c.pe.TheoryExamManagement.87') });
                    setIsSubmitting(false);
                    return;
                }
                for (const grade of selectedGrades) {
                    await distributeQuiz(school, { ...baseAssignment, targetGrade: grade });
                }
            } else if (targetType === 'school') {
                await distributeQuiz(school, baseAssignment);
            } else if (targetType === 'club') {
                if (!selectedClubId) {
                    toast({ variant: 'destructive', title: t('c.pe.TheoryExamManagement.85'), description: t('c.pe.TheoryExamManagement.88') });
                    setIsSubmitting(false);
                    return;
                }
                const club = sportsClubs.find(c => c.id === selectedClubId);
                await distributeQuiz(school, { ...baseAssignment, targetClubId: selectedClubId, targetClubName: club?.name || '알 수 없는 클럽' });
            }

            toast({ title: t('c.pe.TheoryExamManagement.90'), description: t('c.pe.TheoryExamManagement.91') });
            onDistributed();
            setIsOpen(false);
        } catch (error) {
            console.error("Failed to distribute quiz:", error);
            toast({ variant: 'destructive', title: t('c.pe.TheoryExamManagement.92') });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="default" size="sm" className="h-7 px-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0">
                    <Send className="h-3.5 w-3.5 sm:mr-1" />
                    <span>{t('c.pe.TheoryExamManagement.93')}</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] flex flex-col p-4 sm:p-6">
                <DialogHeader className="shrink-0 pb-2">
                    <DialogTitle className="text-base">{t('c.pe.TheoryExamManagement.94')}</DialogTitle>
                    <DialogDescription className="text-xs">{t('c.pe.TheoryExamManagement.95')}</DialogDescription>
                </DialogHeader>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-3 py-2 text-xs overscroll-contain">
                    <div className="space-y-1">
                        <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.96')}</Label>
                        <Select value={targetType} onValueChange={(v) => setTargetType(v as any)}>
                            <SelectTrigger className="h-8 text-xs font-bold"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="class" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.97')}</SelectItem>
                                <SelectItem value="grade" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.98')}</SelectItem>
                                <SelectItem value="school" className="text-xs font-bold">{t('c.pe.AiIntelligenceCenterDialog.8')}</SelectItem>
                                <SelectItem value="club" className="text-xs font-bold">{t('c.pe.TheoryExamManagement.99')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {targetType === 'class' && (
                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">{t('student.grade')}</Label>
                                <Select value={selectedGrade} onValueChange={setSelectedGrade}>
                                    <SelectTrigger className="h-8 text-xs font-bold"><SelectValue placeholder={t('p.field_trip_registry.8')} /></SelectTrigger>
                                    <SelectContent>
                                        {grades.map(g => <SelectItem key={g} value={g} className="text-xs font-bold">{t('p.field_trip_registry.10', { g })}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">{t('student.class')}</Label>
                                <Select value={selectedClassNum} onValueChange={setSelectedClassNum} disabled={!selectedGrade}>
                                    <SelectTrigger className="h-8 text-xs font-bold"><SelectValue placeholder={t('c.pe.TheoryExamManagement.100')} /></SelectTrigger>
                                    <SelectContent>
                                        {classNumsByGrade[selectedGrade]?.map(c => <SelectItem key={c} value={c} className="text-xs font-bold">{t('c.pe.AiIntelligenceCenterDialog.24', { c })}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    )}

                    {targetType === 'grade' && (
                        <div className="space-y-1">
                            <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.101')}</Label>
                            <div className="grid grid-cols-3 gap-2 p-2 border border-slate-200 rounded-lg bg-slate-50/50">
                                {grades.map(g => (
                                    <div key={g} className="flex items-center gap-1.5">
                                        <Checkbox 
                                            id={`grade-${g}`} 
                                            checked={selectedGrades.includes(g)}
                                            onCheckedChange={(checked) => {
                                                if (checked) setSelectedGrades([...selectedGrades, g]);
                                                else setSelectedGrades(selectedGrades.filter(sg => sg !== g));
                                            }}
                                        />
                                        <Label htmlFor={`grade-${g}`} className="text-xs cursor-pointer font-bold">{t('p.field_trip_registry.10', { g })}</Label>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {targetType === 'club' && (
                        <div className="space-y-1">
                            <Label className="text-xs font-bold">{t('c.pe.TheoryExamManagement.102')}</Label>
                            <Select value={selectedClubId} onValueChange={setSelectedClubId}>
                                <SelectTrigger className="h-8 text-xs font-bold"><SelectValue placeholder={t('c.pe.Ranking.10')} /></SelectTrigger>
                                <SelectContent>
                                    {sportsClubs.map(club => <SelectItem key={club.id} value={club.id} className="text-xs font-bold">{club.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    {targetType === 'school' && (
                        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-xs text-indigo-900 font-bold text-center">
                            {t('c.pe.TheoryExamManagement.103')}
                        </div>
                    )}
                </div>
                <DialogFooter className="shrink-0 pt-2 flex justify-end gap-2">
                    <DialogClose asChild><Button variant="outline" size="sm" className="h-8 text-xs font-bold">{t('cancel')}</Button></DialogClose>
                    <Button onClick={handleDistribute} disabled={isSubmitting || !quiz} size="sm" className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                        {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Send className="h-3.5 w-3.5 mr-1" />}
                        {t('c.pe.TheoryExamManagement.104')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
