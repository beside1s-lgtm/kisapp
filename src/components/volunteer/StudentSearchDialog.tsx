'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Search } from 'lucide-react';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { useTranslation } from '@/hooks/use-translation';

export function StudentSearchDialog({
  isStudentSearchOpen,
  setIsStudentSearchOpen,
  studentSearchQuery,
  setStudentSearchQuery,
  searchedMasterStudents,
  handleSelectMasterStudent,
}: {
  isStudentSearchOpen: boolean;
  setIsStudentSearchOpen: (open: boolean) => void;
  studentSearchQuery: string;
  setStudentSearchQuery: (val: string) => void;
  searchedMasterStudents: MasterStudent[];
  handleSelectMasterStudent: (s: MasterStudent) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={isStudentSearchOpen} onOpenChange={setIsStudentSearchOpen}>
      <DialogContent className="max-w-md p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-primary" />
            {t('c.volunteer.StudentSearchDialog.1')}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t('c.volunteer.StudentSearchDialog.2')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={studentSearchQuery}
            onChange={e => setStudentSearchQuery(e.target.value)}
            placeholder={t('c.volunteer.StudentSearchDialog.3')}
            className="h-9 text-xs"
            autoFocus
          />

          <div className="border rounded-lg max-h-60 overflow-y-auto divide-y text-xs">
            {searchedMasterStudents.length === 0 ? (
              <div className="p-4 text-center text-muted-foreground text-xs">
                {t('c.user_search.7')}
              </div>
            ) : (
              searchedMasterStudents.map((s, idx) => (
                <div
                  key={s.id ? `${s.id}-${idx}` : `search-std-${idx}`}
                  className="p-2.5 hover:bg-muted flex items-center justify-between cursor-pointer transition-colors"
                  onClick={() => handleSelectMasterStudent(s)}
                >
                  <div>
                    <span className="font-bold text-foreground mr-2">{s.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {t('c.volunteer.StudentSearchDialog.4', { grade: s.grade, classNum: s.classNum })}{' '} {s.studentNum ? t('c.teacher.homeroom.seating.StudentDetailModal.45', { studentNum: s.studentNum }) : ''})
                    </span>
                  </div>
                  <Button size="sm" variant="ghost" className="h-6 text-xs text-primary font-bold">
                    {t('add')}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
