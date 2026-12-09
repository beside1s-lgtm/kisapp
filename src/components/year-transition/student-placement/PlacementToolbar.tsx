"use client";

import { useRef } from "react";
import {
  Download,
  FileSpreadsheet,
  ListOrdered,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SCHOOL_GRADES } from "@/lib/year-transition/types";
import type { NumberingMode } from "@/lib/year-transition/placement";

export type PlacementStatusFilter =
  "all" | "noClass" | "noNum" | "leaving" | "unsaved";

export type PlacementFilters = {
  fromGrade: string;
  toGrade: string;
  toClass: string;
  status: PlacementStatusFilter;
  search: string;
};

type Props = {
  filters: PlacementFilters;
  onFilters: (f: PlacementFilters) => void;
  maxClassForToGrade: number;
  visibleCount: number;
  totalCount: number;
  onAutoNumber: (mode: NumberingMode) => void;
  onDownload: () => void;
  onTemplate: () => void;
  onUpload: (file: File) => void;
  onReload: () => void;
  onSave: () => void;
  saving: boolean;
  dirty: boolean;
};

const selCls =
  "h-9 rounded-md border border-slate-300 bg-white px-1 text-xs font-bold text-slate-800 shrink-0";
const iconBtn = "h-9 w-9 p-0 shrink-0";
const textBtn = "h-9 gap-1 px-2 text-xs font-bold shrink-0";

export function PlacementToolbar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const f = p.filters;
  const set = (patch: Partial<PlacementFilters>) =>
    p.onFilters({ ...f, ...patch });

  return (
    <div className="flex items-center gap-1">
      {/* 폭이 모자라면 이 영역만 가로 스크롤되고 [저장]은 항상 보인다 */}
      <div className="flex flex-1 min-w-0 items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar">
        <select
          className={selCls}
          value={f.fromGrade}
          onChange={(e) => set({ fromGrade: e.target.value })}
          aria-label="현재 학년"
        >
          <option value="all">현재 전체</option>
          {SCHOOL_GRADES.map((g) => (
            <option key={g} value={g}>
              현재 {g}학년
            </option>
          ))}
        </select>
        <select
          className={selCls}
          value={f.toGrade}
          onChange={(e) => set({ toGrade: e.target.value, toClass: "all" })}
          aria-label="차년도 학년"
        >
          <option value="all">차년도 전체</option>
          {SCHOOL_GRADES.map((g) => (
            <option key={g} value={g}>
              차년도 {g}학년
            </option>
          ))}
          <option value="졸업">졸업</option>
          <option value="전출">전출</option>
        </select>
        {f.toGrade !== "all" &&
          f.toGrade !== "졸업" &&
          f.toGrade !== "전출" && (
            <select
              className={selCls}
              value={f.toClass}
              onChange={(e) => set({ toClass: e.target.value })}
              aria-label="차년도 반"
            >
              <option value="all">전체 반</option>
              <option value="">반 미정</option>
              {Array.from(
                { length: Math.max(p.maxClassForToGrade, 1) },
                (_, i) => String(i + 1),
              ).map((c) => (
                <option key={c} value={c}>
                  {c}반
                </option>
              ))}
            </select>
          )}
        <select
          className={selCls}
          value={f.status}
          onChange={(e) =>
            set({ status: e.target.value as PlacementStatusFilter })
          }
          aria-label="상태"
        >
          <option value="all">상태 전체</option>
          <option value="noClass">반 미정</option>
          <option value="noNum">번호 미정</option>
          <option value="leaving">졸업·전출</option>
          <option value="unsaved">미저장</option>
        </select>

        {/* 검색: 한글 3글자 폭 */}
        <div className="relative w-[5.25rem] shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <Input
            value={f.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="검색"
            title="이름·이메일 검색"
            className="h-9 pl-6 pr-5 text-xs bg-white"
            aria-label="이름·이메일 검색"
          />
          {f.search && (
            <button
              type="button"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-500"
              onClick={() => set({ search: "" })}
              aria-label="검색어 지우기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <span
          className="text-[11px] text-slate-600 whitespace-nowrap shrink-0 px-0.5"
          title="표시 / 전체 학생 수"
        >
          {p.visibleCount === p.totalCount
            ? `${p.totalCount}명`
            : `${p.visibleCount}/${p.totalCount}명`}
        </span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={textBtn}
              title="반별 번호 자동 매기기"
            >
              <ListOrdered className="w-3.5 h-3.5" /> 번호
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => p.onAutoNumber("name")}>
              가나다순으로 번호 매기기
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => p.onAutoNumber("genderName")}>
              남→여 가나다순으로 번호 매기기
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          size="sm"
          className={iconBtn}
          onClick={p.onDownload}
          title="현재 목록 엑셀 내려받기"
          aria-label="현재 목록 엑셀 내려받기"
        >
          <Download className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={iconBtn}
          onClick={() => fileRef.current?.click()}
          title="엑셀 올리기 (신학반 명부 또는 진급 양식)"
          aria-label="엑셀 올리기"
        >
          <Upload className="w-3.5 h-3.5" />
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) p.onUpload(file);
            e.target.value = "";
          }}
        />
        <Button
          variant="outline"
          size="sm"
          className={textBtn}
          onClick={p.onTemplate}
          title="신학반 명부 템플릿 내려받기 (반마다 시트 1장)"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" /> 템플릿
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={iconBtn}
          onClick={p.onReload}
          title="학생 명단 다시 불러오기"
          aria-label="학생 명단 다시 불러오기"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </Button>
      </div>

      <Button
        size="sm"
        className={textBtn}
        onClick={p.onSave}
        disabled={!p.dirty || p.saving}
      >
        {p.saving ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Save className="w-3.5 h-3.5" />
        )}
        {p.saving ? "저장 중" : p.dirty ? "초안 저장" : "저장됨"}
      </Button>
    </div>
  );
}
