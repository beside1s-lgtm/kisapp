import type { Metadata } from 'next';
import { PublicFormLayout } from '@/components/korean-school/public/PublicFormLayout';
import { StudentApplyForm } from '@/components/korean-school/public/StudentApplyForm';

export const metadata: Metadata = { title: '한글학교 수강 신청' };

/** 한글학교 수강 신청 (학부모용 공개 링크, 로그인 없음) */
export default function KoreanSchoolApplyPage() {
  return (
    <PublicFormLayout title="한글학교 수강 신청">
      <StudentApplyForm />
    </PublicFormLayout>
  );
}
