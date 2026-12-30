import { HoldButton } from '@/components/ui/hold-button';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore, type Account, type AccountInput } from '@/store/accountStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { useLanguageStore } from '@/store/languageStore';
import {
  useSchoolStore, GRADES, SUBJECT_COLORS, type Grade, type SchoolClass, type Subject,
} from '@/store/schoolStore';
import { can, canInSchool, ROLE_ORDER, ROLE_PERMISSIONS, ROLE_SCOPE, ALL_PERMISSIONS, type Permission } from '@/lib/permissions';
import { generatePassword } from '@/lib/password';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { SchoolForm } from '@/components/schools/SchoolForm';
import { ScheduleTab } from '@/components/schedule/ScheduleTab';
import { PayForm } from '@/components/accounts/PayForm';
import { usePayStore, monthlyPay } from '@/store/payStore';
import { workDaysInMonth } from '@/lib/schedule';
import { useMoney } from '@/lib/scheduleLabels';
import { AccountForm, type ManagedRole } from '@/components/accounts/AccountForm';
import { IssuedLoginDialog, type Issued } from '@/components/accounts/IssuedLogin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ArrowLeft, ArrowRight, Edit, Trash2, Plus, Upload, CheckCircle2, Circle, Layers, BookOpen,
  GraduationCap, User, ShieldCheck, Check, Minus, MapPin, Phone, Mail,
} from 'lucide-react';

