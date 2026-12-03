import type { User, UserRole } from '@/types';

/**
 * Who can do what. One list, used by the menu, the route guards, the school pages
 * and the "Roles & permissions" table, so they can never disagree.
 * The database (supabase/) enforces the same rules with RLS once login moves to the server.
 */
export type Permission =
  | 'schools.create' | 'schools.delete'          // add or remove whole schools
  | 'school.edit'                                // school profile and academic year
  | 'school.staff'                               // school admins of a school
  | 'school.classes' | 'school.subjects'         // structure of a school
  | 'school.teachers' | 'school.students'        // people of a school
  | 'school.curriculum'                          // which subject, track and teacher each class gets
  | 'school.view'                                // read the school pages
  | 'accounts.all'                               // every account in every school
  | 'curriculum.content'                         // edit CMind tracks, lessons, milestones
  | 'points.manage'                              // points rules and adjustments
  | 'email.builder'                              // HR emails
  | 'news.publish'
  | 'assignments.create' | 'assignments.grade'
  | 'classes.view'                               // see class rosters
  | 'schedule.manage'                            // build the weekly timetable
  | 'payroll.manage'                             // set teacher pay
  | 'finance.manage'                             // company books
  | 'data.backup'                                // download and restore the whole database
  | 'tasks.assign' | 'tasks.do'                  // to-dos for students
  | 'learn';                                     // take lessons, earn points

export const ALL_PERMISSIONS: Permission[] = [
  'schools.create', 'schools.delete', 'school.edit', 'school.staff', 'school.classes', 'school.subjects',
  'school.teachers', 'school.students', 'school.curriculum', 'school.view', 'accounts.all',
  'curriculum.content', 'points.manage', 'email.builder', 'news.publish',
  'assignments.create', 'assignments.grade', 'classes.view', 'schedule.manage', 'payroll.manage', 'finance.manage', 'data.backup',
  'tasks.assign', 'tasks.do', 'learn',
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: ALL_PERMISSIONS.filter(p => p !== 'learn' && p !== 'tasks.do' && p !== 'tasks.assign'),
  school_admin: [
    'school.edit', 'school.classes', 'school.subjects', 'school.teachers', 'school.students',
    'school.curriculum', 'school.view', 'classes.view', 'schedule.manage',
  ],
  teacher: ['assignments.create', 'assignments.grade', 'classes.view', 'tasks.assign'],
  student: ['learn', 'tasks.do'],
};

/** Where each role's power reaches. */
export const ROLE_SCOPE: Record<UserRole, 'all' | 'school' | 'classes' | 'self'> = {
  admin: 'all', school_admin: 'school', teacher: 'classes', student: 'self',
};

export const ROLE_ORDER: UserRole[] = ['admin', 'school_admin', 'teacher', 'student'];

export const can = (user: Pick<User, 'role'> | null | undefined, p: Permission) =>
  !!user && ROLE_PERMISSIONS[user.role].includes(p);

/** Can this user use permission p inside this particular school? */
export const canInSchool = (user: Pick<User, 'role' | 'schoolId'> | null | undefined, p: Permission, schoolId: string) =>
  !!user && can(user, p) && (ROLE_SCOPE[user.role] === 'all' || user.schoolId === schoolId);

export const CMIND_HQ = 'cmind';
