import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useTaskStore, taskStudents, type Task } from '@/store/taskStore';
import { useGradeLabel } from '@/lib/schoolLabels';
import { TaskForm } from '@/components/tasks/TaskForm';
import { StudentTaskList } from '@/components/tasks/StudentTaskList';
import { useDueText, todayIso as today } from '@/lib/tasks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Edit, Trash2, ChevronDown, ChevronUp, CheckCircle2, Circle, ListTodo } from 'lucide-react';

export function Tasks() {
  const user = useAuthStore(s => s.user);
  return user?.role === 'teacher' ? <TeacherTasks /> : <StudentTasks />;
}

function TeacherTasks() {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const dueText = useDueText();
  const user = useAuthStore(s => s.user)!;
  const accounts = useAccountStore(s => s.accounts);
  const classes = useSchoolStore(s => s.classes);
  const { tasks, done, addTask, updateTask, removeTask } = useTaskStore();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Task | 'new' | null>(params.get('new') ? 'new' : null);
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const mine = tasks.filter(x => x.teacherId === user.id);
  const current = mine.filter(x => x.due >= today()).sort((a, b) => a.due.localeCompare(b.due));
  const past = mine.filter(x => x.due < today()).sort((a, b) => b.due.localeCompare(a.due));
  const classLabel = (id: string) => { const c = classes.find(x => x.id === id); return c ? `${gradeLabel(c.grade)} ${c.section}` : '-'; };

  const close = () => { setEditing(null); if (params.get('new')) setParams({}, { replace: true }); };

  const row = (task: Task) => {
    const roster = accounts.filter(a => a.role === 'student' && a.groupId === task.classId).map(a => a.id);
    const who = taskStudents(task, roster);
    const finished = who.filter(id => done[task.id]?.[id]);
    const pct = who.length ? Math.round((finished.length / who.length) * 100) : 0;
    const due = dueText(task.due);
    const expanded = open === task.id;
    return (
      <li key={task.id} className="rounded-lg border p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold">{task.title}</h3>
            <p className="text-sm text-muted-foreground">
              {classLabel(task.classId)} · {task.studentIds.length ? t('tasks.nStudents', { count: who.length }) : t('tasks.wholeClassShort')} ·{' '}
              <span className={due.tone === 'late' ? 'text-red-600' : due.tone === 'soon' ? 'text-amber-600 dark:text-amber-400' : ''}>{due.text}</span>
            </p>
            {task.details && <p className="text-sm mt-1 whitespace-pre-line">{task.details}</p>}
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label={`${t('common.edit')} ${task.title}`} onClick={() => setEditing(task)}><Edit className="w-4 h-4" /></Button>
            <Button variant="ghost" size="icon" className="text-red-500" aria-label={`${t('common.delete')} ${task.title}`} onClick={() => setDeleting(task)}><Trash2 className="w-4 h-4" /></Button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Progress value={pct} className="h-2 flex-1" aria-label={t('tasks.progress')} />
          <span className="text-sm tabular-nums whitespace-nowrap">{t('tasks.doneOf', { done: finished.length, total: who.length })}</span>
          <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : task.id)}>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}<span className="sr-only">{t('tasks.whoDone')}</span>
          </Button>
        </div>
        {expanded && (
          <ul className="grid sm:grid-cols-2 gap-1.5 text-sm">
            {who.map(id => {
              const s = accounts.find(a => a.id === id);
              const ok = !!done[task.id]?.[id];
              return (
                <li key={id} className="flex items-center gap-2">
                  {ok ? <CheckCircle2 className="w-4 h-4 text-primary" aria-label={t('tasks.done')} /> : <Circle className="w-4 h-4 text-muted-foreground" aria-label={t('tasks.notDone')} />}
                  {s?.name ?? '-'}
                </li>
              );
            })}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('tasks.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('tasks.teacherText')}</p>
        </div>
        <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 me-2" />{t('tasks.new')}</Button>
      </div>
      <Card>
        <CardHeader><CardTitle>{t('tasks.current')}</CardTitle><CardDescription>{t('tasks.currentText')}</CardDescription></CardHeader>
        <CardContent>{current.length ? <ul className="space-y-3">{current.map(row)}</ul> : <p className="text-muted-foreground py-6 text-center">{t('tasks.none')}</p>}</CardContent>
      </Card>
      {past.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t('tasks.past')}</CardTitle></CardHeader>
          <CardContent><ul className="space-y-3">{past.map(row)}</ul></CardContent>
        </Card>
      )}
      <Dialog open={editing !== null} onOpenChange={o => !o && close()}>
        <DialogContent className="max-w-2xl">
          {editing !== null && (
            <TaskForm value={editing === 'new' ? null : editing} onCancel={close} onSave={v => {
              if (editing === 'new') { addTask({ ...v, teacherId: user.id }); toast.success(t('tasks.assigned')); }
              else { updateTask(editing.id, v); toast.success(t('accounts.saved')); }
              close();
            }} />
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('tasks.deleteTitle', { title: deleting?.title })}</AlertDialogTitle>
            <AlertDialogDescription>{t('tasks.deleteText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { if (deleting) removeTask(deleting.id); setDeleting(null); }}>{t('accounts.remove')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StudentTasks() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><ListTodo className="w-7 h-7 text-primary" />{t('tasks.title')}</h1>
        <p className="text-muted-foreground mt-1">{t('tasks.studentText')}</p>
      </div>
      <Card><CardContent className="p-4"><StudentTaskList /></CardContent></Card>
    </div>
  );
}