/** Ask once before deleting anything. */
function useConfirm() {
  const { t } = useTranslation();
  const [state, setState] = useState<{ title: string; text: string; run: () => void } | null>(null);
  const dialog = (
    <AlertDialog open={!!state} onOpenChange={o => !o && setState(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{state?.title}</AlertDialogTitle>
          <AlertDialogDescription>{state?.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <HoldButton onConfirm={() => { state?.run(); setState(null); }}>{t('accounts.remove')}</HoldButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return [dialog, (title: string, text: string, run: () => void) => setState({ title, text, run })] as const;
}

function Empty({ text, action }: { text: string; action?: React.ReactNode }) {
  return <div className="py-10 text-center text-muted-foreground space-y-3"><p>{text}</p>{action}</div>;
}

export function SchoolDetail() {
  const { t } = useTranslation();
  const { schoolId = '' } = useParams();
  const navigate = useNavigate();
  const { isRTL } = useLanguageStore();
  const user = useAuthStore(s => s.user);
  const { schools, classes, subjects, teaching, sessions, updateSchool, removeSchool } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const [editing, setEditing] = useState(false);
  const [confirmDialog, confirm] = useConfirm();
  const [tab, setTab] = useState('overview');

  const school = schools.find(s => s.id === schoolId);
  // A school admin may only open their own school.
  if (user?.role === 'school_admin' && user.schoolId !== schoolId) return <Navigate to={`/schools/${user.schoolId}`} replace />;
  if (!school) {
    return <Empty text={t('school.notFound')} action={user?.role === 'admin' ? <Button asChild variant="outline"><Link to="/schools">{t('school.title')}</Link></Button> : undefined} />;
  }

  const may = (p: Permission) => canInSchool(user, p, school.id);
  const people = (role: string) => accounts.filter(a => a.schoolId === school.id && a.role === role);
  const myClasses = classes.filter(c => c.schoolId === school.id);
  const mySubjects = subjects.filter(s => s.schoolId === school.id);
  const myTeaching = teaching.filter(x => x.schoolId === school.id);
  const Back = isRTL ? ArrowRight : ArrowLeft;

  const steps = [
    { done: myClasses.length > 0, label: t('school.setup.classes'), tab: 'classes' },
    { done: mySubjects.length > 0, label: t('school.setup.subjects'), tab: 'subjects' },
    { done: people('teacher').length > 0, label: t('school.setup.teachers'), tab: 'teachers' },
    { done: people('student').length > 0, label: t('school.setup.students'), tab: 'students' },
    { done: myTeaching.some(x => x.teacherId), label: t('school.setup.plan'), tab: 'curriculum' },
    { done: sessions.some(x => x.schoolId === school.id), label: t('school.setup.schedule'), tab: 'schedule' },
  ];
  return (
    <div className="space-y-6">
      {user?.role === 'admin' && (
        <Link to="/schools" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <Back className="w-4 h-4" />{t('school.title')}
        </Link>
      )}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-bold">{school.name}</h1>
            <Badge variant={school.active ? 'secondary' : 'outline'}>{school.active ? t('school.active') : t('school.inactive')}</Badge>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
            {school.nameAr && <span dir="rtl">{school.nameAr}</span>}
            <span>{t(`school.types.${school.type}`)}</span>
            <span>{t('school.f.academicYear')}: <span dir="ltr">{school.academicYear}</span></span>
            {school.city && <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{school.city}</span>}
            {school.phone && <span className="flex items-center gap-1" dir="ltr"><Phone className="w-4 h-4" />{school.phone}</span>}
            {school.email && <span className="flex items-center gap-1" dir="ltr"><Mail className="w-4 h-4" />{school.email}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          {may('school.edit') && <Button variant="outline" onClick={() => setEditing(true)}><Edit className="w-4 h-4 me-2" />{t('school.edit')}</Button>}
          {can(user, 'schools.delete') && (
            <Button variant="outline" className="text-red-600" onClick={() => {
              const n = accounts.filter(a => a.schoolId === school.id).length;
              if (n) { toast.error(t('school.cantDelete', { n })); return; }
              confirm(t('school.deleteTitle', { name: school.name }), t('school.deleteText'), () => {
                if (removeSchool(school.id)) { toast.success(t('school.deleted')); navigate('/schools'); }
              });
            }}><Trash2 className="w-4 h-4 me-2" />{t('school.delete')}</Button>
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto justify-start">
          <TabsTrigger value="overview">{t('school.tabs.overview')}</TabsTrigger>
          <TabsTrigger value="classes">{t('school.tabs.classes')} ({myClasses.length})</TabsTrigger>
          <TabsTrigger value="subjects">{t('school.tabs.subjects')} ({mySubjects.length})</TabsTrigger>
          <TabsTrigger value="teachers">{t('school.tabs.teachers')} ({people('teacher').length})</TabsTrigger>
          <TabsTrigger value="students">{t('school.tabs.students')} ({people('student').length})</TabsTrigger>
          <TabsTrigger value="curriculum">{t('school.tabs.curriculum')}</TabsTrigger>
          <TabsTrigger value="schedule">{t('sched.title')}</TabsTrigger>
          {may('school.staff') && <TabsTrigger value="staff">{t('school.tabs.staff')} ({people('school_admin').length})</TabsTrigger>}
          <TabsTrigger value="roles">{t('school.tabs.roles')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6 mt-6">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {[
              { Icon: Layers, n: myClasses.length, label: t('school.tabs.classes') },
              { Icon: BookOpen, n: mySubjects.length, label: t('school.tabs.subjects') },
              { Icon: GraduationCap, n: people('teacher').length, label: t('school.tabs.teachers') },
              { Icon: User, n: people('student').length, label: t('school.tabs.students') },
            ].map(({ Icon, n, label }) => (
              <Card key={label}><CardContent className="p-5 flex items-center justify-between">
                <div><p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-bold mt-1">{n}</p></div>
                <div className="p-3 rounded-lg bg-primary/10"><Icon className="w-6 h-6 text-primary" /></div>
              </CardContent></Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t('school.setup.title')}</CardTitle>
              <CardDescription>{t('school.setup.text', { done: steps.filter(s => s.done).length, total: steps.length })}</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-2">
                {steps.map((s, i) => (
                  <li key={s.tab}>
                    <button type="button" onClick={() => setTab(s.tab)} className="w-full flex items-center gap-3 rounded-lg border px-4 py-3 text-start hover:bg-accent">
                      {s.done ? <CheckCircle2 className="w-5 h-5 text-primary shrink-0" /> : <Circle className="w-5 h-5 text-muted-foreground shrink-0" />}
                      <span className="text-muted-foreground tabular-nums">{i + 1}.</span>
                      <span className={s.done ? 'text-muted-foreground line-through' : 'font-medium'}>{s.label}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="classes" className="mt-6"><ClassesTab schoolId={school.id} grades={school.grades} canEdit={may('school.classes')} confirm={confirm} /></TabsContent>
        <TabsContent value="subjects" className="mt-6"><SubjectsTab schoolId={school.id} canEdit={may('school.subjects')} confirm={confirm} /></TabsContent>
        <TabsContent value="teachers" className="mt-6"><PeopleTab schoolId={school.id} role="teacher" canEdit={may('school.teachers')} confirm={confirm} /></TabsContent>
        <TabsContent value="students" className="mt-6"><PeopleTab schoolId={school.id} role="student" canEdit={may('school.students')} confirm={confirm} /></TabsContent>
        <TabsContent value="curriculum" className="mt-6"><CurriculumTab schoolId={school.id} canEdit={may('school.curriculum')} /></TabsContent>
        <TabsContent value="schedule" className="mt-6"><ScheduleTab schoolId={school.id} canEdit={may('schedule.manage')} /></TabsContent>
        {may('school.staff') && <TabsContent value="staff" className="mt-6"><PeopleTab schoolId={school.id} role="school_admin" canEdit confirm={confirm} /></TabsContent>}
        <TabsContent value="roles" className="mt-6"><RolesTab /></TabsContent>
      </Tabs>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-2xl">
          {editing && <SchoolForm school={school} onCancel={() => setEditing(false)} onSave={v => { updateSchool(school.id, v); setEditing(false); toast.success(t('accounts.saved')); }} />}
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}

type ConfirmFn = (title: string, text: string, run: () => void) => void;

// ───────────────────────── Classes ─────────────────────────
function ClassesTab({ schoolId, grades, canEdit, confirm }: { schoolId: string; grades: Grade[]; canEdit: boolean; confirm: ConfirmFn }) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const { classes, addClass, updateClass, removeClass } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const [editing, setEditing] = useState<SchoolClass | 'new' | null>(null);
  const list = sortByGrade(classes.filter(c => c.schoolId === schoolId));
  const teachers = accounts.filter(a => a.schoolId === schoolId && a.role === 'teacher');
  const students = (id: string) => accounts.filter(a => a.role === 'student' && a.groupId === id).length;
  const name = (id: string) => accounts.find(a => a.id === id)?.name;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div><CardTitle>{t('school.tabs.classes')}</CardTitle><CardDescription>{t('school.classesText')}</CardDescription></div>
        {canEdit && <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 me-2" />{t('school.addClass')}</Button>}
      </CardHeader>
      <CardContent>
        {list.length === 0 ? <Empty text={t('school.noClasses')} /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('school.class')}</TableHead><TableHead>{t('school.homeroom')}</TableHead>
              <TableHead>{t('school.room')}</TableHead><TableHead>{t('school.tabs.students')}</TableHead>
              {canEdit && <TableHead className="text-end">{t('common.actions')}</TableHead>}
            </TableRow></TableHeader>
            <TableBody>
              {list.map(c => {
                const n = students(c.id);
                const full = c.capacity > 0 && n > c.capacity;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{gradeLabel(c.grade)} {c.section}</TableCell>
                    <TableCell>{name(c.homeroomTeacherId) ?? <span className="text-muted-foreground">-</span>}</TableCell>
                    <TableCell>{c.room || '-'}</TableCell>
                    <TableCell><span className={full ? 'text-red-600 font-semibold' : ''}>{n}{c.capacity ? ` / ${c.capacity}` : ''}</span></TableCell>
                    {canEdit && (
                      <TableCell className="text-end">
                        <Button variant="ghost" size="icon" aria-label={`${t('common.edit')} ${gradeLabel(c.grade)} ${c.section}`} onClick={() => setEditing(c)}><Edit className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" className="text-red-500" aria-label={`${t('common.delete')} ${gradeLabel(c.grade)} ${c.section}`}
                          onClick={() => confirm(t('school.removeClass', { name: `${gradeLabel(c.grade)} ${c.section}` }), t('school.removeClassText', { n }), () => removeClass(c.id))}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <Dialog open={editing !== null} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          {editing !== null && (
            <ClassForm value={editing === 'new' ? null : editing} grades={grades.length ? grades : [...GRADES]} teachers={teachers}
              onCancel={() => setEditing(null)}
              onSave={(v, sections) => {
                if (editing === 'new') {
                  const existing = new Set(classes.filter(c => c.schoolId === schoolId && c.grade === v.grade).map(c => c.section.toLowerCase()));
                  const fresh = sections.filter(s => !existing.has(s.toLowerCase()));
                  fresh.forEach(section => addClass({ ...v, section, schoolId }));
                  toast.success(t('school.classesAdded', { count: fresh.length }));
                } else {
                  updateClass(editing.id, { ...v, section: sections[0] ?? editing.section });
                  toast.success(t('accounts.saved'));
                }
                setEditing(null);
              }} />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function ClassForm({ value, grades, teachers, onSave, onCancel }: {
  value: SchoolClass | null; grades: Grade[]; teachers: Account[];
  onSave: (v: Omit<SchoolClass, 'id' | 'schoolId' | 'section'>, sections: string[]) => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const [grade, setGrade] = useState<Grade>(value?.grade ?? grades[0]);
  const [sections, setSections] = useState(value?.section ?? 'A');
  const [homeroom, setHomeroom] = useState(value?.homeroomTeacherId ?? '');
  const [room, setRoom] = useState(value?.room ?? '');
  const [capacity, setCapacity] = useState(String(value?.capacity ?? 30));
  const [error, setError] = useState('');
  const list = (value ? [sections.trim()] : sections.split(/[,،\s]+/)).map(s => s.trim()).filter(Boolean);

  return (
    <form noValidate onSubmit={e => {
      e.preventDefault();
      if (!list.length) { setError(t('school.errSection')); return; }
      onSave({ grade, homeroomTeacherId: homeroom, room: room.trim(), capacity: Math.max(0, Number(capacity) || 0) }, [...new Set(list)]);
    }}>
      <DialogHeader>
        <DialogTitle>{value ? t('school.editClass') : t('school.addClass')}</DialogTitle>
        <DialogDescription>{value ? '' : t('school.addClassText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cf-grade">{t('school.gradeField')}</Label>
          <NativeSelect id="cf-grade" value={grade} onChange={e => setGrade(e.target.value as Grade)}>
            {grades.map(g => <option key={g} value={g}>{gradeLabel(g)}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-sections">{value ? t('school.section') : t('school.sections')}</Label>
          <Input id="cf-sections" value={sections} onChange={e => setSections(e.target.value)} autoComplete="off"
            aria-invalid={!!error} aria-describedby={error ? 'cf-err' : undefined} />
          {error && <p id="cf-err" role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-home">{t('school.homeroom')}</Label>
          <NativeSelect id="cf-home" value={homeroom} onChange={e => setHomeroom(e.target.value)}>
            <option value="">{t('school.none')}</option>
            {teachers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-room">{t('school.room')}</Label>
          <Input id="cf-room" value={room} onChange={e => setRoom(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-cap">{t('school.capacity')}</Label>
          <Input id="cf-cap" type="number" min={0} inputMode="numeric" value={capacity} onChange={e => setCapacity(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{value ? t('common.save') : t('school.createN', { count: list.length })}</Button>
      </DialogFooter>
    </form>
  );
}

// ───────────────────────── Subjects ─────────────────────────
function SubjectsTab({ schoolId, canEdit, confirm }: { schoolId: string; canEdit: boolean; confirm: ConfirmFn }) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { subjects, teaching, addSubject, updateSubject, removeSubject } = useSchoolStore();
  const tracks = useGamificationStore(s => s.tracks);
  const [editing, setEditing] = useState<Subject | 'new' | null>(null);
  const list = subjects.filter(s => s.schoolId === schoolId);
  const trackName = (id: string) => { const tr = tracks.find(x => x.id === id); return tr ? (language === 'ar' ? tr.nameAr : tr.name) : null; };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div><CardTitle>{t('school.tabs.subjects')}</CardTitle><CardDescription>{t('school.subjectsText')}</CardDescription></div>
        {canEdit && <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 me-2" />{t('school.addSubject')}</Button>}
      </CardHeader>
      <CardContent>
        {list.length === 0 ? <Empty text={t('school.noSubjects')} /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('school.subject')}</TableHead><TableHead>{t('school.code')}</TableHead>
              <TableHead>{t('school.tracks')}</TableHead><TableHead>{t('school.tabs.classes')}</TableHead>
              {canEdit && <TableHead className="text-end">{t('common.actions')}</TableHead>}
            </TableRow></TableHeader>
            <TableBody>
              {list.map(s => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ background: s.color }} aria-hidden="true" />
                      <span className="font-medium">{language === 'ar' && s.nameAr ? s.nameAr : s.name}</span>
                    </div>
                  </TableCell>
                  <TableCell dir="ltr" className="font-mono text-sm">{s.code || '-'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.trackIds.map(id => trackName(id)).filter(Boolean).map(n => <Badge key={n} variant="secondary">{n}</Badge>)}
                      {!s.trackIds.length && <span className="text-muted-foreground">-</span>}
                    </div>
                  </TableCell>
                  <TableCell>{teaching.filter(x => x.subjectId === s.id).length}</TableCell>
                  {canEdit && (
                    <TableCell className="text-end whitespace-nowrap">
                      <Button variant="ghost" size="icon" aria-label={`${t('common.edit')} ${s.name}`} onClick={() => setEditing(s)}><Edit className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-red-500" aria-label={`${t('common.delete')} ${s.name}`}
                        onClick={() => confirm(t('school.removeSubject', { name: s.name }), t('school.removeSubjectText'), () => removeSubject(s.id))}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <Dialog open={editing !== null} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          {editing !== null && (
            <SubjectForm value={editing === 'new' ? null : editing} nextColor={SUBJECT_COLORS[list.length % SUBJECT_COLORS.length]}
              onCancel={() => setEditing(null)}
              onSave={v => {
                if (editing === 'new') addSubject({ ...v, schoolId }); else updateSubject(editing.id, v);
                toast.success(t('accounts.saved'));
                setEditing(null);
              }} />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SubjectForm({ value, nextColor, onSave, onCancel }: {
  value: Subject | null; nextColor: string; onSave: (v: Omit<Subject, 'id' | 'schoolId'>) => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const tracks = useGamificationStore(s => s.tracks);
  const [v, setV] = useState<Omit<Subject, 'id' | 'schoolId'>>(value ?? { name: '', nameAr: '', code: '', color: nextColor, trackIds: [] });
  const [error, setError] = useState('');
  const toggle = (id: string) => setV(p => ({ ...p, trackIds: p.trackIds.includes(id) ? p.trackIds.filter(x => x !== id) : [...p.trackIds, id] }));

  return (
    <form noValidate onSubmit={e => {
      e.preventDefault();
      if (!v.name.trim()) { setError(t('school.errName')); document.getElementById('sbf-name')?.focus(); return; }
      onSave({ ...v, name: v.name.trim(), nameAr: v.nameAr.trim(), code: v.code.trim().toUpperCase() });
    }}>
      <DialogHeader>
        <DialogTitle>{value ? t('school.editSubject') : t('school.addSubject')}</DialogTitle>
        <DialogDescription>{t('school.subjectFormText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sbf-name">{t('school.f.name')}</Label>
          <Input id="sbf-name" value={v.name} onChange={e => setV({ ...v, name: e.target.value })} autoComplete="off"
            aria-invalid={!!error} aria-describedby={error ? 'sbf-err' : undefined} />
          {error && <p id="sbf-err" role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sbf-ar">{t('school.f.nameAr')}</Label>
          <Input id="sbf-ar" dir="rtl" value={v.nameAr} onChange={e => setV({ ...v, nameAr: e.target.value })} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sbf-code">{t('school.code')}</Label>
          <Input id="sbf-code" dir="ltr" placeholder="ROB-5" value={v.code} onChange={e => setV({ ...v, code: e.target.value })} autoComplete="off" />
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium mb-1.5">{t('school.color')}</legend>
          <div className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map(c => (
              <button key={c} type="button" aria-label={c} aria-pressed={v.color === c} onClick={() => setV({ ...v, color: c })}
                className={`w-7 h-7 rounded-full border-2 ${v.color === c ? 'border-foreground' : 'border-transparent'}`} style={{ background: c }} />
            ))}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2 space-y-2">
          <legend className="text-sm font-medium">{t('school.tracks')}</legend>
          <p className="text-xs text-muted-foreground">{t('school.tracksHint')}</p>
          <div className="grid gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto">
            {tracks.map(tr => (
              <label key={tr.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm cursor-pointer hover:bg-accent">
                <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={v.trackIds.includes(tr.id)} onChange={() => toggle(tr.id)} />
                <span aria-hidden="true">{tr.icon}</span>{language === 'ar' ? tr.nameAr : tr.name}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{value ? t('common.save') : t('common.create')}</Button>
      </DialogFooter>
    </form>
  );
}

// ───────────────────────── Teachers / Students / School admins ─────────────────────────
function PeopleTab({ schoolId, role, canEdit, confirm }: { schoolId: string; role: ManagedRole; canEdit: boolean; confirm: ConfirmFn }) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const gradeLabel = useGradeLabel();
  const { accounts, removeAccount, updateAccount } = useAccountStore();
  const { classes, subjects, teaching } = useSchoolStore();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [issued, setIssued] = useState<Issued[] | null>(null);
  const [classFilter, setClassFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [paying, setPaying] = useState<Account | null>(null);
  const me = useAuthStore(s => s.user);
  const showPay = role === 'teacher' && can(me, 'payroll.manage');
  const pay = usePayStore(s => s.pay);
  const allSessions = useSchoolStore(s => s.sessions);
  const money = useMoney();
  const now = new Date();
  const payOf = (id: string) => monthlyPay(pay[id], workDaysInMonth(allSessions.filter(x => x.teacherId === id), now.getFullYear(), now.getMonth()));

  const schoolClasses = sortByGrade(classes.filter(c => c.schoolId === schoolId));
  const label = (id?: string) => { const c = classes.find(x => x.id === id); return c ? `${gradeLabel(c.grade)} ${c.section}` : null; };
  const q = query.trim().toLowerCase();
  const list = accounts
    .filter(a => a.schoolId === schoolId && a.role === role)
    .filter(a => !q || a.name.toLowerCase().includes(q) || a.email.includes(q))
    .filter(a => role !== 'student' || classFilter === 'all' || (classFilter === 'none' ? !a.groupId : a.groupId === classFilter))
    .sort((a, b) => a.name.localeCompare(b.name));

  const teaches = (id: string) => {
    const rows = teaching.filter(x => x.teacherId === id);
    const subj = [...new Set(rows.map(x => subjects.find(s => s.id === x.subjectId)).filter(Boolean).map(s => (language === 'ar' && s!.nameAr) || s!.name))];
    return { subj, classes: new Set(rows.map(x => x.classId)).size, periods: rows.reduce((n, x) => n + x.periodsPerWeek, 0) };
  };
  const titles: Record<ManagedRole, string> = { teacher: t('school.tabs.teachers'), student: t('school.tabs.students'), school_admin: t('school.tabs.staff') };
  const texts: Record<ManagedRole, string> = { teacher: t('school.teachersText'), student: t('school.studentsText'), school_admin: t('school.staffText') };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 space-y-0">
        <div><CardTitle>{titles[role]}</CardTitle><CardDescription>{texts[role]}</CardDescription></div>
        {canEdit && (
          <div className="flex gap-2 flex-wrap">
            {role === 'student' && <Button variant="outline" onClick={() => setImporting(true)}><Upload className="w-4 h-4 me-2" />{t('school.import')}</Button>}
            <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 me-2" />{t(`school.add_${role}`)}</Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <Input className="sm:max-w-xs" placeholder={t('common.search')} aria-label={t('common.search')} value={query} onChange={e => setQuery(e.target.value)} />
          {role === 'student' && (
            <NativeSelect className="sm:w-56" aria-label={t('school.class')} value={classFilter} onChange={e => setClassFilter(e.target.value)}>
              <option value="all">{t('school.allClasses')}</option>
              <option value="none">{t('school.noClassYet')}</option>
              {schoolClasses.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
            </NativeSelect>
          )}
        </div>
        {list.length === 0 ? <Empty text={t(`school.no_${role}`)} /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('users.name')}</TableHead><TableHead>{t('common.email')}</TableHead>
              {role === 'student' && <TableHead>{t('school.class')}</TableHead>}
              {role === 'teacher' && <><TableHead>{t('school.tabs.subjects')}</TableHead><TableHead>{t('school.load')}</TableHead></>}
              {showPay && <TableHead>{t('pay.thisMonth')}</TableHead>}
              {canEdit && <TableHead className="text-end">{t('common.actions')}</TableHead>}
            </TableRow></TableHeader>
            <TableBody>
              {list.map(a => {
                const info = role === 'teacher' ? teaches(a.id) : null;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell dir="ltr" className="text-sm">{a.email}</TableCell>
                    {role === 'student' && (
                      <TableCell>
                        {canEdit ? (
                          <NativeSelect className="h-9 w-40" aria-label={`${t('school.class')}: ${a.name}`} value={a.groupId ?? ''}
                            onChange={e => { void updateAccount(a.id, { groupId: e.target.value }); }}>
                            <option value="">{t('school.noClassYet')}</option>
                            {schoolClasses.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
                          </NativeSelect>
                        ) : (label(a.groupId) ?? '-')}
                      </TableCell>
                    )}
                    {info && (
                      <>
                        <TableCell><div className="flex flex-wrap gap-1">{info.subj.length ? info.subj.map(s => <Badge key={s} variant="secondary">{s}</Badge>) : <span className="text-muted-foreground">-</span>}</div></TableCell>
                        <TableCell className="text-sm whitespace-nowrap">{t('school.loadText', { classes: info.classes, periods: info.periods })}</TableCell>
                      </>
                    )}
                    {showPay && (
                      <TableCell>
                        <button type="button" className="text-sm font-medium underline-offset-4 hover:underline text-start" onClick={() => setPaying(a)}
                          aria-label={`${t('pay.edit')}: ${a.name}`}>
                          {pay[a.id] ? money(payOf(a.id).total) : <span className="text-muted-foreground">{t('pay.notSet')}</span>}
                        </button>
                      </TableCell>
                    )}
                    {canEdit && (
                      <TableCell className="text-end whitespace-nowrap">
                        <Button variant="ghost" size="icon" aria-label={`${t('common.edit')} ${a.name}`} onClick={() => setEditing(a)}><Edit className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" className="text-red-500" aria-label={`${t('common.delete')} ${a.name}`}
                          onClick={() => confirm(t('accounts.removeTitle', { name: a.name }), t('accounts.removeText'), () => { removeAccount(a.id); toast.success(t('accounts.removed', { name: a.name })); })}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          {editing !== null && (
            <AccountForm account={editing === 'new' ? null : editing} roles={[role]} schoolId={schoolId}
              defaultClassId={classFilter !== 'all' && classFilter !== 'none' ? classFilter : undefined}
              onCancel={() => setEditing(null)} onDone={d => { setEditing(null); if (d) setIssued([d]); }} />
          )}
        </DialogContent>
      </Dialog>
      {role === 'student' && (
        <Dialog open={importing} onOpenChange={setImporting}>
          <DialogContent className="max-w-2xl">
            {importing && <ImportStudents schoolId={schoolId} onCancel={() => setImporting(false)} onDone={d => { setImporting(false); setIssued(d); }} />}
          </DialogContent>
        </Dialog>
      )}
      <IssuedLoginDialog issued={issued} onClose={() => setIssued(null)} />
      {showPay && (
        <Dialog open={!!paying} onOpenChange={o => !o && setPaying(null)}>
          <DialogContent className="max-w-lg">
            {paying && <PayForm teacherId={paying.id} name={paying.name} onDone={() => { setPaying(null); }} />}
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}

/** Paste a class list ("Name, email" per line, from Excel or Google Sheets) and create every account at once. */
function ImportStudents({ schoolId, onDone, onCancel }: { schoolId: string; onDone: (d: Issued[]) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const { emailTaken, addMany } = useAccountStore();
  const classes = sortByGrade(useSchoolStore(s => s.classes).filter(c => c.schoolId === schoolId));
  const [text, setText] = useState('');
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const seen = new Set<string>();
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((line, i) => {
      const [name = '', email = ''] = line.split(/\t|,|;|،/).map(x => x.trim());
      const e = email.toLowerCase();
      let problem = '';
      if (!name) problem = t('accounts.errName');
      else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) problem = t('accounts.errEmail');
      else if (emailTaken(e) || seen.has(e)) problem = t('accounts.errTaken');
      seen.add(e);
      return { line: i + 1, name, email: e, problem };
    });
  }, [text, emailTaken, t]);
  const good = rows.filter(r => !r.problem);
  const bad = rows.filter(r => r.problem);

  return (
    <div>
      <DialogHeader>
        <DialogTitle>{t('school.import')}</DialogTitle>
        <DialogDescription>{t('school.importText')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-1.5">
          <Label htmlFor="imp-text">{t('school.importLabel')}</Label>
          <Textarea id="imp-text" rows={8} dir="ltr" className="font-mono text-sm" value={text} onChange={e => setText(e.target.value)}
            placeholder={'Mona Ali, mona.ali@school.edu.eg\nYoussef Hany, youssef.h@school.edu.eg'} />
        </div>
        <div className="space-y-1.5 max-w-xs">
          <Label htmlFor="imp-class">{t('school.importClass')}</Label>
          <NativeSelect id="imp-class" value={classId} onChange={e => setClassId(e.target.value)}>
            <option value="">{t('school.noClassYet')}</option>
            {classes.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
          </NativeSelect>
        </div>
        {rows.length > 0 && (
          <div className="text-sm space-y-1" role="status">
            <p><strong>{good.length}</strong> {t('school.importReady')}</p>
            {bad.length > 0 && (
              <ul className="text-red-600 space-y-0.5 max-h-32 overflow-y-auto">
                {bad.map(r => <li key={r.line}>{t('school.importLine', { n: r.line })}: {r.problem}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button disabled={!good.length || busy} onClick={async () => {
          setBusy(true);
          try {
            const inputs: (AccountInput & { password: string })[] = good.map(r => ({
              name: r.name, email: r.email, role: 'student', schoolId, groupId: classId, password: generatePassword(),
            }));
            const made = new Set((await addMany(inputs)).map(u => u.email));
            const ok = inputs.filter(i => made.has(i.email.trim().toLowerCase()));
            if (ok.length) toast.success(t('school.imported', { count: ok.length }));
            if (ok.length < inputs.length) toast.error(t('logins.someFailed', { count: inputs.length - ok.length }));
            onDone(ok.map(i => ({ name: i.name, email: i.email, role: 'student', password: i.password })));
          } catch (e) {
            const msg = e instanceof Error ? e.message : '';
            toast.error(msg === 'connect' ? t('logins.needDb') : `${t('accounts.saveFailed')}${msg ? ` (${msg})` : ''}`);
          } finally { setBusy(false); }
        }}>{busy ? t('common.loading') : t('school.createN', { count: good.length })}</Button>
      </DialogFooter>
    </div>
  );
}

// ───────────────────────── Curriculum plan ─────────────────────────
function CurriculumTab({ schoolId, canEdit }: { schoolId: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const gradeLabel = useGradeLabel();
  const { classes, subjects, teaching, setTeaching, removeTeaching } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const tracks = useGamificationStore(s => s.tracks);
  const [cell, setCell] = useState<{ classId: string; subjectId: string } | null>(null);

  const cls = sortByGrade(classes.filter(c => c.schoolId === schoolId));
  const subs = subjects.filter(s => s.schoolId === schoolId);
  const teachers = accounts.filter(a => a.schoolId === schoolId && a.role === 'teacher');
  const find = (classId: string, subjectId: string) => teaching.find(x => x.classId === classId && x.subjectId === subjectId);
  const subName = (s: Subject) => (language === 'ar' && s.nameAr) || s.name;
  const missing = teaching.filter(x => x.schoolId === schoolId && !x.teacherId).length;

  if (!cls.length || !subs.length) return <Card><CardContent><Empty text={t('school.planNeeds')} /></CardContent></Card>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('school.tabs.curriculum')}</CardTitle>
        <CardDescription>{t('school.planText')}</CardDescription>
        {missing > 0 && <p className="text-sm text-amber-600 dark:text-amber-400" role="status">{t('school.needTeacher', { count: missing })}</p>}
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 bg-card text-start p-2 border-b min-w-28">{t('school.class')}</th>
              {subs.map(s => (
                <th key={s.id} scope="col" className="p-2 border-b text-start min-w-40 align-bottom">
                  <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />{subName(s)}</div>
                  <div className="text-xs font-normal text-muted-foreground mt-0.5">
                    {s.trackIds.map(id => tracks.find(x => x.id === id)).filter(Boolean).map(tr => (language === 'ar' ? tr!.nameAr : tr!.name)).join(' · ') || t('school.noTracks')}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cls.map(c => (
              <tr key={c.id}>
                <th scope="row" className="sticky start-0 bg-card text-start p-2 border-b font-medium whitespace-nowrap">{gradeLabel(c.grade)} {c.section}</th>
                {subs.map(s => {
                  const row = find(c.id, s.id);
                  const teacher = row && accounts.find(a => a.id === row.teacherId);
                  const content = row ? (
                    <span className="block">
                      <span className={teacher ? 'font-medium' : 'text-amber-600 dark:text-amber-400'}>{teacher?.name ?? t('school.needsTeacher')}</span>
                      <span className="block text-xs text-muted-foreground">{t('school.periods', { count: row.periodsPerWeek })}</span>
                    </span>
                  ) : <span className="text-muted-foreground">{canEdit ? '+' : '-'}</span>;
                  return (
                    <td key={s.id} className="p-1 border-b">
                      {canEdit ? (
                        <button type="button" onClick={() => setCell({ classId: c.id, subjectId: s.id })}
                          className="w-full min-h-12 rounded-md px-2 py-1.5 text-start hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`${gradeLabel(c.grade)} ${c.section}, ${subName(s)}`}>
                          {content}
                        </button>
                      ) : <div className="px-2 py-1.5">{content}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>

      <Dialog open={!!cell} onOpenChange={o => !o && setCell(null)}>
        <DialogContent className="max-w-md">
          {cell && (() => {
            const c = cls.find(x => x.id === cell.classId)!;
            const s = subs.find(x => x.id === cell.subjectId)!;
            const row = find(cell.classId, cell.subjectId);
            return (
              <PlanCellForm key={`${cell.classId}-${cell.subjectId}`} title={`${gradeLabel(c.grade)} ${c.section} · ${subName(s)}`}
                teachers={teachers} teacherId={row?.teacherId ?? ''} periods={row?.periodsPerWeek ?? 2} exists={!!row}
                onCancel={() => setCell(null)}
                onRemove={() => { if (row) removeTeaching(row.id); setCell(null); }}
                onSave={(teacherId, periodsPerWeek) => { setTeaching({ schoolId, classId: c.id, subjectId: s.id, teacherId, periodsPerWeek }); setCell(null); toast.success(t('accounts.saved')); }} />
            );
          })()}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function PlanCellForm({ title, teachers, teacherId, periods, exists, onSave, onRemove, onCancel }: {
  title: string; teachers: Account[]; teacherId: string; periods: number; exists: boolean;
  onSave: (teacherId: string, periods: number) => void; onRemove: () => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [teacher, setTeacher] = useState(teacherId);
  const [p, setP] = useState(String(periods));
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(teacher, Math.min(20, Math.max(1, Number(p) || 1))); }}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{t('school.cellText')}</DialogDescription></DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-1.5">
          <Label htmlFor="pc-teacher">{t('roles.teacher')}</Label>
          <NativeSelect id="pc-teacher" value={teacher} onChange={e => setTeacher(e.target.value)}>
            <option value="">{t('school.needsTeacher')}</option>
            {teachers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </NativeSelect>
          {!teachers.length && <p className="text-xs text-muted-foreground">{t('school.noTeachersYet')}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pc-periods">{t('school.periodsLabel')}</Label>
          <Input id="pc-periods" type="number" min={1} max={20} inputMode="numeric" className="w-28" value={p} onChange={e => setP(e.target.value)} />
        </div>
      </div>
      <DialogFooter className="gap-2 sm:gap-2">
        {exists && <Button type="button" variant="outline" className="text-red-600 sm:me-auto" onClick={onRemove}>{t('school.notTaught')}</Button>}
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}

// ───────────────────────── Roles & permissions ─────────────────────────
function RolesTab() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-primary" />{t('school.tabs.roles')}</CardTitle>
        <CardDescription>{t('perm.intro')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ROLE_ORDER.map(r => (
            <div key={r} className="rounded-lg border p-4">
              <p className="font-semibold">{t(`roles.${r}`)}</p>
              <p className="text-xs text-primary mt-0.5">{t(`perm.scope.${ROLE_SCOPE[r]}`)}</p>
              <p className="text-sm text-muted-foreground mt-2">{t(`perm.who.${r}`)}</p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th scope="col" className="text-start p-2 border-b">{t('perm.action')}</th>
                {ROLE_ORDER.map(r => <th key={r} scope="col" className="p-2 border-b text-center whitespace-nowrap">{t(`roles.${r}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {ALL_PERMISSIONS.map(p => (
                <tr key={p} className="border-b last:border-0">
                  <th scope="row" className="text-start p-2 font-normal">{t(`perm.p.${p.replace('.', '_')}`)}</th>
                  {ROLE_ORDER.map(r => (
                    <td key={r} className="p-2 text-center">
                      {ROLE_PERMISSIONS[r].includes(p)
                        ? <Check className="w-4 h-4 mx-auto text-primary" aria-label={t('perm.yes')} />
                        : <Minus className="w-4 h-4 mx-auto text-muted-foreground/50" aria-label={t('perm.no')} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t('perm.note')}</p>
      </CardContent>
    </Card>
  );
}
