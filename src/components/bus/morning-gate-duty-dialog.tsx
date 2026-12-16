'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription 
} from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
    Calendar, 
    Clock, 
    Download, 
    Printer, 
    UserCheck, 
    Sun, 
    AlertCircle, 
    Phone, 
    School,
    CheckCircle2,
    CalendarCheck,
    Info
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getKisbusDb as db } from '@/lib/kisbus/firebase';
import { cn } from '@/lib/kisbus/utils';
import { format, addDays } from 'date-fns';
import * as XLSX from 'xlsx';
import { useTranslation } from '@/hooks/use-translation';

export interface DayDutySlot {
    dateStr: string; // YYYY-MM-DD
    dayOfWeekName: '월' | '화' | '수' | '목' | '금';
    teacherName: string;
    isHoliday: boolean;
    holidayName?: string;
    roundNumber?: number;
}

export interface WeekDutyRow {
    weekNum: number;
    periodStr: string;
    daysCount: number;
    days: Record<'월' | '화' | '수' | '목' | '금', DayDutySlot>;
}

export interface SemesterPeriodInfo {
    id: string;
    name: string;
    type: 'regular' | 'vacation';
    startDate: string;
    endDate: string;
    isVacationFixedMode?: boolean;
    vacationFixedTeacherName?: string;
}

export interface MultiSemesterMorningGateDutyConfig {
    activeSemesterId: string;
    semesters: Record<string, SemesterPeriodInfo>;
    teacherSequence: string[];
    holidays: string[];
    schedules: Record<string, WeekDutyRow[]>;
    startTimeStr: string;
    endTimeStr: string;
    studentIssueContact: string;
    healthIssueContact: string;
}

interface MorningGateDutyDialogProps {
    currentTeacherName?: string;
    semesterMode?: 'regular' | 'vacation';
    lang?: string;
}

