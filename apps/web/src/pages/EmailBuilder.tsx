import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Copy, Code, RotateCcw } from 'lucide-react';
import {
  buildInterview, buildOffer, buildWelcome, interviewSubject, offerSubject, welcomeSubject,
  DEFAULT_LOGO, type InterviewData, type OfferData, type WelcomeData,
} from '@/lib/emailTemplates';

type Kind = 'interview' | 'offer' | 'welcome';
const LMS_URL = `${window.location.origin}${import.meta.env.BASE_URL}`;

const INTERVIEW_DEFAULTS: InterviewData = {
  name: '', first: '', position: 'STEAM Teacher', book: '', useDeadline: true, deadline: '',
  format: 'Online (video call)', duration: '30 minutes', where: '', usePrep: true,
  prep: 'Have your updated CV ready\nBe ready to talk about your teaching experience\nPrepare a short idea for a fun STEAM activity for kids\nJoin from a quiet place with a stable connection',
  hr: 'hr@cmind.tech', sign: 'The CMind Team', logo: DEFAULT_LOGO,
};
const OFFER_DEFAULTS: OfferData = {
  name: '', first: '', position: 'STEAM Teacher',
  msg: "Your passion and experience stood out to us, and we're confident you'll help our students, aged 9 to 18, grow into tomorrow's creators, coders, engineers, and thinkers.",
  start: '', type: 'Full-time', location: '', report: '', deadline: '',
  docs: 'Graduation certificate\nNational ID (copy)\nFormal personal photo',
  useUpload: true, uploadUrl: '', useContract: true, contractUrl: '', useOrient: true, orient: '',
  useLms: false, lmsUrl: LMS_URL, lmsUser: '', lmsPass: '',
  hr: 'hr@cmind.tech', sign: 'The CMind Team', logoUrl: DEFAULT_LOGO,
};
const WELCOME_DEFAULTS: WelcomeData = {
  name: '', first: '', role: 'student', lmsUrl: LMS_URL, lmsUser: '', lmsPass: '',
  hr: 'hr@cmind.tech', sign: 'The CMind Team', logo: DEFAULT_LOGO,
};

// Form drafts are kept in this browser. Passwords never are.
function useDraft<T extends object>(key: string, defaults: T, secret: (keyof T)[] = [], override?: Partial<T>) {
  const [value, setValue] = useState<T>(() => {
    let saved: Partial<T> = {};
    try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* bad draft: start clean */ }
    return { ...defaults, ...saved, ...override };
  });
  useEffect(() => {
    try {
      const copy = Object.assign({}, value) as Record<string, unknown>;
      secret.forEach(k => { delete copy[k as string]; });
      localStorage.setItem(key, JSON.stringify(copy));
    } catch { /* storage full or blocked: drafts are a convenience only */ }
  }, [key, value]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof T>(k: K, v: T[K]) => setValue(prev => ({ ...prev, [k]: v }));
  return [value, set, setValue] as const;
}

type FieldSpec<T> =
  | { k: keyof T; label: string; type?: 'text' | 'email' | 'url' | 'date'; placeholder?: string; mono?: boolean; disabledBy?: keyof T; note?: string }
  | { k: keyof T; label: string; type: 'area'; disabledBy?: keyof T; note?: string }
  | { k: keyof T; label: string; type: 'check'; note?: string }
  | { k: keyof T; label: string; type: 'select'; options: string[] };

