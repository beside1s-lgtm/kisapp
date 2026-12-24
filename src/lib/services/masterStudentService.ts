import { getDb } from '@/lib/firebase';
import { getKisbusDb } from '@/lib/kisbus/firebase';
import { 
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, getDocs, getDoc, query, where,
  type DocumentData, type DocumentReference, type QueryDocumentSnapshot, type WriteBatch, type Firestore
} from 'firebase/firestore';
import type { MasterStudent, NewMasterStudent } from '@/lib/types/masterStudent';
import { diffRegistryFields, type StudentChangeOptions } from '@/lib/students/studentProfileSync';
import { propagateMasterStudentProfile, propagateToParents, recordStudentChange } from '@/lib/students/studentRegistry';
import { invalidateMasterStudentIndex } from '@/lib/students/masterStudentResolver';

const COLLECTION_NAME = 'master_students';
const DELETED_COLLECTION_NAME = 'deleted_master_students';

export interface DeletedMasterStudent extends MasterStudent {
  deletedAt: string;
  deletedReason?: string;
  originalData?: any;
}

// 학생 계정 이메일 정규표현식 검증 유틸 (예: 2023kangdongyun@kshcm.net - 입학년도 4자리 + 영문이름 + @kshcm.net)
const STUDENT_EMAIL_REGEX = /^\d{4}[a-zA-Z0-9._-]+@kshcm\.net$/i;

export const isStudentEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  // 교직원 및 관리자 계정 배제
  if (lower === 'beside1s@kshcm.net' || lower.startsWith('teacher') || lower.startsWith('admin')) {
    return false;
  }
  // 입학년도 4자리 + 영문이름 + @kshcm.net 규칙만 허용 (예: 2023kangdongyun@kshcm.net)
  return /^\d{4}[a-zA-Z0-9._-]+@kshcm\.net$/i.test(lower);
};

/**
 * 학생 이메일 계정에서 영문 이름 추출
 * 형식: [입학년도 4자리][영문이름]@kshcm.net (예: 2022kangsoobin@kshcm.net -> kangsoobin)
 */
export const extractEnglishNameFromEmail = (email?: string | null): string => {
  if (!email) return '';
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  const localPart = atIdx !== -1 ? clean.slice(0, atIdx) : clean;
  // 앞의 입학년도(4자리 숫자 등) 제거
  const enName = localPart.replace(/^\d+/, '').replace(/^[^a-zA-Z]+/, '');
  return enName;
};

/**
 * 학생의 유효한 영문 이름 반환 (기존 nameEn 우선, 없으면 이메일에서 추출)
 */
export const getStudentEnglishName = (nameEn?: string | null, email?: string | null): string => {
  if (nameEn && nameEn.trim()) return nameEn.trim();
  return extractEnglishNameFromEmail(email);
};

export const getAllMasterStudents = async (): Promise<MasterStudent[]> => {
  try {
    const [masterSnap, userSnap, busSnap] = await Promise.all([
      getDocs(collection(getDb(), COLLECTION_NAME)),
      getDocs(collection(getDb(), 'users')),
      getDocs(collection(getKisbusDb(), 'students')),
    ]);
    
    const busStudentList: any[] = busSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));

    // 빠른 조회를 위한 버스 학생 인덱스 맵 생성
    const busByEmail = new Map<string, any>();
    const busByGradeClassNumber = new Map<string, any>();
    const busByGradeClassName = new Map<string, any>();

    busStudentList.forEach(bs => {
      if (bs.studentEmail) busByEmail.set(bs.studentEmail.toLowerCase().trim(), bs);
      const name = bs.nameKo || bs.name;
      const grade = String(bs.grade || '');
      const cls = String(bs.class || bs.classNum || '');
      const num = String(bs.number || bs.studentNum || '');

      if (grade && cls && num) {
        busByGradeClassNumber.set(`${grade}_${cls}_${num}`, bs);
      }
      if (grade && cls && name) {
        busByGradeClassName.set(`${grade}_${cls}_${name}`, bs);
      }
    });

    // 공통 학생 키(masterStudentId)로 연결된 버스 학생
    const busByMasterId = new Map<string, any>();
    busStudentList.forEach(bs => { if (bs.masterStudentId) busByMasterId.set(String(bs.masterStudentId), bs); });

    const findBusStudent = (s: any, email?: string, masterId?: string) => {
      if (masterId && busByMasterId.has(masterId)) {
        return busByMasterId.get(masterId);
      }
      if (email && busByEmail.has(email.toLowerCase().trim())) {
        return busByEmail.get(email.toLowerCase().trim());
      }
      const name = s.nameKo || s.name || s.studentName;
      const grade = String(s.grade || s.studentGrade || '');
      const cls = String(s.classNum || s.class || s.studentClass || '');
      const num = String(s.studentNum || s.number || s.studentNumber || '');

      if (grade && cls && name && busByGradeClassName.has(`${grade}_${cls}_${name}`)) {
        return busByGradeClassName.get(`${grade}_${cls}_${name}`);
      }
      if (grade && cls && num && busByGradeClassNumber.has(`${grade}_${cls}_${num}`)) {
        const bs = busByGradeClassNumber.get(`${grade}_${cls}_${num}`);
        // 학년·반·번호만 같고 이름이 다른 버스 학생은 다른 학생
        if (!name || String(bs.nameKo || bs.name || '').replace(/\s+/g, '') === String(name).replace(/\s+/g, '')) return bs;
      }
      // 이름만 같은 버스 학생과는 연결하지 않음 (동명이인 오매칭 방지)
      return null;
    };

    // 성별을 알 수 없으면 undefined(미등록) — 출석번호 등으로 추측하지 않는다 (GEMINI.md 14절)
    const resolveGender = (rawGender: any, busStudent?: any): 'Male' | 'Female' | undefined => {
      if (rawGender) {
        const g = String(rawGender).trim().toLowerCase();
        if (g === 'female' || g === '여' || g === '여자' || g === 'f' || g === 'w') return 'Female';
        if (g === 'male' || g === '남' || g === '남자' || g === 'm') return 'Male';
      }
      if (busStudent && busStudent.gender) {
        const bg = String(busStudent.gender).trim().toLowerCase();
        if (bg === 'female' || bg === '여' || bg === '여자' || bg === 'f' || bg === 'w') return 'Female';
        if (bg === 'male' || bg === '남' || bg === '남자' || bg === 'm') return 'Male';
      }
      return undefined;
    };

    const map = new Map<string, MasterStudent>();
    
    userSnap.docs.forEach(doc => {
      const u = doc.data();
      const email = (u.email || doc.id || '').trim().toLowerCase();
      // 교직원 계정 배제
      const isStaff = Boolean(u.isFaculty || u.dept || (u.role && !['학부모', '학생', 'parent', 'student'].includes(u.role)));
      if (isStaff) return;

      // 학년 정보가 없으면 임의로 1학년 1반에 배치하지 않고 배제
      const grade = u.grade || u.studentGrade;
      if (!grade) return;

      if (email && isStudentEmail(email)) {
        const studentName = u.studentName || u.nameKo || u.name || '';
        if (!studentName || studentName === '사용자' || studentName === '학생') return;

        const sNum = String(u.studentNum || u.number || u.studentNumber || '');
        const matchedBus = findBusStudent(u, email);
        const resolvedGen = resolveGender(u.gender, matchedBus);

        map.set(email, {
          studentEmail: email,
          studentId: doc.id,
          name: studentName,
          nameKo: studentName,
          grade: String(grade),
          classNum: String(u.classNum || u.class || u.studentClass || '1'),
          studentNum: sNum,
          gender: resolvedGen,
          contact: u.phone || u.parentPhone || u.contact || '',
          parentEmail: u.parentEmail || '',
          address: u.address || u.residenceDestinationId || '',
          kisbusNo: u.kisbusNo || '',
          photoUrl: u.photoUrl || '',
          peStudentId: u.peStudentId || '',
        } as MasterStudent);
      }
    });

    masterSnap.docs.forEach(doc => {
      const s = doc.data();
      const email = (s.studentEmail || s.email || '').trim().toLowerCase();
      const key = email || doc.id;
      const existing = email ? map.get(email) : map.get(doc.id);
      const studentName = s.nameKo || s.name || s.studentName || existing?.nameKo || existing?.name || '';
      const sNum = String(s.studentNum || s.number || s.studentNumber || existing?.studentNum || '');
      const matchedBus = findBusStudent(s, email, doc.id) || (existing ? findBusStudent(existing, email) : null);
      const resolvedGen = resolveGender(s.gender || existing?.gender, matchedBus);
      
      map.set(key, {
        ...existing,
        ...s,
        id: doc.id,
        studentId: doc.id,
        studentEmail: email || existing?.studentEmail || '',
        name: studentName || '학생',
        nameKo: studentName || '학생',
        grade: String(s.grade || s.studentGrade || existing?.grade || '1'),
        classNum: String(s.classNum || s.class || s.studentClass || existing?.classNum || '1'),
        studentNum: sNum,
        gender: resolvedGen,
        photoUrl: s.photoUrl || (existing as any)?.photoUrl || '',
        peStudentId: (s as any).peStudentId || (existing as any)?.peStudentId || '',
      } as MasterStudent);
    });

    // 이름이 없는 학생 데이터 필터링 또는 정리
    return Array.from(map.values()).filter(s => s.name && s.name !== '학생');
  } catch (err) {
    console.error('getAllMasterStudents error:', err);
    return [];
  }
};

export interface MasterStudentFilterOptions {
  grade?: string;
  classNum?: string;
}

