import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useTaskStore, isTaskFor } from '@/store/taskStore';
import { useDueText } from '@/lib/tasks';

/** A student's to-do list: tick a task when it is done. */
export function StudentTaskList({ limit }: { limit?: number }) {
  const { t } = useTranslation();
  const dueText = useDueText();
  const user = useAuthStore(s => s.user)!;
  const accounts = useAccountStore(s => s.accounts);
  const { tasks, done, setDone } = useTaskStore();
  const mine = tasks.filter(x => isTaskFor(x, user));
  const todo = mine.filter(x => !done[x.id]?.[user.id]).sort((a, b) => a.due.localeCompare(b.due));
  const finished = mine.filter(x => done[x.id]?.[user.id]).sort((a, b) => b.due.localeCompare(a.due));
  const list = limit ? todo.slice(0, limit) : [...todo, ...finished];

  if (!list.length) return <p className="text-muted-foreground py-4 text-center">{todo.length === 0 && mine.length ? t('tasks.allDone') : t('tasks.noneStudent')}</p>;
  return (
    <ul className="space-y-2">
      {list.map(task => {
        const ok = !!done[task.id]?.[user.id];
        const due = dueText(task.due);
        const teacher = accounts.find(a => a.id === task.teacherId)?.name;
        return (
          <li key={task.id} className={`rounded-lg border p-3 flex gap-3 ${ok ? 'opacity-70' : ''}`}>
            <input type="checkbox" id={`task-${task.id}`} className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={ok}
              onChange={e => { setDone(task.id, user.id, e.target.checked); if (e.target.checked) toast.success(t('tasks.nice')); }} />
            <div className="min-w-0">
              <label htmlFor={`task-${task.id}`} className={`font-medium cursor-pointer ${ok ? 'line-through' : ''}`}>{task.title}</label>
              <p className="text-xs text-muted-foreground">
                {teacher ? `${teacher} · ` : ''}
                <span className={!ok && due.tone === 'late' ? 'text-red-600' : !ok && due.tone === 'soon' ? 'text-amber-600 dark:text-amber-400' : ''}>{due.text}</span>
              </p>
              {task.details && !limit && <p className="text-sm mt-1 whitespace-pre-line">{task.details}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

