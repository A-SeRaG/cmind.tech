import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, UserRole } from '@/types';
import { useDataStore } from '@/store/dataStore';
import { hashPassword, newSalt, safeEqual, PBKDF2_ITERATIONS } from '@/lib/password';
import { CMIND_HQ } from '@/lib/permissions';

/** A login account. Only the salted hash of the password is kept. */
export interface Account extends User {
  salt: string;
  passwordHash: string;
  iterations: number;
  createdAt: string;
}

export interface AccountInput {
  name: string;
  email: string;
  role: Exclude<UserRole, 'admin'>;
  /** School the account belongs to. Required for school admins, teachers and students. */
  schoolId: string;
  /** Class (for students). */
  groupId?: string;
  password: string;
}

// The one built-in account: the CMind HR admin. Password is stored as a PBKDF2 hash only.
const HR_ADMIN: Account = {
  id: 'admin-hr',
  name: 'CMind HR',
  email: 'hr@cmind.tech',
  role: 'admin',
  schoolId: CMIND_HQ,
  salt: 'b8c7c9b7bf50c0df5821fc5deb6b5324',
  passwordHash: 'a1b66b89f03199369068ff71deb97da5f2970b054412f5a700aac78c17dbc4d0',
  iterations: 210_000,
  createdAt: '2026-11-29T00:00:00Z',
};

const avatarFor = (name: string) => `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;
const uid = () => `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const toPublicUser = (a: Account): User => ({
  id: a.id, name: a.name, email: a.email, role: a.role, schoolId: a.schoolId, avatar: a.avatar, groupId: a.groupId,
});

async function makeAccount({ name, email, role, schoolId, groupId, password }: AccountInput): Promise<Account> {
  const salt = newSalt();
  return {
    id: uid(), name: name.trim(), email: normalizeEmail(email), role, schoolId,
    groupId: role === 'student' ? groupId || undefined : undefined,
    avatar: avatarFor(name), salt, passwordHash: await hashPassword(password, salt),
    iterations: PBKDF2_ITERATIONS, createdAt: new Date().toISOString(),
  };
}

/** For database logins: the password lives in Supabase Auth only, never in the app's data. */
function withoutPassword({ name, email, role, schoolId, groupId }: AccountInput): Account {
  return {
    id: uid(), name: name.trim(), email: normalizeEmail(email), role, schoolId,
    groupId: role === 'student' ? groupId || undefined : undefined,
    avatar: avatarFor(name), salt: '', passwordHash: '', iterations: 0, createdAt: new Date().toISOString(),
  };
}

interface AccountState {
  accounts: Account[];
  verify: (email: string, password: string) => Promise<User | null>;
  addAccount: (input: AccountInput) => Promise<User>;
  /** Many accounts at once (CSV import). Hashing runs one after another to keep the page responsive. */
  addMany: (inputs: AccountInput[]) => Promise<User[]>;
  updateAccount: (id: string, patch: Partial<Omit<AccountInput, 'password'>> & { password?: string }) => Promise<void>;
  removeAccount: (id: string) => void;
  emailTaken: (email: string, exceptId?: string) => boolean;
}

