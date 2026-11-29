import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GRADES, SCHOOL_TYPES, type Grade, type School, type SchoolType } from '@/store/schoolStore';
import { useGradeLabel } from '@/lib/schoolLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type SchoolInput = Omit<School, 'id' | 'createdAt'>;

const thisYear = new Date().getFullYear();
const defaultYear = new Date().getMonth() >= 7 ? `${thisYear}/${thisYear + 1}` : `${thisYear - 1}/${thisYear}`;

const EMPTY_SCHOOL: SchoolInput = {
  name: '', nameAr: '', type: 'private', city: 'Cairo', address: '', phone: '', email: '', principal: '',
  academicYear: defaultYear, grades: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], active: true,
};

export function SchoolForm({ school, onSave, onCancel }: { school: School | null; onSave: (v: SchoolInput) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const [v, setV] = useState<SchoolInput>(school ? { ...EMPTY_SCHOOL, ...school } : EMPTY_SCHOOL);
  const [error, setError] = useState('');
  const set = <K extends keyof SchoolInput>(k: K, val: SchoolInput[K]) => setV(p => ({ ...p, [k]: val }));
  const toggleGrade = (g: Grade) =>
    set('grades', v.grades.includes(g) ? v.grades.filter(x => x !== g) : GRADES.filter(x => x === g || v.grades.includes(x)));

  const field = (k: 'name' | 'nameAr' | 'city' | 'address' | 'phone' | 'email' | 'principal' | 'academicYear', type = 'text', ltr = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`sf-${k}`}>{t(`school.f.${k}`)}</Label>
      <Input id={`sf-${k}`} type={type} dir={ltr ? 'ltr' : undefined} value={v[k]} onChange={e => set(k, e.target.value)}
        autoComplete="off" aria-invalid={k === 'name' && !!error} aria-describedby={k === 'name' && error ? 'sf-err' : undefined} />
    </div>
  );

  return (
    <form noValidate onSubmit={e => {
      e.preventDefault();
      if (!v.name.trim()) { setError(t('school.errName')); document.getElementById('sf-name')?.focus(); return; }
      onSave({ ...v, name: v.name.trim(), nameAr: v.nameAr.trim() });
    }}>
      <DialogHeader>
        <DialogTitle>{school ? t('school.edit') : t('school.add')}</DialogTitle>
        <DialogDescription>{t('school.formText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2 max-h-[60vh] overflow-y-auto px-1">
        <div className="sm:col-span-2">{field('name')}{error && <p id="sf-err" role="alert" className="text-sm text-red-600 mt-1">{error}</p>}</div>
        {field('nameAr')}
        <div className="space-y-1.5">
          <Label htmlFor="sf-type">{t('school.f.type')}</Label>
          <NativeSelect id="sf-type" value={v.type} onChange={e => set('type', e.target.value as SchoolType)}>
            {SCHOOL_TYPES.map(x => <option key={x} value={x}>{t(`school.types.${x}`)}</option>)}
          </NativeSelect>
        </div>
        {field('principal')}
        {field('academicYear', 'text', true)}
        {field('city')}
        {field('address')}
        {field('phone', 'tel', true)}
        {field('email', 'email', true)}
        <fieldset className="sm:col-span-2 space-y-2">
          <legend className="text-sm font-medium">{t('school.f.grades')}</legend>
          <div className="flex flex-wrap gap-2">
            {GRADES.map(g => {
              const on = v.grades.includes(g);
              return (
                <button key={g} type="button" aria-pressed={on} onClick={() => toggleGrade(g)}
                  className={`h-9 rounded-md border px-3 text-sm transition-colors ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-accent'}`}>
                  {gradeLabel(g)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="sm:col-span-2 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={v.active} onChange={e => set('active', e.target.checked)} />
          {t('school.f.active')}
        </label>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{school ? t('common.save') : t('common.create')}</Button>
      </DialogFooter>
    </form>
  );
}
