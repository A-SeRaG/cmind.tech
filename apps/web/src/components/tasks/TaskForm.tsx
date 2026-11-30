import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useSchoolStore, visibleClassIds } from '@/store/schoolStore';
import type { Task } from '@/store/taskStore';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type TaskDraft = Omit<Task, 'id' | 'createdAt' | 'teacherId'>;

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A teacher gives a task to one of their classes: everyone, or only the students they tick. */
export function TaskForm({ value, onSave, onCancel }: { value: Task | null; onSave: (v: TaskDraft) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const user = useAuthStore(s => s.user);
  const accounts = useAccountStore(s => s.accounts);
  const classes = useSchoolStore(s => s.classes);
  useSchoolStore(s => s.sessions);
  const visible = visibleClassIds(user);
  const myClasses = sortByGrade(classes.filter(c => visible === 'all' || visible.has(c.id)));
  const weekAhead = new Date(); weekAhead.setDate(weekAhead.getDate() + 7);

  const [classId, setClassId] = useState(value?.classId ?? myClasses[0]?.id ?? '');
  const [everyone, setEveryone] = useState(!value || value.studentIds.length === 0);
  const [picked, setPicked] = useState<string[]>(value?.studentIds ?? []);
  const [title, setTitle] = useState(value?.title ?? '');
  const [details, setDetails] = useState(value?.details ?? '');
  const [due, setDue] = useState(value?.due ?? isoDay(weekAhead));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const roster = accounts.filter(a => a.role === 'student' && a.groupId === classId).sort((a, b) => a.name.localeCompare(b.name));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!classId) errs.class = t('tasks.errClass');
    if (!title.trim()) errs.title = t('tasks.errTitle');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) errs.due = t('tasks.errDue');
    if (!everyone && picked.filter(id => roster.some(r => r.id === id)).length === 0) errs.students = t('tasks.errStudents');
    setErrors(errs);
    if (Object.keys(errs).length) { document.getElementById(`tf-${Object.keys(errs)[0]}`)?.focus(); return; }
    const c = classes.find(x => x.id === classId)!;
    onSave({
      classId, schoolId: c.schoolId, title: title.trim(), details: details.trim(), due,
      studentIds: everyone ? [] : picked.filter(id => roster.some(r => r.id === id)),
    });
  };
  const err = (k: string) => errors[k] && <p id={`tf-${k}-err`} role="alert" className="text-sm text-red-600">{errors[k]}</p>;

  if (!myClasses.length) {
    return (
      <div>
        <DialogHeader><DialogTitle>{t('tasks.new')}</DialogTitle><DialogDescription>{t('school.noClassesTeacher')}</DialogDescription></DialogHeader>
        <DialogFooter className="pt-4"><Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button></DialogFooter>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{value ? t('tasks.edit') : t('tasks.new')}</DialogTitle>
        <DialogDescription>{t('tasks.formText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="sm:col-span-2 space-y-1.5">
          <Label htmlFor="tf-title">{t('tasks.titleField')}</Label>
          <Input id="tf-title" value={title} onChange={e => setTitle(e.target.value)} autoComplete="off"
            aria-invalid={!!errors.title} aria-describedby={errors.title ? 'tf-title-err' : undefined} />
          {err('title')}
        </div>
        <div className="sm:col-span-2 space-y-1.5">
          <Label htmlFor="tf-details">{t('tasks.details')}</Label>
          <Textarea id="tf-details" rows={3} value={details} onChange={e => setDetails(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tf-class">{t('school.class')}</Label>
          <NativeSelect id="tf-class" value={classId} onChange={e => { setClassId(e.target.value); setPicked([]); }}>
            {myClasses.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
          </NativeSelect>
          {err('class')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tf-due">{t('tasks.due')}</Label>
          <Input id="tf-due" type="date" dir="ltr" value={due} onChange={e => setDue(e.target.value)}
            aria-invalid={!!errors.due} aria-describedby={errors.due ? 'tf-due-err' : undefined} />
          {err('due')}
        </div>
        <fieldset className="sm:col-span-2 space-y-2">
          <legend className="text-sm font-medium">{t('tasks.for')}</legend>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" name="tf-who" checked={everyone} onChange={() => setEveryone(true)} className="accent-[hsl(var(--primary))]" />{t('tasks.wholeClass', { count: roster.length })}</label>
            <label className="flex items-center gap-2"><input type="radio" name="tf-who" checked={!everyone} onChange={() => setEveryone(false)} className="accent-[hsl(var(--primary))]" />{t('tasks.someStudents')}</label>
          </div>
          {!everyone && (
            <div id="tf-students" tabIndex={-1} className="grid gap-1.5 sm:grid-cols-2 max-h-48 overflow-y-auto rounded-lg border p-2">
              {roster.length === 0 && <p className="text-sm text-muted-foreground">{t('school.noStudentsInClass')}</p>}
              {roster.map(s => (
                <label key={s.id} className="flex items-center gap-2 text-sm rounded px-1.5 py-1 hover:bg-accent cursor-pointer">
                  <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={picked.includes(s.id)}
                    onChange={() => setPicked(picked.includes(s.id) ? picked.filter(x => x !== s.id) : [...picked, s.id])} />
                  {s.name}
                </label>
              ))}
            </div>
          )}
          {err('students')}
        </fieldset>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{value ? t('common.save') : t('tasks.assign')}</Button>
      </DialogFooter>
    </form>
  );
}
