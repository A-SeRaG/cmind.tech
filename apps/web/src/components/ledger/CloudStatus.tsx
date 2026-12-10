import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { clearRefused, connect, disconnect, fetchHistory, flush, pull, useCloudStore, type HistoryEntry } from '@/lib/cloud/ledgerSync';
import type { Table } from '@/lib/cloud/ledgerRows';
import { useLedgerText } from '@/lib/ledgerLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle, CloudOff, CloudUpload, DatabaseZap, History, Loader2, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';

const time = (iso: string | undefined, lang: string) => (iso ? new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** One line that always says where the books are saved right now. */
export function CloudStatus() {
  const { t, i18n } = useTranslation();
  const s = useCloudStore();
  const [connecting, setConnecting] = useState(false);

  let tone = 'border-border text-muted-foreground';
  let icon = <Loader2 className="w-4 h-4 animate-spin" aria-hidden />;
  let text = t('cloud.checking');
  let action: React.ReactNode = null;

  if (s.phase === 'off') {
    tone = 'border-amber-500/50 text-amber-800 dark:text-amber-300 bg-amber-500/10';
    icon = <CloudOff className="w-4 h-4" aria-hidden />;
    text = t('cloud.off');
  } else if (s.phase === 'signed-out' || s.phase === 'no-access' || s.phase === 'not-setup') {
    tone = 'border-amber-500/50 text-amber-800 dark:text-amber-300 bg-amber-500/10';
    icon = <CloudOff className="w-4 h-4" aria-hidden />;
    text = t(`cloud.${s.phase}`, { count: s.pending });
    action = <Button size="sm" variant="outline" className="h-7" onClick={() => setConnecting(true)}>{t('cloud.connect')}</Button>;
  } else if (s.phase === 'ready') {
    if (s.refused.length) {
      tone = 'border-red-500/50 text-red-700 dark:text-red-300 bg-red-500/10';
      icon = <AlertTriangle className="w-4 h-4" aria-hidden />;
      text = t('cloud.refused', { count: s.refused.length });
    } else if (s.problem === 'network' || !s.online) {
      tone = 'border-amber-500/50 text-amber-800 dark:text-amber-300 bg-amber-500/10';
      icon = <CloudOff className="w-4 h-4" aria-hidden />;
      text = t('cloud.offline', { count: s.pending });
    } else if (s.problem === 'server') {
      tone = 'border-amber-500/50 text-amber-800 dark:text-amber-300 bg-amber-500/10';
      icon = <AlertTriangle className="w-4 h-4" aria-hidden />;
      text = t('cloud.retrying', { count: s.pending });
    } else if (s.syncing || s.pending) {
      icon = <CloudUpload className="w-4 h-4" aria-hidden />;
      text = t('cloud.saving');
    } else {
      tone = 'border-primary/40 text-primary bg-primary/5';
      icon = <ShieldCheck className="w-4 h-4" aria-hidden />;
      text = t('cloud.saved', { time: time(s.lastSync, i18n.language) });
    }
  }

  return (
    <>
      <div role="status" aria-live="polite" data-phase={s.phase} data-pending={s.pending}
        className={`inline-flex flex-wrap items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors ${tone}`}>
        {icon}<span>{text}</span>{action}
      </div>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </>
  );
}

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">{open && <ConnectForm onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ConnectForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const user = useAuthStore(s => s.user);
  const [email, setEmail] = useState(useCloudStore.getState().email ?? user?.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError(t('cloud.errFill')); return; }
    setBusy(true);
    const { result: r, detail } = await connect(email, password);
    setBusy(false);
    if (r === 'ok') { toast.success(t('cloud.connected')); onDone(); return; }
    if (r === 'network') { toast.warning(t('cloud.connectedOffline')); onDone(); return; }
    setError(`${t(`cloud.err.${r}`)}${detail && r === 'other' ? ` (${detail})` : ''}`);
  };

  return (
    <form noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><DatabaseZap className="w-5 h-5 text-primary" aria-hidden />{t('cloud.connectTitle')}</DialogTitle>
        <DialogDescription>{t('cloud.connectText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4">
        <div className="space-y-1.5">
          <Label htmlFor="cl-email">{t('common.email')}</Label>
          <Input id="cl-email" type="email" dir="ltr" autoComplete="username" value={email} onChange={e => { setEmail(e.target.value); setError(''); }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-pass">{t('common.password')}</Label>
          <Input id="cl-pass" type="password" dir="ltr" autoComplete="current-password" value={password} autoFocus onChange={e => { setPassword(e.target.value); setError(''); }} />
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t('cloud.connect')}</Button>
      </DialogFooter>
    </form>
  );
}

/** Settings → Database: where the books are, sync now, refused changes, sign out of the database. */
export function DatabaseCard() {
  const { t } = useTranslation();
  const L = useLedgerText();
  const s = useCloudStore();
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const syncNow = async () => { setBusy(true); await flush(); await pull(); setBusy(false); };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <h3 className="font-semibold flex items-center gap-2"><DatabaseZap className="w-4 h-4 text-primary" aria-hidden />{t('cloud.title')}</h3>
        <CloudStatus />
        <p className="text-sm text-muted-foreground">{t(s.phase === 'off' ? 'cloud.offHelp' : 'cloud.help')}</p>
        {s.phase === 'ready' && (
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">{t('cloud.account')}</dt><dd dir="ltr" className="text-end sm:text-start truncate">{s.email ?? '-'}</dd>
            <dt className="text-muted-foreground">{t('cloud.waiting')}</dt><dd className="tabular-nums">{s.pending}</dd>
            <dt className="text-muted-foreground">{t('cloud.lastSync')}</dt><dd>{s.lastSync ? L.stamp(s.lastSync) : '-'}</dd>
          </dl>
        )}
        {s.refused.length > 0 && (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 text-sm space-y-2">
            <p>{t('cloud.refusedHelp')}</p>
            <ul className="list-disc ps-5 text-xs text-muted-foreground">{s.refused.map(r => <li key={r.key} dir="ltr">{r.table} · {r.id}: {r.message}</li>)}</ul>
            <Button size="sm" variant="outline" onClick={clearRefused}>{t('cloud.dismiss')}</Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {s.phase === 'ready' ? (
            <>
              <Button size="sm" variant="outline" onClick={syncNow} disabled={busy}><RefreshCw className={`w-4 h-4 me-1.5 ${busy ? 'animate-spin' : ''}`} />{t('cloud.syncNow')}</Button>
              <Button size="sm" variant="ghost" onClick={() => void disconnect()}><LogOut className="w-4 h-4 me-1.5" />{t('cloud.signOut')}</Button>
            </>
          ) : s.phase !== 'off' && s.phase !== 'loading' && (
            <Button size="sm" onClick={() => setConnecting(true)}>{t('cloud.connect')}</Button>
          )}
        </div>
      </CardContent>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </Card>
  );
}

const SKIP = new Set(['updated_at', 'updated_by', 'created_at', 'settled_at']);

/** Who changed this entry, when, and what changed (from the database's audit log). */
export function ChangeHistory({ table, rowId }: { table: Table; rowId: string }) {
  const { t } = useTranslation();
  const L = useLedgerText();
  const phase = useCloudStore(s => s.phase);
  const [items, setItems] = useState<HistoryEntry[] | null | 'loading'>(null);
  if (phase !== 'ready') return null;

  const load = async () => { setItems('loading'); setItems(await fetchHistory(table, rowId) ?? []); };
  const changes = (h: HistoryEntry) => {
    if (h.action !== 'update' || !h.old_row || !h.new_row) return '';
    return Object.keys(h.new_row).filter(k => !SKIP.has(k) && JSON.stringify(h.old_row![k]) !== JSON.stringify(h.new_row![k]))
      .map(k => `${k}: ${h.old_row![k] ?? '-'} → ${h.new_row![k] ?? '-'}`).join(' · ');
  };

  return (
    <section aria-labelledby="tx-history">
      {items === null ? (
        <Button type="button" variant="ghost" size="sm" onClick={load}><History className="w-4 h-4 me-1.5" />{t('cloud.showHistory')}</Button>
      ) : (
        <>
          <h3 id="tx-history" className="font-semibold text-sm mb-2">{t('cloud.history')}</h3>
          {items === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : items.length === 0 ? <p className="text-sm text-muted-foreground">{t('cloud.noHistory')}</p> : (
            <ol className="space-y-2 text-sm">
              {items.map((h, i) => (
                <li key={i} className="border-s-2 ps-3">
                  <p><span className="font-medium">{t(`cloud.action.${h.action}`)}</span> · <span dir="ltr">{h.actor_email ?? '-'}</span> · <span className="text-muted-foreground">{L.stamp(h.at)}</span></p>
                  {changes(h) && <p className="text-xs text-muted-foreground break-words" dir="ltr">{changes(h)}</p>}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
