import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useLedgerStore } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { useCloudStore } from './ledgerSync';

/**
 * True while an admin on a browser with nothing saved yet waits for the first load from the
 * database, so pages show a skeleton instead of "nothing here yet". A browser that already has
 * data shows it straight away and refreshes quietly. Gives up after 8 seconds (offline etc.).
 */
export function useFirstLoad(): boolean {
  const role = useAuthStore(s => s.user?.role);
  const phase = useCloudStore(s => s.phase);
  const lastSync = useCloudStore(s => s.lastSync);
  const noSchools = useSchoolStore(s => s.schools.length === 0);
  const noBooks = useLedgerStore(s => s.txns.length === 0);
  const onlyAdmin = useAccountStore(s => s.accounts.length <= 1);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => { const id = setTimeout(() => setGaveUp(true), 8000); return () => clearTimeout(id); }, []);
  if (role !== 'admin' || gaveUp || !(noSchools && noBooks && onlyAdmin)) return false;
  return phase === 'loading' || (phase === 'ready' && !lastSync);
}
