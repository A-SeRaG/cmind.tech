import { useEffect, useState } from 'react';
import { Skeleton } from './skeleton';

/**
 * Skeleton handoff: shows `skeleton` until `ready`, then fades the content in over it while the
 * skeleton fades out in the same spot, so the page doesn't jump. If it's ready from the start,
 * the content just appears, with no skeleton flash.
 */
export function Handoff({ ready, skeleton, children }: { ready: boolean; skeleton: React.ReactNode; children: React.ReactNode }) {
  const [prevReady, setPrevReady] = useState(ready);
  const [leaving, setLeaving] = useState(false);
  if (ready !== prevReady) {                       // the render where loading finishes: start the handoff
    setPrevReady(ready);
    setLeaving(ready);
  }
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(false), 220);
    return () => clearTimeout(id);
  }, [leaving]);

  if (!ready) return <div aria-busy="true">{skeleton}</div>;
  if (!leaving) return <>{children}</>;
  return (
    <div className="cm-handoff">
      <div className="cm-handoff-out" aria-hidden>{skeleton}</div>
      <div className="cm-handoff-in">{children}</div>
    </div>
  );
}

/** A page-shaped placeholder: title, a row of cards, and a table. Close to most LMS pages. */
export function PageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </div>
      <div className="rounded-xl border p-4 space-y-3">
        <Skeleton className="h-5 w-40" />
        {[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-10" />)}
      </div>
    </div>
  );
}
