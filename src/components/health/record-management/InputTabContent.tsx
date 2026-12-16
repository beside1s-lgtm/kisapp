'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileUp, FileDown, Plus, Trash2, Loader2 } from "lucide-react";
import type { SchoolHistoryEntry, PreSchoolImmunization, PostSchoolImmunization, HealthExam, OtherExam } from '@/lib/pe/types';
import { useTranslation } from '@/hooks/use-translation';

const IMMUNIZATION_DISEASES = [
  "디프테리아", "백일해", "파상풍", "홍역", "볼거리(유행성이하선염)", "풍진",
  "폴리오(소아마비)", "결핵", "일본뇌염", "수두", "B형 간염", "신종인플루엔자A(H1N1)", "기타"
];

export interface InputForm {
  residentRegistrationNumber: string;
  guardianName: string;
  bloodType: string;
  officialSchoolName: string;
  teacherName: string;
  schoolHistory: SchoolHistoryEntry[];
  preSchoolImmunizations: PreSchoolImmunization;
  postSchoolImmunizations: PostSchoolImmunization[];
  healthExams: Record<string, { general?: HealthExam; dental?: HealthExam }>;
  otherExams: OtherExam[];
}

export function InputTabContent({
  inputForm,
  setInputForm,
  generalInstitutions,
  dentalInstitutions,
  isUploading,
  handleDownloadExamTemplate,
  handleBulkExamUpload,
  handleSaveRecord,
}: {
  inputForm: InputForm;
  setInputForm: (form: InputForm) => void;
  generalInstitutions: string[];
  dentalInstitutions: string[];
  isUploading: boolean;
  handleDownloadExamTemplate: () => void;
  handleBulkExamUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleSaveRecord: () => void;
}) {
  const { t } = useTranslation();
  return (
    <TabsContent value="input" className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* 인적사항 */}
        <Card className="border border-border/70">
          <CardHeader className="bg-muted/10 pb-3 border-b">
            <CardTitle className="text-base font-bold text-foreground">{t('c.health.record_management.InputTabContent.1')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>주민등록번호</Label>
                <Input
                  placeholder={t('c.health.record_management.InputTabContent.2')}
                  value={inputForm.residentRegistrationNumber}
                  onChange={e => setInputForm({...inputForm, residentRegistrationNumber: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('c.health.record_management.InputTabContent.3')}</Label>
                <Input
                  placeholder={t('c.health.record_management.InputTabContent.4')}
                  value={inputForm.guardianName}
                  onChange={e => setInputForm({...inputForm, guardianName: e.target.value})}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>혈액형</Label>
                <Input
                  placeholder={t('c.health.record_management.InputTabContent.5')}
                  value={inputForm.bloodType}
                  onChange={e => setInputForm({...inputForm, bloodType: e.target.value})}
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>{t('c.health.record_management.InputTabContent.6')}</Label>
                <Input
                  value={inputForm.officialSchoolName}
                  onChange={e => setInputForm({...inputForm, officialSchoolName: e.target.value})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t('c.health.record_management.InputTabContent.7')}</Label>
              <Input
                value={inputForm.teacherName}
                onChange={e => setInputForm({...inputForm, teacherName: e.target.value})}
              />
            </div>

            <div className="pt-2">
              <div className="flex justify-between items-center mb-2">
                <Label className="font-bold">{t('c.health.record_management.InputTabContent.8')}</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setInputForm({
                      ...inputForm,
                      schoolHistory: [...inputForm.schoolHistory, { schoolName: "", grade: "", classNum: "", studentNum: "", teacherName: "" }]
                    });
                  }}
                >
                  <Plus className="h-4 w-4 mr-1" /> {' '}{t('add')}
                </Button>
              </div>
              <div className="border rounded-md overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/10">
                    <TableRow>
                      <TableHead>{t('c.health.record_management.InputTabContent.9')}</TableHead>
                      <TableHead className="w-16">{t('student.grade')}</TableHead>
                      <TableHead className="w-16">{t('student.class')}</TableHead>
                      <TableHead className="w-16">{t('student.number')}</TableHead>
                      <TableHead>{t('c.health.disease_surveillance.DiseaseTable.2')}</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inputForm.schoolHistory.map((h, i) => (
                      <TableRow key={i}>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={h.schoolName} onChange={e => {
                          const list = [...inputForm.schoolHistory];
                          list[i].schoolName = e.target.value;
                          setInputForm({...inputForm, schoolHistory: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={h.grade} onChange={e => {
                          const list = [...inputForm.schoolHistory];
                          list[i].grade = e.target.value;
                          setInputForm({...inputForm, schoolHistory: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={h.classNum} onChange={e => {
                          const list = [...inputForm.schoolHistory];
                          list[i].classNum = e.target.value;
                          setInputForm({...inputForm, schoolHistory: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={h.studentNum} onChange={e => {
                          const list = [...inputForm.schoolHistory];
                          list[i].studentNum = e.target.value;
                          setInputForm({...inputForm, schoolHistory: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={h.teacherName} onChange={e => {
                          const list = [...inputForm.schoolHistory];
                          list[i].teacherName = e.target.value;
                          setInputForm({...inputForm, schoolHistory: list});
                        }} /></TableCell>
                        <TableCell className="p-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => {
                            setInputForm({
                              ...inputForm,
                              schoolHistory: inputForm.schoolHistory.filter((_, idx) => idx !== i)
                            });
                          }}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 예방접종 현황 */}
        <Card className="border border-border/70">
          <CardHeader className="bg-muted/10 pb-3 border-b">
            <CardTitle className="text-base font-bold text-foreground">{t('c.health.record_management.InputTabContent.10')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4 max-h-[500px] overflow-y-auto">

            {/* 가. 취학전 예방접종 */}
            <div>
              <Label className="font-bold block mb-2">{t('c.health.record_management.InputTabContent.11')}</Label>
              <div className="border rounded-md overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/10">
                    <TableRow>
                      <TableHead>{t('c.health.record_management.InputTabContent.12')}</TableHead>
                      <TableHead className="text-center w-12">1차</TableHead>
                      <TableHead className="text-center w-12">2차</TableHead>
                      <TableHead className="text-center w-12">3차</TableHead>
                      <TableHead className="text-center w-12">4차</TableHead>
                      <TableHead className="text-center w-12">5차</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {IMMUNIZATION_DISEASES.map(d => {
                      const checks = inputForm.preSchoolImmunizations[d] || [false, false, false, false, false];
                      return (
                        <TableRow key={d}>
                          <TableCell className="py-1.5 text-xs font-semibold">{d}</TableCell>
                          {[0, 1, 2, 3, 4].map(idx => (
                            <TableCell key={idx} className="p-1.5 text-center">
                              <Checkbox
                                checked={checks[idx]}
                                onCheckedChange={(checked) => {
                                  const nextPre = { ...inputForm.preSchoolImmunizations };
                                  const targetArr = [...(nextPre[d] || [false, false, false, false, false])];
                                  targetArr[idx] = !!checked;
                                  nextPre[d] = targetArr;
                                  setInputForm({ ...inputForm, preSchoolImmunizations: nextPre });
                                }}
                              />
                            </TableCell>
                          ))}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* 나. 취학후 예방접종 */}
            <div className="pt-2">
              <div className="flex justify-between items-center mb-2">
                <Label className="font-bold">{t('c.health.record_management.InputTabContent.13')}</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setInputForm({
                      ...inputForm,
                      postSchoolImmunizations: [...inputForm.postSchoolImmunizations, { diseaseName: "", grade: "", date: "" }]
                    });
                  }}
                >
                  <Plus className="h-4 w-4 mr-1" /> {' '}{t('add')}
                </Button>
              </div>
              <div className="border rounded-md overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/10">
                    <TableRow>
                      <TableHead>{t('c.health.record_management.InputTabContent.14')}</TableHead>
                      <TableHead className="w-24">{t('student.grade')}</TableHead>
                      <TableHead className="w-32">{t('c.health.record_management.InputTabContent.15')}</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inputForm.postSchoolImmunizations.map((item, i) => (
                      <TableRow key={i}>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={item.diseaseName} onChange={e => {
                          const list = [...inputForm.postSchoolImmunizations];
                          list[i].diseaseName = e.target.value;
                          setInputForm({...inputForm, postSchoolImmunizations: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" value={item.grade} onChange={e => {
                          const list = [...inputForm.postSchoolImmunizations];
                          list[i].grade = e.target.value;
                          setInputForm({...inputForm, postSchoolImmunizations: list});
                        }} /></TableCell>
                        <TableCell className="p-1"><Input className="h-8 text-xs" type="date" value={item.date} onChange={e => {
                          const list = [...inputForm.postSchoolImmunizations];
                          list[i].date = e.target.value;
                          setInputForm({...inputForm, postSchoolImmunizations: list});
                        }} /></TableCell>
                        <TableCell className="p-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => {
                            setInputForm({
                              ...inputForm,
                              postSchoolImmunizations: inputForm.postSchoolImmunizations.filter((_, idx) => idx !== i)
                            });
                          }}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 건강검진 및 구강검진 */}
      <Card className="border border-border/70">
        <CardHeader className="bg-muted/10 pb-3 border-b flex flex-wrap justify-between items-center gap-2">
          <div>
            <CardTitle className="text-base font-bold text-foreground">{t('c.health.record_management.InputTabContent.16')}</CardTitle>
            <CardDescription>{t('c.health.record_management.InputTabContent.17')}</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleDownloadExamTemplate}><FileDown className="h-4 w-4 mr-1" /> {' '}{t('c.health.record_management.InputTabContent.18')}</Button>
            <Button variant="outline" size="sm" onClick={() => document.getElementById("exam-bulk-upload")?.click()} disabled={isUploading}>
              {isUploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <FileUp className="h-4 w-4 mr-1" />}
              {t('c.health.record_management.InputTabContent.19')}
            </Button>
            <input type="file" id="exam-bulk-upload" accept=".xlsx" className="hidden" onChange={handleBulkExamUpload} />
          </div>
        </CardHeader>
        <CardContent className="pt-4 overflow-x-auto">
          <div className="min-w-[600px] border rounded-md">
            <Table>
              <TableHeader className="bg-muted/10">
                <TableRow>
                  <TableHead className="w-24">{t('student.grade')}</TableHead>
                  <TableHead className="text-center" colSpan={2}>{t('c.health.record_management.InputTabContent.20')}</TableHead>
                  <TableHead className="text-center" colSpan={2}>{t('c.health.record_management.InputTabContent.21')}</TableHead>
                </TableRow>
                <TableRow>
                  <TableHead></TableHead>
                  <TableHead className="text-xs">검진일자</TableHead>
                  <TableHead className="text-xs">{t('c.health.record_management.InputTabContent.22')}</TableHead>
                  <TableHead className="text-xs">검진일자</TableHead>
                  <TableHead className="text-xs">{t('c.health.record_management.InputTabContent.23')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {["1", "2", "3", "4", "5", "6"].map(grade => {
                  const gData = inputForm.healthExams[grade] || {};
                  return (
                    <TableRow key={grade}>
                      <TableCell className="font-semibold text-xs text-center">{t('c.pe.PeTaskRequestDialog.7', { grade })}</TableCell>
                      {/* 일반건강검진 */}
                      <TableCell className="p-1">
                        <Input
                          type="date"
                          className="h-8 text-xs"
                          value={gData.general?.date || ""}
                          onChange={e => {
                            const exams = { ...inputForm.healthExams };
                            if (!exams[grade]) exams[grade] = {};
                            exams[grade].general = { date: e.target.value, institution: exams[grade].general?.institution || "" };
                            setInputForm({...inputForm, healthExams: exams});
                          }}
                        />
                      </TableCell>
                      <TableCell className="p-1">
                        <Select
                          value={gData.general?.institution || ""}
                          onValueChange={v => {
                            const exams = { ...inputForm.healthExams };
                            if (!exams[grade]) exams[grade] = {};
                            exams[grade].general = { date: exams[grade].general?.date || "", institution: v };
                            setInputForm({...inputForm, healthExams: exams});
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={t('c.health.record_management.InputTabContent.24')} />
                          </SelectTrigger>
                          <SelectContent>
                            {generalInstitutions.map(inst => (
                              <SelectItem key={inst} value={inst}>{inst}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>

                      {/* 구강검진 */}
                      <TableCell className="p-1">
                        <Input
                          type="date"
                          className="h-8 text-xs"
                          value={gData.dental?.date || ""}
                          onChange={e => {
                            const exams = { ...inputForm.healthExams };
                            if (!exams[grade]) exams[grade] = {};
                            exams[grade].dental = { date: e.target.value, institution: exams[grade].dental?.institution || "" };
                            setInputForm({...inputForm, healthExams: exams});
                          }}
                        />
                      </TableCell>
                      <TableCell className="p-1">
                        <Select
                          value={gData.dental?.institution || ""}
                          onValueChange={v => {
                            const exams = { ...inputForm.healthExams };
                            if (!exams[grade]) exams[grade] = {};
                            exams[grade].dental = { date: exams[grade].dental?.date || "", institution: v };
                            setInputForm({...inputForm, healthExams: exams});
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={t('c.health.record_management.InputTabContent.24')} />
                          </SelectTrigger>
                          <SelectContent>
                            {dentalInstitutions.map(inst => (
                              <SelectItem key={inst} value={inst}>{inst}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 별도검사 현황 */}
      <Card className="border border-border/70">
        <CardHeader className="bg-muted/10 pb-3 border-b flex justify-between items-center flex-row">
          <div>
            <CardTitle className="text-base font-bold text-foreground">{t('c.health.record_management.InputTabContent.25')}</CardTitle>
            <CardDescription>{t('c.health.record_management.InputTabContent.26')}</CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setInputForm({
                ...inputForm,
                otherExams: [...inputForm.otherExams, { date: "", examName: "", institution: "" }]
              });
            }}
          >
            <Plus className="h-4 w-4 mr-1" /> {' '}{t('add')}
          </Button>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/10">
                <TableRow>
                  <TableHead className="w-48">{t('c.health.record_management.InputTabContent.27')}</TableHead>
                  <TableHead>{t('c.health.record_management.InputTabContent.28')}</TableHead>
                  <TableHead>{t('c.health.record_management.InputTabContent.29')}</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inputForm.otherExams.map((item, i) => (
                  <TableRow key={i}>
                    <TableCell className="p-1"><Input className="h-8 text-xs" type="date" value={item.date} onChange={e => {
                      const list = [...inputForm.otherExams];
                      list[i].date = e.target.value;
                      setInputForm({...inputForm, otherExams: list});
                    }} /></TableCell>
                    <TableCell className="p-1"><Input className="h-8 text-xs" value={item.examName} onChange={e => {
                      const list = [...inputForm.otherExams];
                      list[i].examName = e.target.value;
                      setInputForm({...inputForm, otherExams: list});
                    }} /></TableCell>
                    <TableCell className="p-1"><Input className="h-8 text-xs" value={item.institution} onChange={e => {
                      const list = [...inputForm.otherExams];
                      list[i].institution = e.target.value;
                      setInputForm({...inputForm, otherExams: list});
                    }} /></TableCell>
                    <TableCell className="p-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => {
                        setInputForm({
                          ...inputForm,
                          otherExams: inputForm.otherExams.filter((_, idx) => idx !== i)
                        });
                      }}><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 저장 단추 */}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="default" className="w-full sm:w-[150px] font-bold text-md" onClick={handleSaveRecord}>
          {t('c.health.record_management.InputTabContent.30')}
        </Button>
      </div>
    </TabsContent>
  );
}
