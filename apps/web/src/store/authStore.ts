import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '@/types';
import { useAccountStore } from '@/store/accountStore';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  setUser: (user: User | null) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email: string, password: string) => {
        set({ isLoading: true });
        // Everyone signs in to the database; their data is loaded before the dashboard opens.
        const cloud = await import('@/lib/cloud/ledgerSync');
        const r = await cloud.signInLMS(email, password).catch(() => ({ result: 'network' as const, account: null }));
        let user: User | null = null;
        if (r.result === 'ok' && r.account) {
          const a = r.account as Partial<User>;
          user = { id: String(a.id), name: a.name ?? email, email: a.email ?? email.trim().toLowerCase(), role: a.role as User['role'], schoolId: a.schoolId ?? '', avatar: a.avatar, groupId: a.groupId };
        } else if (r.result === 'off' || r.result === 'network') {
          // No database configured (development) or unreachable: in-browser accounts only.
          user = await useAccountStore.getState().verify(email, password);
        }
        set(user ? { user, isAuthenticated: true, isLoading: false } : { isLoading: false });
        return !!user;
      },

      logout: () => {
        void import('@/lib/cloud/ledgerSync').then(m => m.onLogout()).catch(() => {});
        set({ user: null, isAuthenticated: false });
      },

      setUser: (user) => set({ user, isAuthenticated: !!user }),
    }),
    // v2: sessions from the old demo accounts are dropped.
    { name: 'cmind-auth-v2', partialize: (s) => ({ user: s.user, isAuthenticated: s.isAuthenticated }) }
  )
);

// If an account is removed or edited, end or refresh that session.
useAccountStore.subscribe(({ accounts }) => {
  const { user } = useAuthStore.getState();
  if (!user) return;
  const acc = accounts.find(a => a.id === user.id);
  if (!acc) useAuthStore.setState({ user: null, isAuthenticated: false });
  else if (acc.name !== user.name || acc.email !== user.email || acc.role !== user.role || acc.groupId !== user.groupId) {
    useAuthStore.setState({ user: { ...user, name: acc.name, email: acc.email, role: acc.role, groupId: acc.groupId, avatar: acc.avatar } });
  }
});
// A saved session for an account that no longer exists is not valid.
{
  const { user } = useAuthStore.getState();
  if (user && !useAccountStore.getState().accounts.some(a => a.id === user.id)) {
    useAuthStore.setState({ user: null, isAuthenticated: false });
  }
}
