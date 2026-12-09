/**
 * Where the database is. Read at run time from config.json next to the app (so the key can be set
 * without rebuilding), or from VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY at build time.
 *
 * Only the project URL and the public (anon) key belong here. Both are meant to be public:
 * what each user may read or write is decided by row level security in the database.
 * Never put the service-role key or the database password in the app.
 */
export interface CloudConfig { url: string; anonKey: string }

let cached: Promise<CloudConfig | null> | null = null;

export function loadCloudConfig(): Promise<CloudConfig | null> {
  cached ??= (async () => {
    const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    if (envUrl && envKey) return { url: envUrl, anonKey: envKey };
    try {
      const base = import.meta.env.BASE_URL.startsWith('/') ? import.meta.env.BASE_URL : '/';
      const res = await fetch(`${base}config.json`, { cache: 'no-store' });
      if (!res.ok) return null;
      const j = await res.json() as { supabaseUrl?: string; supabaseAnonKey?: string };
      const url = j.supabaseUrl?.trim();
      const anonKey = j.supabaseAnonKey?.trim();
      if (!url || !anonKey || !/^https?:\/\//.test(url)) return null;
      if (looksLikeServiceKey(anonKey)) {
        console.error('[cmind] config.json holds a service-role key. It was ignored: put the public (anon) key there instead, and rotate the service key.');
        return null;
      }
      return { url: url.replace(/\/+$/, ''), anonKey };
    } catch {
      return null;
    }
  })();
  return cached;
}

/** A service-role key would bypass every security rule; refuse to run with one. */
function looksLikeServiceKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}
