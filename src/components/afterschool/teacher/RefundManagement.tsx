import React, { useState } from 'react';
import type { Course, RefundRecord, Student } from '@/lib/afterschool/types';
import { ShieldCheck, Plus, Calculator, FileSpreadsheet } from 'lucide-react';
import { downloadRefundExcel } from '@/lib/afterschool/excel';
import { useTranslation } from '@/hooks/use-translation';

interface RefundManagementProps {
  courses: Course[];
  refunds: RefundRecord[];
  setRefunds: React.Dispatch<React.SetStateAction<RefundRecord[]>>;
  studentsList: Student[];
}

export const RefundManagement: React.FC<RefundManagementProps> = ({
  courses,
  refunds,
  setRefunds,
  studentsList,
}) => {
  const { t } = useTranslation();
  const [selectedCourseId] = useState<string>(courses[2]?.id || courses[0]?.id);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const currentCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  // Register Refund Modal Form States
  const [searchStudentName, setSearchStudentName] = useState('');
  const [foundStudents, setFoundStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const [lastClassDate, setLastClassDate] = useState('2026-08-09');
  const [refundReason, setRefundReason] = useState('코로나 전조증상을 보여서 환불신청합니다.');
  const [totalHours, setTotalHours] = useState(12);
  const [attendedHours, setAttendedHours] = useState(4);
  const [calcMethod, setCalcMethod] = useState<'SPLIT' | 'DAILY' | 'DIRECT'>('SPLIT');

  const [tuitionRefund, setTuitionRefund] = useState(10000);
  const [textbookRefund, setTextbookRefund] = useState(0);
  const [materialRefund, setMaterialRefund] = useState(0);
  const [memo, setMemo] = useState('보호자 확인 완료');
  const [status, setStatus] = useState<'REQUESTED' | 'APPROVED' | 'CONFIRMED'>('APPROVED');

  // Auto calculation algorithm (매뉴얼 17페이지 분할/일할 공식)
  const handleCalculateTuitionRefund = () => {
    const tuition = currentCourse.tuition;
    if (totalHours <= 0) return;

    if (calcMethod === 'SPLIT') {
      const ratio = attendedHours / totalHours;
      if (ratio <= 1 / 3) {
        setTuitionRefund(Math.floor((tuition * (2 / 3)) / 10) * 10);
      } else if (ratio <= 1 / 2) {
        setTuitionRefund(Math.floor((tuition * (1 / 2)) / 10) * 10);
      } else {
        setTuitionRefund(0);
      }
    } else if (calcMethod === 'DAILY') {
      const remainingHours = Math.max(0, totalHours - attendedHours);
      const perHour = tuition / totalHours;
      setTuitionRefund(Math.floor((perHour * remainingHours) / 10) * 10);
    }
  };

  const handleSearchStudent = () => {
    const res = studentsList.filter((s) => s.name.includes(searchStudentName));
    setFoundStudents(res);
  };

  const handleRegisterRefund = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) {
      alert(t('c.afterschool.teacher.RefundManagement.3'));
      return;
    }

    const newRefund: RefundRecord = {
      id: `r_${Date.now()}`,
      courseId: currentCourse.id,
      studentId: selectedStudent.id,
      studentName: selectedStudent.name,
      grade: selectedStudent.grade,
      classNum: selectedStudent.classNum,
      studentNum: selectedStudent.studentNum,
      phone: selectedStudent.phone,
      parentPhone: selectedStudent.parentPhone,
      requestDate: new Date().toISOString().replace('T', ' ').slice(0, 19),
      lastClassDate,
      refundReason,
      totalHours,
      attendedHours,
      calcMethod,
      tuitionRefund,
      textbookRefund,
      materialRefund,
      memo,
      status,
    };

    setRefunds((prev) => [newRefund, ...prev]);
    setIsModalOpen(false);
    setSelectedStudent(null);
  };

  const handleStatusChangeInList = (id: string, newStatus: 'REQUESTED' | 'APPROVED' | 'CONFIRMED') => {
    setRefunds((prev) => prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r)));
  };

  return (
    <div className="space-y-6">
      {/* Title & Actions */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="bg-rose-100 text-rose-800 text-xs px-2.5 py-1 rounded-md font-bold">
              {t('c.afterschool.teacher.RefundManagement.4')}
            </span>
            <h2 className="text-xl font-bold text-slate-800">{t('c.afterschool.teacher.RefundManagement.5')}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('c.afterschool.teacher.RefundManagement.6')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => downloadRefundExcel(refunds)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg transition flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {t('c.afterschool.teacher.RefundManagement.7')}
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg transition flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {t('c.afterschool.teacher.RefundManagement.8')}
          </button>
        </div>
      </div>

      {/* Refund Record List Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left text-slate-600">
            <thead className="text-slate-700 uppercase bg-slate-100 font-bold border-b">
              <tr>
                <th className="py-3 px-4 text-center">{t('c.afterschool.teacher.RefundManagement.9')}</th>
                <th className="py-3 px-4 text-center">{t('c.afterschool.teacher.RefundManagement.10')}</th>
                <th className="py-3 px-4">{t('afterschool.th_course_name')}</th>
                <th className="py-3 px-4 text-center">{t('student.grade')}</th>
                <th className="py-3 px-4 text-center">{t('student.class')}</th>
                <th className="py-3 px-4 text-center">{t('student.number')}</th>
                <th className="py-3 px-4">{t('student.name')}</th>
                <th className="py-3 px-4">{t('p.parents.volunteer.61')}</th>
                <th className="py-3 px-4 text-right">{t('c.afterschool.teacher.RefundManagement.11')}</th>
                <th className="py-3 px-4 text-right">{t('c.afterschool.teacher.RefundManagement.12')}</th>
                <th className="py-3 px-4 text-right">{t('c.afterschool.teacher.RefundManagement.13')}</th>
                <th className="py-3 px-4">{t('c.afterschool.teacher.RefundManagement.14')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-400">
                    {t('c.afterschool.teacher.RefundManagement.15')}
                  </td>
                </tr>
              ) : (
                refunds.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4 text-center">
                      <select
                        value={item.status}
                        onChange={(e) => handleStatusChangeInList(item.id, e.target.value as any)}
                        className={`font-bold px-2 py-0.5 rounded text-xs border ${
                          item.status === 'APPROVED'
                            ? 'bg-blue-100 text-blue-800 border-blue-300'
                            : item.status === 'CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        <option value="REQUESTED">{t('c.afterschool.teacher.RefundManagement.16')}</option>
                        <option value="APPROVED">{t('c.afterschool.teacher.RefundManagement.17')}</option>
                        <option value="CONFIRMED">{t('c.afterschool.teacher.RefundManagement.18')}</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">과학실험A_목</td>
                    <td className="py-3 px-4 text-center font-bold">{item.grade}</td>
                    <td className="py-3 px-4 text-center">{item.classNum}</td>
                    <td className="py-3 px-4 text-center">{item.studentNum}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{item.studentName}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{item.phone}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                      {t('c.afterschool.teacher.RefundManagement.20', { v: item.tuitionRefund.toLocaleString() })}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {t('c.afterschool.teacher.RefundManagement.20', { v: item.textbookRefund.toLocaleString() })}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {t('c.afterschool.teacher.RefundManagement.20', { v: item.materialRefund.toLocaleString() })}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                      {item.requestDate}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Register Refund Form */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden my-6">
            <div className="bg-rose-700 text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                {t('c.afterschool.teacher.RefundManagement.21')}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-white font-bold">
                &times;
              </button>
            </div>

            <form onSubmit={handleRegisterRefund} className="p-6 space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-700">{t('c.afterschool.teacher.RefundManagement.22')}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={t('c.afterschool.teacher.RefundManagement.23')}
                    value={searchStudentName}
                    onChange={(e) => setSearchStudentName(e.target.value)}
                    className="flex-1 border p-1.5 rounded"
                  />
                  <button
                    type="button"
                    onClick={handleSearchStudent}
                    className="bg-slate-700 text-white px-3 py-1.5 rounded font-bold"
                  >
                    {t('c.afterschool.teacher.RefundManagement.24')}
                  </button>
                </div>
                {foundStudents.length > 0 && (
                  <div className="border rounded bg-white max-h-32 overflow-y-auto">
                    {foundStudents.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => setSelectedStudent(st)}
                        className={`p-2 cursor-pointer flex justify-between hover:bg-rose-50 ${
                          selectedStudent?.id === st.id ? 'bg-rose-100 font-bold' : ''
                        }`}
                      >
                        <span>
                          {t('c.afterschool.teacher.RefundManagement.25', { grade: st.grade, classNum: st.classNum, studentNum: st.studentNum, name: st.name })}
                        </span>
                        {selectedStudent?.id === st.id && (
                          <span className="text-rose-700">{t('c.afterschool.teacher.RefundManagement.26')}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.27')}</label>
                  <input
                    type="date"
                    value={lastClassDate}
                    onChange={(e) => setLastClassDate(e.target.value)}
                    className="w-full border p-1.5 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.28')}</label>
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full border p-1.5 rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.29')}</label>
                  <input
                    type="number"
                    value={totalHours}
                    onChange={(e) => setTotalHours(Number(e.target.value))}
                    className="w-full border p-1.5 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.30')}</label>
                  <input
                    type="number"
                    value={attendedHours}
                    onChange={(e) => setAttendedHours(Number(e.target.value))}
                    className="w-full border p-1.5 rounded font-mono"
                  />
                </div>
              </div>

              <div className="bg-rose-50 p-3 rounded-lg border border-rose-200 space-y-2">
                <label className="block font-bold text-rose-900">{t('c.afterschool.teacher.RefundManagement.31')}</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="calc"
                      checked={calcMethod === 'SPLIT'}
                      onChange={() => setCalcMethod('SPLIT')}
                    />
                    {t('c.afterschool.teacher.RefundManagement.32')}
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="calc"
                      checked={calcMethod === 'DAILY'}
                      onChange={() => setCalcMethod('DAILY')}
                    />
                    {t('c.afterschool.teacher.RefundManagement.33')}
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="calc"
                      checked={calcMethod === 'DIRECT'}
                      onChange={() => setCalcMethod('DIRECT')}
                    />
                    {t('c.afterschool.teacher.RefundManagement.34')}
                  </label>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <span className="text-[11px] text-rose-700 font-mono">
                    {t('c.afterschool.teacher.RefundManagement.35', { v: currentCourse.tuition.toLocaleString() })}
                  </span>
                  <button
                    type="button"
                    onClick={handleCalculateTuitionRefund}
                    className="bg-rose-600 text-white font-bold px-3 py-1.5 rounded flex items-center gap-1 shadow"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    {t('c.afterschool.teacher.RefundManagement.36')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.37')}</label>
                  <input
                    type="number"
                    value={tuitionRefund}
                    onChange={(e) => setTuitionRefund(Number(e.target.value))}
                    className="w-full border p-1.5 rounded font-mono font-bold text-rose-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.38')}</label>
                  <input
                    type="number"
                    value={textbookRefund}
                    onChange={(e) => setTextbookRefund(Number(e.target.value))}
                    className="w-full border p-1.5 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.39')}</label>
                  <input
                    type="number"
                    value={materialRefund}
                    onChange={(e) => setMaterialRefund(Number(e.target.value))}
                    className="w-full border p-1.5 rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.40')}</label>
                <input
                  type="text"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder={t('c.afterschool.teacher.RefundManagement.41')}
                  className="w-full border p-1.5 rounded"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('c.afterschool.teacher.RefundManagement.42')}</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full border p-1.5 rounded font-bold"
                >
                  <option value="REQUESTED">{t('c.afterschool.teacher.RefundManagement.16')}</option>
                  <option value="APPROVED">{t('c.afterschool.teacher.RefundManagement.43')}</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border rounded font-medium text-slate-700"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold shadow"
                >
                  {t('c.afterschool.teacher.RefundManagement.44')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
