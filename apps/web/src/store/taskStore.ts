import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** A to-do a teacher gives to a whole class or to chosen students. Not graded: students tick it off. */
export interface Task {
  id: string;
  teacherId: string;
  schoolId: string;
  classId: string;
  studentIds: string[];          // empty = the whole class
  title: string;
  details: string;
  due: string;                   // "YYYY-MM-DD"
  createdAt: string;
}

interface TaskState {
  tasks: Task[];
  done: Record<string, Record<string, string>>; // taskId → studentId → ISO time ticked
  addTask: (t: Omit<Task, 'id' | 'createdAt'>) => Task;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'teacherId' | 'createdAt'>>) => void;
  removeTask: (id: string) => void;
  setDone: (taskId: string, studentId: string, isDone: boolean) => void;
}

const uid = () => `tsk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const useTaskStore = create<TaskState>()(
  persist(
    (set) => ({
      tasks: [],
      done: {},
      addTask: (data) => {
        const t: Task = { ...data, id: uid(), createdAt: new Date().toISOString() };
        set(s => ({ tasks: [t, ...s.tasks] }));
        return t;
      },
      updateTask: (id, patch) => set(s => ({ tasks: s.tasks.map(t => (t.id === id ? { ...t, ...patch } : t)) })),
      removeTask: (id) => set(s => {
        const done = { ...s.done }; delete done[id];
        return { tasks: s.tasks.filter(t => t.id !== id), done };
      }),
      setDone: (taskId, studentId, isDone) => set(s => {
        const forTask = { ...(s.done[taskId] ?? {}) };
        if (isDone) forTask[studentId] = new Date().toISOString(); else delete forTask[studentId];
        return { done: { ...s.done, [taskId]: forTask } };
      }),
    }),
    { name: 'cmind-tasks-v1' }
  )
);

/** Students a task is for, from the current class roster. */
export const taskStudents = (t: Task, classStudentIds: string[]) =>
  t.studentIds.length ? t.studentIds.filter(id => classStudentIds.includes(id)) : classStudentIds;

export const isTaskFor = (t: Task, student: { id: string; groupId?: string }) =>
  t.classId === student.groupId && (t.studentIds.length === 0 || t.studentIds.includes(student.id));