// 1. 실시간 통합 학생 마스터 구독 (그룹/학년 필터 옵션 지원 - 온디맨드 로딩으로 속도 극대화)
export const onMasterStudentsUpdate = (
  callback: (students: MasterStudent[]) => void,
  filterOptions?: MasterStudentFilterOptions
) => {
  let masterList: MasterStudent[] = [];
  let userList: MasterStudent[] = [];
  let busStudentList: any[] = [];
  let destinationList: any[] = [];
  let routeList: any[] = [];
  let busList: any[] = [];
  let afterschoolCourseList: any[] = [];
  let afterschoolEnrollmentList: any[] = [];
  let afterschoolClassroomList: any[] = [];

  const targetGrade = filterOptions?.grade;
  const isFilteringByGrade = targetGrade && targetGrade !== 'all' && targetGrade !== 'none' && targetGrade !== '';
  
  let gradeValues: any[] = [];
  if (isFilteringByGrade) {
    const num = parseInt(targetGrade, 10);
    if (!isNaN(num)) {
      gradeValues = [targetGrade, num];
    } else {
      gradeValues = [targetGrade];
    }
  }

  const mergeAndEmit = () => {
    const map = new Map<string, MasterStudent>();
    const destMap = new Map<string, string>();
    destinationList.forEach(d => {
      if (d.id) destMap.set(d.id, d.name || d.id);
    });

    const busNameMap = new Map<string, string>();
    busList.forEach(b => {
      if (b.id) busNameMap.set(b.id, b.name || b.id);
    });

    const classroomMap = new Map<string, string>();
    afterschoolClassroomList.forEach(c => {
      if (c.id) classroomMap.set(c.id, c.name || c.id);
    });

    const courseMap = new Map<string, any>();
    afterschoolCourseList.forEach(c => {
      if (c.id) courseMap.set(c.id, c);
    });

    // 1. users 컬렉션 (시스템에 직접 등록된 실제 학생 계정만 필터링)
    userList.forEach(s => {
      const key = (s.studentEmail || s.studentId).toLowerCase();
      if (key && isStudentEmail(key)) {
        map.set(key, s);
      }
    });

    // 2. master_students 컬렉션 (통합 마스터 학생 DB)
    masterList.forEach(s => {
      const key = (s.studentEmail || s.studentId).toLowerCase();
      if (key && isStudentEmail(key)) {
        const existing = map.get(key);
        map.set(key, { ...existing, ...s });
      }
    });

    // 3. 방과후 수강 신청 및 스쿨버스 학생 & 목적지 & 노선 정보와 양방향 100% 통합 매칭
    const isValidId = (val: string) => Boolean(val && val !== 'undefined' && val !== 'null' && val !== '-');
    const isValidEmail = (val: string) => Boolean(val && val.includes('@') && val !== 'undefined' && val !== 'null');

    map.forEach((master, key) => {
      // (1) 방과후 수강 신청 실시간 연동 매칭 (동명이인 및 미등록 학생 오매칭 원천 차단)
      const mStudentId = String(master.studentId || '').trim();
      const mId = String(master.id || '').trim();
      const mEmail = String(master.studentEmail || '').trim().toLowerCase();
      const mGrade = String(master.grade || '').trim();
      const mClass = String(master.classNum || '').trim();
      const mName = String(master.name || '').trim();
      const mNameKo = String(master.nameKo || '').trim();
      const mNameEn = String(master.nameEn || '').trim();

      const matchedEnrollments = afterschoolEnrollmentList.filter(e => {
        if (e.status === 'CANCELLED') return false;

        // 0단계: 공통 학생 키(masterStudentId)가 있는 신청은 키로만 판정
        const eKey = String((e as any).masterStudentId || '').trim();
        if (eKey) return eKey === mId || eKey === mStudentId;

        // 1단계: 고유 ID 또는 이메일 일치 (최우선)
        const eStudentId = String(e.studentId || '').trim();
        const eEmail = String((e as any).studentEmail || (e as any).email || '').trim().toLowerCase();

        const idMatches = isValidId(eStudentId) && (
          (isValidId(mStudentId) && eStudentId === mStudentId) ||
          (isValidId(mId) && eStudentId === mId) ||
          (isValidEmail(mEmail) && eStudentId.toLowerCase() === mEmail)
        );

        const emailMatches = isValidEmail(eEmail) && isValidEmail(mEmail) && eEmail === mEmail;

        if (idMatches || emailMatches) {
          // ID나 이메일이 일치하더라도, 학년 정보가 존재하고 master 학년과 완전히 다르면 오매칭 차단
          const eGrade = String(e.grade || (e as any).studentGrade || '').trim();
          if (eGrade && mGrade && eGrade !== mGrade) return false;
          return true;
        }

        // 2단계: 이름 정규화 및 일치 확인 (undefined === undefined 오매칭 원천 차단)
        const eName = String(e.name || e.studentName || '').trim();
        if (!eName || (!mName && !mNameKo)) return false;

        const nameMatches = (
          (mName && eName === mName) ||
          (mNameKo && eName === mNameKo) ||
          (mNameEn && eName.toLowerCase() === mNameEn.toLowerCase())
        );
        if (!nameMatches) return false;

        const eGrade = String(e.grade || (e as any).studentGrade || '').trim();
        const eClass = String(e.classNum || e.class || (e as any).studentClass || '').trim();

        // 3단계: 이름 + 학년 + 반 3중 복합 일치 (반이 다르면 절대 매칭 불가)
        if (eGrade && eClass && mGrade && mClass) {
          return eGrade === mGrade && eClass === mClass;
        }

        // 반 정보가 없거나 비어있는 경우에 한해서만 동일 학년 내 동명이인 부재 시 허용
        if (eGrade && mGrade && eGrade === mGrade && !eClass) {
          const sameNameCountInGrade = Array.from(map.values()).filter(m => 
            (m.name === eName || m.nameKo === eName) && String(m.grade).trim() === mGrade
          ).length;
          if (sameNameCountInGrade === 1) return true;
        }

        return false;
      });

      const enrolledCourses = matchedEnrollments.map(e => {
        const c = courseMap.get(e.courseId) || {} as any;
        const days = (e.selectedDays && e.selectedDays.length > 0) ? e.selectedDays : (c.classDays || []);
        const classroom = c.classroom || (c.classroomId ? classroomMap.get(c.classroomId) : '') || '';
        return {
          courseId: e.courseId,
          title: c.title || e.courseTitle || '방과후 강좌',
          days: Array.isArray(days) ? days : [String(days)],
          classroom: classroom || undefined,
          classTime: c.classTime || undefined,
          instructorName: c.instructorName || undefined,
          kisbusNo: e.kisbusNo || c.kisbusDepartureTime || undefined,
        };
      });

      const enrolledCourseIds = enrolledCourses.map(c => c.courseId);
      const enrolledCourseTitles = enrolledCourses.map(c => c.title);
      const totalTuition = matchedEnrollments.reduce((sum, e) => sum + (Number(e.tuition) || 0) + (Number(e.materialFee) || 0) + (Number(e.textbookFee) || 0), 0);

      master.afterschoolSummary = {
        enrolledCourseIds,
        enrolledCourseTitles,
        enrolledCourses,
        totalTuition,
        paymentStatus: (master.afterschoolSummary?.paymentStatus as any) || (totalTuition > 0 ? 'UNPAID' : 'PAID')
      };

      // (2) 스쿨버스 거주지(주소) 명칭 동기화
      if (master.address && destMap.has(master.address)) {
        master.address = destMap.get(master.address)!;
      }

      // 스쿨버스 학생 매칭 (동명이인 오매칭 원천 차단: 이름 + 학년 + 반 3중 복합 일치)
      const masterKeys = [master.id, master.studentId].filter(Boolean).map(String);
      const matchedBusStudent = busStudentList.find(bs => bs.masterStudentId && masterKeys.includes(String(bs.masterStudentId))) || busStudentList.find(bs => {
        // 공통 학생 키가 붙은 버스 학생은 위에서 키로만 연결 (다른 학생 키면 제외)
        if (bs.masterStudentId) return false;
        // 1단계: 고유 ID 또는 이메일 일치
        const idMatches = bs.id && (bs.id === master.studentId || bs.id === master.id);
        const emailMatches = (bs as any).studentEmail && master.studentEmail && (
          (bs as any).studentEmail.toLowerCase().trim() === master.studentEmail.toLowerCase().trim()
        );
        if (idMatches || emailMatches) return true;

        // 이름 일치 확인 (안전한 null/undefined 방어)
        const bsName = String(bs.nameKo || bs.name || '').trim();
        if (!bsName || (!mName && !mNameKo)) return false;

        const nameMatches = (
          (mName && bsName === mName) || 
          (mNameKo && bsName === mNameKo) || 
          (mName && bs.name && String(bs.name).includes(mName))
        );
        if (!nameMatches) return false;

        const bsGrade = String(bs.grade || '').trim();
        const bsClass = String(bs.class || '').trim();
        const mGrade = String(master.grade || '').trim();
        const mClass = String(master.classNum || '').trim();

        // 2단계: 이름 + 학년 + 반 3중 복합 일치 (반이 다르면 전화번호가 같아도 절대 매칭 불가)
        if (bsGrade && bsClass && mGrade && mClass) {
          return bsGrade === mGrade && bsClass === mClass;
        }

        // 반 정보가 없는 경우에 한해서만 동일 학년 내 동명이인 부재 시 허용
        if (bsGrade && mGrade && bsGrade === mGrade && !bsClass) {
          const sameNameCountInGrade = Array.from(map.values()).filter(m => 
            (m.name === master.name || m.nameKo === master.name) && String(m.grade).trim() === mGrade
          ).length;
          if (sameNameCountInGrade === 1) return true;
        }

        return false;
      });

      let morningDestId: string | null = null;
      let afternoonDestId: string | null = null;
      let assignedBusName: string | null = null;
      let assignedBusId: string | null = null;
      let assignedSeatNumber: number | null = null;

      if (matchedBusStudent) {
        if (!master.gender && matchedBusStudent.gender) {
          const bg = String(matchedBusStudent.gender).toLowerCase().trim();
          master.gender = bg === 'female' || bg === '여' || bg === '여자' || bg === 'f' || bg === 'w' ? 'Female' : 'Male';
        }
        morningDestId = matchedBusStudent.morningDestinationId || matchedBusStudent.suggestedMorningDestination || null;
        afternoonDestId = matchedBusStudent.afternoonDestinationId || matchedBusStudent.suggestedAfternoonDestination || null;
        const destName = (morningDestId ? (destMap.get(morningDestId) || morningDestId) : null) || 
                         (afternoonDestId ? (destMap.get(afternoonDestId) || afternoonDestId) : null);

        if ((!master.address || destMap.has(master.address)) && destName) {
          master.address = destName;
        }

        for (const route of routeList) {
          const seat = (route.seating || []).find((se: any) => se.studentId === matchedBusStudent.id);
          if (seat) {
            assignedBusId = route.busId || null;
            assignedBusName = busNameMap.get(route.busId) || null;
            assignedSeatNumber = seat.seatNumber || null;
            break;
          }
        }
      }

      // (3) 다중 스쿨버스 노선 분리 산출 (정규 하교 버스 + 방과후 수강 요일별 버스)
      const afterSchoolDays = Array.from(new Set(enrolledCourses.flatMap(c => c.days || [])));
      const weekdays = ['월', '화', '수', '목', '금'];
      const regularBusDays = weekdays.filter(day => !afterSchoolDays.includes(day));

      let regularBusName: string | null = null;
      if (matchedBusStudent) {
        const afternoonRoute = routeList.find((r: any) => 
          r.type === 'Afternoon' && (r.seating || []).some((se: any) => se.studentId === matchedBusStudent.id)
        );
        if (afternoonRoute) {
          regularBusName = busNameMap.get(afternoonRoute.busId) || afternoonRoute.name || null;
        } else if (matchedBusStudent.afternoonDestinationId) {
          const destRoute = routeList.find((r: any) => 
            r.type === 'Afternoon' && (r.destinationIds || []).includes(matchedBusStudent.afternoonDestinationId)
          );
          if (destRoute) {
            regularBusName = busNameMap.get(destRoute.busId) || destRoute.name || null;
          }
        }
      }
      if (!regularBusName) {
        regularBusName = assignedBusName || master.busSummary?.assignedBusName || null;
      }

      const afterSchoolBuses: { day: string; busName: string; courseTitle?: string }[] = [];
      for (const day of afterSchoolDays) {
        const courseOnDay = enrolledCourses.find(c => c.days?.includes(day));
        let busForDay: string | null = null;

        if (matchedBusStudent) {
          const asRoute = routeList.find((r: any) => {
            if (r.type !== 'AfterSchool') return false;
            if (r.operatingDays && Array.isArray(r.operatingDays) && !r.operatingDays.includes(day)) return false;
            return (r.seating || []).some((se: any) => {
              if (se.studentId !== matchedBusStudent.id) return false;
              if (se.days && Array.isArray(se.days) && !se.days.includes(day)) return false;
              return true;
            });
          });
          if (asRoute) {
            busForDay = busNameMap.get(asRoute.busId) || asRoute.name || null;
          }

          if (!busForDay && matchedBusStudent.afterSchoolDestinations?.[day]) {
            const destId = matchedBusStudent.afterSchoolDestinations[day];
            const destRoute = routeList.find((r: any) => 
              r.type === 'AfterSchool' && (r.destinationIds || []).includes(destId)
            );
            if (destRoute) {
              busForDay = busNameMap.get(destRoute.busId) || destRoute.name || null;
            }
          }
        }

        if (!busForDay && courseOnDay?.kisbusNo) {
          busForDay = courseOnDay.kisbusNo;
        }

        if (busForDay) {
          afterSchoolBuses.push({
            day,
            busName: busForDay,
            courseTitle: courseOnDay?.title
          });
        }
      }

      master.busSummary = {
        ...(master.busSummary || {}),
        morningDestinationId: morningDestId,
        afternoonDestinationId: afternoonDestId,
        assignedBusId,
        assignedBusName: assignedBusName || regularBusName || master.busSummary?.assignedBusName || null,
        assignedSeatNumber,
        afterSchoolDestinations: matchedBusStudent?.afterSchoolDestinations || master.busSummary?.afterSchoolDestinations || {},
        regularBusName: regularBusName || null,
        regularBusDays,
        afterSchoolBuses,
      };
    });

    callback(Array.from(map.values()));
  };

  // 1. master_students 실시간 리스너 (선택 학년 온디맨드 쿼리)
  const masterQuery = isFilteringByGrade
    ? query(collection(getDb(), COLLECTION_NAME), where('grade', 'in', gradeValues))
    : collection(getDb(), COLLECTION_NAME);
  const unsubMaster = onSnapshot(masterQuery, (snapshot) => {
    masterList = snapshot.docs.map(doc => {
      const data = doc.data();
      const email = data.studentEmail || '';
      return {
        studentId: doc.id,
        ...data,
        nameEn: data.nameEn || extractEnglishNameFromEmail(email)
      } as MasterStudent;
    });
    mergeAndEmit();
  }, (err) => console.error('master_students snapshot error:', err));

  // 2. users 실시간 리스너 (선택 학년 온디맨드 쿼리)
  const usersQuery = isFilteringByGrade
    ? query(collection(getDb(), 'users'), where('grade', 'in', gradeValues))
    : collection(getDb(), 'users');
  const unsubUsers = onSnapshot(usersQuery, (snapshot) => {
    const rawUsers = snapshot.docs.map(doc => {
      const data = doc.data();
      const userEmail = (data.email || doc.id || '').trim();
      return {
        ...data,
        docId: doc.id,
        email: userEmail
      };
    });

    const filtered = rawUsers.filter((u: any) => {
      if (!isStudentEmail(u.email)) return false;
      const isStaff = Boolean(u.isFaculty || u.dept || (u.role && !['학부모', '학생', 'parent', 'student'].includes(u.role)));
      if (isStaff) return false;
      // 학년 정보가 없는 계정은 1학년 1반 기본값으로 생성하지 않고 제외
      const grade = u.grade || u.studentGrade;
      if (!grade) return false;
      if (isFilteringByGrade && String(grade) !== String(targetGrade)) return false;
      const studentName = u.studentName || u.nameKo || u.name || '';
      if (!studentName || studentName === '사용자' || studentName === '학생') return false;
      return true;
    });
    
    userList = filtered.map((u: any) => ({
      studentEmail: u.email,
      studentId: u.docId || u.email,
      name: u.studentName || u.nameKo || u.name,
      nameKo: u.studentName || u.nameKo || u.name,
      nameEn: u.nameEn || extractEnglishNameFromEmail(u.email),
      grade: String(u.grade || u.studentGrade),
      classNum: String(u.class || u.classNum || u.studentClass || '1'),
      studentNum: String(u.number || u.studentNum || u.studentNumber || ''),
      gender: u.gender === 'Female' || u.gender === '여' ? 'Female' : 'Male',
      contact: u.phone || u.parentPhone || u.contact || '',
      parentEmail: u.parentEmail || '',
      address: u.address || u.residenceDestinationId || '',
      kisbusNo: u.kisbusNo || '',
      afterschoolSummary: {
        enrolledCourseIds: [],
        enrolledCourseTitles: [],
        enrolledCourses: [],
      },
      busSummary: {
        assignedBusName: u.busName || null,
      }
    } as MasterStudent));

    mergeAndEmit();
  }, (err) => console.error('users snapshot error:', err));

  // 3. 스쿨버스 students 실시간 리스너 (선택 학년 온디맨드 쿼리)
  const busStudentsQuery = isFilteringByGrade
    ? query(collection(getKisbusDb(), 'students'), where('grade', 'in', gradeValues))
    : collection(getKisbusDb(), 'students');
  const unsubBusStudents = onSnapshot(busStudentsQuery, (snapshot) => {
    busStudentList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('kisbus students snapshot error:', err));

  // 4. 스쿨버스 destinations 실시간 리스너
  const unsubDestinations = onSnapshot(collection(getKisbusDb(), 'destinations'), (snapshot) => {
    destinationList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('kisbus destinations snapshot error:', err));

  // 5. 스쿨버스 routes 실시간 리스너
  const unsubRoutes = onSnapshot(collection(getKisbusDb(), 'routes'), (snapshot) => {
    routeList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('kisbus routes snapshot error:', err));

  // 6. 스쿨버스 buses 실시간 리스너
  const unsubBuses = onSnapshot(collection(getKisbusDb(), 'buses'), (snapshot) => {
    busList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('kisbus buses snapshot error:', err));

  // 7. 방과후 courses 실시간 리스너
  const unsubCourses = onSnapshot(collection(getDb(), 'afterschool_courses'), (snapshot) => {
    afterschoolCourseList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('afterschool_courses snapshot error:', err));

  // 8. 방과후 enrollments 실시간 리스너 (선택 학년 온디맨드 쿼리)
  const enrollmentsQuery = isFilteringByGrade
    ? query(collection(getDb(), 'afterschool_enrollments'), where('grade', 'in', gradeValues))
    : collection(getDb(), 'afterschool_enrollments');
  const unsubEnrollments = onSnapshot(enrollmentsQuery, (snapshot) => {
    afterschoolEnrollmentList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('afterschool_enrollments snapshot error:', err));

  // 9. 방과후 classrooms 실시간 리스너
  const unsubClassrooms = onSnapshot(collection(getDb(), 'afterschool_classrooms'), (snapshot) => {
    afterschoolClassroomList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    mergeAndEmit();
  }, (err) => console.error('afterschool_classrooms snapshot error:', err));

  return () => {
    unsubMaster();
    unsubUsers();
    unsubBusStudents();
    unsubDestinations();
    unsubRoutes();
    unsubBuses();
    unsubCourses();
    unsubEnrollments();
    unsubClassrooms();
  };
};

// 2. 단일 마스터 학생 생성 (users & master_students & kisbus students 동시 연동)
export const createMasterStudent = async (studentData: NewMasterStudent): Promise<string> => {
  const colRef = collection(getDb(), COLLECTION_NAME);
  const docRef = doc(colRef);
  const now = new Date().toISOString();
  
  const payload: MasterStudent = {
    ...studentData,
    studentId: docRef.id,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(docRef, payload);

  // users 컬렉션에도 동시 등록/업데이트하여 연동 완벽 보장 (난수 ID가 아닌 이메일 기반 doc ID 사용 및 필드 완결 저장)
  if (studentData.studentEmail) {
    const cleanEmail = studentData.studentEmail.trim();
    const userPayload: any = {
      email: cleanEmail,
      name: studentData.name,
      studentName: studentData.name,
      displayName: studentData.name,
      studentGrade: studentData.grade,
      grade: studentData.grade,
      studentClass: studentData.classNum,
      class: studentData.classNum,
      studentNumber: studentData.studentNum || '',
      number: studentData.studentNum || '',
      gender: studentData.gender || 'Male',
      phone: studentData.contact || '',
      parentPhone: studentData.contact || '',
      address: studentData.address || '',
      photoUrl: studentData.photoUrl || '',
      role: 'student'
    };

    const q = query(collection(getDb(), 'users'), where("email", "==", cleanEmail));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      for (const userDoc of snapshot.docs) {
        await updateDoc(doc(getDb(), 'users', userDoc.id), userPayload);
      }
    } else {
      const userRef = doc(getDb(), 'users', cleanEmail.toLowerCase());
      await setDoc(userRef, {
        uid: cleanEmail.toLowerCase(),
        ...userPayload
      }, { merge: true });
    }
  }

  // 스쿨버스 students 컬렉션에도 거주지 주소(목적지), 성별, 연락처 완결 동기화
  if (studentData.name) {
    await syncAddressToKisbusStudent(
      studentData.name, 
      studentData.grade, 
      studentData.classNum, 
      studentData.address || '', 
      studentData.contact,
      studentData.gender || undefined, // 성별 미입력 시 버스 학생 성별을 '남'으로 덮어쓰지 않음
      studentData.studentEmail,
      studentData.nameEn,
      studentData.studentNum,
      null,
      docRef.id
    );
  }

  return docRef.id;
};

/**
 * users 컬렉션 이메일 조회 (대소문자 차이 보완).
 * Firestore 동등 비교는 대소문자를 구분하므로 원문·소문자 두 번 조회 후 중복 제거.
 */
async function findUsersByEmail(email: string): Promise<{ empty: boolean; docs: QueryDocumentSnapshot<DocumentData>[] }> {
  const raw = (email || '').trim();
  if (!raw) return { empty: true, docs: [] };
  const variants = Array.from(new Set([raw, raw.toLowerCase()]));
  let snaps: { docs: QueryDocumentSnapshot<DocumentData>[] }[];
  try {
    snaps = await Promise.all(variants.map(v => getDocs(query(collection(getDb(), 'users'), where('email', '==', v)))));
  } catch (err: any) {
    // 학부모는 계정 목록을 조회할 수 없으므로 본인 계정 문서만 직접 읽는다 (버스 신청에서 주소·연락처를 고칠 때)
    if (err?.code !== 'permission-denied') throw err;
    const own = await getDoc(doc(getDb(), 'users', raw.toLowerCase()));
    snaps = [{ docs: own.exists() ? [own] : [] }];
  }
  const byId = new Map<string, QueryDocumentSnapshot<DocumentData>>();
  snaps.forEach(s => s.docs.forEach(d => byId.set(d.id, d)));
  const docs = Array.from(byId.values());
  return { empty: docs.length === 0, docs };
}

/** master_students 이메일 조회 (대소문자 차이 보완) */
async function findMastersByEmail(email: string): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const raw = (email || '').trim();
  if (!raw) return [];
  const variants = Array.from(new Set([raw, raw.toLowerCase()]));
  const snaps = await Promise.all(variants.map(v => getDocs(query(collection(getDb(), COLLECTION_NAME), where('studentEmail', '==', v)))));
  const byId = new Map<string, QueryDocumentSnapshot<DocumentData>>();
  snaps.forEach(s => s.docs.forEach(d => byId.set(d.id, d)));
  return Array.from(byId.values());
}

// 3. 마스터 학생 정보 수정 (기본 프로필 + users 컬렉션 + 스쿨버스 students 동시 양방향 업데이트)
/**
 * 학생 정보 수정의 단일 창구.
 * 어느 기능(통합학생관리·담임·스쿨버스·방과후·설정 등)에서 고치든 이 함수로 통합학생계정에 먼저 저장하고,
 * 학생 계정(users)·학부모 자녀 정보·방과후 수강·스쿨버스·체육 기록에 같은 값을 내려보낸 뒤 변경 이력을 남긴다.
 */
export const updateMasterStudent = async (
  studentId: string,
  updateData: Partial<MasterStudent>,
  options: StudentChangeOptions = {}
): Promise<void> => {
  const db = getDb();
  let targetRef = doc(db, COLLECTION_NAME, studentId);
  const existingSnap = await getDoc(targetRef);
  let existingData: MasterStudent | null = existingSnap.exists() ? (existingSnap.data() as MasterStudent) : null;

  const emailToSearch = (updateData.studentEmail || existingData?.studentEmail || (isStudentEmail(studentId) ? studentId : '')).trim();

  // 만약 id로 찾지 못했고 이메일이 있다면, master_students에서 email로 기존 문서 검색
  if (!existingData && emailToSearch) {
    const q = query(collection(db, COLLECTION_NAME), where("studentEmail", "==", emailToSearch));
    const snap = await getDocs(q);
    if (!snap.empty) {
      targetRef = snap.docs[0].ref;
      existingData = snap.docs[0].data() as MasterStudent;
    }
  }

  const now = new Date().toISOString();
  const changes = diffRegistryFields(existingData as any, updateData as any);
  
  // setDoc({ merge: true })를 사용하여 문서가 이미 삭제되었거나 없어도 'No document to update' 에러 없이 자동 생성/복구(Self-Healing)
  await setDoc(targetRef, {
    ...updateData,
    studentId: targetRef.id,
    updatedAt: now,
    ...(existingData ? {} : { createdAt: now })
  }, { merge: true });

  // 변경 이력 + 방과후 수강·학부모 자녀 정보 반영 (실패해도 원본 저장은 유지)
  if (changes.length) {
    await recordStudentChange(targetRef.id, changes, options);
    await propagateMasterStudentProfile(targetRef.id, { ...(existingData || {}), ...updateData } as any);
  }

  const nameToUse = updateData.name || existingData?.name;
  const nameEnToUse = updateData.nameEn !== undefined ? updateData.nameEn : existingData?.nameEn;
  const gradeToUse = updateData.grade || existingData?.grade;
  const classToUse = updateData.classNum || existingData?.classNum;
  const numToUse = updateData.studentNum !== undefined ? updateData.studentNum : existingData?.studentNum;
  const genderToUse = updateData.gender || existingData?.gender;
  const contactToUse = updateData.contact !== undefined ? updateData.contact : existingData?.contact;
  const addressToUse = updateData.address !== undefined ? updateData.address : existingData?.address;
  const photoToUse = updateData.photoUrl !== undefined ? updateData.photoUrl : existingData?.photoUrl;

  // users 컬렉션 동시 업데이트
  if (emailToSearch) {
    const cleanEmail = emailToSearch.toLowerCase();
    const snapshot = await findUsersByEmail(emailToSearch);
    const userPayload: any = {};
    if (nameToUse) {
      userPayload.name = nameToUse;
      userPayload.studentName = nameToUse;
    }
    if (nameEnToUse !== undefined) {
      userPayload.nameEn = nameEnToUse;
    }
    if (gradeToUse) {
      userPayload.grade = gradeToUse;
      userPayload.studentGrade = gradeToUse;
    }
    if (classToUse) {
      userPayload.class = classToUse;
      userPayload.studentClass = classToUse;
    }
    if (numToUse !== undefined) {
      userPayload.number = numToUse;
      userPayload.studentNumber = numToUse;
    }
    if (genderToUse) {
      userPayload.gender = genderToUse;
    }
    if (contactToUse !== undefined) {
      userPayload.phone = contactToUse;
      userPayload.parentPhone = contactToUse;
    }
    if (addressToUse !== undefined) {
      userPayload.address = addressToUse;
    }
    if (photoToUse !== undefined) {
      userPayload.photoUrl = photoToUse;
    }

    if (!snapshot.empty) {
      for (const userDoc of snapshot.docs) {
        await setDoc(doc(db, 'users', userDoc.id), userPayload, { merge: true });
      }
    } else {
      const directRef = doc(db, 'users', cleanEmail);
      await setDoc(directRef, {
        uid: cleanEmail,
        email: emailToSearch,
        role: 'student',
        ...userPayload
      }, { merge: true });
    }
  }

  // 스쿨버스 students 컬렉션 동시 양방향 동기화 (성별, 목적지, 연락처, 영문이름, 학년, 반, 번호 등)
  // 변경이 스쿨버스에서 시작된 경우(skipBus)는 버스에 이미 반영되어 있으므로 다시 쓰지 않는다
  if (nameToUse && !options.skipBus) {
    await syncAddressToKisbusStudent(
      nameToUse, 
      gradeToUse, 
      classToUse, 
      addressToUse, 
      contactToUse,
      genderToUse,
      emailToSearch,
      nameEnToUse,
      numToUse,
      existingData
        ? { name: existingData.name, grade: existingData.grade, classNum: existingData.classNum, studentNum: existingData.studentNum }
        : null,
      targetRef.id
    );
  }

  // 학교체육(PAPS) 측정 기록 성별 동기화
  if (genderToUse) {
    try {
      const { syncStudentGenderToPeRecords } = await import('./peService');
      await syncStudentGenderToPeRecords('KISH', targetRef.id, genderToUse);
      if (emailToSearch && emailToSearch !== targetRef.id) {
        await syncStudentGenderToPeRecords('KISH', emailToSearch, genderToUse);
      }
    } catch (peErr) {
      console.warn('[MasterStudentService] syncStudentGenderToPeRecords failed:', peErr);
    }
  }
};

// 스쿨버스 학생 목적지 및 성별 동기화 헬퍼 함수
export const syncAddressToKisbusStudent = async (
  name: string, 
  grade?: string, 
  classNum?: string, 
  address?: string | null,
  contact?: string | null,
  gender?: 'Male' | 'Female',
  studentEmail?: string | null,
  nameEn?: string | null,
  studentNum?: string | null,
  /** 수정 전 학생 정보 (학년·반이 바뀐 경우 이메일 없는 버스 학생을 찾기 위한 보조 키) */
  previous?: { name?: string | null; grade?: string | null; classNum?: string | null; studentNum?: string | null } | null,
  /** 공통 학생 키 (통합학생계정 문서 ID). 버스 학생을 이 키로 먼저 찾고, 찾은 버스 학생에 저장한다 */
  masterStudentId?: string | null
) => {
  try {
    if (!name) return;
    const busDb = getKisbusDb();

    // 1. 목적지 목록에서 목적지 ID 조회 (address가 제공된 경우)
    //    등록된 목적지와 일치할 때만 반영. 주소 원문을 목적지 ID 칸에 쓰지 않는다.
    let destIdToSet: string | null = null;
    if (address) {
      const destSnap = await getDocs(collection(busDb, 'destinations'));
      const destinations = destSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      const addr = address.trim();
      const matchedDest = destinations.find((d: any) => String(d.name || '').trim() === addr || d.id === addr);
      if (matchedDest) {
        destIdToSet = matchedDest.id;
      } else {
        console.warn(`[MasterStudentService] '${addr}' 주소와 일치하는 스쿨버스 목적지가 없어 목적지는 변경하지 않습니다.`);
      }
    }

    // 2. 스쿨버스 students 컬렉션에서 학생 조회
    //    ① 이메일 일치 ② 이름(완전 일치)+학년+반이 한 명으로 특정될 때만 연결.
    //    이름 일부 일치·이름만 일치로는 연결하지 않는다 (다른 학생 정보 덮어쓰기 방지).
    const studSnap = await getDocs(collection(busDb, 'students'));
    const busStudents = studSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
    const normName = (v: any) => String(v || '').replace(/\s+/g, '');
    const normNum = (v: any) => {
      const t = String(v ?? '').trim();
      return t && !Number.isNaN(Number(t)) ? String(Number(t)) : t;
    };
    const emailKey = (studentEmail || '').trim().toLowerCase();

    const masterKey = String(masterStudentId || '').trim();
    let targetStudent: any =
      (masterKey ? busStudents.find(s => s.masterStudentId === masterKey) : undefined) ||
      (emailKey ? busStudents.find(s => String(s.studentEmail || '').trim().toLowerCase() === emailKey) : undefined);
    // 다른 학생 키가 이미 붙은 버스 학생은 이메일이 같아도 건드리지 않음
    if (targetStudent && masterKey && targetStudent.masterStudentId && targetStudent.masterStudentId !== masterKey) {
      targetStudent = undefined;
    }

    const findByIdentity = (n?: string | null, g?: string | null, c?: string | null, num?: string | null) => {
      const nn = normName(n);
      if (!nn || !g || !c) return undefined;
      let hits = busStudents.filter(s =>
        (normName(s.nameKo) === nn || normName(s.name) === nn) &&
        normNum(s.grade) === normNum(g) &&
        normNum(s.class ?? s.classNum) === normNum(c) &&
        // 이미 다른 학생 이메일·키로 연결된 버스 학생은 이름이 같아도 건드리지 않음
        !(emailKey && s.studentEmail && String(s.studentEmail).trim().toLowerCase() !== emailKey) &&
        !(masterKey && s.masterStudentId && s.masterStudentId !== masterKey)
      );
      if (hits.length > 1 && num) {
        hits = hits.filter(s => normNum(s.number ?? s.studentNum) === normNum(num));
      }
      return hits.length === 1 ? hits[0] : undefined;
    };

    if (!targetStudent) {
      targetStudent =
        findByIdentity(name, grade, classNum, studentNum) ||
        (previous ? findByIdentity(previous.name || name, previous.grade, previous.classNum, previous.studentNum) : undefined);
    }
    if (!targetStudent) {
      console.warn(`[MasterStudentService] 스쿨버스 학생을 한 명으로 특정하지 못해 동기화를 건너뜁니다: ${name} ${grade || ''}-${classNum || ''}`);
    }

    if (targetStudent) {
      const busPayload: any = {};
      if (destIdToSet) {
        busPayload.morningDestinationId = destIdToSet;
        busPayload.afternoonDestinationId = destIdToSet;
        busPayload.suggestedMorningDestination = destIdToSet;
        busPayload.suggestedAfternoonDestination = destIdToSet;
      }
      if (grade !== undefined && grade !== null && grade !== '') {
        busPayload.grade = String(grade);
      }
      if (classNum !== undefined && classNum !== null && classNum !== '') {
        busPayload.class = String(classNum);
        busPayload.classNum = String(classNum);
      }
      if (studentNum !== undefined && studentNum !== null && studentNum !== '') {
        busPayload.number = String(studentNum);
        busPayload.studentNum = String(studentNum);
      }
      if (contact !== undefined && contact !== null) {
        busPayload.contact = contact ? contact.replace(/\D/g, '') : (targetStudent as any).contact;
      }
      if (gender) {
        busPayload.gender = gender;
      }
      if (studentEmail) {
        busPayload.studentEmail = studentEmail.trim().toLowerCase();
      }
      if (masterKey) {
        busPayload.masterStudentId = masterKey;
      }
      if (nameEn !== undefined && nameEn !== null) {
        busPayload.nameEn = nameEn;
      }
      if (Object.keys(busPayload).length > 0) {
        await updateDoc(doc(busDb, 'students', targetStudent.id), busPayload);
      }
    }
  } catch (err) {
    console.error("Error syncing to kisbus student:", err);
  }
};

// 4. 마스터 학생 삭제 (안전 모드: 휴지통 백업 아카이브 저장 + 스쿨버스/방과후 원천 데이터 100% 안전 보존)
export const deleteMasterStudent = async (
  studentIdOrEmail: string,
  extraInfo?: { studentEmail?: string; name?: string; grade?: string; classNum?: string }
): Promise<void> => {
  try {
    const db = getDb();
    const isEmail = isStudentEmail(studentIdOrEmail) || studentIdOrEmail.includes('@');
    let emailToClean = (extraInfo?.studentEmail || (isEmail ? studentIdOrEmail : '')).trim().toLowerCase();
    let studentName = extraInfo?.name || '';
    let grade = extraInfo?.grade || '';
    let classNum = extraInfo?.classNum || '';
    let docIdToDelete = isEmail ? '' : studentIdOrEmail;

    let snapshotData: any = null;

    // 1) master_students 컬렉션 문서 확인 및 스냅샷 백업
    if (docIdToDelete) {
      const directSnap = await getDoc(doc(db, COLLECTION_NAME, docIdToDelete));
      if (directSnap.exists()) {
        snapshotData = { ...directSnap.data(), studentId: directSnap.id };
        const d = directSnap.data();
        if (!emailToClean && d.studentEmail) emailToClean = d.studentEmail.trim().toLowerCase();
        if (!studentName && (d.name || d.nameKo)) studentName = d.name || d.nameKo;
        if (!grade && d.grade) grade = String(d.grade);
        if (!classNum && d.classNum) classNum = String(d.classNum);

        // 형제자매 그룹 해제
        if (d.siblingGroupId) {
          try {
            await unlinkMasterStudentSibling(docIdToDelete);
          } catch (sibErr) {
            console.warn('형제자매 해제 중 경고 (삭제 계속):', sibErr);
          }
        }

        // master_students 활성 문서 삭제
        await deleteDoc(directSnap.ref);
      }
    }

    // 2) 이메일로 매칭되는 master_students 문서 전체 삭제 및 스냅샷 보강
    if (emailToClean) {
      const qMaster = query(collection(db, COLLECTION_NAME), where('studentEmail', '==', emailToClean));
      const masterSnap = await getDocs(qMaster);
      for (const d of masterSnap.docs) {
        if (!snapshotData) {
          snapshotData = { ...d.data(), studentId: d.id };
        }
        if (d.id !== docIdToDelete) {
          const data = d.data();
          if (data.siblingGroupId) {
            try {
              await unlinkMasterStudentSibling(d.id);
            } catch (e) {}
          }
          await deleteDoc(d.ref);
        }
      }
    }

    // 3) users 컬렉션에서 스냅샷 보완 및 계정 정리 (활성 목록 리스너 잔존 방지)
    if (emailToClean) {
      const directUserRef = doc(db, 'users', emailToClean);
      const directUserSnap = await getDoc(directUserRef);
      if (directUserSnap.exists()) {
        const ud = directUserSnap.data();
        if (!snapshotData) {
          snapshotData = {
            studentId: docIdToDelete || emailToClean,
            studentEmail: emailToClean,
            name: ud.studentName || ud.name || studentName || '학생',
            nameKo: ud.studentName || ud.name || studentName || '학생',
            grade: String(ud.grade || ud.studentGrade || grade || '1'),
            classNum: String(ud.class || ud.studentClass || classNum || '1'),
            studentNum: String(ud.number || ud.studentNumber || ''),
            gender: ud.gender || 'Male',
            contact: ud.phone || ud.parentPhone || '',
            address: ud.address || '',
          };
        }
        await deleteDoc(directUserRef);
      }

      const qUser = query(collection(db, 'users'), where('email', '==', emailToClean));
      const userSnap = await getDocs(qUser);
      for (const uDoc of userSnap.docs) {
        if (!snapshotData) {
          const ud = uDoc.data();
          snapshotData = {
            studentId: docIdToDelete || emailToClean,
            studentEmail: emailToClean,
            name: ud.studentName || ud.name || studentName || '학생',
            nameKo: ud.studentName || ud.name || studentName || '학생',
            grade: String(ud.grade || ud.studentGrade || grade || '1'),
            classNum: String(ud.class || ud.studentClass || classNum || '1'),
            studentNum: String(ud.number || ud.studentNumber || ''),
            gender: ud.gender || 'Male',
            contact: ud.phone || ud.parentPhone || '',
            address: ud.address || '',
          };
        }
        await deleteDoc(uDoc.ref);
      }
    }

    if (docIdToDelete) {
      const userByIdRef = doc(db, 'users', docIdToDelete);
      const userByIdSnap = await getDoc(userByIdRef);
      if (userByIdSnap.exists()) {
        await deleteDoc(userByIdRef);
      }
    }

    // 4) 휴지통(deleted_master_students)에 전체 데이터 스냅샷 백업 저장 (실수 삭제 100% 복구 보장)
    const backupId = emailToClean ? emailToClean.replace(/[^a-zA-Z0-9_-]/g, '_') : (docIdToDelete || `del_${Date.now()}`);
    const backupPayload: DeletedMasterStudent = {
      ...(snapshotData || {}),
      studentId: docIdToDelete || emailToClean || backupId,
      studentEmail: emailToClean || snapshotData?.studentEmail || '',
      name: studentName || snapshotData?.name || '학생',
      grade: grade || snapshotData?.grade || '1',
      classNum: classNum || snapshotData?.classNum || '1',
      deletedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, DELETED_COLLECTION_NAME, backupId), backupPayload, { merge: true });

    // ★★★ [중요: 스쿨버스 및 방과후 데이터 원천 보존 원칙] ★★★
    // 스쿨버스 DB(kisbusDb.students)와 방과후 수강 DB(afterschool_courses, enrollments)는 절대 물리 삭제하지 않습니다!
    // 실수로 계정을 삭제하더라도 기존 버스 배정(좌석, 정류장)과 방과후 수강/출결 이력은 안전하게 보존되며,
    // [휴지통]에서 복구하거나 재등록 시 즉시 원래 상태로 100% 다시 바인딩됩니다.
  } catch (err) {
    console.error('deleteMasterStudent error:', err);
    throw err;
  }
};

// 4-1. 삭제된 학생 목록 실시간 구독
export const onDeletedMasterStudentsUpdate = (callback: (students: DeletedMasterStudent[]) => void) => {
  return onSnapshot(collection(getDb(), DELETED_COLLECTION_NAME), (snap) => {
    const list = snap.docs.map(d => ({
      ...d.data(),
      studentId: d.id
    } as DeletedMasterStudent));
    callback(list);
  }, (err) => console.error('onDeletedMasterStudentsUpdate error:', err));
};

// 4-2. 휴지통에서 학생 계정 즉시 복구 (Restore)
export const restoreMasterStudent = async (backupDocId: string): Promise<void> => {
  const db = getDb();
  const backupRef = doc(db, DELETED_COLLECTION_NAME, backupDocId);
  const backupSnap = await getDoc(backupRef);
  if (!backupSnap.exists()) {
    throw new Error('복구할 삭제 학생 데이터를 찾을 수 없습니다.');
  }

  const data = backupSnap.data() as DeletedMasterStudent;
  const originalStudentId = data.studentId || backupDocId;
  const targetEmail = (data.studentEmail || '').trim().toLowerCase();
  const now = new Date().toISOString();

  // 1) master_students 컬렉션에 복원
  const restoreDocRef = doc(db, COLLECTION_NAME, originalStudentId);
  const { deletedAt, deletedReason, originalData, ...cleanStudentData } = data;
  await setDoc(restoreDocRef, {
    ...cleanStudentData,
    studentId: originalStudentId,
    updatedAt: now,
  }, { merge: true });

  // 2) users 컬렉션에 계정 복원
  if (targetEmail) {
    const userRef = doc(db, 'users', targetEmail);
    await setDoc(userRef, {
      uid: targetEmail,
      email: targetEmail,
      name: data.name,
      studentName: data.name,
      displayName: data.name,
      grade: data.grade,
      studentGrade: data.grade,
      class: data.classNum,
      studentClass: data.classNum,
      number: data.studentNum || '',
      studentNumber: data.studentNum || '',
      gender: data.gender || 'Male',
      phone: data.contact || '',
      parentPhone: data.contact || '',
      address: data.address || '',
      photoUrl: data.photoUrl || '',
      role: 'student',
      updatedAt: now,
    }, { merge: true });
  }

  // 3) 스쿨버스 students 컬렉션과 즉시 다시 양방향 재연결 동기화
  if (data.name) {
    await syncAddressToKisbusStudent(
      data.name,
      data.grade,
      data.classNum,
      data.address || '',
      data.contact,
      data.gender || undefined, // 성별 미입력 시 버스 학생 성별을 '남'으로 덮어쓰지 않음
      targetEmail,
      data.nameEn,
      data.studentNum,
      null,
      originalStudentId
    );
  }

  // 4) 휴지통에서 해당 백업 문서 제거
  await deleteDoc(backupRef);
};

// 4-3. 휴지통에서 백업 영구 삭제 (Permanent Delete Backup)
export const permanentlyDeleteMasterStudent = async (backupDocId: string): Promise<void> => {
  const db = getDb();
  await deleteDoc(doc(db, DELETED_COLLECTION_NAME, backupDocId));
};

/**
 * 4-4. 전학 / 자퇴 학생 전용 완전 영구 삭제 (Purge)
 * - master_students 및 users 계정 영구 삭제 (로그인 차단)
 * - 휴지통(deleted_master_students) 백업 영구 삭제
 * - 스쿨버스 DB(students) 삭제 및 모든 노선(routes) 좌석 배정 해제(빈자리 반환)
 * - 방과후 수강 신청(afterschool_enrollments) 전수 삭제 및 정원 반환
 * - 형제자매 연결 완전 해제
 */
export const purgeMasterStudent = async (
  studentIdOrEmail: string,
  extraInfo?: { studentEmail?: string; name?: string; grade?: string; classNum?: string }
): Promise<{ busSeatsReleased: number; enrollmentsRemoved: number }> => {
  const db = getDb();
  const kisbusDb = getKisbusDb();
  const isEmail = isStudentEmail(studentIdOrEmail) || studentIdOrEmail.includes('@');
  let emailToClean = (extraInfo?.studentEmail || (isEmail ? studentIdOrEmail : '')).trim().toLowerCase();
  let studentName = extraInfo?.name || '';
  let grade = extraInfo?.grade || '';
  let classNum = extraInfo?.classNum || '';
  let docIdToDelete = isEmail ? '' : studentIdOrEmail;

  // 1. 기존 데이터에서 누락된 정보 보완
  if (docIdToDelete) {
    const directSnap = await getDoc(doc(db, COLLECTION_NAME, docIdToDelete));
    if (directSnap.exists()) {
      const d = directSnap.data();
      if (!emailToClean && d.studentEmail) emailToClean = d.studentEmail.trim().toLowerCase();
      if (!studentName && (d.name || d.nameKo)) studentName = d.name || d.nameKo;
      if (!grade && d.grade) grade = String(d.grade);
      if (!classNum && d.classNum) classNum = String(d.classNum);
    }
  }

  // 휴지통에서도 정보 보완 시도
  const backupId = emailToClean ? emailToClean.replace(/[^a-zA-Z0-9_-]/g, '_') : docIdToDelete;
  if (backupId) {
    const bSnap = await getDoc(doc(db, DELETED_COLLECTION_NAME, backupId));
    if (bSnap.exists()) {
      const bd = bSnap.data();
      if (!emailToClean && bd.studentEmail) emailToClean = bd.studentEmail.trim().toLowerCase();
      if (!studentName && bd.name) studentName = bd.name;
      if (!grade && bd.grade) grade = String(bd.grade);
      if (!classNum && bd.classNum) classNum = String(bd.classNum);
    }
  }

  // 2. 형제자매 그룹 해제
  if (docIdToDelete) {
    try {
      await unlinkMasterStudentSibling(docIdToDelete);
    } catch (e) {}
  }

  // 3. master_students 컬렉션 문서 삭제
  if (docIdToDelete) {
    await deleteDoc(doc(db, COLLECTION_NAME, docIdToDelete));
  }
  if (emailToClean) {
    const qMaster = query(collection(db, COLLECTION_NAME), where('studentEmail', '==', emailToClean));
    const masterSnap = await getDocs(qMaster);
    for (const d of masterSnap.docs) {
      await deleteDoc(d.ref);
    }
  }

  // 4. users 컬렉션 문서 영구 삭제
  if (emailToClean) {
    const directUserRef = doc(db, 'users', emailToClean);
    const directUserSnap = await getDoc(directUserRef);
    if (directUserSnap.exists()) {
      await deleteDoc(directUserRef);
    }

    const qUser = query(collection(db, 'users'), where('email', '==', emailToClean));
    const userSnap = await getDocs(qUser);
    for (const uDoc of userSnap.docs) {
      await deleteDoc(uDoc.ref);
    }
  }
  if (docIdToDelete) {
    const userByIdRef = doc(db, 'users', docIdToDelete);
    const userByIdSnap = await getDoc(userByIdRef);
    if (userByIdSnap.exists()) {
      await deleteDoc(userByIdRef);
    }
  }

  // 5. 휴지통(deleted_master_students) 백업 문서 영구 삭제
  if (backupId) {
    await deleteDoc(doc(db, DELETED_COLLECTION_NAME, backupId));
  }
  if (emailToClean && backupId !== emailToClean) {
    await deleteDoc(doc(db, DELETED_COLLECTION_NAME, emailToClean));
  }

  // 6. 스쿨버스 DB(kisbusDb) 연동 완전 삭제 및 모든 노선 좌석 배정 해제 (빈자리 반환)
  let busSeatsReleased = 0;
  try {
    const busStudentsCol = collection(kisbusDb, 'students');
    const matchedBusStudentIds = new Set<string>();

    if (docIdToDelete) matchedBusStudentIds.add(docIdToDelete);

    if (emailToClean) {
      const qBus = query(busStudentsCol, where('studentEmail', '==', emailToClean));
      const busSnap = await getDocs(qBus);
      for (const bDoc of busSnap.docs) {
        matchedBusStudentIds.add(bDoc.id);
        await deleteDoc(bDoc.ref);
      }
    }

    if (studentName && grade) {
      const qBusName = query(busStudentsCol, where('name', '==', studentName));
      const busSnapName = await getDocs(qBusName);
      for (const bDoc of busSnapName.docs) {
        const bd = bDoc.data();
        if (String(bd.grade) === String(grade) && (!classNum || String(bd.class) === String(classNum))) {
          matchedBusStudentIds.add(bDoc.id);
          await deleteDoc(bDoc.ref);
        }
      }
    }

    // 모든 노선(routes)에서 해당 학생 좌석 배정 해제
    if (matchedBusStudentIds.size > 0 || emailToClean || studentName) {
      const routesSnap = await getDocs(collection(kisbusDb, 'routes'));
      for (const rDoc of routesSnap.docs) {
        const routeData = rDoc.data();
        const seating = routeData.seating || [];
        let routeModified = false;

        const newSeating = seating.map((seat: any) => {
          const isSeatMatched = (seat.studentId && matchedBusStudentIds.has(seat.studentId)) ||
                                (emailToClean && seat.studentEmail && seat.studentEmail.toLowerCase() === emailToClean) ||
                                (studentName && seat.studentName === studentName && (!grade || String(seat.grade) === String(grade)));
          if (isSeatMatched) {
            routeModified = true;
            busSeatsReleased++;
            return {
              seatNumber: seat.seatNumber,
              studentId: null,
              studentName: null,
              studentEmail: null,
              grade: null,
              class: null,
              stopId: null,
            };
          }
          return seat;
        });

        if (routeModified) {
          await updateDoc(rDoc.ref, { seating: newSeating });
        }
      }
    }
  } catch (busErr) {
    console.warn('스쿨버스 전학 정리 중 경고 (진행 계속):', busErr);
  }

  // 7. 방과후 DB(afterschool_enrollments) 수강 신청 전수 삭제 및 취소
  let enrollmentsRemoved = 0;
  try {
    const enrollmentsCol = collection(db, 'afterschool_enrollments');
    const matchedEnrollmentRefs: any[] = [];

    if (emailToClean) {
      const qEnroll = query(enrollmentsCol, where('studentEmail', '==', emailToClean));
      const eSnap = await getDocs(qEnroll);
      eSnap.forEach(d => matchedEnrollmentRefs.push(d.ref));
    }

    if (docIdToDelete) {
      const qEnrollId = query(enrollmentsCol, where('studentId', '==', docIdToDelete));
      const eSnapId = await getDocs(qEnrollId);
      eSnapId.forEach(d => {
        if (!matchedEnrollmentRefs.some(r => r.id === d.id)) {
          matchedEnrollmentRefs.push(d.ref);
        }
      });
    }

    if (studentName && grade) {
      const qEnrollName = query(enrollmentsCol, where('studentName', '==', studentName));
      const eSnapName = await getDocs(qEnrollName);
      eSnapName.forEach(d => {
        const ed = d.data();
        if (String(ed.grade) === String(grade) && (!classNum || String(ed.class) === String(classNum))) {
          if (!matchedEnrollmentRefs.some(r => r.id === d.id)) {
            matchedEnrollmentRefs.push(d.ref);
          }
        }
      });
    }

    for (const ref of matchedEnrollmentRefs) {
      await deleteDoc(ref);
      enrollmentsRemoved++;
    }
  } catch (asErr) {
    console.warn('방과후 수강 취소 정리 중 경고 (진행 계속):', asErr);
  }

  return { busSeatsReleased, enrollmentsRemoved };
};

// 5. 전교생 엑셀 일괄 동기화 (Batch Import)
export const batchImportMasterStudents = async (students: NewMasterStudent[]): Promise<number> => {
  const db = getDb();
  const colRef = collection(db, COLLECTION_NAME);
  const now = new Date().toISOString();
  let count = 0;

  // 유효한 학생만 처리
  const validStudents = students.filter(s => isStudentEmail(s.studentEmail));
  if (validStudents.length === 0) return 0;

  // 이메일 목록으로 기존 문서 사전 조회 (upsert 준비)
  // Firestore 'in' 쿼리는 최대 30개 제한 → 30개씩 청크 조회
  const emailList = validStudents.map(s => s.studentEmail.trim().toLowerCase());
  const existingByEmail = new Map<string, { id: string; data: any }>();
  const emailChunkSize = 30;
  for (let ei = 0; ei < emailList.length; ei += emailChunkSize) {
    const emailChunk = emailList.slice(ei, ei + emailChunkSize);
    const existingSnap = await getDocs(query(colRef, where('studentEmail', 'in', emailChunk)));
    existingSnap.docs.forEach(d => {
      const eml = (d.data().studentEmail || '').trim().toLowerCase();
      if (!eml) return;
      const current = existingByEmail.get(eml);
      if (!current) {
        existingByEmail.set(eml, { id: d.id, data: d.data() });
      } else {
        // createdAt 비교: 더 오래된 문서를 canonical로 유지
        const existingCreated = current.data.createdAt || '';
        const newCreated = d.data().createdAt || '';
        if (newCreated < existingCreated) {
          existingByEmail.set(eml, { id: d.id, data: d.data() });
        }
      }
    });
  }

  // Firestore는 batch당 500건 제한 — 500건씩 나누어 처리
  const chunkSize = 499;
  for (let i = 0; i < validStudents.length; i += chunkSize) {
    const chunk = validStudents.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    chunk.forEach(s => {
      const eml = s.studentEmail.trim().toLowerCase();
      const existing = existingByEmail.get(eml);

      if (existing) {
        // 기존 문서 update: 이름, 학년, 반, 번호, 연락처, 영문이름, 성별 갱신
        batch.update(doc(db, COLLECTION_NAME, existing.id), {
          name: s.name,
          grade: s.grade,
          classNum: s.classNum,
          studentNum: s.studentNum,
          ...(s.nameEn ? { nameEn: s.nameEn } : {}),
          ...(s.gender ? { gender: s.gender } : {}),
          ...(s.contact ? { contact: s.contact } : {}),
          updatedAt: now,
        });
      } else {
        // 신규 insert
        const docRef = doc(colRef);
        const payload: MasterStudent = {
          ...s,
          studentEmail: eml,
          studentId: docRef.id,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(docRef, payload);
        // 다음 청크에서 중복 insert 방지를 위해 맵에 추가
        existingByEmail.set(eml, { id: docRef.id, data: payload });
      }
      count++;
    });

    await batch.commit();
  }

  return count;
};


// 6. 학년/반 일괄 진급 처리 (Grade Advancement Batch Update + Automatic Academic Year Archiving)
/** Firestore 배치 500건 제한을 넘지 않도록 나누어 커밋하는 쓰기 도우미 */
function createChunkedWriter(firestore: Firestore, limit = 450) {
  let batch: WriteBatch = writeBatch(firestore);
  let ops = 0;
  const pending: WriteBatch[] = [];
  return {
    update(ref: DocumentReference<DocumentData>, data: Record<string, any>) {
      batch.update(ref, data);
      ops++;
      if (ops >= limit) {
        pending.push(batch);
        batch = writeBatch(firestore);
        ops = 0;
      }
    },
    async commit() {
      if (ops > 0) pending.push(batch);
      for (const b of pending) await b.commit();
      pending.length = 0;
      batch = writeBatch(firestore);
      ops = 0;
    },
  };
}

/**
 * 진급 전 학년도(보관 학년도) 계산. 학년도는 3월 시작.
 * 진급 처리는 보통 학년말(12~2월)이나 새 학기 초(3~5월)에 실행하므로
 * 1~5월 실행 → 전년도 학년도, 6~12월 실행 → 올해 학년도로 보관한다.
 * 예) 2026-11 → 2026학년도, 2027-02 → 2026학년도, 2027-03 → 2026학년도
 */
function getPromotionArchiveSchoolYear(now = new Date()): number {
  const y = now.getFullYear();
  return now.getMonth() + 1 >= 6 ? y : y - 1;
}

/** batchPromoteStudents 선택 옵션 (생략 시 기존 동작 그대로) */
export type BatchPromoteOptions = {
  /** 학적 이력에 보관할 진급 전 학년도 (생략 시 실행 날짜로 계산) */
  archiveYear?: number;
  /** 학적 이력 보관을 건너뜀 (학년도 전환 복원처럼 되돌릴 때) */
  skipArchive?: boolean;
  /** 이 학생들의 학적 이력에서 해당 학년도 기록을 지움 (전환 복원 시, 전환 때 새로 보관한 기록만) */
  dropArchiveFor?: { year: number; emails: Set<string> };
  /** 진행률 알림: phase 'students' = 학생별 갱신 준비, 'parents' = 학부모 자녀 정보 반영 */
  onProgress?: (phase: 'students' | 'parents', done: number, total: number) => void;
};

export const batchPromoteStudents = async (
  advancements: { studentEmail: string; newGrade: string; newClassNum: string; newStudentNum: string }[],
  options: BatchPromoteOptions = {},
): Promise<number> => {
  const batch = createChunkedWriter(getDb());
  const kisbusDb = getKisbusDb();
  const kisbusBatch = createChunkedWriter(kisbusDb);
  let count = 0;
  const previousAcademicYear = options.archiveYear || getPromotionArchiveSchoolYear(); // 진급 전 학년도 (예: 2026학년도)
  let progressIdx = 0;

  // 스쿨버스 전체 학생 사전 로드
  let busStudents: { id: string; ref: any; data: any }[] = [];
  try {
    const busSnap = await getDocs(collection(kisbusDb, 'students'));
    busStudents = busSnap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));
  } catch (bLoadErr) {
    console.warn('Failed to load kisbus students for promote:', bLoadErr);
  }

  // 진급 후 학부모 자녀 정보 반영·변경 이력용
  const promoted: { id: string; before: any; after: any }[] = [];

  for (const item of advancements) {
    options.onProgress?.('students', ++progressIdx, advancements.length);
    if (!item.studentEmail) continue;
    const cleanEmail = item.studentEmail.trim().toLowerCase();

    const masterDocs = await findMastersByEmail(item.studentEmail);
    masterDocs.forEach(d => {
      const data = d.data();
      promoted.push({ id: d.id, before: data, after: { ...data, grade: item.newGrade, classNum: item.newClassNum, studentNum: item.newStudentNum } });
      const existingHistory = Array.isArray(data.academicHistory) ? data.academicHistory : [];
      
      // 진급 전 기존 학학년도의 학년/반/번호 아카이브 스냅샷 보존
      const alreadyArchived = existingHistory.some((h: any) => h.academicYear === previousAcademicYear);
      let updatedHistory = existingHistory;
      if (options.dropArchiveFor && options.dropArchiveFor.emails.has(cleanEmail)) {
        updatedHistory = existingHistory.filter((h: any) => h.academicYear !== options.dropArchiveFor!.year);
      }
      if (!options.skipArchive && !alreadyArchived && data.grade) {
        updatedHistory = [
          ...existingHistory,
          {
            academicYear: previousAcademicYear,
            grade: String(data.grade),
            classNum: String(data.classNum || '1'),
            studentNum: String(data.studentNum || ''),
            archivedAt: new Date().toISOString()
          }
        ];
      }

      batch.update(doc(getDb(), COLLECTION_NAME, d.id), {
        grade: item.newGrade,
        classNum: item.newClassNum,
        studentNum: item.newStudentNum,
        academicHistory: updatedHistory,
        updatedAt: new Date().toISOString()
      });
    });

    const snapUser = await findUsersByEmail(item.studentEmail);
    snapUser.docs.forEach(d => {
      batch.update(doc(getDb(), 'users', d.id), {
        grade: item.newGrade,
        studentGrade: item.newGrade,
        class: item.newClassNum,
        studentClass: item.newClassNum,
        number: item.newStudentNum,
        studentNumber: item.newStudentNum
      });
    });

    // 스쿨버스 students 컬렉션 진급 일괄 업데이트
    const masterIds = new Set(masterDocs.map(d => d.id));
    const matchedBus =
      busStudents.find(bs => bs.data.masterStudentId && masterIds.has(bs.data.masterStudentId)) ||
      busStudents.find(bs => !bs.data.masterStudentId && bs.data.studentEmail && bs.data.studentEmail.trim().toLowerCase() === cleanEmail);
    if (matchedBus) {
      kisbusBatch.update(matchedBus.ref, {
        grade: item.newGrade,
        class: item.newClassNum,
        classNum: item.newClassNum,
        number: item.newStudentNum,
        studentNum: item.newStudentNum
      });
    }

    count++;
  }

  await batch.commit();
  try {
    await kisbusBatch.commit();
  } catch (bErr) {
    console.warn('kisbus batch promote error:', bErr);
    throw new Error('통합학생계정 진급은 완료되었으나 스쿨버스 학생 정보 갱신 중 오류가 발생했습니다. 스쿨버스 학년·반을 확인해 주세요.');
  }

  invalidateMasterStudentIndex();
  // 학부모 계정의 자녀 학년·반·번호 반영 + 변경 이력
  // (지난 학년도 방과후 수강 기록은 당시 학년·반으로 남긴다)
  let parentIdx = 0;
  for (const p of promoted) {
    options.onProgress?.('parents', ++parentIdx, promoted.length);
    const changes = diffRegistryFields(p.before, { grade: p.after.grade, classNum: p.after.classNum, studentNum: p.after.studentNum });
    if (!changes.length) continue;
    await recordStudentChange(p.id, changes, { source: 'promotion' });
    await propagateToParents(p.id, p.after).catch(err => console.warn('진급 학부모 자녀 정보 반영 실패:', err));
  }
  return count;
};

/** 엑셀 일괄 수정에서 바꿀 수 있는 학생 프로필 항목 */
export type BulkEditableStudentField = 'gender' | 'contact' | 'address' | 'nameEn';

export interface BulkStudentFieldUpdate {
  /** 화면 목록의 학생 (계정 이메일·문서 ID 포함) */
  student: MasterStudent;
  /** 실제로 바뀌는 항목만 담는다. 여기에 없는 항목은 저장하지 않는다. */
  patch: Partial<Pick<MasterStudent, BulkEditableStudentField>>;
}

/**
 * 선택 항목 일괄 수정 (엑셀 템플릿 업로드 → 미리보기 확인 후 저장).
 * 학생마다 updateMasterStudent를 호출해 통합학생계정에 patch 항목만 저장하고,
 * 기존 동기화 경로(학생 계정·학부모·방과후·스쿨버스·체육 기록, 변경 이력)를 그대로 탄다.
 *
 * 통합학생계정 문서가 아직 없는 학생(학생 계정에만 있는 학생)은 patch만으로 문서를 만들면
 * 이름·학년 없는 빈 문서가 생기므로, 화면에 보이던 기본 신상 정보를 함께 넣어 문서를 만든다.
 */
export const bulkUpdateMasterStudentFields = async (
  updates: BulkStudentFieldUpdate[],
  options: { concurrency?: number; onProgress?: (done: number, total: number) => void } = {}
): Promise<{ updated: number; failed: { studentEmail: string; name: string; error: string }[] }> => {
  const db = getDb();
  const total = updates.length;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 4, 8));
  const failed: { studentEmail: string; name: string; error: string }[] = [];
  let updated = 0;
  let done = 0;
  let cursor = 0;

  const runOne = async ({ student, patch }: BulkStudentFieldUpdate) => {
    let docId = student.studentId || student.id || student.studentEmail;
    let hasMasterDoc = false;
    if (docId) {
      const snap = await getDoc(doc(db, COLLECTION_NAME, docId));
      hasMasterDoc = snap.exists();
    }
    if (!hasMasterDoc && student.studentEmail) {
      const byEmail = await findMastersByEmail(student.studentEmail);
      if (byEmail.length > 0) {
        hasMasterDoc = true;
        docId = byEmail[0].id;
      }
    }

    const payload: Partial<MasterStudent> = hasMasterDoc
      ? { ...patch }
      : {
          name: student.name,
          nameEn: student.nameEn || extractEnglishNameFromEmail(student.studentEmail),
          studentEmail: student.studentEmail,
          grade: String(student.grade || ''),
          classNum: String(student.classNum || ''),
          studentNum: String(student.studentNum || ''),
          gender: student.gender === 'Female' ? 'Female' : 'Male',
          contact: student.contact || '',
          address: student.address || '',
          ...patch,
        };

    await updateMasterStudent(docId, payload, { source: 'admin-students', note: '엑셀 선택 항목 일괄 수정' });
  };

  const worker = async () => {
    while (cursor < updates.length) {
      const item = updates[cursor++];
      try {
        await runOne(item);
        updated++;
      } catch (err) {
        console.error('[bulkUpdateMasterStudentFields] failed:', item.student.studentEmail, err);
        failed.push({
          studentEmail: item.student.studentEmail,
          name: item.student.name,
          error: (err as Error)?.message || String(err),
        });
      } finally {
        done++;
        options.onProgress?.(done, total);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, updates.length) }, () => worker()));
  invalidateMasterStudentIndex();
  return { updated, failed };
};

