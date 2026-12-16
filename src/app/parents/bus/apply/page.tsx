'use client';
import React, { useState, useEffect } from 'react';
import { getStudents, getDestinations, addStudent, addSuggestedDestination, updateStudent } from '@/lib/kisbus';
import { Destination, NewStudent, Student } from '@/lib/kisbus/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { UserPlus, Bus, Clock, Plus, Trash2, Users, ArrowLeft, Home, Sparkles, Search, Check, Info, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Combobox } from '@/components/ui/combobox';
import { useTranslation } from '@/hooks/use-translation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/use-auth';
import { BusSafetyConsentModal, BUS_SAFETY_CONSENT_STORAGE_KEY } from '@/components/bus/BusSafetyConsentModal';

interface SiblingEntry {
    nameKo: string;
    nameEn: string;
    grade: string;
    studentClass: string;
    gender: 'Male' | 'Female';
    schoolName?: string;
    isExternal?: boolean;
}

export default function ApplyPage() {
    const { t } = useTranslation();
    const router = useRouter();
    const { profile } = useAuth();
    const [isConsentModalOpen, setIsConsentModalOpen] = useState(false);

    useEffect(() => {
        try {
            const storedConsent = localStorage.getItem(BUS_SAFETY_CONSENT_STORAGE_KEY);
            if (!storedConsent) {
                setIsConsentModalOpen(true);
            }
        } catch (e) {
            setIsConsentModalOpen(true);
        }
    }, []);

    const [destinations, setDestinations] = useState<Destination[]>([]);
    const [allStudents, setAllStudents] = useState<Student[]>([]);
    
    // Main student state (auto-populated from profile)
    const [nameKo, setNameKo] = useState('');
    const [nameEn, setNameEn] = useState('');
    const [grade, setGrade] = useState('');
    const [studentClass, setStudentClass] = useState('');
    const [gender, setGender] = useState<'Male' | 'Female'>('Male');
    const [contact, setContact] = useState('');
    
    // Sibling state
    const [hasSiblings, setHasSiblings] = useState(false);
    const [siblings, setSiblings] = useState<SiblingEntry[]>([]);
    const [siblingSearchQuery, setSiblingSearchQuery] = useState('');

    // Destination States
    const [primaryDestinationId, setPrimaryDestinationId] = useState<string | null>(null);
    const [hasDifferentReturnDest, setHasDifferentReturnDest] = useState(false);

    const [morningDestinationId, setMorningDestinationId] = useState<string | null>(null);
    const [useCustomMorningDest, setUseCustomMorningDest] = useState(false);
    const [customMorningDestName, setCustomMorningDestName] = useState('');

    const [afternoonDestinationId, setAfternoonDestinationId] = useState<string | null>(null);
    const [useCustomAfternoonDest, setUseCustomAfternoonDest] = useState(false);
    const [customAfternoonDestName, setCustomAfternoonDestName] = useState('');

    const { toast } = useToast();

    // 1. 학부모 로그인 프로필 데이터 자동 채움 (한글/영문 성명, 학년, 반, 연락처, 거주 정류장, 연동 형제 목록)
    useEffect(() => {
        if (profile) {
            if (profile.studentName) setNameKo(profile.studentName);
            if (profile.studentNameEn || profile.studentName) setNameEn(profile.studentNameEn || profile.studentName || '');
            if (profile.studentGrade) setGrade(String(profile.studentGrade));
            if (profile.studentClass) setStudentClass(String(profile.studentClass));
            if (profile.parentPhone) setContact(profile.parentPhone);

            // 거주지 정류장 프로필 자동 적용
            if (profile.residenceDestinationId) {
                setPrimaryDestinationId(profile.residenceDestinationId);
                setMorningDestinationId(profile.residenceDestinationId);
                setAfternoonDestinationId(profile.residenceDestinationId);
            }
            if (profile.customResidenceDestination) {
                setUseCustomMorningDest(true);
                setCustomMorningDestName(profile.customResidenceDestination);
                setUseCustomAfternoonDest(true);
                setCustomAfternoonDestName(profile.customResidenceDestination);
            }

            if (profile.linkedStudents && profile.linkedStudents.length > 0) {
                setHasSiblings(true);
                setSiblings(profile.linkedStudents.map(s => ({
                    nameKo: s.nameKo,
                    nameEn: s.nameEn || s.nameKo,
                    grade: s.grade,
                    studentClass: s.studentClass || '1',
                    gender: s.gender || 'Male',
                    schoolName: '초등학교',
                    isExternal: false
                })));
            }
        }
    }, [profile]);

    useEffect(() => {
        const fetchData = async () => {
            const [destinationsData, studentsData] = await Promise.all([
                getDestinations(),
                getStudents()
            ]);
            destinationsData.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
            setDestinations(destinationsData);
            setAllStudents(studentsData);
        };
        fetchData();
    }, []);

    const destinationOptions = destinations.map(d => ({ value: d.id, label: d.name }));

    // 대표 거주지 목적지 선택 시 등/하교 목적지 일괄 세팅
    const handleSelectPrimaryDestination = (destId: string | null) => {
        setPrimaryDestinationId(destId);
        setMorningDestinationId(destId);
        if (!hasDifferentReturnDest) {
            setAfternoonDestinationId(destId);
        }
    };

    // 동일 연락처/프로필 기반 연동 추천 자녀 목록
    const suggestedSiblings = allStudents.filter(s => {
        if (!contact) return false;
        const cleanContact = contact.replace(/\D/g, '');
        const sContact = (s.contact || '').replace(/\D/g, '');
        const isSamePhone = cleanContact.length > 5 && sContact.length > 5 && cleanContact === sContact;
        const isDifferentStudent = s.nameKo !== nameKo && s.name !== nameEn;
        return isSamePhone && isDifferentStudent;
    });

    // 시스템 등록 학생 검색 필터
    const searchFilteredStudents = siblingSearchQuery.trim().length >= 1
        ? allStudents.filter(s => 
            (s.nameKo?.includes(siblingSearchQuery.trim()) || s.name?.toLowerCase().includes(siblingSearchQuery.trim().toLowerCase())) &&
            s.nameKo !== nameKo
        ).slice(0, 5)
        : [];

    const handleAddSuggestedSibling = (student: Student) => {
        const exists = siblings.some(sib => sib.nameKo === student.nameKo || sib.nameEn === student.name);
        if (exists) {
            toast({ title: t('p.parents.bus.apply.2'), description: t('p.parents.bus.apply.3') });
            return;
        }
        setSiblings([...siblings, {
            nameKo: student.nameKo || student.name,
            nameEn: student.nameEn || student.name,
            grade: student.grade || '1',
            studentClass: student.class || '1',
            gender: (student.gender as 'Male' | 'Female') || 'Male',
            schoolName: '초등학교',
            isExternal: false
        }]);
    };

    const handleAddManualSibling = () => {
        setSiblings([...siblings, { 
            nameKo: '', 
            nameEn: '', 
            grade: '', 
            studentClass: '', 
            gender: 'Male',
            schoolName: '초등학교',
            isExternal: false
        }]);
    };

    const handleRemoveSibling = (index: number) => {
        setSiblings(siblings.filter((_, i) => i !== index));
    };

    const updateSibling = (index: number, field: keyof SiblingEntry, value: any) => {
        const newSiblings = [...siblings];
        newSiblings[index] = { ...newSiblings[index], [field]: value } as SiblingEntry;
        setSiblings(newSiblings);
    };

    const validateAllStudents = () => {
        if (!nameKo.trim() || !nameEn.trim() || !grade.trim() || !studentClass.trim() || !gender) {
            toast({ title: t('error'), description: t('p.parents.bus.apply.4'), variant: "destructive" });
            return false;
        }
        
        if (hasSiblings) {
            for (let i = 0; i < siblings.length; i++) {
                const s = siblings[i];
                if (!s.nameKo.trim() || !s.grade.trim() || !s.gender) {
                    toast({ title: t('error'), description: t('p.parents.bus.apply.5', { v: i + 1 }), variant: "destructive" });
                    return false;
                }
            }
        }
        return true;
    };

    const findStudentInList = (sNameKo: string, sNameEn: string, sGrade: string, sClass: string): Student | undefined => {
        return allStudents.find(s => 
            (s.nameKo === sNameKo.trim() || s.nameEn === sNameEn.trim() || s.name === sNameEn.trim()) && 
            s.grade === sGrade.trim() && 
            s.class === sClass.trim()
        );
    };
    
    const processStudentApplication = async (studentData: {nameKo: string, nameEn: string, grade: string, studentClass: string, gender: 'Male'|'Female', contact: string, siblingGroupId?: string | null}, appData: Partial<Student>) => {
        const existingStudent = findStudentInList(studentData.nameKo, studentData.nameEn, studentData.grade, studentData.studentClass);
        
        if (existingStudent) {
            const updatePayload = {
                ...appData,
                name: studentData.nameEn.trim() || studentData.nameKo.trim(),
                nameKo: studentData.nameKo.trim(),
                nameEn: studentData.nameEn.trim() || studentData.nameKo.trim(),
                grade: studentData.grade.trim(),
                class: studentData.studentClass.trim(),
                gender: studentData.gender,
                contact: studentData.contact.trim(),
                applicationStatus: 'pending' as const,
                siblingGroupId: studentData.siblingGroupId || existingStudent.siblingGroupId
            };
            await updateStudent(existingStudent.id, updatePayload);
            return existingStudent.id;
        } else {
            const newStudentPayload: NewStudent = {
                name: studentData.nameEn.trim() || studentData.nameKo.trim(),
                nameKo: studentData.nameKo.trim(),
                nameEn: studentData.nameEn.trim() || studentData.nameKo.trim(),
                grade: studentData.grade.trim(),
                class: studentData.studentClass.trim(),
                gender: studentData.gender,
                contact: studentData.contact.trim(),
                morningDestinationId: appData.morningDestinationId || null,
                afternoonDestinationId: appData.afternoonDestinationId || null,
                afterSchoolDestinations: appData.afterSchoolDestinations || {},
                satMorningDestinationId: appData.satMorningDestinationId || null,
                satAfternoonDestinationId: appData.satAfternoonDestinationId || null,
                suggestedMorningDestination: appData.suggestedMorningDestination || null,
                suggestedAfternoonDestination: appData.suggestedAfternoonDestination || null,
                suggestedSatMorningDestination: appData.suggestedSatMorningDestination || null,
                suggestedSatAfternoonDestination: appData.suggestedSatAfternoonDestination || null,
                applicationStatus: 'pending',
                siblingGroupId: studentData.siblingGroupId || null
            };
            const added = await addStudent(newStudentPayload);
            return added.id;
        }
    };

    const handleMainSubmit = async () => {
        if (!validateAllStudents()) return;
        
        const hasMorningSelection = !useCustomMorningDest && (morningDestinationId || primaryDestinationId);
        const hasCustomMorning = useCustomMorningDest && customMorningDestName.trim();
        const effectiveMorningId = useCustomMorningDest ? null : (morningDestinationId || primaryDestinationId);

        const hasAfternoonSelection = !useCustomAfternoonDest && (afternoonDestinationId || primaryDestinationId);
        const hasCustomAfternoon = useCustomAfternoonDest && customAfternoonDestName.trim();
        const effectiveAfternoonId = useCustomAfternoonDest ? null : (afternoonDestinationId || primaryDestinationId);

        if (!hasMorningSelection && !hasCustomMorning && !hasAfternoonSelection && !hasCustomAfternoon) {
            toast({ title: t('error'), description: t('p.parents.bus.apply.6'), variant: "destructive" });
            return;
        }

        let baseAppData: Partial<Student> = {
            morningDestinationId: effectiveMorningId,
            suggestedMorningDestination: useCustomMorningDest ? customMorningDestName.trim() : null,
            afternoonDestinationId: effectiveAfternoonId,
            suggestedAfternoonDestination: useCustomAfternoonDest ? customAfternoonDestName.trim() : null,
        };

        const siblingGroupId = hasSiblings ? `group_${Date.now()}` : null;

        try {
            if (useCustomMorningDest && customMorningDestName.trim()) {
                await addSuggestedDestination({ name: customMorningDestName.trim() });
            }
            if (useCustomAfternoonDest && customAfternoonDestName.trim()) {
                await addSuggestedDestination({ name: customAfternoonDestName.trim() });
            }

            await processStudentApplication({ nameKo, nameEn, grade, studentClass, gender, contact, siblingGroupId }, baseAppData);

            if (hasSiblings) {
                for (const sib of siblings) {
                    await processStudentApplication({ 
                        nameKo: sib.nameKo, 
                        nameEn: sib.nameEn || sib.nameKo, 
                        grade: sib.grade, 
                        studentClass: sib.studentClass || '1', 
                        gender: sib.gender, 
                        contact: contact, 
                        siblingGroupId 
                    }, baseAppData);
                }
            }

            toast({ 
                title: t('p.parents.bus.apply.7'), 
                description: hasSiblings 
                    ? t('p.parents.bus.apply.8', { nameKo, length: siblings.length }) 
                    : t('p.parents.bus.apply.9', { nameKo }) 
            });

            setPrimaryDestinationId(null);
            setMorningDestinationId(null);
            setCustomMorningDestName('');
            setUseCustomMorningDest(false);
            setAfternoonDestinationId(null);
            setCustomAfternoonDestName('');
            setUseCustomAfternoonDest(false);
            
            const freshStudents = await getStudents();
            setAllStudents(freshStudents);

        } catch (error) {
            console.error("Error submitting main application:", error);
            toast({ title: t('error'), description: t('apply.submit_error'), variant: 'destructive' });
        }
    };

    return (
        <div className="max-w-4xl mx-auto py-4 px-3 sm:py-8 sm:px-4 space-y-4 sm:space-y-6">
            {/* 통일된 상단 네비게이션 헤더 */}
            <div className="flex items-center justify-between print:hidden bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-8 sm:h-9 text-xs sm:text-sm bg-white hover:bg-slate-50 text-slate-700 shadow-2xs font-bold rounded-xl" onClick={() => router.back()}>
                        <ArrowLeft className="h-3.5 w-3.5 sm:mr-1.5" />
                        <span className="hidden sm:inline">{t('back')}</span>
                    </Button>
                    <Button variant="outline" size="sm" className="h-8 sm:h-9 text-xs sm:text-sm bg-white hover:bg-slate-50 text-slate-700 shadow-2xs font-bold rounded-xl" onClick={() => router.push('/parents')}>
                        <Home className="h-3.5 w-3.5 sm:mr-1.5" />
                        <span className="hidden sm:inline">{t('nav.home')}</span>
                    </Button>
                </div>
                <div className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1.5 rounded-xl border border-indigo-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="hidden sm:inline">{t('p.parents.bus.apply.10')}</span>
                    <span className="sm:hidden">{t('p.parents.bus.apply.11')}</span>
                </div>
            </div>

            <div className="flex flex-col items-center gap-4 sm:gap-6 w-full">
                {/* 1. 학생 기본 정보 카드 */}
                <Card className="w-full shadow-sm rounded-2xl border-slate-200 overflow-hidden">
                    <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3 sm:pb-4">
                        <div className="flex items-center justify-between">
                            <CardTitle className="flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
                                <UserPlus className="text-indigo-600 w-4 h-4 sm:w-5 sm:h-5" />
                                {t('apply.base_info.title')}
                            </CardTitle>
                            <span className="text-[11px] sm:text-xs bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-md whitespace-nowrap">
                                {t('p.parents.bus.apply.12')}
                            </span>
                        </div>
                        <CardDescription className="hidden sm:block text-xs text-slate-500 mt-1">
                            {t('p.parents.bus.apply.13')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 sm:space-y-6 pt-4 sm:pt-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/80">
                            <div className="space-y-1.5">
                                <Label htmlFor="nameKo" className="text-xs font-bold text-slate-700">{t('student.name_ko', '성명(한글)')}</Label>
                                <Input id="nameKo" placeholder={t('c.profile_modal.18')} required value={nameKo} onChange={e => setNameKo(e.target.value)} className="bg-white text-xs font-bold" />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="nameEn" className="text-xs font-bold text-slate-700">{t('student.name_en', '성명(영문)')}</Label>
                                <Input id="nameEn" placeholder="Hong Gildong" required value={nameEn} onChange={e => setNameEn(e.target.value)} className="bg-white text-xs" />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="contact" className="text-xs font-bold text-slate-700">{t('student.contact', '학부모 연락처')}</Label>
                                <Input id="contact" placeholder="01012345678" value={contact} onChange={e => setContact(e.target.value)} className="bg-white text-xs font-mono" />
                            </div>
                            <div className="grid grid-cols-3 gap-2 sm:col-span-1">
                                <div className="space-y-1.5">
                                    <Label htmlFor="grade" className="text-xs font-bold text-slate-700">{t('student.grade', '학년')}</Label>
                                    <Input id="grade" placeholder="1" required value={grade} onChange={e => setGrade(e.target.value)} className="bg-white text-xs font-bold text-center" />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="class" className="text-xs font-bold text-slate-700">{t('student.class', '반')}</Label>
                                    <Input id="class" placeholder="1" required value={studentClass} onChange={e => setStudentClass(e.target.value)} className="bg-white text-xs font-bold text-center" />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="gender" className="text-xs font-bold text-slate-700">{t('student.gender', '성별')}</Label>
                                    <Select required value={gender} onValueChange={(v) => setGender(v as 'Male' | 'Female')}>
                                        <SelectTrigger id="gender" className="bg-white text-xs">
                                            <SelectValue placeholder={t('c.document_form.159')} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Male">{t('student.male')}</SelectItem>
                                            <SelectItem value="Female">{t('student.female')}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        {/* 2. 형제/자매 탑승 신청 및 할인 선택 (선택 체크박스) */}
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                            <div className="flex items-center space-x-2">
                                <Checkbox 
                                    id="has-siblings" 
                                    checked={hasSiblings} 
                                    onCheckedChange={(checked) => {
                                        setHasSiblings(checked as boolean);
                                        if (!checked) setSiblings([]);
                                    }} 
                                    className="w-4 h-4 text-indigo-600 rounded"
                                />
                                <Label htmlFor="has-siblings" className="text-xs sm:text-sm font-bold text-slate-900 cursor-pointer flex items-center gap-1.5 flex-wrap">
                                    <span>{t('p.parents.bus.apply.14')}</span>
                                    <span className="text-[11px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded-md hidden sm:inline">
                                        {t('p.parents.bus.apply.15')}
                                    </span>
                                </Label>
                            </div>
                            <p className="hidden sm:block text-xs text-slate-500 pl-6">
                                {t('p.parents.bus.apply.16')}{' '} <strong>{t('p.parents.bus.apply.18')}</strong>{t('p.parents.bus.apply.17')}
                            </p>

                            {hasSiblings && (
                                <div className="space-y-4 pt-3 border-t border-slate-200 animate-in fade-in duration-300">
                                    {/* 1단계: 자동 추천 자녀 (연락처 연동) */}
                                    {suggestedSiblings.length > 0 && (
                                        <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-2">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                                                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                                                <span>{t('p.parents.bus.apply.19')}</span>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {suggestedSiblings.map(student => (
                                                    <button
                                                        key={student.id}
                                                        type="button"
                                                        onClick={() => handleAddSuggestedSibling(student)}
                                                        className="bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 font-bold text-xs px-3 py-1.5 rounded-lg transition flex items-center gap-1 shadow-2xs"
                                                    >
                                                        <Plus className="w-3.5 h-3.5 text-indigo-600" />
                                                        <span>{t('p.parents.bus.apply.20', { grade: student.grade, class: student.class, v: student.nameKo || student.name })}{student.gender === 'Male' ? t('p.parents.bus.apply.21') : t('p.parents.bus.apply.22')})</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* 2단계: 시스템 등록 학생 검색 */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                                                <Search className="w-3.5 h-3.5 text-slate-500" />
                                                <span>{t('p.parents.bus.apply.23')}</span>
                                            </Label>
                                            <button
                                                type="button"
                                                onClick={handleAddManualSibling}
                                                className="text-xs text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                <span>{t('p.parents.bus.apply.24')}</span>
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <Input
                                                placeholder={t('p.parents.bus.apply.25')}
                                                value={siblingSearchQuery}
                                                onChange={e => setSiblingSearchQuery(e.target.value)}
                                                className="bg-white text-xs pr-8"
                                            />
                                            {siblingSearchQuery && (
                                                <button
                                                    onClick={() => setSiblingSearchQuery('')}
                                                    className="absolute right-2.5 top-2.5 text-xs text-slate-400 hover:text-slate-600"
                                                >
                                                    ✕
                                                </button>
                                            )}
                                        </div>
                                        {searchFilteredStudents.length > 0 && (
                                            <div className="bg-white border border-slate-200 rounded-xl shadow-md p-2 space-y-1">
                                                {searchFilteredStudents.map(st => (
                                                    <div
                                                        key={st.id}
                                                        onClick={() => {
                                                            handleAddSuggestedSibling(st);
                                                            setSiblingSearchQuery('');
                                                        }}
                                                        className="p-2 hover:bg-indigo-50 rounded-lg cursor-pointer flex justify-between items-center text-xs"
                                                    >
                                                        <span className="font-bold text-slate-800">{t('p.parents.bus.apply.26', { grade: st.grade, class: st.class, v: st.nameKo || st.name })}</span>
                                                        <span className="text-indigo-600 font-semibold text-[11px]">{t('p.parents.bus.apply.27')}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* 3단계: 추가된 형제/자매 목록 */}
                                    {siblings.length > 0 ? (
                                        <div className="space-y-3 pt-2">
                                            {siblings.map((sib, index) => (
                                                <div key={index} className="relative bg-white p-4 rounded-xl border border-indigo-200 space-y-3 shadow-2xs">
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="absolute top-3 right-3 h-7 w-7 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                                        onClick={() => handleRemoveSibling(index)}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                    <div className="flex items-center gap-2">
                                                        <Users className="h-4 w-4 text-indigo-600" />
                                                        <span className="text-xs font-bold text-indigo-900">{t('p.parents.bus.apply.28', { v: index + 1 })}</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        <div className="space-y-1">
                                                            <Label className="text-[11px] font-bold text-slate-600">{t('p.parents.bus.apply.29')}</Label>
                                                            <Input value={sib.nameKo} onChange={e => updateSibling(index, 'nameKo', e.target.value)} placeholder="홍길순" className="text-xs h-9" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-[11px] font-bold text-slate-600">{t('p.parents.bus.apply.31')}</Label>
                                                            <Input value={sib.nameEn} onChange={e => updateSibling(index, 'nameEn', e.target.value)} placeholder="Hong Gilsoon" className="text-xs h-9" />
                                                        </div>
                                                    </div>
                                                    <div className="grid grid-cols-3 gap-2">
                                                        <div className="space-y-1">
                                                            <Label className="text-[11px] font-bold text-slate-600">{t('student.grade')}</Label>
                                                            <Input value={sib.grade} onChange={e => updateSibling(index, 'grade', e.target.value)} placeholder="3" className="text-xs h-9 text-center font-bold" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-[11px] font-bold text-slate-600">{t('student.class')}</Label>
                                                            <Input value={sib.studentClass} onChange={e => updateSibling(index, 'studentClass', e.target.value)} placeholder="2" className="text-xs h-9 text-center font-bold" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-[11px] font-bold text-slate-600">{t('student.gender')}</Label>
                                                            <Select value={sib.gender} onValueChange={(v) => updateSibling(index, 'gender', v)}>
                                                                <SelectTrigger className="text-xs h-9">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="Male">{t('student.male')}</SelectItem>
                                                                    <SelectItem value="Female">{t('student.female')}</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-400 italic text-center p-3 bg-white rounded-xl border border-dashed border-slate-200">
                                            {t('p.parents.bus.apply.32')}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* 3. 학생 거주 주소 & 버스 목적지 (Stops) 선택 카드 */}
                <Card className="w-full shadow-sm rounded-2xl border-slate-200 overflow-hidden">
                    <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3 sm:pb-4">
                        <CardTitle className="flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
                            <MapPin className="text-indigo-600 w-4 h-4 sm:w-5 sm:h-5" />
                            {t('p.parents.bus.apply.33')}
                        </CardTitle>
                        <CardDescription className="hidden sm:block text-xs text-slate-500 mt-1">
                            {t('p.parents.bus.apply.34')}{' '} <strong>{t('p.parents.bus.apply.36')}</strong>{t('p.parents.bus.apply.35')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 sm:space-y-5 pt-4 sm:pt-6">
                        {/* 대표 정류장 선택 */}
                        <div className="space-y-2 bg-indigo-50/50 p-4 rounded-xl border border-indigo-100">
                            <Label className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                                <span>{t('p.parents.bus.apply.37')}</span>
                            </Label>
                            <Combobox 
                                options={destinationOptions}
                                value={primaryDestinationId}
                                onSelect={handleSelectPrimaryDestination}
                                placeholder={t('p.parents.bus.apply.38')}
                                disabled={useCustomMorningDest}
                            />
                        </div>

                        {/* 신규/미등록 목적지 수동 신청 */}
                        <div className="flex items-center space-x-2 py-1">
                            <Checkbox 
                                id="useCustomMorningDest" 
                                checked={useCustomMorningDest} 
                                onCheckedChange={(checked) => setUseCustomMorningDest(checked as boolean)} 
                            />
                            <label htmlFor="useCustomMorningDest" className="text-xs font-semibold text-slate-700 cursor-pointer">
                                {t('p.parents.bus.apply.39')}
                            </label>
                        </div>
                        {useCustomMorningDest && (
                            <div className="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200 animate-in fade-in duration-300">
                                <Label htmlFor="customMorningDestName" className="text-xs font-bold text-slate-800">{t('p.parents.bus.apply.40')}</Label>
                                <Input 
                                    id="customMorningDestName" 
                                    value={customMorningDestName} 
                                    onChange={e => setCustomMorningDestName(e.target.value)} 
                                    placeholder={t('p.parents.bus.apply.41')} 
                                    className="bg-white text-xs"
                                />
                                <p className="text-[11px] text-slate-500">
                                    {t('p.parents.bus.apply.42')}
                                </p>
                            </div>
                        )}

                        <Separator />

                        {/* 하교 목적지 다름 옵션 */}
                        <div className="flex items-center space-x-2 py-1">
                            <Checkbox 
                                id="hasDifferentReturnDest" 
                                checked={hasDifferentReturnDest} 
                                onCheckedChange={(checked) => {
                                    setHasDifferentReturnDest(checked as boolean);
                                    if (!checked) setAfternoonDestinationId(primaryDestinationId);
                                }} 
                            />
                            <label htmlFor="hasDifferentReturnDest" className="text-xs font-semibold text-slate-700 cursor-pointer">
                                {t('p.parents.bus.apply.43')}
                            </label>
                        </div>

                        {hasDifferentReturnDest && (
                            <div className="space-y-2 bg-amber-50/60 p-4 rounded-xl border border-amber-200 animate-in fade-in duration-300">
                                <Label htmlFor="afternoonDestinationId" className="text-xs font-bold text-amber-900">{t('p.parents.bus.apply.44')}</Label>
                                <Combobox 
                                    options={destinationOptions}
                                    value={afternoonDestinationId}
                                    onSelect={setAfternoonDestinationId}
                                    placeholder={t('p.parents.bus.apply.45')}
                                    disabled={useCustomAfternoonDest}
                                />
                            </div>
                        )}

                        <Button 
                            onClick={handleMainSubmit} 
                            className="w-full mt-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm py-3 rounded-xl shadow-sm cursor-pointer"
                        >
                            🚀 <span className="hidden sm:inline">{hasSiblings ? t('p.parents.bus.apply.46', { v: siblings.length + 1 }) : t('p.parents.bus.apply.47')}</span>
                            <span className="sm:hidden">{hasSiblings ? t('p.parents.bus.apply.48', { v: siblings.length + 1 }) : t('nav.apply')}</span>
                        </Button>
                    </CardContent>
                </Card>
            </div>

            {/* 스쿨버스 안전수칙 및 이용 규정 준수 동의서 모달 */}
            <BusSafetyConsentModal
                isOpen={isConsentModalOpen}
                onConsentGranted={() => setIsConsentModalOpen(false)}
                onCancel={() => router.back()}
            />
        </div>
    );
}
