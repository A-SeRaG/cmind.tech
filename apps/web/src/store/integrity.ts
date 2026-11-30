// Clean-up that spans several stores, so a removed account never leaves pay or tasks behind.
import { useAccountStore } from '@/store/accountStore';
import { usePayStore } from '@/store/payStore';
import { useTaskStore } from '@/store/taskStore';
import { useSchoolStore } from '@/store/schoolStore';

function clean() {
  const accounts = useAccountStore.getState().accounts;
  const teachers = new Set(accounts.filter(a => a.role === 'teacher').map(a => a.id));
  const { pay, removePay } = usePayStore.getState();
  Object.keys(pay).filter(id => !teachers.has(id)).forEach(removePay);
  const classIds = new Set(useSchoolStore.getState().classes.map(c => c.id));
  const { tasks, removeTask } = useTaskStore.getState();
  tasks.filter(x => !teachers.has(x.teacherId) || !classIds.has(x.classId)).forEach(x => removeTask(x.id));
}

clean();
useAccountStore.subscribe(clean);
useSchoolStore.subscribe(clean);
