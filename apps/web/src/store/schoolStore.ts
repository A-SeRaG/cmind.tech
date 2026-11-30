import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Group } from '@/types';
import { useDataStore } from '@/store/dataStore';
import { useAccountStore, type Account } from '@/store/accountStore';

/**
 * Schools and everything inside them:
 *   School ─┬─ Class (grade + section, homeroom teacher, room, capacity) ── students (account.groupId)
 *           ├─ Subject (code, linked CMind curriculum tracks)
 *           ├─ Teaching (class × subject → teacher, periods a week)   = the curriculum plan
 *           └─ people: school admins, teachers, students (account.schoolId)
 */

export type SchoolType = 'national' | 'language' | 'international' | 'private' | 'stem' | 'center';
export const SCHOOL_TYPES: SchoolType[] = ['national', 'language', 'international', 'private', 'stem', 'center'];

/** Grades a school can offer, in order. */
export const GRADES = ['KG1', 'KG2', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
export type Grade = typeof GRADES[number];

export interface School {
  id: string;
  name: string;
  nameAr: string;
  type: SchoolType;
  city: string;
  address: string;
  phone: string;
  email: string;
  principal: string;
  academicYear: string;          // e.g. "2026/2027"
  grades: Grade[];               // grades offered
  active: boolean;
  workDays?: Day[];              // school week, 0 = Sunday. Missing on older data: see schoolDays()
  bell?: BellPeriod[];           // default period times. Missing on older data: see schoolBell()
  createdAt: string;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  grade: Grade;
  section: string;               // "A", "B", "Blue"…
  homeroomTeacherId: string;     // '' when not set
  room: string;
  capacity: number;
}

export interface Subject {
  id: string;
  schoolId: string;
  name: string;
  nameAr: string;
  code: string;
  color: string;
  trackIds: string[];            // CMind curriculum tracks taught in this subject
}

export interface Teaching {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;             // '' = still needs a teacher
  periodsPerWeek: number;
}

/** 0 = Sunday … 6 = Saturday (Date.getDay()). */
export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const ALL_DAYS: Day[] = [0, 1, 2, 3, 4, 5, 6];
export interface BellPeriod { start: string; end: string } // "08:00"

/** One lesson in the weekly timetable. Times are local "HH:MM". */
export interface Session {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;             // '' = needs a teacher
  day: Day;
  start: string;
  end: string;
  room: string;
}

export const DEFAULT_WORK_DAYS: Day[] = [0, 1, 2, 3, 4]; // Sunday to Thursday, the Egyptian school week
export const DEFAULT_BELL: BellPeriod[] = [
  { start: '08:00', end: '08:45' }, { start: '08:50', end: '09:35' }, { start: '09:40', end: '10:25' },
  { start: '10:45', end: '11:30' }, { start: '11:35', end: '12:20' }, { start: '12:25', end: '13:10' },
  { start: '13:15', end: '14:00' },
];
export const schoolDays = (s?: Pick<School, 'workDays'>) => (s?.workDays?.length ? [...s.workDays].sort() as Day[] : DEFAULT_WORK_DAYS);
export const schoolBell = (s?: Pick<School, 'bell'>) => (s?.bell?.length ? s.bell : DEFAULT_BELL);

export const SUBJECT_COLORS = ['#0a7381', '#00b8c8', '#7c3aed', '#c41e8c', '#ea580c', '#16a34a', '#2563eb', '#ca8a04'];

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
export const className = (c: Pick<SchoolClass, 'grade' | 'section'>, gradeLabel: (g: Grade) => string) =>
  `${gradeLabel(c.grade)} ${c.section}`.trim();

interface SchoolState {
  schools: School[];
  classes: SchoolClass[];
  subjects: Subject[];
  teaching: Teaching[];
  sessions: Session[];

  addSession: (s: Omit<Session, 'id'>) => Session;
  updateSession: (id: string, patch: Partial<Omit<Session, 'id' | 'schoolId'>>) => void;
  removeSession: (id: string) => void;

  addSchool: (s: Omit<School, 'id' | 'createdAt'>) => School;
  updateSchool: (id: string, patch: Partial<Omit<School, 'id' | 'createdAt'>>) => void;
  /** Refuses (returns false) while accounts still belong to the school. */
  removeSchool: (id: string) => boolean;

  addClass: (c: Omit<SchoolClass, 'id'>) => SchoolClass;
  updateClass: (id: string, patch: Partial<Omit<SchoolClass, 'id' | 'schoolId'>>) => void;
  removeClass: (id: string) => void;

  addSubject: (s: Omit<Subject, 'id'>) => Subject;
  updateSubject: (id: string, patch: Partial<Omit<Subject, 'id' | 'schoolId'>>) => void;
  removeSubject: (id: string) => void;

  /** Set who teaches a subject to a class. One row per class × subject. */
  setTeaching: (t: Omit<Teaching, 'id'>) => void;
  removeTeaching: (id: string) => void;
}

export const useSchoolStore = create<SchoolState>()(
  persist(
    (set, get) => ({
      schools: [],
      classes: [],
      subjects: [],
      teaching: [],
      sessions: [],

      addSession: (data) => {
        const x: Session = { ...data, id: uid('ses') };
        set(s => ({ sessions: [...s.sessions, x] }));
        return x;
      },
      updateSession: (id, patch) => set(s => ({ sessions: s.sessions.map(x => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSession: (id) => set(s => ({ sessions: s.sessions.filter(x => x.id !== id) })),

      addSchool: (data) => {
        const school: School = { ...data, id: uid('sch'), createdAt: new Date().toISOString() };
        set(s => ({ schools: [...s.schools, school] }));
        return school;
      },
      updateSchool: (id, patch) => set(s => ({ schools: s.schools.map(x => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSchool: (id) => {
        if (useAccountStore.getState().accounts.some(a => a.schoolId === id)) return false;
        set(s => ({
          schools: s.schools.filter(x => x.id !== id),
          classes: s.classes.filter(x => x.schoolId !== id),
          subjects: s.subjects.filter(x => x.schoolId !== id),
          teaching: s.teaching.filter(x => x.schoolId !== id),
          sessions: s.sessions.filter(x => x.schoolId !== id),
        }));
        return true;
      },

      addClass: (data) => {
        const c: SchoolClass = { ...data, id: uid('cls') };
        set(s => ({ classes: [...s.classes, c] }));
        return c;
      },
      updateClass: (id, patch) => set(s => ({ classes: s.classes.map(x => (x.id === id ? { ...x, ...patch } : x)) })),
      removeClass: (id) => {
        set(s => ({
          classes: s.classes.filter(x => x.id !== id),
          teaching: s.teaching.filter(x => x.classId !== id),
          sessions: s.sessions.filter(x => x.classId !== id),
        }));
        // Students of a removed class stay in the school, without a class.
        const acc = useAccountStore.getState();
        acc.accounts.filter(a => a.groupId === id).forEach(a => { void acc.updateAccount(a.id, { groupId: '' }); });
      },

      addSubject: (data) => {
        const sub: Subject = { ...data, id: uid('sub') };
        set(s => ({ subjects: [...s.subjects, sub] }));
        return sub;
      },
      updateSubject: (id, patch) => set(s => ({ subjects: s.subjects.map(x => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSubject: (id) => set(s => ({
        subjects: s.subjects.filter(x => x.id !== id),
        teaching: s.teaching.filter(x => x.subjectId !== id),
        sessions: s.sessions.filter(x => x.subjectId !== id),
      })),

      setTeaching: (data) => {
        const existing = get().teaching.find(x => x.classId === data.classId && x.subjectId === data.subjectId);
        set(s => ({
          teaching: existing
            ? s.teaching.map(x => (x.id === existing.id ? { ...x, ...data } : x))
            : [...s.teaching, { ...data, id: uid('tch') }],
        }));
      },
      removeTeaching: (id) => set(s => ({ teaching: s.teaching.filter(x => x.id !== id) })),
    }),
    {
      name: 'cmind-schools-v1',
      // Older saved data has no sessions list.
      merge: (persisted, current) => ({ ...current, ...(persisted as object), sessions: (persisted as Partial<SchoolState>)?.sessions ?? [] }),
    }
  )
);

// ── Keep references valid when accounts change ──
// A removed teacher leaves the classes they taught "needing a teacher"; a teacher who moved
// to another school is taken off this school's classes.
function cleanTeacherLinks(accounts: Account[]) {
  const teacherSchool = new Map(accounts.filter(a => a.role === 'teacher').map(a => [a.id, a.schoolId]));
  const { classes, teaching, sessions } = useSchoolStore.getState();
  const okTeacher = (id: string, schoolId: string) => !id || teacherSchool.get(id) === schoolId;
  const badClass = classes.some(c => !okTeacher(c.homeroomTeacherId, c.schoolId));
  const badTeach = teaching.some(t => !okTeacher(t.teacherId, t.schoolId));
  const badSession = sessions.some(x => !okTeacher(x.teacherId, x.schoolId));
  if (!badClass && !badTeach && !badSession) return;
  useSchoolStore.setState({
    classes: classes.map(c => (okTeacher(c.homeroomTeacherId, c.schoolId) ? c : { ...c, homeroomTeacherId: '' })),
    teaching: teaching.map(t => (okTeacher(t.teacherId, t.schoolId) ? t : { ...t, teacherId: '' })),
    sessions: sessions.map(x => (okTeacher(x.teacherId, x.schoolId) ? x : { ...x, teacherId: '' })),
  });
}

// ── The rest of the app sees classes as "groups" (assignments, chat, profile) ──
export const GRADE_LABEL_EN = (g: Grade) => (g.startsWith('KG') ? `KG ${g.slice(2)}` : `Grade ${g}`);
function syncGroups() {
  const { classes } = useSchoolStore.getState();
  const accounts = useAccountStore.getState().accounts;
  const groups: Group[] = classes.map(c => ({
    id: c.id,
    name: className(c, GRADE_LABEL_EN),
    grade: c.grade,
    schoolId: c.schoolId,
    teacherId: c.homeroomTeacherId,
    memberCount: accounts.filter(a => a.role === 'student' && a.groupId === c.id).length,
  }));
  useDataStore.setState({ groups });
}

syncGroups();
cleanTeacherLinks(useAccountStore.getState().accounts);
useSchoolStore.subscribe(syncGroups);
useAccountStore.subscribe(s => { cleanTeacherLinks(s.accounts); syncGroups(); });

// ── Helpers used by pages ──

/** Classes a user may see: all (CMind), their school (school admin), the ones they teach (teacher), their own (student). */
export function visibleClassIds(user: { id: string; role: string; schoolId: string; groupId?: string } | null): Set<string> | 'all' {
  if (!user) return new Set();
  const { classes, teaching } = useSchoolStore.getState();
  if (user.role === 'admin') return 'all';
  if (user.role === 'school_admin') return new Set(classes.filter(c => c.schoolId === user.schoolId).map(c => c.id));
  if (user.role === 'teacher') {
    return new Set([
      ...classes.filter(c => c.homeroomTeacherId === user.id).map(c => c.id),
      ...teaching.filter(t => t.teacherId === user.id).map(t => t.classId),
      ...useSchoolStore.getState().sessions.filter(x => x.teacherId === user.id).map(x => x.classId),
    ]);
  }
  return new Set(user.groupId ? [user.groupId] : []);
}

/** Track ids planned for a student's class, or null when the class has no plan yet (then all tracks show). */
export function plannedTrackIds(classId: string | undefined): Set<string> | null {
  if (!classId) return null;
  const { teaching, subjects } = useSchoolStore.getState();
  const subjectIds = new Set(teaching.filter(t => t.classId === classId).map(t => t.subjectId));
  const ids = subjects.filter(s => subjectIds.has(s.id)).flatMap(s => s.trackIds);
  return ids.length ? new Set(ids) : null;
}