export const useAccountStore = create<AccountState>()(
  persist(
    (set, get) => ({
      accounts: [HR_ADMIN],

      verify: async (email, password) => {
        const acc = get().accounts.find(a => a.email === normalizeEmail(email));
        // Hash even when the email is unknown, so the response time does not reveal which emails exist.
        const hash = await hashPassword(password, acc?.salt ?? HR_ADMIN.salt, acc?.iterations ?? PBKDF2_ITERATIONS);
        return acc && safeEqual(hash, acc.passwordHash) ? toPublicUser(acc) : null;
      },

      addAccount: async (input) => {
        const api = await import('@/lib/cloud/accountsApi');
        const mode = await api.loginMode();
        if (mode === 'blocked') throw new api.LoginError('connect');
        const account = mode === 'cloud' ? withoutPassword(input) : await makeAccount(input);
        if (mode === 'cloud') {
          const [r] = await api.upsertLogins([{ accountId: account.id, email: account.email, password: input.password }]);
          if (!r?.ok) throw new api.LoginError(r?.error ?? 'failed');
        }
        set(s => ({ accounts: [...s.accounts, account] }));
        return toPublicUser(account);
      },

      addMany: async (inputs) => {
        const api = await import('@/lib/cloud/accountsApi');
        const mode = await api.loginMode();
        if (mode === 'blocked') throw new api.LoginError('connect');
        let made: Account[] = [];
        if (mode === 'cloud') {
          made = inputs.map(withoutPassword);
          const results = await api.upsertLogins(made.map((a, i) => ({ accountId: a.id, email: a.email, password: inputs[i].password })));
          const okIds = new Set(results.filter(r => r.ok).map(r => r.accountId));
          const failed = made.length - okIds.size;
          made = made.filter(a => okIds.has(a.id));
          if (failed) console.error(`[cmind] ${failed} logins were not created`, results.filter(r => !r.ok));
        } else {
          for (const input of inputs) made.push(await makeAccount(input));
        }
        set(s => ({ accounts: [...s.accounts, ...made] }));
        return made.map(toPublicUser);
      },

      updateAccount: async (id, { password, ...patch }) => {
        let secret: Partial<Account> = {};
        const current = get().accounts.find(a => a.id === id);
        const emailChanged = patch.email !== undefined && current && normalizeEmail(patch.email) !== current.email;
        const api = await import('@/lib/cloud/accountsApi');
        const mode = (password || emailChanged) ? await api.loginMode() : 'local';
        if (mode === 'blocked') throw new api.LoginError('connect');
        if (mode === 'cloud' && current) {
          const [r] = await api.upsertLogins([{ accountId: id, email: normalizeEmail(patch.email ?? current.email), ...(password ? { password } : {}) }]);
          if (!r?.ok) throw new api.LoginError(r?.error ?? 'failed');
        } else if (password) {
          const salt = newSalt();
          secret = { salt, passwordHash: await hashPassword(password, salt), iterations: PBKDF2_ITERATIONS };
        }
        set(s => ({
          accounts: s.accounts.map(a => {
            if (a.id !== id) return a;
            const next: Account = { ...a, ...secret };
            if (patch.name !== undefined) { next.name = patch.name.trim(); next.avatar = avatarFor(next.name); }
            if (patch.email !== undefined) next.email = normalizeEmail(patch.email);
            // The admin's role can never be changed from the panel.
            if (patch.role !== undefined && a.role !== 'admin') next.role = patch.role;
            if (patch.schoolId !== undefined && a.role !== 'admin') { next.schoolId = patch.schoolId; if (patch.groupId === undefined) next.groupId = undefined; }
            if (patch.groupId !== undefined) next.groupId = next.role === 'student' ? patch.groupId || undefined : undefined;
            if (next.role !== 'student') next.groupId = undefined;
            return next;
          }),
        }));
      },

      removeAccount: (id) => {
        // The admin account cannot be removed.
        if (get().accounts.find(a => a.id === id)?.role === 'admin') return;
        set(s => ({ accounts: s.accounts.filter(a => a.id !== id) }));
        // Its database login goes too. If that fails the login can't see anything anyway: its account is gone.
        void import('@/lib/cloud/accountsApi').then(async api => {
          if ((await api.loginMode()) === 'cloud') await api.deleteLogin(id);
        }).catch(e => console.error('[cmind] login not removed', e));
      },

      emailTaken: (email, exceptId) => get().accounts.some(a => a.email === normalizeEmail(email) && a.id !== exceptId),
    }),
    {
      name: 'cmind-accounts-v1',
      // Always keep the built-in HR admin, even if storage was edited by hand.
      merge: (persisted, current) => {
        const saved = (persisted as Partial<AccountState> | undefined)?.accounts ?? [];
        const others = saved.filter(a => a.id !== HR_ADMIN.id && a.role !== 'admin');
        const savedAdmin = saved.find(a => a.id === HR_ADMIN.id);
        return { ...current, accounts: [savedAdmin ?? HR_ADMIN, ...others] };
      },
    }
  )
);

// Keep the rest of the app (dashboards, groups, submissions) in step with the account list.
const syncUsers = (accounts: Account[]) => useDataStore.setState({ users: accounts.map(toPublicUser) });
syncUsers(useAccountStore.getState().accounts);
useAccountStore.subscribe(s => syncUsers(s.accounts));