export const MorningGateDutyDialog = ({
    currentTeacherName,
    semesterMode = 'regular',
    lang = 'ko'
}: MorningGateDutyDialogProps) => {
  const { t } = useTranslation();
    const [config, setConfig] = useState<MultiSemesterMorningGateDutyConfig | null>(null);
    const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
    const [loading, setLoading] = useState(true);

    // Subscribe to morning gate duty multi-semester configuration
    useEffect(() => {
        const unsub = onSnapshot(doc(db(), 'config', 'morningGateDutyMulti'), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as MultiSemesterMorningGateDutyConfig;
                setConfig(data);
                
                // Determine initial selected semester matching semesterMode or activeSemesterId
                setSelectedSemesterId(prev => {
                    if (prev && data.semesters?.[prev]) return prev;
                    if (data.activeSemesterId && data.semesters?.[data.activeSemesterId]) {
                        return data.activeSemesterId;
                    }
                    if (semesterMode === 'vacation') {
                        return data.semesters?.['2026_summer'] ? '2026_summer' : (data.activeSemesterId || '2026_2');
                    }
                    return data.semesters?.['2026_2'] ? '2026_2' : (data.activeSemesterId || '2026_1');
                });
            }
            setLoading(false);
        }, (err) => {
            console.error("Error loading morning gate duty:", err);
            setLoading(false);
        });

        return () => unsub();
    }, [semesterMode]);

    // Current date (Local Vietnam/Korea context)
    const { todayStr, tomorrowStr, todayDate, tomorrowDate } = useMemo(() => {
        const now = new Date();
        const vTime = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
        const tStr = format(vTime, 'yyyy-MM-dd');
        const nextDay = addDays(vTime, 1);
        const tmStr = format(nextDay, 'yyyy-MM-dd');
        return {
            todayStr: tStr,
            tomorrowStr: tmStr,
            todayDate: vTime,
            tomorrowDate: nextDay
        };
    }, []);

    // Current active schedule for selected semester
    const currentSchedule: WeekDutyRow[] = useMemo(() => {
        if (!config?.schedules || !selectedSemesterId) return [];
        return config.schedules[selectedSemesterId] || [];
    }, [config, selectedSemesterId]);

    const activeSemesterInfo = useMemo(() => {
        return config?.semesters?.[selectedSemesterId] || null;
    }, [config, selectedSemesterId]);

    // Flatten all slots for easy lookup
    const allSlots = useMemo(() => {
        const slots: (DayDutySlot & { weekNum: number })[] = [];
        const daysKeys: ('월' | '화' | '수' | '목' | '금')[] = ['월', '화', '수', '목', '금'];
        currentSchedule.forEach(week => {
            daysKeys.forEach(k => {
                const s = week.days[k];
                if (s && s.dateStr) {
                    slots.push({ ...s, weekNum: week.weekNum });
                }
            });
        });
        return slots;
    }, [currentSchedule]);

    // Today's duty slot
    const todayDutySlot = useMemo(() => {
        return allSlots.find(s => s.dateStr === todayStr) || null;
    }, [allSlots, todayStr]);

    // Tomorrow's duty slot (or next school day if tomorrow is weekend)
    const tomorrowDutySlot = useMemo(() => {
        // Direct match with tomorrow's date
        const direct = allSlots.find(s => s.dateStr === tomorrowStr);
        if (direct) return direct;

        // If tomorrow is not in schedule (e.g. weekend), find the next upcoming slot after today
        return allSlots.find(s => s.dateStr > todayStr && !s.isHoliday) || null;
    }, [allSlots, tomorrowStr, todayStr]);

    const isMyDutyToday = useMemo(() => {
        return Boolean(currentTeacherName && todayDutySlot && todayDutySlot.teacherName === currentTeacherName && !todayDutySlot.isHoliday);
    }, [todayDutySlot, currentTeacherName]);

    const isMyDutyTomorrow = useMemo(() => {
        return Boolean(currentTeacherName && tomorrowDutySlot && tomorrowDutySlot.teacherName === currentTeacherName && !tomorrowDutySlot.isHoliday);
    }, [tomorrowDutySlot, currentTeacherName]);

    // Excel Export
    const handleExportExcel = () => {
        if (!currentSchedule || currentSchedule.length === 0) return;
        const semName = activeSemesterInfo?.name || '아침_등교지도_근무표';
        const headers = ['주차', '기간', '월요일', '화요일', '수요일', '목요일', '금요일'];
        const rows = currentSchedule.map(w => [
            `${w.weekNum}주차`,
            w.periodStr,
            w.days['월']?.isHoliday ? `[휴일] ${w.days['월']?.holidayName || '공휴일'}` : w.days['월']?.teacherName || '',
            w.days['화']?.isHoliday ? `[휴일] ${w.days['화']?.holidayName || '공휴일'}` : w.days['화']?.teacherName || '',
            w.days['수']?.isHoliday ? `[휴일] ${w.days['수']?.holidayName || '공휴일'}` : w.days['수']?.teacherName || '',
            w.days['목']?.isHoliday ? `[휴일] ${w.days['목']?.holidayName || '공휴일'}` : w.days['목']?.teacherName || '',
            w.days['금']?.isHoliday ? `[휴일] ${w.days['금']?.holidayName || '공휴일'}` : w.days['금']?.teacherName || '',
        ]);

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([
            [`${semName} 아침 교문맞이(등교지도) 근무표`],
            [`근무 시간: ${config?.startTimeStr || '08:00'} ~ ${config?.endTimeStr || '08:30'}`],
            [],
            headers,
            ...rows
        ]);
        XLSX.utils.book_append_sheet(wb, ws, '등교지도배정표');
        XLSX.writeFile(wb, `${semName}_아침_등교지도_배정표.xlsx`);
    };

    const handlePrint = () => {
        window.print();
    };

    const daysKeys: ('월' | '화' | '수' | '목' | '금')[] = ['월', '화', '수', '목', '금'];

    return (
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-4 sm:p-6 overflow-hidden">
            {/* 1. Header (Title & Subtitle in Single Line + Semester Selector) */}
            <DialogHeader className="space-y-1 pb-3 border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <DialogTitle className="text-base sm:text-lg font-extrabold text-slate-900 whitespace-nowrap truncate flex items-center gap-2">
                        <Sun className="h-5 w-5 text-amber-500 flex-shrink-0 animate-pulse" />
                        <span>{t('c.bus.morning_gate_duty_dialog.8')}</span>
                    </DialogTitle>

                    {/* Semester Selector */}
                    {config?.semesters && Object.keys(config.semesters).length > 0 && (
                        <div className="flex items-center gap-2">
                            <Select value={selectedSemesterId} onValueChange={setSelectedSemesterId}>
                                <SelectTrigger className="h-8 text-xs font-bold w-[190px] bg-slate-50 border-slate-300">
                                    <SelectValue placeholder={t('c.bus.morning_gate_duty_dialog.9')} />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.values(config.semesters).map(sem => (
                                        <SelectItem key={sem.id} value={sem.id} className="text-xs font-medium">
                                            {sem.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Badge 
                                variant={activeSemesterInfo?.type === 'vacation' ? 'destructive' : 'secondary'} 
                                className="text-[10px] font-bold px-2 py-0.5 shrink-0"
                            >
                                {activeSemesterInfo?.type === 'vacation' ? t('c.afterschool.teacher.StudentManagement.8') : t('p.parents.bus.student.student_page_content.3')}
                            </Badge>
                        </div>
                    )}
                </div>
                <DialogDescription className="text-xs text-slate-500 whitespace-nowrap overflow-hidden text-ellipsis flex items-center gap-2">
                    <span>{t('c.bus.morning_gate_duty_dialog.10')}{' '} <strong>{config?.startTimeStr || '08:00'} ~ {config?.endTimeStr || '08:30'}</strong></span>
                    <span>•</span>
                    <span>{t('c.bus.morning_gate_duty_dialog.11')}{' '} <strong>{t('c.bus.morning_gate_duty_dialog.12')}</strong></span>
                    {config?.studentIssueContact && (
                        <>
                            <span>•</span>
                            <span>{t('c.bus.morning_gate_duty_dialog.13')}{' '} <strong>{config.studentIssueContact}</strong></span>
                        </>
                    )}
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3 flex-1 min-h-0 pt-2 overflow-y-auto pr-0.5">
                {/* 2. Top Banner: My Duty Notification (if logged in teacher has upcoming duty) */}
                {(isMyDutyToday || isMyDutyTomorrow) && (
                    <div className={cn(
                        "p-3 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1",
                        isMyDutyToday 
                            ? "bg-amber-500/15 border-amber-400/60 text-amber-950" 
                            : "bg-sky-500/15 border-sky-400/60 text-sky-950"
                    )}>
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className={cn(
                                "p-2 rounded-lg text-white font-bold text-xs shrink-0",
                                isMyDutyToday ? "bg-amber-600 shadow-xs" : "bg-sky-600 shadow-xs"
                            )}>
                                {isMyDutyToday ? t('c.bus.morning_gate_duty_dialog.14') : t('c.bus.morning_gate_duty_dialog.15')}
                            </div>
                            <div className="text-xs truncate">
                                <span className="font-extrabold text-sm">
                                    {t('c.bus.morning_gate_duty_dialog.16', { currentTeacherName })}{' '} {isMyDutyToday ? t('teacher_afterschool.today') : t('c.bus.morning_gate_duty_dialog.18')} {' '}{t('c.bus.morning_gate_duty_dialog.17')}
                                </span>
                                <span className="block text-[11px] opacity-80 mt-0.5">
                                    {t('c.bus.morning_gate_duty_dialog.19', { v: config?.startTimeStr || '08:00', v2: config?.endTimeStr || '08:30' })}
                                </span>
                            </div>
                        </div>
                        <Badge className={cn("text-[11px] font-bold px-2.5 py-1 shrink-0", isMyDutyToday ? "bg-amber-600" : "bg-sky-600")}>
                            {isMyDutyToday ? t('c.bus.morning_gate_duty_dialog.20') : t('c.bus.morning_gate_duty_dialog.21')}
                        </Badge>
                    </div>
                )}

                {/* 3. Quick Cards: Today & Tomorrow Duty Teachers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Today Card */}
                    <div className="p-3.5 rounded-xl border bg-gradient-to-br from-amber-50/90 to-orange-50/60 border-amber-300/80 shadow-xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black shadow-xs shrink-0">
                                <Sun className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                    <Badge className="bg-amber-500 text-white hover:bg-amber-600 text-[10px] font-extrabold px-1.5 py-0">
                                        {t('c.bus.morning_gate_duty_dialog.22')}
                                    </Badge>
                                    <span className="text-xs font-semibold text-amber-900">
                                        {format(todayDate, t('c.bus.morning_gate_duty_dialog.23'))}
                                    </span>
                                </div>
                                <div className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                                    {todayDutySlot ? (
                                        todayDutySlot.isHoliday ? (
                                            <span className="text-rose-600 font-bold">
                                                {t('c.bus.morning_gate_duty_dialog.24')}{todayDutySlot.holidayName || t('c.academic_calendar_sync_modal.37')})
                                            </span>
                                        ) : (
                                            <span className="text-amber-950 flex items-center gap-1.5">
                                                <span>{t('c.bus.morning_gate_duty_dialog.25', { teacherName: todayDutySlot.teacherName })}</span>
                                                {todayDutySlot.roundNumber && (
                                                    <span className="text-[11px] font-semibold text-amber-700">
                                                        {t('c.bus.morning_gate_duty_dialog.26', { roundNumber: todayDutySlot.roundNumber })}
                                                    </span>
                                                )}
                                                {todayDutySlot.teacherName === currentTeacherName && (
                                                    <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-700 bg-amber-100 font-bold">
                                                        {t('c.bus.morning_gate_duty_dialog.27')}
                                                    </Badge>
                                                )}
                                            </span>
                                        )
                                    ) : (
                                        <span className="text-slate-400 font-normal text-xs italic">
                                            {t('c.bus.morning_gate_duty_dialog.28')}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Tomorrow Card */}
                    <div className="p-3.5 rounded-xl border bg-gradient-to-br from-sky-50/90 to-blue-50/60 border-sky-300/80 shadow-xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center font-black shadow-xs shrink-0">
                                <CalendarCheck className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                    <Badge className="bg-sky-500 text-white hover:bg-sky-600 text-[10px] font-extrabold px-1.5 py-0">
                                        {t('c.bus.morning_gate_duty_dialog.29')}
                                    </Badge>
                                    <span className="text-xs font-semibold text-sky-900">
                                        {tomorrowDutySlot?.dateStr 
                                            ? `${tomorrowDutySlot.dateStr.slice(5).replace('-', '/')} (${tomorrowDutySlot.dayOfWeekName})`
                                            : format(tomorrowDate, t('c.bus.morning_gate_duty_dialog.23'))}
                                    </span>
                                </div>
                                <div className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                                    {tomorrowDutySlot ? (
                                        tomorrowDutySlot.isHoliday ? (
                                            <span className="text-rose-600 font-bold">
                                                {t('c.bus.morning_gate_duty_dialog.24')}{tomorrowDutySlot.holidayName || t('c.academic_calendar_sync_modal.37')})
                                            </span>
                                        ) : (
                                            <span className="text-sky-950 flex items-center gap-1.5">
                                                <span>{t('c.bus.morning_gate_duty_dialog.25', { teacherName: tomorrowDutySlot.teacherName })}</span>
                                                {tomorrowDutySlot.roundNumber && (
                                                    <span className="text-[11px] font-semibold text-sky-700">
                                                        {t('c.bus.morning_gate_duty_dialog.26', { roundNumber: tomorrowDutySlot.roundNumber })}
                                                    </span>
                                                )}
                                                {tomorrowDutySlot.teacherName === currentTeacherName && (
                                                    <Badge variant="outline" className="text-[10px] border-sky-500 text-sky-700 bg-sky-100 font-bold">
                                                        {t('c.bus.morning_gate_duty_dialog.27')}
                                                    </Badge>
                                                )}
                                            </span>
                                        )
                                    ) : (
                                        <span className="text-slate-400 font-normal text-xs italic">
                                            {t('c.bus.morning_gate_duty_dialog.30')}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 4. Full Schedule Table */}
                <div className="border rounded-xl overflow-hidden shadow-2xs flex flex-col flex-1 min-h-[260px] bg-white w-full max-w-full">
                    <div className="bg-slate-50 px-2.5 sm:px-4 py-1.5 sm:py-2 border-b flex items-center justify-between gap-1 flex-wrap">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-700 flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-600 shrink-0" />
                            <span>{activeSemesterInfo?.name || t('c.bus.morning_gate_duty_dialog.32')} {' '}{t('c.bus.morning_gate_duty_dialog.31', { length: currentSchedule.length })}</span>
                        </span>
                        <div className="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] font-semibold">
                            <span className="flex items-center gap-0.5 text-amber-800">
                                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block border border-amber-500" />
                                {t('teacher_afterschool.today')}
                            </span>
                            <span className="flex items-center gap-0.5 text-sky-800">
                                <span className="w-2 h-2 rounded-full bg-sky-400 inline-block border border-sky-500" />
                                {t('c.bus.morning_gate_duty_dialog.18')}
                            </span>
                            <span className="flex items-center gap-0.5 text-indigo-800">
                                <span className="w-2 h-2 rounded-full bg-indigo-200 inline-block border border-indigo-400" />
                                {t('c.bus.morning_gate_duty_dialog.27')}
                            </span>
                            <span className="flex items-center gap-0.5 text-rose-700">
                                <span className="w-2 h-2 rounded-full bg-rose-200 inline-block border border-rose-300" />
                                {t('c.bus.morning_gate_duty_dialog.33')}
                            </span>
                        </div>
                    </div>

                    <div className="overflow-y-auto flex-1 max-h-[50vh] w-full">
                        <Table className="w-full text-xs table-fixed sm:table-auto">
                            <TableHeader className="sticky top-0 bg-slate-100/95 backdrop-blur-md z-20 shadow-xs border-b border-slate-200">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="w-[32px] sm:w-[50px] text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('c.bus.morning_gate_duty_dialog.34')}</TableHead>
                                    <TableHead className="w-[58px] sm:w-[85px] text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[10px] sm:text-xs">{t('p.parents.registry.4')}</TableHead>
                                    <TableHead className="text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('day_short.monday')}</TableHead>
                                    <TableHead className="text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('day_short.tuesday')}</TableHead>
                                    <TableHead className="text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('day_short.wednesday')}</TableHead>
                                    <TableHead className="text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('day_short.thursday')}</TableHead>
                                    <TableHead className="text-center font-bold text-slate-700 py-1.5 sm:py-2 px-0.5 sm:px-1 text-[11px] sm:text-xs">{t('day_short.friday')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-32 text-center text-slate-400">
                                            {t('c.bus.morning_gate_duty_dialog.35')}
                                        </TableCell>
                                    </TableRow>
                                ) : currentSchedule.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-32 text-center text-slate-400">
                                            {t('c.bus.morning_gate_duty_dialog.36')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    currentSchedule.map((row) => (
                                        <TableRow key={row.weekNum} className="hover:bg-slate-50/50">
                                            {/* Week Num */}
                                            <TableCell className="text-center font-bold text-slate-600 bg-slate-50/60 py-1 sm:py-2 px-0.5 sm:px-1 border-r text-[10px] sm:text-xs">
                                                {row.weekNum}
                                            </TableCell>
                                            {/* Period */}
                                            <TableCell className="text-center text-[9px] sm:text-[11px] text-slate-500 whitespace-nowrap py-1 sm:py-2 px-0.5 sm:px-1 border-r font-mono">
                                                {row.periodStr ? row.periodStr.replace(/\.202\d/g, '').replace(/(\d+)\.(\d+)~(\d+)\.(\d+)/, '$2/$3~$4') : row.periodStr}
                                            </TableCell>
                                            {/* Days Mon-Fri */}
                                            {daysKeys.map((dayKey) => {
                                                const slot = row.days[dayKey];
                                                if (!slot) {
                                                    return (
                                                        <TableCell key={dayKey} className="text-center text-slate-300 py-1 sm:py-2 px-0.5 border-r">
                                                            -
                                                        </TableCell>
                                                    );
                                                }

                                                const isToday = slot.dateStr === todayStr;
                                                const isTomorrow = slot.dateStr === tomorrowStr;
                                                const isMyDuty = Boolean(currentTeacherName && slot.teacherName === currentTeacherName && !slot.isHoliday);
                                                const isHoliday = slot.isHoliday;

                                                // Date label format: "8.18"
                                                const shortDate = slot.dateStr ? slot.dateStr.slice(5).replace('-', '.') : '';

                                                return (
                                                    <TableCell
                                                        key={dayKey}
                                                        className={cn(
                                                            "text-center py-1 sm:py-2 px-0.5 sm:px-1 border-r transition-all relative overflow-hidden",
                                                            isToday && "bg-amber-100/95 font-black text-amber-950 ring-1.5 sm:ring-2 ring-amber-400 z-1",
                                                            isTomorrow && !isToday && "bg-sky-100/95 font-black text-sky-950 ring-1.5 sm:ring-2 ring-sky-400 z-1",
                                                            isMyDuty && !isToday && !isTomorrow && "bg-indigo-50/95 font-bold text-indigo-900 border-indigo-300",
                                                            isHoliday && !isToday && !isTomorrow && "bg-rose-50/80 text-rose-500 font-medium"
                                                        )}
                                                    >
                                                        <div className="flex flex-col items-center justify-center gap-0">
                                                            {/* Date & Today/Tomorrow Badge */}
                                                            <div className="flex items-center gap-0.5">
                                                                <span className={cn(
                                                                    "text-[9px] sm:text-[10px] font-mono leading-tight",
                                                                    isToday ? "text-amber-800 font-extrabold" : (isTomorrow ? "text-sky-800 font-extrabold" : "text-slate-400")
                                                                )}>
                                                                    {shortDate}
                                                                </span>
                                                                {isToday && (
                                                                    <Badge className="bg-amber-500 text-white text-[8px] sm:text-[9px] px-0.5 py-0 h-3 leading-none hidden sm:inline-flex">
                                                                        {t('teacher_afterschool.today')}
                                                                    </Badge>
                                                                )}
                                                                {isTomorrow && !isToday && (
                                                                    <Badge className="bg-sky-500 text-white text-[8px] sm:text-[9px] px-0.5 py-0 h-3 leading-none hidden sm:inline-flex">
                                                                        {t('c.bus.morning_gate_duty_dialog.18')}
                                                                    </Badge>
                                                                )}
                                                            </div>

                                                            {/* Teacher or Holiday Name */}
                                                            {isHoliday ? (
                                                                <span className="text-[10px] sm:text-[11px] font-semibold text-rose-600 truncate max-w-[44px] sm:max-w-[90px] leading-tight" title={slot.holidayName || t('c.academic_calendar_sync_modal.37')}>
                                                                    {slot.holidayName || t('c.bus.morning_gate_duty_dialog.33')}
                                                                </span>
                                                            ) : (
                                                                <span className={cn(
                                                                    "text-[10px] sm:text-xs truncate max-w-[46px] sm:max-w-[95px] leading-tight",
                                                                    isToday ? "font-black text-amber-950" : (isTomorrow ? "font-black text-sky-950" : (isMyDuty ? "font-bold text-indigo-900" : "font-semibold text-slate-800"))
                                                                )} title={slot.teacherName}>
                                                                    {slot.teacherName}
                                                                    {isMyDuty && !isToday && !isTomorrow && (
                                                                        <span className="text-[9px] text-indigo-600 ml-0.5 font-bold hidden sm:inline">
                                                                            {t('c.bus.morning_gate_duty_dialog.37')}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                );
                                            })}
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </div>

            {/* 5. Footer (Action Buttons Side-by-Side matching Rule 6) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t bg-slate-50/50 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 p-4 sm:p-6">
                <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="hidden sm:inline">{t('c.bus.morning_gate_duty_dialog.38')}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-8 text-xs font-bold text-indigo-700 border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 gap-1"
                        onClick={() => window.dispatchEvent(new CustomEvent('openAcademicCalendarSyncModal'))}
                    >
                        <CalendarCheck className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{t('c.bus.morning_gate_duty_dialog.39')}</span>
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-8 text-xs font-semibold gap-1"
                        onClick={handleExportExcel}
                        disabled={currentSchedule.length === 0}
                    >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('c.bus.morning_gate_duty_dialog.40')}</span>
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-8 text-xs font-semibold gap-1"
                        onClick={handlePrint}
                        disabled={currentSchedule.length === 0}
                    >
                        <Printer className="h-3.5 w-3.5" />
                        <span>{t('teacher_afterschool.print_sheet_short')}</span>
                    </Button>
                </div>
            </div>
        </DialogContent>
    );
};
