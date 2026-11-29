import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Copy, Download, Send } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { can } from '@/lib/permissions';
import { downloadLoginsCsv } from '@/lib/logins';

export type { Issued } from '@/lib/logins';
import type { Issued } from '@/lib/logins';

export function IssuedLoginDialog({ issued, onClose }: { issued: Issued[] | null; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useAuthStore(s => s.user);
  const one = issued?.length === 1 ? issued[0] : null;

  return (
    <Dialog open={!!issued?.length} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-lg">
        {issued && (
          <>
            <DialogHeader>
              <DialogTitle>{t('accounts.readyTitle')}</DialogTitle>
              <DialogDescription>{t('accounts.readyText')}</DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border bg-muted/40 p-3 max-h-72 overflow-auto text-sm" dir="ltr">
              <table className="w-full">
                <tbody>
                  {issued.map(r => (
                    <tr key={r.email} className="border-b last:border-0">
                      <td className="py-1.5 pe-3">{r.name}<div className="text-muted-foreground">{r.email}</div></td>
                      <td className="py-1.5 font-mono font-semibold whitespace-nowrap">{r.password}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DialogFooter className="gap-2 sm:gap-2 flex-wrap">
              <Button variant="outline" onClick={() => {
                const text = issued.map(r => `${r.name}\t${r.email}\t${r.password}`).join('\n');
                navigator.clipboard.writeText(text).then(() => toast.success(t('accounts.copied')), () => toast.error(t('accounts.copyBlocked')));
              }}>
                <Copy className="w-4 h-4 me-2" />{t('accounts.copyLogin')}
              </Button>
              <Button variant="outline" onClick={() => downloadLoginsCsv(issued)}>
                <Download className="w-4 h-4 me-2" />{t('accounts.downloadCsv')}
              </Button>
              {one && one.role !== 'school_admin' && can(me, 'email.builder') && (
                <Button onClick={() => { onClose(); navigate('/admin/email', { state: { welcome: one } }); }}>
                  <Send className="w-4 h-4 me-2" />{t('accounts.writeEmail')}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
