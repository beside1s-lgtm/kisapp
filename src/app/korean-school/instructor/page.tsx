import type { Metadata } from 'next';
import { InstructorApplyForm } from '@/components/korean-school/public/InstructorApplyForm';
import { PublicFormLayout } from '@/components/korean-school/public/PublicFormLayout';

export const metadata: Metadata = { title: '한글학교 강사 신청' };

/** 한글학교 강사 신청 (공개 링크, 로그인 없음) */
export default function KoreanSchoolInstructorApplyPage() {
  return (
    <PublicFormLayout title="한글학교 강사 신청">
      <InstructorApplyForm />
    </PublicFormLayout>
  );
}