function Fields<T extends object>({ spec, value, set }: { spec: FieldSpec<T>[]; value: T; set: <K extends keyof T>(k: K, v: T[K]) => void }) {
  return (
    <>
      {spec.map(f => {
        const id = `eb-${String(f.k)}`;
        const v = value[f.k] as unknown;
        const note = 'note' in f && f.note ? <p className="text-xs text-muted-foreground">{f.note}</p> : null;
        if (f.type === 'check') {
          return (
            <div key={id} className="space-y-1">
              <div className="flex items-center gap-2 pt-2">
                <Checkbox id={id} checked={!!v} onCheckedChange={c => set(f.k, (c === true) as T[keyof T])} />
                <Label htmlFor={id} className="font-medium">{f.label}</Label>
              </div>
              {note}
            </div>
          );
        }
        const disabled = 'disabledBy' in f && f.disabledBy ? !value[f.disabledBy] : false;
        if (f.type === 'select') {
          return (
            <div key={id} className="space-y-1.5">
              <Label htmlFor={id}>{f.label}</Label>
              <select id={id} value={String(v)} onChange={e => set(f.k, e.target.value as T[keyof T])}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {f.options.map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          );
        }
        if (f.type === 'area') {
          return (
            <div key={id} className="space-y-1.5">
              <Label htmlFor={id}>{f.label}</Label>
              <Textarea id={id} value={String(v)} disabled={disabled} rows={4} onChange={e => set(f.k, e.target.value as T[keyof T])} />
              {note}
            </div>
          );
        }
        return (
          <div key={id} className="space-y-1.5">
            <Label htmlFor={id}>{f.label}</Label>
            <Input id={id} type={f.type ?? 'text'} value={String(v)} disabled={disabled} placeholder={f.placeholder}
              dir={f.type === 'email' || f.type === 'url' || f.mono ? 'ltr' : undefined}
              className={f.mono ? 'font-mono' : undefined} autoComplete="off"
              onChange={e => set(f.k, e.target.value as T[keyof T])} />
            {note}
          </div>
        );
      })}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 border-t pt-4 first:border-t-0 first:pt-0">
      <legend className="text-sm font-semibold text-primary mb-1">{title}</legend>
      {children}
    </fieldset>
  );
}

export function EmailBuilder() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  // Arriving from the accounts page with a new account: fill the welcome email from it.
  const [incoming] = useState(() => (location.state as { welcome?: { name: string; email: string; role: 'student' | 'teacher'; password: string } } | null)?.welcome);
  const [kind, setKind] = useState<Kind>(incoming ? 'welcome' : 'interview');
  const [iv, setI, resetI] = useDraft('cmind-eb-interview', INTERVIEW_DEFAULTS);
  const [ov, setO, resetO] = useDraft('cmind-eb-offer', OFFER_DEFAULTS, ['lmsPass']);
  const [wv, setW, resetW] = useDraft('cmind-eb-welcome', WELCOME_DEFAULTS, ['lmsPass'],
    incoming ? { name: incoming.name, first: '', role: incoming.role, lmsUser: incoming.email, lmsPass: incoming.password } : undefined);
  const frame = useRef<HTMLIFrameElement>(null);

  // Clear the router state so the password does not stay in browser history.
  useEffect(() => {
    if (incoming) navigate(location.pathname, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { html, subject } = useMemo(() => {
    if (kind === 'offer') return { html: buildOffer(ov), subject: offerSubject(ov) };
    if (kind === 'welcome') return { html: buildWelcome(wv), subject: welcomeSubject(wv) };
    return { html: buildInterview(iv), subject: interviewSubject(iv) };
  }, [kind, iv, ov, wv]);

  const copyText = (text: string, ok: string) =>
    navigator.clipboard.writeText(text).then(() => toast.success(ok), () => toast.error(t('email.copyBlocked')));

  const copyRich = async () => {
    try {
      const plain = frame.current?.contentDocument?.body?.innerText ?? '';
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })]);
      toast.success(t('email.copied'));
    } catch {
      // Older browsers: select the preview and copy it.
      try {
        const doc = frame.current!.contentDocument!;
        const range = doc.createRange();
        range.selectNodeContents(doc.body);
        const sel = doc.getSelection()!;
        sel.removeAllRanges(); sel.addRange(range);
        const ok = doc.execCommand('copy');
        sel.removeAllRanges();
        if (ok) toast.success(t('email.copied')); else toast.error(t('email.copyBlocked'));
      } catch { toast.error(t('email.copyBlocked')); }
    }
  };

  const reset = () => {
    if (kind === 'interview') resetI(INTERVIEW_DEFAULTS);
    else if (kind === 'offer') resetO(OFFER_DEFAULTS);
    else resetW(WELCOME_DEFAULTS);
    toast.success(t('email.cleared'));
  };

  const sender = <T extends object>(logoKey: keyof T) => [
    { k: 'hr', label: t('email.f.hr'), type: 'email' },
    { k: 'sign', label: t('email.f.sign') },
    { k: logoKey, label: t('email.f.logo'), type: 'url', note: t('email.f.logoNote') },
  ] as FieldSpec<T>[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t('email.title')}</h1>
        <p className="text-muted-foreground mt-1">{t('email.subtitle')}</p>
      </div>

      <Tabs value={kind} onValueChange={v => setKind(v as Kind)}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="interview">{t('email.kind.interview')}</TabsTrigger>
          <TabsTrigger value="offer">{t('email.kind.offer')}</TabsTrigger>
          <TabsTrigger value="welcome">{t('email.kind.welcome')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{t(`email.kind.${kind}`)}</CardTitle>
            <CardDescription>{t(`email.hint.${kind}`)}</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={e => e.preventDefault()} autoComplete="off">
              {kind === 'interview' && (
                <>
                  <Section title={t('email.s.candidate')}>
                    <Fields<InterviewData> value={iv} set={setI} spec={[
                      { k: 'name', label: t('email.f.name') },
                      { k: 'first', label: t('email.f.first'), placeholder: t('email.f.firstPh') },
                      { k: 'position', label: t('email.f.positionApplied') },
                    ]} />
                  </Section>
                  <Section title={t('email.s.booking')}>
                    <Fields<InterviewData> value={iv} set={setI} spec={[
                      { k: 'book', label: t('email.f.book'), type: 'url', note: t('email.f.bookNote') },
                      { k: 'useDeadline', label: t('email.f.useDeadline'), type: 'check' },
                      { k: 'deadline', label: t('email.f.bookBefore'), type: 'date', disabledBy: 'useDeadline' },
                    ]} />
                  </Section>
                  <Section title={t('email.s.interview')}>
                    <Fields<InterviewData> value={iv} set={setI} spec={[
                      { k: 'format', label: t('email.f.format'), type: 'select', options: ['Online (video call)', 'On-site', 'Phone call'] },
                      { k: 'duration', label: t('email.f.duration'), type: 'select', options: ['15 minutes', '30 minutes', '45 minutes', '60 minutes'] },
                      { k: 'where', label: t('email.f.where'), placeholder: 'Google Meet, link sent after booking' },
                      { k: 'usePrep', label: t('email.f.usePrep'), type: 'check' },
                      { k: 'prep', label: t('email.f.prep'), type: 'area', disabledBy: 'usePrep' },
                    ]} />
                  </Section>
                  <Section title={t('email.s.sender')}><Fields<InterviewData> value={iv} set={setI} spec={sender<InterviewData>('logo')} /></Section>
                </>
              )}

              {kind === 'offer' && (
                <>
                  <Section title={t('email.s.candidate')}>
                    <Fields<OfferData> value={ov} set={setO} spec={[
                      { k: 'name', label: t('email.f.name') },
                      { k: 'first', label: t('email.f.first'), placeholder: t('email.f.firstPh') },
                    ]} />
                  </Section>
                  <Section title={t('email.s.position')}>
                    <Fields<OfferData> value={ov} set={setO} spec={[
                      { k: 'position', label: t('email.f.position') },
                      { k: 'start', label: t('email.f.start'), type: 'date' },
                      { k: 'type', label: t('email.f.type'), type: 'select', options: ['Full-time', 'Part-time', 'Freelance', 'Internship', 'Contract'] },
                      { k: 'location', label: t('email.f.location'), placeholder: 'Partner school, Cairo' },
                      { k: 'report', label: t('email.f.report'), placeholder: 'Omar Walid, COO' },
                      { k: 'msg', label: t('email.f.msg'), type: 'area' },
                    ]} />
                  </Section>
                  <Section title={t('email.s.next')}>
                    <Fields<OfferData> value={ov} set={setO} spec={[
                      { k: 'deadline', label: t('email.f.confirmBy'), type: 'date' },
                      { k: 'docs', label: t('email.f.docs'), type: 'area' },
                      { k: 'useUpload', label: t('email.f.useUpload'), type: 'check' },
                      { k: 'uploadUrl', label: t('email.f.uploadUrl'), type: 'url', disabledBy: 'useUpload', note: t('email.f.uploadNote') },
                      { k: 'useContract', label: t('email.f.useContract'), type: 'check' },
                      { k: 'contractUrl', label: t('email.f.contractUrl'), type: 'url', disabledBy: 'useContract', note: t('email.f.contractNote') },
                      { k: 'useOrient', label: t('email.f.useOrient'), type: 'check' },
                      { k: 'orient', label: t('email.f.orient'), type: 'date', disabledBy: 'useOrient' },
                    ]} />
                  </Section>
                  <Section title={t('email.s.lms')}>
                    <Fields<OfferData> value={ov} set={setO} spec={[
                      { k: 'useLms', label: t('email.f.useLms'), type: 'check' },
                      { k: 'lmsUrl', label: t('email.f.lmsUrl'), type: 'url', disabledBy: 'useLms' },
                      { k: 'lmsUser', label: t('email.f.lmsUser'), type: 'email', disabledBy: 'useLms' },
                      { k: 'lmsPass', label: t('email.f.lmsPass'), mono: true, disabledBy: 'useLms', note: t('email.f.lmsPassNote') },
                    ]} />
                  </Section>
                  <Section title={t('email.s.sender')}><Fields<OfferData> value={ov} set={setO} spec={sender<OfferData>('logoUrl')} /></Section>
                </>
              )}

              {kind === 'welcome' && (
                <>
                  <Section title={t('email.s.account')}>
                    <Fields<WelcomeData> value={wv} set={setW} spec={[
                      { k: 'name', label: t('email.f.name') },
                      { k: 'first', label: t('email.f.first'), placeholder: t('email.f.firstPh') },
                    ]} />
                    <div className="space-y-1.5">
                      <Label htmlFor="eb-role">{t('users.role')}</Label>
                      <select id="eb-role" value={wv.role} onChange={e => setW('role', e.target.value as WelcomeData['role'])}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                        <option value="student">{t('roles.student')}</option>
                        <option value="teacher">{t('roles.teacher')}</option>
                      </select>
                    </div>
                    <Fields<WelcomeData> value={wv} set={setW} spec={[
                      { k: 'lmsUrl', label: t('email.f.lmsUrl'), type: 'url' },
                      { k: 'lmsUser', label: t('email.f.lmsUser'), type: 'email' },
                      { k: 'lmsPass', label: t('email.f.lmsPass'), mono: true, note: t('email.f.lmsPassNote') },
                    ]} />
                  </Section>
                  <Section title={t('email.s.sender')}><Fields<WelcomeData> value={wv} set={setW} spec={sender<WelcomeData>('logo')} /></Section>
                </>
              )}

              <Button type="button" variant="outline" onClick={reset}><RotateCcw className="w-4 h-4 me-2" />{t('email.clear')}</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4 min-w-0">
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2">
                <span className="text-xs font-semibold text-muted-foreground">{t('email.subject')}</span>
                <span className="flex-1 min-w-[200px] font-medium" dir="ltr">{subject}</span>
                <Button size="sm" variant="ghost" onClick={() => copyText(subject, t('email.subjectCopied'))}><Copy className="w-4 h-4 me-1" />{t('email.copy')}</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={copyRich}><Copy className="w-4 h-4 me-2" />{t('email.copyEmail')}</Button>
                <Button variant="secondary" onClick={() => copyText(html, t('email.htmlCopied'))}><Code className="w-4 h-4 me-2" />{t('email.copyHtml')}</Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('email.howTo')}</p>
            </CardContent>
          </Card>
          <div className="rounded-xl overflow-hidden border bg-[#05141A]">
            {/* sandbox without scripts: the preview can be read for copying but can run nothing */}
            <iframe ref={frame} title={t('email.preview')} srcDoc={html} sandbox="allow-same-origin" className="block w-full h-[1400px] border-0" />
          </div>
        </div>
      </div>
    </div>
  );
}
