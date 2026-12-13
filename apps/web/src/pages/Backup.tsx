import { OUTBOX_KEY, REPLACE_KEY, useCloudStore } from '@/lib/cloud/ledgerSync';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useLanguageStore } from '@/store/languageStore';
import {
  buildBackup, encryptBackup, readBackup, backupFileName, summarize, KEY_PREFIX, SKIP_KEYS,
  type BackupSummary, type PlainBackup,
} from '@/lib/backup';
import { downloadText } from '@/lib/download';
import { lastBackupAt, LAST_BACKUP_KEY as LAST_KEY } from '@/lib/backupStatus';
import { PASSWORD_MIN } from '@/lib/password';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DatabaseBackup, Download, FileUp, Lock, ShieldCheck, TriangleAlert } from 'lucide-react';


/** Everything the LMS keeps in this browser, as raw strings. */
function collect(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(KEY_PREFIX) && !SKIP_KEYS.includes(k)) out[k] = localStorage.getItem(k) ?? '';
  }
  return out;
}

function SummaryList({ s }: { s: BackupSummary }) {
  const { t } = useTranslation();
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
      {(Object.keys(s) as (keyof BackupSummary)[]).map(k => (
        <div key={k} className="flex justify-between gap-3 border-b py-1"><dt className="text-muted-foreground">{t(`backup.count.${k}`)}</dt><dd className="tabular-nums font-medium">{s[k]}</dd></div>
      ))}
    </dl>
  );
}