// 7. 이메일 기반 단일 마스터 학생 조회
export const getMasterStudentByEmail = async (email: string): Promise<MasterStudent | null> => {
  if (!email) return null;
  const q = query(collection(getDb(), COLLECTION_NAME), where("studentEmail", "==", email.trim()));
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const firstDoc = snapshot.docs[0];
  return { studentId: firstDoc.id, ...firstDoc.data() } as MasterStudent;
};

/**
 * 8. 통합 마스터 학생 형제·자매 연결 함수
 * 선택된 학생들을 하나의 siblingGroupId로 묶고, 스쿨버스 DB(students)에도 실시간 동기화
 */
export const linkMasterStudentSiblings = async (studentIds: string[]): Promise<string> => {
  if (studentIds.length < 2) throw new Error('최소 2명 이상의 학생을 선택해야 합니다.');
  
  let targetGroupId: string | null = null;
  const masterSnaps = await Promise.all(
    studentIds.map(id => getDoc(doc(getDb(), COLLECTION_NAME, id)))
  );

  for (const snap of masterSnaps) {
    if (snap.exists() && snap.data()?.siblingGroupId) {
      targetGroupId = snap.data().siblingGroupId;
      break;
    }
  }

  if (!targetGroupId) {
    targetGroupId = `group_${Date.now()}`;
  }

  const batch = writeBatch(getDb());
  const studentEmails: string[] = [];
  const studentNames: { name: string; grade: string; classNum: string }[] = [];

  masterSnaps.forEach((snap, idx) => {
    if (snap.exists()) {
      batch.update(doc(getDb(), COLLECTION_NAME, studentIds[idx]), {
        siblingGroupId: targetGroupId,
        updatedAt: new Date().toISOString()
      });
      const data = snap.data();
      if (data.studentEmail) studentEmails.push(data.studentEmail.trim().toLowerCase());
      studentNames.push({
        name: data.name || '',
        grade: String(data.grade || ''),
        classNum: String(data.classNum || '')
      });
    }
  });
  await batch.commit();

  try {
    const kisbusDb = getKisbusDb();
    const busSnap = await getDocs(collection(kisbusDb, 'students'));
    const kisbusBatch = writeBatch(kisbusDb);
    let kisbusUpdateCount = 0;

    busSnap.forEach(d => {
      const bData = d.data();
      const bEmail = (bData.studentEmail || '').trim().toLowerCase();
      const bName = (bData.nameKo || bData.name || '').trim();
      const bGrade = String(bData.grade || '').trim();
      const bClass = String(bData.class || '').trim();

      const matchedByEmail = bEmail && studentEmails.includes(bEmail);
      const matchedByNameGrade = studentNames.some(sn => 
        sn.name === bName && sn.grade === bGrade && sn.classNum === bClass
      );

      if (matchedByEmail || matchedByNameGrade) {
        kisbusBatch.update(d.ref, { siblingGroupId: targetGroupId });
        kisbusUpdateCount++;
      }
    });

    if (kisbusUpdateCount > 0) {
      await kisbusBatch.commit();
    }
  } catch (err) {
    console.warn('스쿨버스 DB 형제자매 동기화 오류 (진행 지속):', err);
  }

  return targetGroupId;
};

