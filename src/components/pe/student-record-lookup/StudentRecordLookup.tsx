'use client';
import { useMemo, useState } from 'react';
import { Search, FileDown, Loader2, UserRound, X } from 'lucide-react';
import type { Student, MeasurementItem, MeasurementRecord } from '@/lib/pe/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { buildStudentRecordSummary, getAcademicYearOfDate, type BestRecordRow } from './studentRecordSummary';
import { exportStudentRecordXlsx, type StudentRecordExportMode } from './exportStudentRecordXlsx';
import { useTranslation } from '@/hooks/use-translation';

interface StudentRecordLookupProps {
  allStudents: Student[];
  allItems: MeasurementItem[];
  allRecords: MeasurementRecord[];
  schoolName: string;
}

const gradeBadgeClass = (label: string) => {
  if (label.startsWith('1')) return 'bg-sky-100 text-sky-800 border-sky-300';
  if (label.startsWith('2')) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (label.startsWith('3')) return 'bg-slate-100 text-slate-800 border-slate-300';
  if (label.startsWith('4')) return 'bg-amber-100 text-amber-900 border-amber-300';
  if (label.startsWith('5')) return 'bg-rose-100 text-rose-800 border-rose-300';
  return 'bg-slate-50 text-slate-600 border-slate-200';
};

const studentOrder = (a: Student, b: Student) =>
  Number(a.grade) - Number(b.grade) ||
  Number(a.classNum) - Number(b.classNum) ||
  Number(a.studentNum) - Number(b.studentNum) ||
  a.name.localeCompare(b.name, 'ko');

