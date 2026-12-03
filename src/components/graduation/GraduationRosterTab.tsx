'use client';

import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  FileDown,
  CheckCheck,
  UserCheck,
  ImageOff,
  CheckCircle2,
  Clock,
  PauseCircle,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import type { MasterStudent } from '@/lib/types/masterStudent';
import {
  saveGraduationStudentRecord,
  batchUpdateGraduationStatus,
  type GraduationStudentRecord,
  type GraduationStatus,
} from '@/lib/services/graduationService';
import { cn } from '@/lib/utils';

interface GraduationRosterTabProps {
  academicYear: number;
  students: MasterStudent[];
  recordsMap: Record<string, GraduationStudentRecord>;
  userEmail?: string;
}

const STATUS_META: Record<GraduationStatus, { label: string; className: string }> = {
  ready: {
    label: '완료',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  pending: {
    label: '대기',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  hold: {
    label: '확인필요',
    className: 'bg-rose-100 text-rose-700 border-rose-300',
  },
};

export const GraduationRosterTab: React.FC<GraduationRosterTabProps> = ({
  academicYear,
  students,
  recordsMap,
  userEmail,
}) => {
  const { toast } = useToast();
  const [classFilter, setClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<{ awardNote: string; memo: string }>({
    awardNote: '',
    memo: '',
  });
  const [isUpdatingBatch, setIsUpdatingBatch] = useState(false);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.classNum) set.add(String(s.classNum).trim());
    });
    return Array.from(set).sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && String(s.classNum).trim() !== classFilter) return false;
      const sid = s.studentId || s.id || '';
      const rec = recordsMap[sid];
      const st: GraduationStatus = rec?.status || 'pending';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const nameKo = (s.nameKo || s.name || '').toLowerCase();
        const nameEn = (s.nameEn || '').toLowerCase();
        const num = String(s.studentNum || '');
        if (!nameKo.includes(q) && !nameEn.includes(q) && num !== q) return false;
      }
      return true;
    });
  }, [students, classFilter, statusFilter, searchQuery, recordsMap]);

  const handleStatusChange = async (studentId: string, status: GraduationStatus) => {
    try {
      await saveGraduationStudentRecord(academicYear, studentId, { status }, userEmail);
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: '저장 실패', description: '졸업 상태 변경 중 오류가 발생했습니다.' });
    }
  };

  const handleOpenNoteEdit = (studentId: string) => {
    const rec = recordsMap[studentId];
    setEditingNoteId(studentId);
    setNoteDraft({
      awardNote: rec?.awardNote || '',
      memo: rec?.memo || '',
    });
  };

  const handleSaveNote = async (studentId: string) => {
    try {
      await saveGraduationStudentRecord(
        academicYear,
        studentId,
        { awardNote: noteDraft.awardNote.trim(), memo: noteDraft.memo.trim() },
        userEmail
      );
      setEditingNoteId(null);
      toast({ title: '저장 완료', description: '수상 및 비고 내역이 저장되었습니다.' });
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: '저장 실패', description: '메모 저장 중 오류가 발생했습니다.' });
    }
  };

  const handleBatchReady = async () => {
    const ids = filteredStudents.map((s) => s.studentId || s.id || '').filter(Boolean);
    if (ids.length === 0) return;
    setIsUpdatingBatch(true);
    try {
      await batchUpdateGraduationStatus(academicYear, ids, 'ready', userEmail);
      toast({ title: '일괄 처리 완료', description: `현재 목록 ${ids.length}명을 사정 완료로 변경했습니다.` });
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: '일괄 처리 실패' });
    } finally {
      setIsUpdatingBatch(false);
    }
  };

  const handleExportExcel = () => {
    if (filteredStudents.length === 0) {
      toast({ variant: 'destructive', title: '내보내기 실패', description: '다운로드할 학생이 없습니다.' });
      return;
    }
    const rows = filteredStudents.map((s) => {
      const sid = s.studentId || s.id || '';
      const rec = recordsMap[sid];
      const status = rec?.status || 'pending';
      return {
        학년: s.grade,
        반: s.classNum,
        번호: s.studentNum || '',
        성명: s.nameKo || s.name,
        영문성명: s.nameEn || '',
        성별: s.gender === 'Male' ? '남' : s.gender === 'Female' ? '여' : '-',
        사진등록: s.photoUrl ? '등록' : '미등록',
        사정상태: STATUS_META[status].label,
        수상내역: rec?.awardNote || '',
        비고: rec?.memo || '',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '졸업대상자명부');
    const classLabel = classFilter === 'all' ? '전체반' : `${classFilter}반`;
    XLSX.writeFile(wb, `${academicYear}학년도-6학년-${classLabel}-졸업대상자명부.xlsx`);
    toast({ title: '다운로드 시작', description: `${filteredStudents.length}명의 명부를 엑셀 파일로 저장합니다.` });
  };

  return (
    <div className="space-y-3">
      {/* 상단 필터 및 액션 툴바 */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-2xs">
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="h-8 w-[95px] text-xs font-bold bg-white">
            <SelectValue placeholder="반 선택" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs font-bold">전체 반</SelectItem>
            {classOptions.map((c) => (
              <SelectItem key={c} value={c} className="text-xs font-medium">{c}반</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-[105px] text-xs font-bold bg-white">
            <SelectValue placeholder="상태" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs font-bold">전체 상태</SelectItem>
            <SelectItem value="ready" className="text-xs font-medium">완료</SelectItem>
            <SelectItem value="pending" className="text-xs font-medium">대기</SelectItem>
            <SelectItem value="hold" className="text-xs font-medium">확인필요</SelectItem>
          </SelectContent>
        </Select>

        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="이름, 영문명, 번호 검색..."
            className="h-8 pl-8 text-xs bg-slate-50/70 border-slate-200"
          />
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleBatchReady}
            disabled={isUpdatingBatch || filteredStudents.length === 0}
            className="h-8 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50 gap-1 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">현재 목록 일괄 완료</span>
            <span className="sm:hidden">일괄 완료</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs font-bold gap-1 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">명부 엑셀</span>
          </Button>
        </div>
      </div>

      {/* 졸업 대상자 명부 테이블 */}
      <div className="border rounded-xl bg-white overflow-x-auto shadow-2xs">
        <Table className="w-full min-w-[760px]">
          <TableHeader className="bg-slate-100">
            <TableRow className="h-9">
              <TableHead className="w-16 text-center text-xs font-bold">학반/번호</TableHead>
              <TableHead className="w-24 text-left text-xs font-bold">성명</TableHead>
              <TableHead className="w-36 text-left text-xs font-bold">영문명</TableHead>
              <TableHead className="w-14 text-center text-xs font-bold">성별</TableHead>
              <TableHead className="w-20 text-center text-xs font-bold">사진</TableHead>
              <TableHead className="w-28 text-center text-xs font-bold">사정 상태</TableHead>
              <TableHead className="text-left text-xs font-bold">수상 내역 / 비고</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStudents.length > 0 ? (
              filteredStudents.map((s) => {
                const sid = s.studentId || s.id || '';
                const rec = recordsMap[sid];
                const status: GraduationStatus = rec?.status || 'pending';
                const isEditing = editingNoteId === sid;

                return (
                  <TableRow key={sid} className="hover:bg-slate-50/70">
                    <TableCell className="text-center text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {s.grade}-{s.classNum} {s.studentNum ? `${s.studentNum}번` : ''}
                    </TableCell>
                    <TableCell className="text-left text-xs font-bold text-slate-900 whitespace-nowrap">
                      {s.nameKo || s.name}
                    </TableCell>
                    <TableCell className="text-left text-xs whitespace-nowrap">
                      {s.nameEn ? (
                        <span className="text-slate-700 font-medium">{s.nameEn}</span>
                      ) : (
                        <span className="text-rose-500 text-[11px] font-semibold">미등록</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs text-slate-600">
                      {s.gender === 'Male' ? '남' : s.gender === 'Female' ? '여' : '-'}
                    </TableCell>
                    <TableCell className="text-center">
                      {s.photoUrl ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1.5 py-0 gap-0.5">
                          <UserCheck className="w-3 h-3" />
                          등록
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-rose-50 text-rose-600 border-rose-200 text-[10px] px-1.5 py-0 gap-0.5">
                          <ImageOff className="w-3 h-3" />
                          미등록
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Select
                        value={status}
                        onValueChange={(v) => handleStatusChange(sid, v as GraduationStatus)}
                      >
                        <SelectTrigger className={cn('h-7 w-24 mx-auto text-[11px] font-bold border', STATUS_META[status].className)}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ready" className="text-xs font-bold text-emerald-700">
                            <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> 완료</span>
                          </SelectItem>
                          <SelectItem value="pending" className="text-xs font-bold text-slate-700">
                            <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> 대기</span>
                          </SelectItem>
                          <SelectItem value="hold" className="text-xs font-bold text-rose-700">
                            <span className="inline-flex items-center gap-1"><PauseCircle className="w-3 h-3" /> 확인필요</span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-left text-xs">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Input
                            value={noteDraft.awardNote}
                            onChange={(e) => setNoteDraft((p) => ({ ...p, awardNote: e.target.value }))}
                            placeholder="수상 내역 (예: 개근상, 학교장상)"
                            className="h-7 w-40 text-xs"
                          />
                          <Input
                            value={noteDraft.memo}
                            onChange={(e) => setNoteDraft((p) => ({ ...p, memo: e.target.value }))}
                            placeholder="비고"
                            className="h-7 w-36 text-xs"
                          />
                          <Button size="sm" onClick={() => handleSaveNote(sid)} className="h-7 px-2 text-xs font-bold">
                            저장
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingNoteId(null)} className="h-7 px-2 text-xs">
                            취소
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenNoteEdit(sid)}
                          className="text-left w-full hover:bg-slate-100 rounded px-1.5 py-1 transition-colors cursor-pointer"
                        >
                          {rec?.awardNote || rec?.memo ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {rec?.awardNote && (
                                <Badge variant="secondary" className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  {rec.awardNote}
                                </Badge>
                              )}
                              {rec?.memo && <span className="text-slate-600 text-xs">{rec.memo}</span>}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">클릭하여 수상/비고 입력...</span>
                          )}
                        </button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-xs text-muted-foreground">
                  조건에 해당하는 6학년 졸업 대상자가 없습니다.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