/**
 * 9. 통합 마스터 학생 형제·자매 연결 해제 함수
 */
export const unlinkMasterStudentSibling = async (targetStudentId: string): Promise<void> => {
  const targetDoc = await getDoc(doc(getDb(), COLLECTION_NAME, targetStudentId));
  if (!targetDoc.exists()) return;
  const oldGroupId = targetDoc.data()?.siblingGroupId;
  const targetEmail = (targetDoc.data()?.studentEmail || '').trim().toLowerCase();
  const targetName = (targetDoc.data()?.name || '').trim();
  const targetGrade = String(targetDoc.data()?.grade || '').trim();
  const targetClass = String(targetDoc.data()?.classNum || '').trim();

  await updateDoc(doc(getDb(), COLLECTION_NAME, targetStudentId), {
    siblingGroupId: null,
    updatedAt: new Date().toISOString()
  });

  if (oldGroupId) {
    const qRemaining = query(collection(getDb(), COLLECTION_NAME), where("siblingGroupId", "==", oldGroupId));
    const snapRemaining = await getDocs(qRemaining);
    if (snapRemaining.size === 1) {
      await updateDoc(doc(getDb(), COLLECTION_NAME, snapRemaining.docs[0].id), {
        siblingGroupId: null,
        updatedAt: new Date().toISOString()
      });
    }
  }

  try {
    const kisbusDb = getKisbusDb();
    const busSnap = await getDocs(collection(kisbusDb, 'students'));
    const kisbusBatch = writeBatch(kisbusDb);
    let kisbusUpdateCount = 0;

    busSnap.forEach(d => {
      const bData = d.data();
      const bEmail = (bData.studentEmail || '').trim().toLowerCase();
      const bName = (bData.nameKo || bData.name || '').trim();
      const bGrade = String(bData.grade || '').trim();
      const bClass = String(bData.class || '').trim();

      if ((targetEmail && bEmail === targetEmail) || (bName === targetName && bGrade === targetGrade && bClass === targetClass)) {
        kisbusBatch.update(d.ref, { siblingGroupId: null });
        kisbusUpdateCount++;
      }
    });

    if (kisbusUpdateCount > 0) {
      await kisbusBatch.commit();
    }
  } catch (err) {
    console.warn('스쿨버스 DB 형제자매 해제 동기화 오류:', err);
  }
};