export function Backup() {
  const { t } = useTranslation();
  const cloudPhase = useCloudStore(c => c.phase);
  const { language } = useLanguageStore();
  const user = useAuthStore(s => s.user)!;
  const fmt = (iso: string) => new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  const current = useMemo(() => summarize(collect()), []);
  const [last, setLast] = useState(lastBackupAt());

  // Download
  const [protect, setProtect] = useState(true);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const pwError = protect && pw.length > 0 && pw.length < PASSWORD_MIN ? t('accounts.errPassword', { n: PASSWORD_MIN }) : protect && pw2 && pw !== pw2 ? t('backup.errMatch') : '';

  const download = async () => {
    if (protect && (pw.length < PASSWORD_MIN || pw !== pw2)) { toast.error(pwError || t('backup.errPassword')); return; }
    setBusy(true);
    try {
      const plain = await buildBackup(collect(), `${user.name} <${user.email}>`);
      const file = protect ? await encryptBackup(plain, pw) : plain;
      downloadText(backupFileName(protect), JSON.stringify(file, null, protect ? 0 : 1), 'application/json');
      const nowIso = new Date().toISOString();
      localStorage.setItem(LAST_KEY, nowIso); setLast(nowIso);
      toast.success(t('backup.downloaded'));
      setPw(''); setPw2('');
    } finally { setBusy(false); }
  };

  // Restore
  const [fileText, setFileText] = useState('');
  const [fileName, setFileName] = useState('');
  const [needsPw, setNeedsPw] = useState(false);
  const [restorePw, setRestorePw] = useState('');
  const [ready, setReady] = useState<PlainBackup | null>(null);
  const [readError, setReadError] = useState('');
  const [saveFirst, setSaveFirst] = useState(true);
  const [confirming, setConfirming] = useState(false);

  const open = async (text: string, password?: string) => {
    setReadError(''); setReady(null);
    const r = await readBackup(text, password);
    if (r.ok) { setReady(r.backup); setNeedsPw(false); return; }
    if (r.reason === 'needs-password') { setNeedsPw(true); return; }
    setReadError(t(`backup.err.${r.reason}`));
  };

  const restore = async () => {
    if (!ready) return;
    if (saveFirst) {
      const safety = await buildBackup(collect(), `${user.name} <${user.email}> (before restore)`);
      downloadText(backupFileName(false).replace('backup', 'before-restore'), JSON.stringify(safety), 'application/json');
    }
    Object.keys({ ...collect() }).forEach(k => localStorage.removeItem(k));
    Object.entries(ready.data).forEach(([k, v]) => localStorage.setItem(k, v));
    localStorage.setItem('cmind-restored-at', new Date().toISOString());
    // If the books are kept in the database, the restored books replace the database copy on next connect.
    localStorage.removeItem(OUTBOX_KEY);
    localStorage.setItem(REPLACE_KEY, '1');
    // Reload so every part of the app reads the restored data from scratch.
    setTimeout(() => window.location.reload(), saveFirst ? 800 : 0);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><DatabaseBackup className="w-7 h-7 text-primary" />{t('backup.title')}</h1>
        <p className="text-muted-foreground mt-1 max-w-3xl">{t('backup.subtitle')}</p>
      </div>

      {cloudPhase === 'ready' ? (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-sm flex gap-3">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          <p>{t('backup.inDatabase')}</p>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm flex gap-3">
          <TriangleAlert className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
          <p>{t('backup.browserWarning')}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Download className="w-5 h-5 text-primary" />{t('backup.downloadTitle')}</CardTitle>
            <CardDescription>{last ? t('backup.lastAt', { when: fmt(last) }) : t('backup.never')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <SummaryList s={current} />
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={protect} onChange={e => setProtect(e.target.checked)} />
              <span><span className="font-medium flex items-center gap-1"><Lock className="w-3.5 h-3.5" />{t('backup.protect')}</span><span className="block text-muted-foreground">{t('backup.protectText')}</span></span>
            </label>
            {protect && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="bk-pw">{t('backup.password')}</Label><Input id="bk-pw" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} aria-describedby="bk-pw-note" /></div>
                <div className="space-y-1.5"><Label htmlFor="bk-pw2">{t('backup.passwordAgain')}</Label><Input id="bk-pw2" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} aria-invalid={!!pwError} /></div>
                <p id="bk-pw-note" className={`sm:col-span-2 text-xs ${pwError ? 'text-red-600' : 'text-muted-foreground'}`} role={pwError ? 'alert' : undefined}>{pwError || t('backup.passwordNote')}</p>
              </div>
            )}
            {!protect && <p className="text-xs text-amber-700 dark:text-amber-300">{t('backup.plainWarning')}</p>}
            <Button onClick={download} disabled={busy}><Download className="w-4 h-4 me-2" />{busy ? t('common.loading') : t('backup.download')}</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileUp className="w-5 h-5 text-primary" />{t('backup.restoreTitle')}</CardTitle>
            <CardDescription>{t('backup.restoreText')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bk-file">{t('backup.chooseFile')}</Label>
              <Input id="bk-file" type="file" accept=".json,application/json" onChange={async e => {
                const f = e.target.files?.[0];
                setReady(null); setNeedsPw(false); setRestorePw(''); setReadError('');
                if (!f) return;
                if (f.size > 50 * 1024 * 1024) { setReadError(t('backup.err.too-big')); return; }
                const text = await f.text();
                setFileText(text); setFileName(f.name);
                await open(text);
              }} />
            </div>
            {needsPw && (
              <form className="flex gap-2 items-end" onSubmit={e => { e.preventDefault(); void open(fileText, restorePw); }}>
                <div className="space-y-1.5 flex-1"><Label htmlFor="bk-rpw">{t('backup.filePassword', { name: fileName })}</Label><Input id="bk-rpw" type="password" autoComplete="off" value={restorePw} onChange={e => setRestorePw(e.target.value)} autoFocus /></div>
                <Button type="submit">{t('backup.unlock')}</Button>
              </form>
            )}
            {readError && <p role="alert" className="text-sm text-red-600">{readError}</p>}
            {ready && (
              <div className="space-y-4 rounded-lg border p-4">
                <p className="text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" />{t('backup.verified', { when: fmt(ready.createdAt), by: ready.createdBy })}</p>
                <SummaryList s={ready.summary} />
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={saveFirst} onChange={e => setSaveFirst(e.target.checked)} />
                  <span>{t('backup.saveFirst')}</span>
                </label>
                <Button variant="destructive" onClick={() => setConfirming(true)}>{t('backup.restore')}</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('backup.confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('backup.confirmText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => void restore()}>{t('backup.restoreNow')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