export default function StudentRecordLookup({ allStudents, allItems, allRecords, schoolName }: StudentRecordLookupProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [exporting, setExporting] = useState<StudentRecordExportMode | null>(null);

  const selectedStudent = useMemo(() => allStudents.find((s) => s.id === selectedId) || null, [allStudents, selectedId]);

  const matches = useMemo(() => {
    const q = query.replace(/\s/g, '');
    if (!q) return [];
    return allStudents.filter((s) => (s.name || '').replace(/\s/g, '').includes(q)).sort(studentOrder).slice(0, 40);
  }, [allStudents, query]);

  const showResults = query.trim().length > 0 && (!selectedStudent || query.trim() !== selectedStudent.name);

  const recordCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    allRecords.forEach((r) => map.set(r.studentId, (map.get(r.studentId) || 0) + 1));
    return map;
  }, [allRecords]);

  const availableYears = useMemo(() => {
    if (!selectedStudent) return [];
    const years = new Set<number>();
    allRecords.forEach((r) => {
      if (r.studentId !== selectedStudent.id) return;
      const y = getAcademicYearOfDate(r.date);
      if (y) years.add(y);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [allRecords, selectedStudent]);

  const summary = useMemo(() => {
    if (!selectedStudent) return null;
    return buildStudentRecordSummary(selectedStudent, allRecords, allItems, yearFilter === 'all' ? 'all' : Number(yearFilter));
  }, [selectedStudent, allRecords, allItems, yearFilter]);

  const hasAnyRecord = !!summary && summary.papsRows.length + summary.otherRows.length > 0;

  const selectStudent = (s: Student) => {
    setSelectedId(s.id);
    setQuery(s.name);
    setYearFilter('all');
  };

  const handleExport = async (mode: StudentRecordExportMode) => {
    if (!selectedStudent || !summary) return;
    setExporting(mode);
    try {
      await exportStudentRecordXlsx({
        student: selectedStudent,
        summary,
        mode,
        schoolName,
        periodLabel: yearFilter === 'all' ? t('c.teacher.homeroom.class_management.MatrixTabContent.3') : `${yearFilter}학년도`,
        academicYear: yearFilter === 'all' ? null : Number(yearFilter),
      });
      toast({ title: t('c.document_form.82'), description: `${selectedStudent.name} 학생의 ${mode === 'paps' ? 'PAPS' : t('teacher_page.all_buses')} 기록을 엑셀로 저장했습니다.` });
    } catch (e) {
      console.error(e);
      toast({ variant: 'destructive', title: t('c.pe.student_record_lookup.StudentRecordLookup.2'), description: t('p.teacher.inspection.9') });
    } finally {
      setExporting(null);
    }
  };

  const renderRows = (rows: BestRecordRow[], isPaps: boolean) =>
    rows.map((row) => (
      <TableRow key={row.itemName}>
        <TableCell className="text-center text-xs whitespace-nowrap">{row.factor}</TableCell>
        <TableCell className="text-center text-xs font-semibold whitespace-nowrap">{row.itemName}</TableCell>
        <TableCell className="text-center text-sm font-bold whitespace-nowrap">
          {row.displayValue}
          {row.unit && <span className="ml-0.5 text-[11px] font-normal text-slate-500">{row.unit}</span>}
        </TableCell>
        <TableCell className="text-center whitespace-nowrap">
          {row.gradeLabel !== '-' ? (
            <Badge variant="outline" className={`text-[11px] whitespace-nowrap ${gradeBadgeClass(row.gradeLabel)}`}>{row.gradeLabel}</Badge>
          ) : (
            <span className="text-slate-400">-</span>
          )}
        </TableCell>
        {isPaps && <TableCell className="text-center text-xs whitespace-nowrap">{row.score ?? '-'}</TableCell>}
        <TableCell className="text-center text-xs whitespace-nowrap">{row.date}</TableCell>
        <TableCell className="text-center text-xs whitespace-nowrap">{t('c.pe.student_record_lookup.StudentRecordLookup.3', { count: row.count })}</TableCell>
        <TableCell className="text-xs text-slate-600 break-keep min-w-[140px]">{row.note || '-'}</TableCell>
      </TableRow>
    ));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
      {/* 검색 툴바 */}
      <div className="flex items-center gap-1.5 bg-white p-1.5 sm:p-2 rounded-xl border border-slate-200/90 shadow-xs shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('c.pe.student_record_lookup.StudentRecordLookup.4')}
            aria-label={t('c.pe.student_record_lookup.StudentRecordLookup.4')}
            className="h-8 pl-8 pr-7 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedId(null);
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              aria-label={t('ui.search.clear')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {selectedStudent && (
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="h-8 w-auto min-w-[84px] text-xs shrink-0 [&_svg]:hidden sm:[&_svg]:block">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('c.teacher.homeroom.class_management.MatrixTabContent.3')}</SelectItem>
              {availableYears.map((y) => (
                <SelectItem key={y} value={String(y)}>{t('c.pe.student_record_lookup.StudentRecordLookup.5', { y })}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button
          size="sm"
          variant="outline"
          className="h-8 px-2 sm:px-2.5 text-xs font-bold shrink-0 gap-1"
          disabled={!hasAnyRecord || !!exporting}
          onClick={() => handleExport('all')}
          title={t('c.pe.student_record_lookup.StudentRecordLookup.6')}
        >
          {exporting === 'all' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{t('c.pe.student_record_lookup.StudentRecordLookup.7')}</span>
          <span className="sm:hidden">{t('teacher_page.all_buses')}</span>
        </Button>
        <Button
          size="sm"
          className="h-8 px-2 sm:px-2.5 text-xs font-bold shrink-0 gap-1"
          disabled={!summary || summary.papsRows.length === 0 || !!exporting}
          onClick={() => handleExport('paps')}
          title={t('c.pe.student_record_lookup.StudentRecordLookup.8')}
        >
          {exporting === 'paps' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{t('c.pe.student_record_lookup.StudentRecordLookup.9')}</span>
          <span className="sm:hidden">PAPS</span>
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pb-2">
        {/* 검색 결과 */}
        {showResults && (
          <div className="bg-white rounded-xl border border-slate-200/90 p-2">
            {matches.length === 0 ? (
              <p className="text-xs text-slate-500 px-1 py-2">{t('c.pe.student_record_lookup.StudentRecordLookup.10', { query: query.trim() })}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {matches.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectStudent(s)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 px-2.5 min-h-[44px] sm:min-h-[36px] text-left"
                  >
                    <UserRound className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="text-sm font-bold whitespace-nowrap">{s.name}</span>
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">
                      {s.grade}-{s.classNum}-{s.studentNum} · {s.gender}
                    </span>
                    <span className="text-[10px] text-slate-400 whitespace-nowrap">{t('c.pe.student_record_lookup.StudentRecordLookup.11', { v: recordCountByStudent.get(s.id) || 0 })}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {!selectedStudent && !showResults && (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            {t('c.pe.student_record_lookup.StudentRecordLookup.12')}
            <br />
            <span className="text-xs text-slate-400">{t('c.pe.student_record_lookup.StudentRecordLookup.13')}</span>
          </div>
        )}

        {selectedStudent && summary && !showResults && (
          <>
            {/* 학생 정보 + 종합 */}
            <div className="bg-white rounded-xl border border-slate-200/90 p-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold">{selectedStudent.name}</span>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  {t('c.pe.student_record_lookup.StudentRecordLookup.14', { grade: selectedStudent.grade, classNum: selectedStudent.classNum, studentNum: selectedStudent.studentNum, gender: selectedStudent.gender })}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">{t('c.pe.student_record_lookup.StudentRecordLookup.15')}</span>
                <Badge variant="outline" className={`whitespace-nowrap ${gradeBadgeClass(summary.totalGrade)}`}>{summary.totalGrade}</Badge>
                {summary.totalScore !== null && <span className="font-semibold">{t('c.pe.student_record_lookup.StudentRecordLookup.16', { totalScore: summary.totalScore })}</span>}
              </div>
              <span className="text-[11px] text-slate-400 sm:ml-auto">{t('c.pe.student_record_lookup.StudentRecordLookup.17')}</span>
            </div>

            {/* PAPS */}
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
              <div className="px-3 py-2 text-sm font-bold text-primary border-b">{t('c.pe.student_record_lookup.StudentRecordLookup.18')}</div>
              <div className="overflow-x-auto">
                <Table className="min-w-[720px]">
                  <TableHeader className="bg-slate-100">
                    <TableRow>
                      {[t('c.pe.student_record_lookup.StudentRecordLookup.19'), t('c.pe.student_record_lookup.StudentRecordLookup.20'), t('c.pe.student_record_lookup.StudentRecordLookup.21'), t('c.pe.student_record_lookup.StudentRecordLookup.22'), t('c.pe.student_record_lookup.StudentRecordLookup.23'), t('c.pe.ClassAnalytics.31'), t('c.pe.student_record_lookup.StudentRecordLookup.24'), t('teacher_afterschool.th_remarks')].map((h) => (
                        <TableHead key={h} className="text-center text-xs font-bold whitespace-nowrap">{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.papsRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-xs text-slate-500 py-6">{t('c.pe.student_record_lookup.StudentRecordLookup.25')}</TableCell>
                      </TableRow>
                    ) : (
                      renderRows(summary.papsRows, true)
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* 기타 종목 */}
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
              <div className="px-3 py-2 text-sm font-bold text-slate-700 border-b">{t('c.pe.student_record_lookup.StudentRecordLookup.26')}</div>
              <div className="overflow-x-auto">
                <Table className="min-w-[640px]">
                  <TableHeader className="bg-slate-100">
                    <TableRow>
                      {[t('c.pe.student_record_lookup.StudentRecordLookup.27'), t('c.pe.student_record_lookup.StudentRecordLookup.20'), t('c.pe.student_record_lookup.StudentRecordLookup.21'), t('c.pe.student_record_lookup.StudentRecordLookup.28'), t('c.pe.ClassAnalytics.31'), t('c.pe.student_record_lookup.StudentRecordLookup.24'), t('teacher_afterschool.th_remarks')].map((h) => (
                        <TableHead key={h} className="text-center text-xs font-bold whitespace-nowrap">{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.otherRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-xs text-slate-500 py-6">{t('c.pe.student_record_lookup.StudentRecordLookup.29')}</TableCell>
                      </TableRow>
                    ) : (
                      renderRows(summary.otherRows, false)
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
