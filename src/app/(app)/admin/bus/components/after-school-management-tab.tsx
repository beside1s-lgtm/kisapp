'use client';

import React, { useState, useMemo, useRef } from 'react';
import { getKisbusDb as db } from '@/lib/kisbus/firebase';
import { collection, doc, setDoc, writeBatch } from 'firebase/firestore';
import { 
    addAfterSchoolClass, 
    updateAfterSchoolClass, 
    deleteAfterSchoolClass, 
    addAfterSchoolClassesInBatch,
    clearAllAfterSchoolClasses,
    addTeacher,
    updateStudent,
    updateGlobalSettings
} from '@/lib/kisbus';
import type { 
    AfterSchoolClass, 
    Student, 
    Bus, 
    Route, 
    Teacher, 
    DayOfWeek,
    NewAfterSchoolClass, 
    Destination
} from '@/lib/kisbus/types';
import { onAfterschoolEnrollmentsUpdate, onAfterschoolCoursesUpdate } from '@/lib/services/settingsService';
import type { Enrollment, Course } from '@/lib/afterschool/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { 
    PlusCircle, 
    Download, 
    Upload, 
    Trash2, 
    Search, 
    Users, 
    FileText, 
    GraduationCap,
    Calendar,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    Loader2,
    UserPlus,
    Bus as BusIcon
} from 'lucide-react';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogTrigger, 
    DialogFooter, 
    DialogDescription 
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/use-translation';
import { getStudentName, normalizeString, cn, getComplementaryInstructors, type CourseInstructorsSummary } from '@/lib/kisbus/utils';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface AfterSchoolManagementTabProps {
    afterSchoolClasses: AfterSchoolClass[];
    students: Student[];
    buses: Bus[];
    routes: Route[];
    teachers: Teacher[];
    afterSchoolTeachers: Teacher[];
    destinations: Destination[];
    semesterMode: 'regular' | 'vacation';
}

export const AfterSchoolManagementTab = ({
    afterSchoolClasses,
    students,
    buses,
    routes,
    teachers,
    afterSchoolTeachers,
    destinations,
    semesterMode
}: AfterSchoolManagementTabProps) => {
    const { toast } = useToast();
    const { t, i18n } = useTranslation();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isAddClassDialogOpen, setIsAddClassDialogOpen] = useState(false);
    const [newClass, setNewClass] = useState<Partial<NewAfterSchoolClass>>({
        name: '',
        dayOfWeek: 'Monday',
        teacherId: '',
        teacherName: '',
        teacherId2: '',
        teacherName2: ''
    });

    const [currentViewMode, setCurrentViewMode] = useState<'regular' | 'vacation'>('regular');
    const [editingClass, setEditingClass] = useState<AfterSchoolClass | null>(null);
    const [isEditClassDialogOpen, setIsEditClassDialogOpen] = useState(false);
    const [isClassListExpanded, setIsClassListExpanded] = useState(false);

    const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
    const [courses, setCourses] = useState<Course[]>([]);
    React.useEffect(() => {
        const unsubEnroll = onAfterschoolEnrollmentsUpdate(setEnrollments);
        const unsubCourses = onAfterschoolCoursesUpdate(setCourses);
        return () => {
            unsubEnroll();
            unsubCourses();
        };
    }, []);

    // 방과후 Course 매핑 Map (ID 및 강좌명 정규화 매칭)
    const courseMap = useMemo(() => {
        const map = new Map<string, Course>();
        courses.forEach(c => {
            if (c.id) map.set(c.id, c);
            if (c.title) {
                map.set(normalizeString(c.title), c);
                // 괄호 제거 버전도 맵핑
                map.set(normalizeString(c.title.replace(/\s*\([^)]*\)/g, '')), c);
            }
        });
        return map;
    }, [courses]);

    // 방과후 강좌(Course)와 스쿨버스 강좌(AfterSchoolClass) 상호 보완 강사 정보 도출
    const getAllTeachersSummary = (c?: AfterSchoolClass | null): CourseInstructorsSummary => {
        if (!c) {
            return {
                mainInstructor: '교사 미정',
                assistantInstructors: [],
                allInstructors: ['교사 미정'],
                displayString: '교사 미정',
                fullListString: '교사 미정'
            };
        }
        const matchedCourse = courseMap.get(c.id) || 
                              courseMap.get(normalizeString(c.name)) || 
                              courseMap.get(normalizeString((c.name || '').replace(/\s*\([^)]*\)/g, '')));
        return getComplementaryInstructors(c, matchedCourse);
    };

    const getAllTeachersString = (c?: AfterSchoolClass | null): string => {
        return getAllTeachersSummary(c).displayString;
    };

    const getFourTeachers = (c: AfterSchoolClass) => {
        const summary = getAllTeachersSummary(c);
        const all = summary.allInstructors.filter(n => n !== '교사 미정');
        return [
            all[0] || '-',
            all[1] || '-',
            all[2] || '-',
            all[3] || '-',
        ];
    };

    React.useEffect(() => {
        setCurrentViewMode(semesterMode);
        if (semesterMode === 'vacation') {
            setSelectedDay('all');
        }
    }, [semesterMode]);

    const allTeachers = useMemo(() => {
        const map = new Map<string, Teacher>();
        teachers.forEach(t => map.set(t.id, t));
        afterSchoolTeachers.forEach(t => map.set(t.id, t));
        return Array.from(map.values()).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
    }, [teachers, afterSchoolTeachers]);

    // Filtering for inquiry
    const [selectedDay, setSelectedDay] = useState<DayOfWeek | 'all'>('all');
    const [selectedTeacherId, setSelectedTeacherId] = useState<string | 'all'>('all');
    const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
    const [classSearchQuery, setClassSearchQuery] = useState('');
    const [studentNameQuery, setStudentNameQuery] = useState('');
    const [searchBusRidersOnly, setSearchBusRidersOnly] = useState(false);
    const [showBusRidersOnly, setShowBusRidersOnly] = useState(false);

    const [isAddStudentDialogOpen, setIsAddStudentDialogOpen] = useState(false);
    const [addStudentSearchQuery, setAddStudentSearchQuery] = useState('');
    const [selectedStudentToAddId, setSelectedStudentToAddId] = useState<string | null>(null);

    // 학생 이름 검색 시 해당 학생이 등록된 수업 ID 목록 계산 (버스 탑승자만 필터 지원)
    const classIdsForStudentSearch = useMemo(() => {
        if (!studentNameQuery.trim() && !searchBusRidersOnly) return null;
        const q = normalizeString(studentNameQuery.trim());
        const matchedStudents = students.filter(s => {
            if (q && !normalizeString(getStudentName(s, 'ko')).includes(q) && !normalizeString(getStudentName(s, 'en')).includes(q)) {
                return false;
            }
            if (searchBusRidersOnly) {
                const hasBusNo = s.kisbusNo && s.kisbusNo !== '-' && s.kisbusNo !== t('unassigned');
                const hasAfterDest = s.afterSchoolDestinations && Object.values(s.afterSchoolDestinations).some(Boolean);
                const hasVacDest = s.vacationAfterSchoolDestinations && Object.values(s.vacationAfterSchoolDestinations).some(Boolean);
                if (!hasBusNo && !hasAfterDest && !hasVacDest) return false;
            }
            return true;
        });
        if (matchedStudents.length === 0) return new Set<string>();
        const classIds = new Set<string>();
        matchedStudents.forEach(s => {
            // 학기 중 수업 ID
            if (s.afterSchoolClassIds) {
                Object.values(s.afterSchoolClassIds).forEach(id => { if (id) classIds.add(id); });
            }
            // 방학 중 수업 ID
            if (s.vacationAfterSchoolClassIds) {
                Object.values(s.vacationAfterSchoolClassIds).forEach(id => { if (id) classIds.add(id); });
            }
        });
        return classIds;
    }, [studentNameQuery, searchBusRidersOnly, students, t]);

    const filteredClasses = useMemo(() => {
        return afterSchoolClasses.filter(c => {
            if ((c.semesterMode || 'regular') !== currentViewMode) return false;
            if (selectedDay !== 'all' && c.dayOfWeek !== selectedDay) return false;
            if (selectedTeacherId !== 'all' && (c.teacherId !== selectedTeacherId && c.teacherId2 !== selectedTeacherId)) return false;
            if (classSearchQuery.trim()) {
                const q = normalizeString(classSearchQuery.trim());
                const nameMatch = normalizeString(c.name).includes(q);
                const teacherSummary = getAllTeachersSummary(c);
                const teacherMatch = teacherSummary.allInstructors.some(tName => normalizeString(tName).includes(q));
                if (!nameMatch && !teacherMatch) return false;
            }
            // 학생 이름 검색 필터: 해당 학생이 등록된 수업만 표시
            if (classIdsForStudentSearch !== null) {
                if (!classIdsForStudentSearch.has(c.id)) return false;
            }
            return true;
        }).sort((a, b) => {
            const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            if (a.dayOfWeek !== b.dayOfWeek) return days.indexOf(a.dayOfWeek) - days.indexOf(b.dayOfWeek);
            return (a.name || '').localeCompare(b.name || '', 'ko');
        });
    }, [afterSchoolClasses, selectedDay, selectedTeacherId, classSearchQuery, classIdsForStudentSearch, currentViewMode]);

    const classStudents = useMemo(() => {
        if (!selectedClassId) return [];
        const targetClass = afterSchoolClasses.find(c => c.id === selectedClassId);
        if (!targetClass) return [];

        const isVac = targetClass.semesterMode === 'vacation';

        // 해당 수업과 동일한 수업명/학기모드를 가진 모든 운영 요일 추출 (예: KIS 배구부 -> 월, 수)
        const sameClasses = afterSchoolClasses.filter(c => 
            c.name === targetClass.name && 
            (c.semesterMode || 'regular') === (targetClass.semesterMode || 'regular')
        );
        const operatingDays: DayOfWeek[] = Array.from(new Set(sameClasses.map(c => c.dayOfWeek)));

        const clean = (str: any) => String(str || '').replace(/\s+/g, '').toLowerCase();
        const targetTitleNorm = (targetClass.name || '').replace(/[\s()]/g, '').toLowerCase();

        // 1. 학생(students) 컬렉션에서 해당 수업 수강생 추출
        const filteredFromStudents = students.filter(s => {
            const classIds = isVac ? (s.vacationAfterSchoolClassIds || {}) : (s.afterSchoolClassIds || {});
            
            const matchedById = operatingDays.some(day => 
                classIds[day] === targetClass.id || 
                s.afterSchoolClassIds?.[day] === targetClass.id ||
                s.vacationAfterSchoolClassIds?.[day] === targetClass.id
            );
            if (matchedById) return true;

            if ((s as any).enrolledCourseTitles && Array.isArray((s as any).enrolledCourseTitles)) {
                return (s as any).enrolledCourseTitles.some((t: string) => (t || '').replace(/[\s()]/g, '').toLowerCase().includes(targetTitleNorm));
            }
            return false;
        });

        // 2. 방과후 수강생(enrollments) 컬렉션 명단 매핑 (강좌 ID 또는 강좌명 유연 매칭, CANCELLED/미확정 배제)
        const matchedEnrollments = enrollments.filter(e => {
            if (e.status === 'CANCELLED') return false;
            if (e.status && e.status !== 'ENROLLED' && e.status !== 'enrolled') return false;
            if (e.courseId === targetClass.id) return true;
            const enrollmentTitleNorm = (e.courseTitle || '').replace(/[\s()]/g, '').toLowerCase();
            if (targetTitleNorm && enrollmentTitleNorm && (targetTitleNorm.includes(enrollmentTitleNorm) || enrollmentTitleNorm.includes(targetTitleNorm))) {
                return true;
            }
            return false;
        });

        // 3. 학생 목록 통합 및 중복 완전 제거 (고유 ID 및 이름+학년+반 기반)
        const studentMap = new Map<string, Student>();

        // 3-1. students 컬렉션 데이터 우선 등록
        filteredFromStudents.forEach(s => {
            const key = s.id;
            studentMap.set(key, s);
        });

        // 3-2. enrollments 학생 매핑 (기존 students 객체와 동명이인 방지 엄격 매칭)
        matchedEnrollments.forEach(e => {
            const eNameClean = clean(e.name || e.studentName);
            const eGrade = Number(e.grade);
            const eClass = Number(e.classNum || e.class);

            const existingStudent = students.find(s => {
                if (e.studentId && s.id === e.studentId) return true;
                const sNameClean = clean(s.nameKo || s.name || s.nameEn);
                return sNameClean === eNameClean && Number(s.grade) === eGrade && Number(s.class || s.classNum) === eClass;
            });

            if (existingStudent) {
                const key = existingStudent.id;
                if (!studentMap.has(key)) {
                    studentMap.set(key, existingStudent);
                }
            } else {
                const compositeKey = `composite_${eNameClean}_${eGrade}_${eClass}`;
                if (!studentMap.has(compositeKey)) {
                    studentMap.set(compositeKey, {
                        id: `e_std_${e.id}`,
                        name: e.name || e.studentName,
                        nameKo: e.name || e.studentName,
                        grade: String(e.grade),
                        class: String(e.classNum || e.class),
                        number: String(e.studentNum || ''),
                        kisbusNo: e.kisbusNo || '-',
                        contact: e.phone || e.parentPhone || '-',
                        afterSchoolClassIds: {},
                        vacationAfterSchoolClassIds: {},
                    } as unknown as Student);
                }
            }
        });

        const dayShortMap: Record<DayOfWeek, string> = {
            Monday: '월', Tuesday: '화', Wednesday: '수',
            Thursday: '목', Friday: '금', Saturday: '토'
        };

        const combinedList = Array.from(studentMap.values());

        // 4. 각 학생별 모든 운영 요일의 버스 배정 정보 종합 포맷팅
        return combinedList
            .map(s => {
                const dayBusMap: Partial<Record<DayOfWeek, string>> = {};

                operatingDays.forEach(day => {
                    const isSaturday = day === 'Saturday';
                    const targetRouteType = isVac ? 'Afternoon' : (isSaturday ? 'Afternoon' : 'AfterSchool');
                    const studentRoute = routes.find(r => 
                        r.dayOfWeek === day && 
                        (isSaturday ? (r.type === 'Morning' || r.type === 'Afternoon') : (r.type === targetRouteType)) && 
                        r.seating.some(seat => seat.studentId === s.id)
                    );
                    const bus = buses.find(b => b.id === studentRoute?.busId);
                    dayBusMap[day] = bus?.name || (s.kisbusNo && s.kisbusNo !== '-' && s.kisbusNo !== '미신청' ? s.kisbusNo : t('unassigned'));
                });

                const busNames = operatingDays.map(d => dayBusMap[d] || t('unassigned'));
                const uniqueBusNames = Array.from(new Set(busNames));

                let busDisplayName = '';
                if (operatingDays.length <= 1) {
                    busDisplayName = busNames[0] || t('unassigned');
                } else if (uniqueBusNames.length === 1) {
                    const singleBus = uniqueBusNames[0];
                    if (singleBus === t('unassigned') || singleBus === '-') {
                        busDisplayName = t('unassigned');
                    } else {
                        const dayStr = operatingDays.map(d => dayShortMap[d]).join(', ');
                        busDisplayName = `${singleBus} (${dayStr})`;
                    }
                } else {
                    busDisplayName = operatingDays.map(d => `${dayShortMap[d]}: ${dayBusMap[d] || t('unassigned')}`).join(' | ');
                }

                const isAssigned = busNames.some(b => b !== t('unassigned') && b !== '-');

                return {
                    ...s,
                    busName: busDisplayName,
                    isBusAssigned: isAssigned,
                    dayBusMap
                };
            }).sort((a, b) => {
                const gA = parseInt(a.grade) || 0;
                const gB = parseInt(b.grade) || 0;
                if (gA !== gB) return gA - gB;
                const cA = parseInt(a.class) || 0;
                const cB = parseInt(b.class) || 0;
                if (cA !== cB) return cA - cB;
                return getStudentName(a, i18n.language).localeCompare(getStudentName(b, i18n.language), 'ko');
            });
    }, [selectedClassId, students, enrollments, afterSchoolClasses, routes, buses, t, i18n.language]);

    const displayClasses = useMemo(() => {
        const seenIds = new Set<string>();
        const seenNames = currentViewMode === 'vacation' ? new Set<string>() : null;

        return filteredClasses.filter(c => {
            if (!c.id || seenIds.has(c.id)) return false;
            seenIds.add(c.id);

            if (seenNames) {
                if (seenNames.has(c.name)) return false;
                seenNames.add(c.name);
            }
            return true;
        });
    }, [filteredClasses, currentViewMode]);

    const displayedClassStudents = useMemo(() => {
        if (!showBusRidersOnly) return classStudents;
        return classStudents.filter(s => (s as any).isBusAssigned);
    }, [classStudents, showBusRidersOnly]);

    const handleUpdateClass = async () => {
        if (!editingClass || !editingClass.name) return;
        try {
            const allTeacherPool = [...teachers, ...afterSchoolTeachers];
            const teacher = allTeacherPool.find(t => t.id === editingClass.teacherId);
            const teacher2 = allTeacherPool.find(t => t.id === editingClass.teacherId2);
            const teacher3 = allTeacherPool.find(t => t.id === editingClass.teacherId3);
            const teacher4 = allTeacherPool.find(t => t.id === editingClass.teacherId4);

            if (currentViewMode === 'vacation') {
                const originalClass = afterSchoolClasses.find(c => c.id === editingClass.id);
                if (originalClass) {
                    const matchedClasses = afterSchoolClasses.filter(c => 
                        c.semesterMode === 'vacation' && 
                        c.name === originalClass.name
                    );
                    
                    await Promise.all(matchedClasses.map(c => 
                        updateAfterSchoolClass(c.id, {
                            name: editingClass.name!,
                            teacherId: editingClass.teacherId || null,
                            teacherName: teacher?.name || null,
                            teacherId2: editingClass.teacherId2 || null,
                            teacherName2: teacher2?.name || null,
                            teacherId3: editingClass.teacherId3 || null,
                            teacherName3: teacher3?.name || null,
                            teacherId4: editingClass.teacherId4 || null,
                            teacherName4: teacher4?.name || null
                        })
                    ));
                }
            } else {
                await updateAfterSchoolClass(editingClass.id, {
                    name: editingClass.name,
                    dayOfWeek: editingClass.dayOfWeek,
                    teacherId: editingClass.teacherId || null,
                    teacherName: teacher?.name || null,
                    teacherId2: editingClass.teacherId2 || null,
                    teacherName2: teacher2?.name || null,
                    teacherId3: editingClass.teacherId3 || null,
                    teacherName3: teacher3?.name || null,
                    teacherId4: editingClass.teacherId4 || null,
                    teacherName4: teacher4?.name || null
                });
            }
            setIsEditClassDialogOpen(false);
            setEditingClass(null);
            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.82') });
        } catch (error) {
            toast({ title: t('error'), description: t('c.parents_apply.AbsenceEditDialog.25'), variant: 'destructive' });
        }
    };

    const handleDeleteClass = async (classId: string) => {
        try {
            const targetClass = afterSchoolClasses.find(c => c.id === classId);
            if (!targetClass) return;

            if (currentViewMode === 'vacation') {
                const matchedClasses = afterSchoolClasses.filter(c => 
                    c.semesterMode === 'vacation' && 
                    c.name === targetClass.name
                );
                await Promise.all(matchedClasses.map(c => deleteAfterSchoolClass(c.id)));
            } else {
                await deleteAfterSchoolClass(classId);
            }
            
            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.83') });
            if (selectedClassId === classId) {
                setSelectedClassId(null);
            }
        } catch (error) {
            toast({ title: t('error'), description: t('admin.bus_config.suggestions.delete_all.error'), variant: 'destructive' });
        }
    };

    const handleAddClass = async () => {
        if (!newClass.name || (currentViewMode !== 'vacation' && !newClass.dayOfWeek)) {
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.84'), variant: 'destructive' });
            return;
        }

        try {
            const allTeacherPool = [...teachers, ...afterSchoolTeachers];
            const teacher = allTeacherPool.find(t => t.id === newClass.teacherId);
            const teacher2 = allTeacherPool.find(t => t.id === newClass.teacherId2);

            if (currentViewMode === 'vacation') {
                const weekdays: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
                const classesToAdd = weekdays.map(day => ({
                    name: newClass.name!,
                    dayOfWeek: day,
                    teacherId: newClass.teacherId || null,
                    teacherName: teacher?.name || null,
                    teacherId2: newClass.teacherId2 || null,
                    teacherName2: teacher2?.name || null,
                    semesterMode: 'vacation' as const
                }));
                await addAfterSchoolClassesInBatch(classesToAdd);
            } else {
                await addAfterSchoolClass({
                    name: newClass.name,
                    dayOfWeek: newClass.dayOfWeek || 'Monday',
                    teacherId: newClass.teacherId || null,
                    teacherName: teacher?.name || null,
                    teacherId2: newClass.teacherId2 || null,
                    teacherName2: teacher2?.name || null,
                    semesterMode: 'regular'
                });
            }
            setIsAddClassDialogOpen(false);
            setNewClass({ name: '', dayOfWeek: 'Monday', teacherId: '', teacherName: '', teacherId2: '', teacherName2: '' });
            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.85') });
        } catch (error) {
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.86'), variant: 'destructive' });
        }
    };

    const handleAddStudentToClass = async () => {
        if (!selectedClassId || !selectedStudentToAddId) return;

        const targetClass = afterSchoolClasses.find(c => c.id === selectedClassId);
        const targetStudent = students.find(s => s.id === selectedStudentToAddId);

        if (!targetClass || !targetStudent) return;

        try {
            const isVac = targetClass.semesterMode === 'vacation';
            if (isVac) {
                const updatedClassIds = { ...(targetStudent.vacationAfterSchoolClassIds || {}) };
                const updatedDestinations = { ...(targetStudent.vacationAfterSchoolDestinations || {}) };
                
                // 방학 중: 동명의 모든 요일 수업에 일괄 수강 등록
                const siblingClasses = afterSchoolClasses.filter(c => c.semesterMode === 'vacation' && c.name === targetClass.name);
                siblingClasses.forEach(sc => {
                    updatedClassIds[sc.dayOfWeek] = sc.id;
                    if (!updatedDestinations[sc.dayOfWeek]) {
                        updatedDestinations[sc.dayOfWeek] = targetStudent.afternoonDestinationId || '';
                    }
                });
                
                await updateStudent(targetStudent.id, {
                    vacationAfterSchoolClassIds: updatedClassIds,
                    vacationAfterSchoolDestinations: updatedDestinations
                });
            } else {
                const updatedClassIds = { ...(targetStudent.afterSchoolClassIds || {}) };
                const updatedDestinations = { ...(targetStudent.afterSchoolDestinations || {}) };
                
                updatedClassIds[targetClass.dayOfWeek] = targetClass.id;
                
                if (!updatedDestinations[targetClass.dayOfWeek]) {
                    updatedDestinations[targetClass.dayOfWeek] = targetStudent.afternoonDestinationId || '';
                }
                
                await updateStudent(targetStudent.id, {
                    afterSchoolClassIds: updatedClassIds,
                    afterSchoolDestinations: updatedDestinations
                });
            }

            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.87') });
            setIsAddStudentDialogOpen(false);
            setAddStudentSearchQuery('');
            setSelectedStudentToAddId(null);
        } catch (error) {
            console.error(error);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.88'), variant: 'destructive' });
        }
    };

    const handleRemoveStudentFromClass = async (studentId: string) => {
        if (!selectedClassId) return;
        const targetClass = afterSchoolClasses.find(c => c.id === selectedClassId);
        if (!targetClass) return;
        
        if (!confirm(t('p.admin.bus.components.after_school_management_tab.89'))) return;
        
        try {
            const student = students.find(s => s.id === studentId);
            if (!student) return;
            
            const isVac = targetClass.semesterMode === 'vacation';
            if (isVac) {
                // 방학 중 수업은 같은 이름의 수업이 여러 요일에 걸쳐 존재하므로
                // 동일한 수업명을 가진 모든 vacation 수업의 요일에서 일괄 제거
                const allVacClassesSameName = afterSchoolClasses.filter(
                    c => c.semesterMode === 'vacation' && c.name === targetClass.name
                );

                const updatedVacClassIds = { ...(student.vacationAfterSchoolClassIds || {}) };
                const updatedVacDestinations = { ...(student.vacationAfterSchoolDestinations || {}) };
                const updatedRegClassIds = { ...(student.afterSchoolClassIds || {}) };
                const updatedRegDestinations = { ...(student.afterSchoolDestinations || {}) };

                for (const cls of allVacClassesSameName) {
                    delete updatedVacClassIds[cls.dayOfWeek];
                    delete updatedVacDestinations[cls.dayOfWeek];
                    // Fallback 호환성 제거: 일반 필드에도 이 수업 ID가 있다면 삭제
                    if (updatedRegClassIds[cls.dayOfWeek] === cls.id) {
                        delete updatedRegClassIds[cls.dayOfWeek];
                        delete updatedRegDestinations[cls.dayOfWeek];
                    }
                }

                await updateStudent(studentId, {
                    vacationAfterSchoolClassIds: updatedVacClassIds,
                    vacationAfterSchoolDestinations: updatedVacDestinations,
                    afterSchoolClassIds: updatedRegClassIds,
                    afterSchoolDestinations: updatedRegDestinations
                });

                // 모든 요일의 Morning 및 Afternoon 노선 버스 좌석에서도 제거
                const { updateRouteSeating } = await import('@/lib/kisbus');
                await Promise.all(
                    allVacClassesSameName.map(async cls => {
                        const routesToClear = routes.filter(r =>
                            r.dayOfWeek === cls.dayOfWeek &&
                            (r.type === 'Afternoon' || r.type === 'Morning') &&
                            r.seating.some(seat => seat.studentId === studentId)
                        );
                        for (const routeToClear of routesToClear) {
                            const updatedSeating = routeToClear.seating.map(seat =>
                                seat.studentId === studentId ? { ...seat, studentId: '' } : seat
                            );
                            await updateRouteSeating(routeToClear.id, updatedSeating);
                        }
                    })
                );
            } else {
                const updatedClassIds = { ...(student.afterSchoolClassIds || {}) };
                const updatedDestinations = { ...(student.afterSchoolDestinations || {}) };
                
                delete updatedClassIds[targetClass.dayOfWeek];
                delete updatedDestinations[targetClass.dayOfWeek];
                
                await updateStudent(studentId, {
                    afterSchoolClassIds: updatedClassIds,
                    afterSchoolDestinations: updatedDestinations
                });

                // 해당 요일의 AfterSchool 노선 버스 좌석에서 제거
                const routeToClear = routes.find(r => r.dayOfWeek === targetClass.dayOfWeek && r.type === 'AfterSchool' && r.seating.some(seat => seat.studentId === studentId));
                if (routeToClear) {
                    const updatedSeating = routeToClear.seating.map(seat => {
                        if (seat.studentId === studentId) {
                            return { ...seat, studentId: '' };
                        }
                        return seat;
                    });
                    const { updateRouteSeating } = await import('@/lib/kisbus');
                    await updateRouteSeating(routeToClear.id, updatedSeating);
                }
            }
            
            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.90') });
        } catch (error) {
            console.error(error);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.91'), variant: 'destructive' });
        }
    };


    const availableStudentsToAdd = useMemo(() => {
        if (!addStudentSearchQuery.trim()) return [];
        const q = normalizeString(addStudentSearchQuery.trim());
        
        return students.filter(s => {
            const matchName = normalizeString(getStudentName(s, i18n.language)).includes(q);
            if (!matchName) return false;
            
            if (selectedClassId) {
                const targetClass = afterSchoolClasses.find(c => c.id === selectedClassId);
                if (targetClass) {
                    const isVac = targetClass.semesterMode === 'vacation';
                    const classIds = isVac ? (s.vacationAfterSchoolClassIds || {}) : (s.afterSchoolClassIds || {});
                    if (classIds[targetClass.dayOfWeek] === targetClass.id || s.afterSchoolClassIds?.[targetClass.dayOfWeek] === targetClass.id) {
                        return false;
                    }
                }
            }
            return true;
        }).slice(0, 10);
    }, [students, addStudentSearchQuery, i18n.language, selectedClassId, afterSchoolClasses, semesterMode]);

    const handleDownloadTemplate = () => {
        import('xlsx').then(XLSX => {
            const isVacation = currentViewMode === 'vacation';
            const headers = isVacation ? ["수업명", "교사명1", "교사명2"] : ["요일", "수업명", "교사명1", "교사명2"];
            const examples = isVacation ? [
                ["영어회화", "Mr. Smith", "김철수"],
                ["컴퓨터교실", "김철수", ""],
                ["창의미술", "홍길동", "이영희"]
            ] : [
                ["월", "축구부", "홍길동", "김철수"],
                ["화요일", "바이올린", "김철수", ""],
                ["Wednesday", "합창단", "", ""]
            ];
            const wsData = [headers, ...examples];
            const ws = XLSX.utils.aoa_to_sheet(wsData);
            const wb = XLSX.utils.book_new();
            const sheetName = isVacation ? "방학_방과후_수업_템플릿" : "방과후_수업_템플릿";
            const fileName = isVacation ? "vacation_after_school_template.xlsx" : "after_school_class_template.xlsx";
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
            XLSX.writeFile(wb, fileName);
        }).catch(err => {
            console.error(err);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.105'), variant: 'destructive' });
        });
    };

    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const XLSX = await import('xlsx');
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const results: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

                const semesterTeachers = afterSchoolTeachers.filter(t => (t.semesterMode || 'regular') === currentViewMode);
                
                const newTeachersToCreate: string[] = [];
                results.forEach((row: any) => {
                    const name = (row['수업명'] || row['ClassName'] || '').toString().trim();
                    if (!name) return;
                    const rawT1 = (row['교사명1'] || row['교사명'] || row['TeacherName1'] || row['TeacherName'] || row['지도교사1'] || '').toString().trim();
                    const rawT2 = (row['교사명2'] || row['TeacherName2'] || row['지도교사2'] || '').toString().trim();
                    const rawT3 = (row['교사명3'] || row['TeacherName3'] || row['지도교사3'] || '').toString().trim();
                    const rawT4 = (row['교사명4'] || row['TeacherName4'] || row['지도교사4'] || '').toString().trim();
                    
                    [rawT1, rawT2, rawT3, rawT4].forEach(str => {
                        if (str) {
                            str.split(',').forEach((sub: string) => {
                                const t = sub.trim();
                                if (t && !semesterTeachers.some(st => st.name === t) && !newTeachersToCreate.includes(t)) {
                                    newTeachersToCreate.push(t);
                                }
                            });
                        }
                    });
                });

                const createdTeachers: Teacher[] = [];
                if (newTeachersToCreate.length > 0) {
                    for (const name of newTeachersToCreate) {
                        const newDocRef = doc(collection(db(), 'afterSchoolTeachers'));
                        await setDoc(newDocRef, {
                            name,
                            semesterMode: currentViewMode,
                            afterSchoolDays: []
                        });
                        createdTeachers.push({
                            id: newDocRef.id,
                            name,
                            afterSchoolDays: []
                        });
                    }
                }

                const updatedAllTeachers = [...semesterTeachers, ...createdTeachers];

                const dayMap: Record<string, DayOfWeek> = {
                    '월': 'Monday', '월요일': 'Monday', 'Mon': 'Monday', 'Monday': 'Monday',
                    '화': 'Tuesday', '화요일': 'Tuesday', 'Tue': 'Tuesday', 'Tuesday': 'Tuesday',
                    '수': 'Wednesday', '수요일': 'Wednesday', 'Wed': 'Wednesday', 'Wednesday': 'Wednesday',
                    '목': 'Thursday', '목요일': 'Thursday', 'Thu': 'Thursday', 'Thursday': 'Thursday',
                    '금': 'Friday', '금요일': 'Friday', 'Fri': 'Friday', 'Friday': 'Friday',
                    '토': 'Saturday', '토요일': 'Saturday', 'Sat': 'Saturday', 'Saturday': 'Saturday'
                };

                const classesToAdd: NewAfterSchoolClass[] = [];
                
                results.forEach((row: any) => {
                    const name = (row['수업명'] || row['ClassName'] || '').toString().trim();
                    if (!name) return;

                    const rawT1 = (row['교사명1'] || row['교사명'] || row['TeacherName1'] || row['TeacherName'] || row['지도교사1'] || '').toString().trim();
                    const rawT2 = (row['교사명2'] || row['TeacherName2'] || row['지도교사2'] || '').toString().trim();
                    const rawT3 = (row['교사명3'] || row['TeacherName3'] || row['지도교사3'] || '').toString().trim();
                    const rawT4 = (row['교사명4'] || row['TeacherName4'] || row['지도교사4'] || '').toString().trim();

                    const parsedNames: string[] = [];
                    [rawT1, rawT2, rawT3, rawT4].forEach(str => {
                        if (str) {
                            str.split(',').forEach((sub: string) => {
                                const t = sub.trim();
                                if (t && !parsedNames.includes(t)) parsedNames.push(t);
                            });
                        }
                    });

                    const teacherName = parsedNames[0] || '';
                    const teacherName2 = parsedNames[1] || '';
                    const teacherName3 = parsedNames[2] || '';
                    const teacherName4 = parsedNames[3] || '';

                    const teacher = updatedAllTeachers.find(t => t.name === teacherName);
                    const teacher2 = updatedAllTeachers.find(t => t.name === teacherName2);
                    const teacher3 = updatedAllTeachers.find(t => t.name === teacherName3);
                    const teacher4 = updatedAllTeachers.find(t => t.name === teacherName4);
                    
                    if (currentViewMode === 'vacation') {
                        // For vacation mode, create the class for Monday to Friday (5 days)
                        const weekdays: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
                        weekdays.forEach(day => {
                            classesToAdd.push({
                                name,
                                dayOfWeek: day,
                                teacherId: teacher?.id || null,
                                teacherName: teacherName || null,
                                teacherId2: teacher2?.id || null,
                                teacherName2: teacherName2 || null,
                                teacherId3: teacher3?.id || null,
                                teacherName3: teacherName3 || null,
                                teacherId4: teacher4?.id || null,
                                teacherName4: teacherName4 || null,
                                semesterMode: 'vacation'
                            });
                        });
                    } else {
                        // Regular mode: read day from excel row
                        const dayInput = (row['요일'] || row['Day'] || '').toString().trim();
                        const day = dayMap[dayInput] || 'Monday';
                        classesToAdd.push({
                            name,
                            dayOfWeek: day,
                            teacherId: teacher?.id || null,
                            teacherName: teacherName || null,
                            teacherId2: teacher2?.id || null,
                            teacherName2: teacherName2 || null,
                            teacherId3: teacher3?.id || null,
                            teacherName3: teacherName3 || null,
                            teacherId4: teacher4?.id || null,
                            teacherName4: teacherName4 || null,
                            semesterMode: 'regular'
                        });
                    }
                });

                if (classesToAdd.length > 0) {
                    await addAfterSchoolClassesInBatch(classesToAdd);
                    toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.106', { length: classesToAdd.length }) });
                } else {
                    toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.107'), variant: 'destructive' });
                }
            } catch (error) {
                toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.108'), variant: 'destructive' });
            }
        };
        reader.readAsArrayBuffer(file);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleDownloadAllClasses = () => {
        if (filteredClasses.length === 0) return;
        import('xlsx').then(XLSX => {
            const headers = ["요일", "수업명", "지도교사 1", "지도교사 2", "지도교사 3", "지도교사 4"];
            const wsData = [
                headers,
                ...filteredClasses.map(c => {
                    const t4 = getFourTeachers(c);
                    return [
                        t(`day.${c.dayOfWeek.toLowerCase()}`),
                        c.name,
                        t4[0],
                        t4[1],
                        t4[2],
                        t4[3]
                    ];
                })
            ];
            const ws = XLSX.utils.aoa_to_sheet(wsData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "수업목록");
            XLSX.writeFile(wb, "after_school_classes.xlsx");
        }).catch(err => {
            console.error(err);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.105'), variant: 'destructive' });
        });
    };

    const handleClearAll = async () => {
        const classesToClear = afterSchoolClasses.filter(c => (c.semesterMode || 'regular') === currentViewMode);
        if (classesToClear.length === 0) {
            toast({ title: t('notice'), description: t('p.admin.bus.components.after_school_management_tab.114') });
            return;
        }

        const modeText = currentViewMode === 'vacation' ? '방학 중' : '학기 중';
        const confirmed = window.confirm(t('p.admin.bus.components.after_school_management_tab.115', { modeText }));
        if (!confirmed) return;

        try {
            const batch = writeBatch(db());
            classesToClear.forEach(c => {
                batch.delete(doc(db(), 'afterSchoolClasses', c.id));
            });
            await batch.commit();
            toast({ title: t('success'), description: t('p.admin.bus.components.after_school_management_tab.116', { modeText }) });
        } catch (error) {
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.117'), variant: 'destructive' });
        }
    };

    const handleDownloadBusByDayRosters = () => {
        if (students.length === 0 || routes.length === 0) return;
        
        import('xlsx').then(XLSX => {
            const wb = XLSX.utils.book_new();
            const days: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
            const dayLabels: Record<string, string> = {
                'Monday': '월요일', 'Tuesday': '화요일', 'Wednesday': '수요일',
                'Thursday': '목요일', 'Friday': '금요일'
            };
            
            for (const bus of buses) {
                const busRoutes = routes.filter(r => r.busId === bus.id && r.type === 'AfterSchool');
                if (busRoutes.length === 0) continue;
                
                let wsData: any[][] = [];
                
                for (const day of days) {
                    const route = busRoutes.find(r => r.dayOfWeek === day);
                    if (!route) continue;
                    
                    const seatedStudents = route.seating
                        .filter(seat => seat.studentId)
                        .map(seat => {
                            const student = students.find(s => s.id === seat.studentId);
                            return { seatNumber: seat.seatNumber, student };
                        })
                        .filter(item => item.student);
                    
                    if (seatedStudents.length > 0) {
                        wsData.push([`[ ${dayLabels[day]} ]`]);
                        wsData.push(["좌석 번호", "학년", "반", "이름", "목적지"]);
                        
                        seatedStudents.forEach(item => {
                            const student = item.student!;
                            const destId = student.afterSchoolDestinations?.[day as DayOfWeek];
                            const destName = destinations.find(d => d.id === destId)?.name || '지정되지 않음';
                            wsData.push([
                                item.seatNumber,
                                student.grade,
                                student.class,
                                getStudentName(student, i18n.language),
                                destName
                            ]);
                        });
                        wsData.push([]); 
                    }
                }
                
                if (wsData.length > 0) {
                    const ws = XLSX.utils.aoa_to_sheet(wsData);
                    XLSX.utils.book_append_sheet(wb, ws, bus.name.substring(0, 31)); 
                }
            }
            
            if (wb.SheetNames.length === 0) {
                toast({ title: t('notice'), description: t('p.admin.bus.components.after_school_management_tab.119') });
                return;
            }
            
            XLSX.writeFile(wb, `방과후_버스별_탑승명단_${new Date().toISOString().split('T')[0]}.xlsx`);
        }).catch(err => {
            console.error(err);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.105'), variant: 'destructive' });
        });
    };

    const handleDownloadClassStudents = () => {
        if (!selectedClassId || displayedClassStudents.length === 0) return;
        const targetClass = afterSchoolClasses.find(c => c.id === selectedClassId);
        if (!targetClass) return;

        import('xlsx').then(XLSX => {
            const headers = ["학년", "반", "이름", "방과후 버스번호"];
            const wsData = [
                headers,
                ...displayedClassStudents.map(s => [
                    s.grade,
                    s.class,
                    getStudentName(s, i18n.language),
                    s.busName
                ])
            ];
            const ws = XLSX.utils.aoa_to_sheet(wsData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "학생명단");
            const filterSuffix = showBusRidersOnly ? '_버스탑승자만' : '';
            XLSX.writeFile(wb, `${targetClass.name}_명단${filterSuffix}.xlsx`);
        }).catch(err => {
            console.error(err);
            toast({ title: t('error'), description: t('p.admin.bus.components.after_school_management_tab.105'), variant: 'destructive' });
        });
    };

    return (
        <div className="space-y-6">
            {/* 0. 방과후 시스템 자동 연동 안내 배너 */}
            <div className="bg-gradient-to-r from-indigo-50 via-sky-50 to-blue-50 border border-indigo-200/80 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-xs shrink-0">
                        <GraduationCap className="h-5 w-5" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2 whitespace-nowrap">
                            {t('p.admin.bus.components.after_school_management_tab.125')}
                            <Badge variant="outline" className="bg-indigo-100 text-indigo-700 border-indigo-300 text-[10px] whitespace-nowrap font-bold">{t('p.admin.bus.components.after_school_management_tab.126')}</Badge>
                        </h4>
                        <p className="text-xs text-slate-600 mt-0.5">
                            {t('p.admin.bus.components.after_school_management_tab.127')}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Button variant="outline" size="sm" onClick={handleDownloadAllClasses} className="h-8 text-xs px-2.5 font-bold whitespace-nowrap bg-white hover:bg-slate-50">
                        <FileText className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('p.admin.bus.components.after_school_management_tab.128')}
                    </Button>
                    <Button variant="default" size="sm" onClick={handleDownloadBusByDayRosters} className="h-8 text-xs px-2.5 font-bold whitespace-nowrap bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs">
                        <Download className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('p.admin.bus.components.after_school_management_tab.129')}
                    </Button>
                </div>
            </div>

            {/* 1. 수업 목록 필터 (학기 중 / 방학 중 수업 구분 관리) */}
            <div className="flex justify-center border-b pb-1">
                <div className="flex gap-4">
                    <button 
                        className={cn("px-4 py-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap", currentViewMode === 'regular' ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-800")}
                        onClick={() => {
                            setCurrentViewMode('regular');
                            setSelectedDay('all');
                            setSelectedClassId(null);
                        }}
                    >
                        {t('p.admin.bus.components.after_school_management_tab.130')}
                    </button>
                    <button 
                        className={cn("px-4 py-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap", currentViewMode === 'vacation' ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-800")}
                        onClick={() => {
                            setCurrentViewMode('vacation');
                            setSelectedDay('all');
                            setSelectedClassId(null);
                        }}
                    >
                        {t('p.admin.bus.components.after_school_management_tab.131')}
                    </button>
                </div>
            </div>

                <Card className="rounded-2xl shadow-xs">
                    <CardHeader className="pb-3 border-b border-slate-100">
                        <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-800 whitespace-nowrap">
                            <Search className="h-5 w-5 text-indigo-600" /> {' '}{t('p.admin.bus.components.after_school_management_tab.132')}
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                            {t('p.admin.bus.components.after_school_management_tab.133')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                    {currentViewMode !== 'vacation' && (
                        <div className="space-y-1">
                            <Label className="text-xs">{t('select_day')}</Label>
                            <Select value={selectedDay} onValueChange={(v: any) => { setSelectedDay(v); setSelectedClassId(null); }}>
                                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">{t('teacher_page.all_buses')}</SelectItem>
                                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(d => (
                                        <SelectItem key={d} value={d}>{t(`day.${d.toLowerCase()}`)}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="space-y-1">
                        <Label className="text-xs">{t('c.bus.after_school_inquiry_dialog.13')}</Label>
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                className="h-8 pl-8 text-sm"
                                placeholder={t('c.bus.after_school_inquiry_dialog.14')}
                                value={classSearchQuery}
                                onChange={e => { setClassSearchQuery(e.target.value); setStudentNameQuery(''); setSelectedClassId(null); }}
                            />
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs">{t('p.admin.bus.components.after_school_management_tab.134')}</Label>
                            <label className="flex items-center gap-1 cursor-pointer text-xs text-muted-foreground select-none hover:text-slate-900">
                                <input
                                    type="checkbox"
                                    checked={searchBusRidersOnly}
                                    onChange={e => { setSearchBusRidersOnly(e.target.checked); setSelectedClassId(null); }}
                                    className="rounded border-slate-300 text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
                                />
                                <span className="font-medium text-[11px] text-slate-700">{t('c.bus.after_school_inquiry_dialog.22')}</span>
                            </label>
                        </div>
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                className="h-8 pl-8 text-sm"
                                placeholder={t('p.admin.bus.components.after_school_management_tab.135')}
                                value={studentNameQuery}
                                onChange={e => { setStudentNameQuery(e.target.value); setClassSearchQuery(''); setSelectedClassId(null); }}
                            />
                        </div>
                        {(studentNameQuery.trim() || searchBusRidersOnly) && classIdsForStudentSearch !== null && (
                            <p className="text-xs text-muted-foreground">
                                {classIdsForStudentSearch.size === 0
                                    ? t('p.admin.bus.components.after_school_management_tab.136')
                                    : `${classIdsForStudentSearch.size}개 수업에 등록됨${searchBusRidersOnly ? t('p.admin.bus.components.after_school_management_tab.137') : ''}`}
                            </p>
                        )}
                    </div>
                        <div className="space-y-1">
                            <Label className="text-xs">{t('c.bus.after_school_inquiry_dialog.15')}</Label>
                            <Select value={selectedClassId || 'none'} onValueChange={(v) => setSelectedClassId(v === 'none' ? null : v)}>
                                <SelectTrigger className="h-10">
                                    <SelectValue placeholder={t('c.bus.after_school_inquiry_dialog.16')} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">{t('c.bus.after_school_inquiry_dialog.17')}</SelectItem>
                                    {displayClasses.map(c => {
                                        const teachersLabel = getAllTeachersString(c);
                                        return (
                                            <SelectItem key={c.id} value={c.id}>
                                                {currentViewMode === 'vacation' ? '' : `[${t(`day_short.${c.dayOfWeek.toLowerCase()}`)}] `}
                                                {c.name} ({teachersLabel})
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                        </div>
                    </CardContent>
                </Card>

            <Card className="rounded-2xl shadow-xs">
                <CardHeader className="cursor-pointer select-none pb-3 border-b border-slate-100" onClick={() => setIsClassListExpanded(!isClassListExpanded)}>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-lg font-bold text-slate-800 whitespace-nowrap">{t('p.admin.bus.components.after_school_management_tab.138', { length: displayClasses.length })}</CardTitle>
                            <CardDescription className="text-xs text-slate-500">{t('p.admin.bus.components.after_school_management_tab.139')}</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={(e) => { e.stopPropagation(); setIsClassListExpanded(!isClassListExpanded); }}>
                            {isClassListExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                    </div>
                </CardHeader>
                {isClassListExpanded && (
                    <CardContent className="pt-4">
                        <div className="rounded-xl border overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-slate-50">
                                    <TableRow>
                                        {currentViewMode !== 'vacation' && <TableHead className="w-[120px] whitespace-nowrap font-bold text-slate-700">{t('day')}</TableHead>}
                                        <TableHead className="whitespace-nowrap font-bold text-slate-700">{t('ui.class_name')}</TableHead>
                                        <TableHead className="whitespace-nowrap font-bold text-slate-700">{t('p.admin.bus.components.after_school_management_tab.140')}</TableHead>
                                        <TableHead className="text-right w-[150px]">{t('actions')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayClasses.length > 0 ? (
                                        displayClasses.map(c => {
                                            return (
                                                <TableRow key={c.id}>
                                                    {currentViewMode !== 'vacation' && <TableCell>{t(`day.${c.dayOfWeek.toLowerCase()}`)}</TableCell>}
                                                    <TableCell className="font-semibold">{c.name}</TableCell>
                                                    <TableCell>{getAllTeachersString(c)}</TableCell>
                                                    <TableCell className="text-right space-x-2">
                                                        <Button 
                                                            size="sm" 
                                                            variant="outline" 
                                                            className="h-8 px-2 py-1 text-xs"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setEditingClass(c);
                                                                setIsEditClassDialogOpen(true);
                                                            }}
                                                        >
                                                            {t('c.teacher.homeroom.class_management.HomeworkTabContent.26')}
                                                        </Button>
                                                        <Button 
                                                            size="sm" 
                                                            variant="destructive" 
                                                            className="h-8 px-2 py-1 text-xs"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (confirm(t('p.admin.bus.components.after_school_management_tab.141'))) {
                                                                    handleDeleteClass(c.id);
                                                                }
                                                            }}
                                                        >
                                                            {t('delete')}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={currentViewMode === 'vacation' ? 3 : 4} className="h-24 text-center text-muted-foreground">
                                                {t('p.admin.bus.components.after_school_management_tab.142')}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                )}
            </Card>

            {selectedClassId && (
                <Card className="animate-in fade-in slide-in-from-bottom-2">
                    <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 gap-3">
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <CardTitle className="text-lg font-bold">
                                    {afterSchoolClasses.find(c => c.id === selectedClassId)?.name} {' '}{t('p.admin.bus.components.after_school_management_tab.143')}
                                </CardTitle>
                                {(() => {
                                    const cls = afterSchoolClasses.find(c => c.id === selectedClassId);
                                    if (!cls) return null;
                                    const summary = getAllTeachersSummary(cls);
                                    return (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                                                {t('c.bus.after_school_inquiry_dialog.24', { mainInstructor: summary.mainInstructor })}
                                            </span>
                                            {summary.assistantInstructors.length > 0 && (
                                                <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 font-bold border border-purple-200">
                                                    {t('c.bus.after_school_inquiry_dialog.25', { v: summary.assistantInstructors.join(', ') })}
                                                </span>
                                            )}
                                            <span className="text-[11px] text-slate-500 font-medium">
                                                {t('c.bus.after_school_inquiry_dialog.26', { fullListString: summary.fullListString })}
                                            </span>
                                        </div>
                                    );
                                })()}
                            </div>
                            <CardDescription className="text-xs mt-1">
                                {t('c.document_form.MobileCirculationDialog.2', { length: classStudents.length })}
                                {classStudents.length > 0 && (
                                    <> {' '}{t('p.admin.bus.components.after_school_management_tab.144')}{' '} <strong className="text-primary font-bold">{classStudents.filter(s => s.busName && s.busName !== t('unassigned') && s.busName !== '-').length}</strong>{t('c.bus.after_school_inquiry_dialog.19')}</>
                                )}
                                {showBusRidersOnly && (
                                    <span className="ml-1 text-primary font-semibold">
                                        {t('p.admin.bus.components.after_school_management_tab.145', { length: displayedClassStudents.length })}
                                    </span>
                                )}
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button 
                                variant={showBusRidersOnly ? "default" : "outline"} 
                                size="sm" 
                                className="h-8 text-xs font-semibold gap-1.5"
                                onClick={() => setShowBusRidersOnly(prev => !prev)}
                            >
                                <BusIcon className="h-3.5 w-3.5" />
                                {showBusRidersOnly ? t('c.afterschool.teacher.AfterschoolBillingModal.46') : t('p.admin.bus.components.after_school_management_tab.146')}
                            </Button>
                            <Dialog open={isAddStudentDialogOpen} onOpenChange={(open) => {
                                setIsAddStudentDialogOpen(open);
                                if (!open) {
                                    setAddStudentSearchQuery('');
                                    setSelectedStudentToAddId(null);
                                }
                            }}>
                                <DialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 text-xs">
                                        <UserPlus className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('p.admin.bus.components.after_school_management_tab.147')}
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>{t('p.admin.bus.components.after_school_management_tab.148')}</DialogTitle>
                                        <DialogDescription>
                                            {afterSchoolClasses.find(c => c.id === selectedClassId)?.name} {' '}{t('p.admin.bus.components.after_school_management_tab.149')}
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-4 py-4">
                                        <div className="space-y-2">
                                            <Label>{t('p.admin.bus.components.after_school_management_tab.150')}</Label>
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                                                <Input
                                                    className="pl-8"
                                                    placeholder={t('p.admin.bus.components.after_school_management_tab.151')}
                                                    value={addStudentSearchQuery}
                                                    onChange={e => setAddStudentSearchQuery(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        {addStudentSearchQuery.trim() !== '' && (
                                            <div className="space-y-2 max-h-40 overflow-y-auto border rounded-md p-2">
                                                {availableStudentsToAdd.length > 0 ? (
                                                    availableStudentsToAdd.map(s => (
                                                        <div 
                                                            key={s.id}
                                                            className={`p-2 rounded cursor-pointer text-sm ${selectedStudentToAddId === s.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                                                            onClick={() => setSelectedStudentToAddId(s.id)}
                                                        >
                                                            {t('p.parents.bus.apply.26', { grade: s.grade, class: s.class, v: getStudentName(s, i18n.language) })}
                                                        </div>
                                                    ))
                                                ) : (
                                                    <div className="text-sm text-muted-foreground text-center p-2">{t('c.user_search.7')}</div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <DialogFooter>
                                        <Button 
                                            onClick={handleAddStudentToClass} 
                                            disabled={!selectedStudentToAddId}
                                        >
                                            {t('p.inbox.63')}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleDownloadClassStudents} disabled={displayedClassStudents.length === 0}>
                                <Download className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('c.bus.after_school_inquiry_dialog.23')}
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                        <div className="rounded-xl border overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-slate-50">
                                    <TableRow>
                                        <TableHead className="w-[80px] whitespace-nowrap font-bold text-slate-700">{t('student.grade')}</TableHead>
                                        <TableHead className="w-[80px] whitespace-nowrap font-bold text-slate-700">{t('student.class')}</TableHead>
                                        <TableHead className="whitespace-nowrap font-bold text-slate-700">{t('student.name')}</TableHead>
                                        <TableHead className="text-right whitespace-nowrap font-bold text-slate-700">{t('ui.afterschool_bus_no')}</TableHead>
                                        <TableHead className="text-right w-[100px] whitespace-nowrap font-bold text-slate-700">{t('actions')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayedClassStudents.length > 0 ? (
                                        displayedClassStudents.map((s) => (
                                            <TableRow key={s.id}>
                                                <TableCell className="whitespace-nowrap">{s.grade}</TableCell>
                                                <TableCell className="whitespace-nowrap">{s.class}</TableCell>
                                                <TableCell className="font-medium whitespace-nowrap">{getStudentName(s, i18n.language)}</TableCell>
                                                <TableCell className="text-right whitespace-nowrap">
                                                    <Badge variant={s.busName === t('unassigned') ? "outline" : "secondary"} className="whitespace-nowrap">
                                                        {s.busName}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right whitespace-nowrap">
                                                    <Button 
                                                        size="sm" 
                                                        variant="destructive" 
                                                        className="h-7 px-2 text-xs whitespace-nowrap"
                                                        onClick={() => handleRemoveStudentFromClass(s.id)}
                                                    >
                                                        {t('c.document_form.160')}
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-24 text-center text-muted-foreground whitespace-nowrap">
                                                {showBusRidersOnly ? t('c.bus.after_school_inquiry_dialog.28') : t('c.bus.after_school_inquiry_dialog.29')}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* 수업 수정 다이얼로그 */}
            <Dialog open={isEditClassDialogOpen} onOpenChange={(open) => {
                setIsEditClassDialogOpen(open);
                if (!open) setEditingClass(null);
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('p.admin.bus.components.after_school_management_tab.152')}</DialogTitle>
                    </DialogHeader>
                    {editingClass && (
                        <div className="space-y-4 py-4">
                            {currentViewMode !== 'vacation' && (
                                <div className="space-y-2">
                                    <Label>{t('day')}</Label>
                                    <Select 
                                        value={editingClass.dayOfWeek} 
                                        onValueChange={(v: any) => setEditingClass({...editingClass, dayOfWeek: v})}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(d => (
                                                <SelectItem key={d} value={d}>{t(`day.${d.toLowerCase()}`)}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            <div className="space-y-2">
                                <Label>{t('ui.class_name')}</Label>
                                <Input 
                                    value={editingClass.name} 
                                    onChange={e => setEditingClass({...editingClass, name: e.target.value})} 
                                    placeholder={t('p.admin.bus.components.after_school_management_tab.153')} 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>{t('p.admin.bus.components.after_school_management_tab.154')}</Label>
                                <Select 
                                    value={editingClass.teacherId || 'none'} 
                                    onValueChange={(v) => setEditingClass({...editingClass, teacherId: v === 'none' ? '' : v})}
                                >
                                    <SelectTrigger><SelectValue placeholder={t('p.admin.bus.components.after_school_management_tab.155')} /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">{t('p.admin.bus.components.after_school_management_tab.156')}</SelectItem>
                                        {allTeachers.map(t => (
                                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>{t('p.admin.bus.components.after_school_management_tab.157')}</Label>
                                <Select 
                                    value={editingClass.teacherId2 || 'none'} 
                                    onValueChange={(v) => setEditingClass({...editingClass, teacherId2: v === 'none' ? '' : v})}
                                >
                                    <SelectTrigger><SelectValue placeholder={t('p.admin.bus.components.after_school_management_tab.155')} /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">{t('p.admin.bus.components.after_school_management_tab.156')}</SelectItem>
                                        {allTeachers.map(t => (
                                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>{t('p.admin.bus.components.after_school_management_tab.158')}</Label>
                                <Select 
                                    value={editingClass.teacherId3 || 'none'} 
                                    onValueChange={(v) => setEditingClass({...editingClass, teacherId3: v === 'none' ? '' : v})}
                                >
                                    <SelectTrigger><SelectValue placeholder={t('p.admin.bus.components.after_school_management_tab.155')} /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">{t('p.admin.bus.components.after_school_management_tab.156')}</SelectItem>
                                        {allTeachers.map(t => (
                                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>{t('p.admin.bus.components.after_school_management_tab.159')}</Label>
                                <Select 
                                    value={editingClass.teacherId4 || 'none'} 
                                    onValueChange={(v) => setEditingClass({...editingClass, teacherId4: v === 'none' ? '' : v})}
                                >
                                    <SelectTrigger><SelectValue placeholder={t('p.admin.bus.components.after_school_management_tab.155')} /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">{t('p.admin.bus.components.after_school_management_tab.156')}</SelectItem>
                                        {allTeachers.map(t => (
                                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button onClick={handleUpdateClass} className="w-full">{t('c.document_form.110')}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};
